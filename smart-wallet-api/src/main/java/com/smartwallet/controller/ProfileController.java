package com.smartwallet.controller;

import com.smartwallet.dto.ProfileResponse;
import com.smartwallet.dto.UpdatePasswordRequest;
import com.smartwallet.dto.UpdateProfileRequest;
import com.smartwallet.model.User;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.service.AccountDeletionService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/profile")
public class ProfileController {

    private static final int MIN_PASSWORD_LENGTH = 8;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AccountDeletionService accountDeletionService;

    public ProfileController(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this(userRepository, passwordEncoder, null);
    }

    @Autowired
    public ProfileController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Nullable AccountDeletionService accountDeletionService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.accountDeletionService = accountDeletionService;
    }

    @GetMapping("/me")
    public ResponseEntity<ProfileResponse> getMyProfile(Authentication authentication) {
        User user = getCurrentUser(authentication);
        return ResponseEntity.ok(ProfileResponse.fromUser(user));
    }

    @PutMapping("/me")
    public ResponseEntity<ProfileResponse> updateMyProfile(
            Authentication authentication,
            @RequestBody UpdateProfileRequest request
    ) {
        User user = getCurrentUser(authentication);

        // L'email est obligatoire et unique : on conserve l'actuel si absent, on refuse un doublon
        String email = request.getEmail();
        if (email != null && !email.isBlank()) {
            String trimmedEmail = email.trim();
            userRepository.findByEmail(trimmedEmail)
                    .filter(other -> !other.getId().equals(user.getId()))
                    .ifPresent(other -> {
                        throw new IllegalArgumentException("Email already in use");
                    });
            user.setEmail(trimmedEmail);
        }
        user.setFullName(request.getFullName());
        user.setAvatarUrl(request.getAvatarUrl());

        User savedUser = userRepository.save(user);
        return ResponseEntity.status(HttpStatus.OK).body(ProfileResponse.fromUser(savedUser));
    }

    @PutMapping("/password")
    public ResponseEntity<Void> updateMyPassword(
            Authentication authentication,
            @RequestBody UpdatePasswordRequest request
    ) {
        User user = getCurrentUser(authentication);

        String currentPassword = request.getCurrentPassword();
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new IllegalArgumentException("Current password is incorrect");
        }

        String newPassword = request.getNewPassword();
        if (newPassword == null || newPassword.isBlank() || newPassword.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("New password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping
    public ResponseEntity<Void> deleteMyAccount(Authentication authentication) {
        if (accountDeletionService != null) {
            accountDeletionService.deleteAccount(authentication.getName());
        } else {
            User user = getCurrentUser(authentication);
            userRepository.delete(user);
        }
        return ResponseEntity.noContent().build();
    }

    private User getCurrentUser(Authentication authentication) {
        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }
}
