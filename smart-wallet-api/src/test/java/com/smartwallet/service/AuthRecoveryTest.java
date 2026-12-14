package com.smartwallet.service;

import com.smartwallet.controller.AuthController;
import com.smartwallet.dto.ForgotPasswordRequest;
import com.smartwallet.dto.ResetPasswordRequest;
import com.smartwallet.exception.GlobalExceptionHandler;
import com.smartwallet.model.User;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthRecoveryTest {

    private final UserRepository userRepository = mock(UserRepository.class);
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final JwtService jwtService = mock(JwtService.class);
    private final WalletService walletService = mock(WalletService.class);
    private final AuthenticationManager authenticationManager = mock(AuthenticationManager.class);

    private AuthService authService;
    private MockMvc mockMvc;
    private User alice;

    @BeforeEach
    void setUp() {
        alice = User.builder()
                .id(10L)
                .username("alice")
                .email("alice@smartwallet.com")
                .password(passwordEncoder.encode("oldPassword123"))
                .build();

        authService = new AuthService(
                userRepository,
                passwordEncoder,
                jwtService,
                walletService,
                authenticationManager
        );

        mockMvc = MockMvcBuilders
                .standaloneSetup(new AuthController(authService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void forgotPasswordReturnsNonEnumerating200ForBothKnownAndUnknownEmails() throws Exception {
        when(userRepository.findByEmail("alice@smartwallet.com")).thenReturn(Optional.of(alice));
        when(userRepository.findByEmail("unknown@smartwallet.com")).thenReturn(Optional.empty());

        Map<String, String> knownRes = authService.forgotPassword(new ForgotPasswordRequest("alice@smartwallet.com"));
        Map<String, String> unknownRes = authService.forgotPassword(new ForgotPasswordRequest("unknown@smartwallet.com"));

        assertEquals(knownRes.get("message"), unknownRes.get("message"));
        assertFalse(knownRes.containsKey("token"));

        mockMvc.perform(post("/api/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"unknown@smartwallet.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.token").doesNotExist());
    }

    @Test
    void resetPasswordValidatesTokenUpdatesBcryptPasswordAndPreventsReplay() throws Exception {
        when(userRepository.findByEmail("alice@smartwallet.com")).thenReturn(Optional.of(alice));
        when(userRepository.findById(10L)).thenReturn(Optional.of(alice));

        String rawToken = authService.createPasswordResetToken("alice@smartwallet.com").orElseThrow();

        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + rawToken + "\",\"newPassword\":\"newStrongPass99\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").isNotEmpty());

        verify(userRepository).save(alice);
        assertTrue(passwordEncoder.matches("newStrongPass99", alice.getPassword()));

        // Replaying the same single-use token must fail with 400
        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + rawToken + "\",\"newPassword\":\"anotherPass99\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void resetPasswordRejectsExpiredInvalidAndShortPasswords() throws Exception {
        authService.storeResetTokenForTest("expired-token", 10L, Instant.now().minusSeconds(60));

        assertThrows(IllegalArgumentException.class, () ->
                authService.resetPassword(new ResetPasswordRequest("expired-token", "newStrongPass99")));

        assertThrows(IllegalArgumentException.class, () ->
                authService.resetPassword(new ResetPasswordRequest("unknown-token", "newStrongPass99")));

        assertThrows(IllegalArgumentException.class, () ->
                authService.resetPassword(new ResetPasswordRequest("any-token", "short")));

        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"bad-token\",\"newPassword\":\"newStrongPass99\"}"))
                .andExpect(status().isBadRequest());

        verify(userRepository, never()).save(any());
    }
}
