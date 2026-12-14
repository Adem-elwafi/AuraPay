package com.smartwallet.service;

import com.smartwallet.dto.AuthenticationResponse;
import com.smartwallet.dto.ForgotPasswordRequest;
import com.smartwallet.dto.LoginRequest;
import com.smartwallet.dto.RegisterRequest;
import com.smartwallet.dto.ResetPasswordRequest;
import com.smartwallet.model.User;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.security.JwtService;
import com.smartwallet.security.TokenRevocationService;
import com.smartwallet.security.TotpService;
import io.jsonwebtoken.JwtException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.lang.Nullable;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
@Slf4j
public class AuthService {

    private static final Duration RESET_TOKEN_TTL = Duration.ofMinutes(15);
    private static final long DEFAULT_REFRESH_EXPIRATION_MS = 604_800_000L;
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String FORGOT_PASSWORD_MESSAGE =
            "Si un compte correspond à cet e-mail, les instructions de réinitialisation ont été envoyées.";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final WalletService walletService;
    private final AuthenticationManager authenticationManager;
    private final TokenRevocationService tokenRevocationService;
    private final TotpService totpService;
    private final long refreshExpirationMs;

    private final ConcurrentHashMap<String, ResetTokenEntry> resetTokens = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, RefreshTokenEntry> refreshTokens = new ConcurrentHashMap<>();

    private record ResetTokenEntry(Long userId, Instant expiresAt) {}
    private record RefreshTokenEntry(Long userId, Instant expiresAt) {}
    public record AuthTokens(AuthenticationResponse response, String refreshToken) {}

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            WalletService walletService,
            AuthenticationManager authenticationManager
    ) {
        this(userRepository, passwordEncoder, jwtService, walletService, authenticationManager,
                null, null, DEFAULT_REFRESH_EXPIRATION_MS);
    }

    @Autowired
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            WalletService walletService,
            AuthenticationManager authenticationManager,
            @Nullable TokenRevocationService tokenRevocationService,
            @Nullable TotpService totpService,
            @Value("${security.jwt.refresh-expiration-time:604800000}") long refreshExpirationMs
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.walletService = walletService;
        this.authenticationManager = authenticationManager;
        this.tokenRevocationService = tokenRevocationService;
        this.totpService = totpService;
        this.refreshExpirationMs = refreshExpirationMs > 0 ? refreshExpirationMs : DEFAULT_REFRESH_EXPIRATION_MS;
    }

    @Transactional
    public AuthenticationResponse register(RegisterRequest request) {
        return registerWithRefresh(request).response();
    }

    @Transactional
    public AuthTokens registerWithRefresh(RegisterRequest request) {
        if (isBlank(request.getUsername()) || isBlank(request.getEmail()) || isBlank(request.getPassword())) {
            throw new IllegalArgumentException("Username, email and password are required");
        }
        if (userRepository.findByUsername(request.getUsername().trim()).isPresent()) {
            throw new IllegalArgumentException("Username already in use");
        }
        if (userRepository.findByEmail(request.getEmail().trim()).isPresent()) {
            throw new IllegalArgumentException("Email already in use");
        }

        var user = User.builder()
                .username(request.getUsername().trim())
                .email(request.getEmail().trim())
                .fullName(request.getFullName())
                .password(passwordEncoder.encode(request.getPassword()))
                .roles(new HashSet<>(Set.of("ROLE_USER")))
                .build();

        var savedUser = userRepository.save(user);
        walletService.createWalletForUser(savedUser);

        String accessToken = jwtService.generateToken(savedUser);
        String refreshToken = createRefreshToken(savedUser);
        return new AuthTokens(AuthenticationResponse.builder().token(accessToken).build(), refreshToken);
    }

    public AuthenticationResponse authenticate(LoginRequest request) {
        return authenticateWithRefresh(request).response();
    }

    public AuthTokens authenticateWithRefresh(LoginRequest request) {
        String identifier = request.getUsername() != null ? request.getUsername().trim() : "";
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(identifier, request.getPassword())
        );

        var user = userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase(identifier, identifier)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        String accessToken = jwtService.generateToken(user);
        String refreshToken = createRefreshToken(user);
        return new AuthTokens(AuthenticationResponse.builder().token(accessToken).build(), refreshToken);
    }

    public AuthTokens refresh(String rawRefreshToken) {
        pruneExpiredRefreshTokens();
        if (isBlank(rawRefreshToken)) {
            throw new IllegalArgumentException("Refresh token is required");
        }

        String tokenHash = hashToken(rawRefreshToken.strip());
        RefreshTokenEntry entry = refreshTokens.remove(tokenHash);
        if (entry == null || entry.expiresAt().isBefore(Instant.now())) {
            throw new IllegalArgumentException("Invalid or expired refresh token");
        }

        User user = userRepository.findById(entry.userId())
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired refresh token"));

        String accessToken = jwtService.generateToken(user);
        String rotatedRefreshToken = createRefreshToken(user);
        return new AuthTokens(AuthenticationResponse.builder().token(accessToken).build(), rotatedRefreshToken);
    }

    public void logout(String authorizationHeader, String rawRefreshToken) {
        if (authorizationHeader != null && authorizationHeader.startsWith("Bearer ")) {
            String jwt = authorizationHeader.substring(7).strip();
            if (!jwt.isEmpty() && tokenRevocationService != null) {
                Instant expiresAt;
                try {
                    expiresAt = jwtService.extractExpiration(jwt);
                } catch (JwtException | IllegalArgumentException ex) {
                    expiresAt = Instant.now().plusMillis(refreshExpirationMs);
                }
                tokenRevocationService.revoke(jwt, expiresAt);
            }
        }
        if (!isBlank(rawRefreshToken)) {
            refreshTokens.remove(hashToken(rawRefreshToken.strip()));
        }
    }

    @Transactional
    public Map<String, Object> setup2fa(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        TotpService totp = totpService != null ? totpService : new TotpService();
        String secret = totp.generateSecret();
        user.setTotpSecret(secret);
        user.setTotpEnabled(false);
        userRepository.save(user);

        String accountLabel = user.getEmail() != null && !user.getEmail().isBlank()
                ? user.getEmail()
                : user.getUsername();
        String otpauthUri = totp.buildOtpAuthUri(accountLabel, secret);
        return Map.of("secret", secret, "otpauthUri", otpauthUri);
    }

    @Transactional
    public Map<String, Object> verify2fa(String username, String code) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        if (isBlank(user.getTotpSecret())) {
            throw new IllegalArgumentException("2FA setup has not been initiated");
        }
        TotpService totp = totpService != null ? totpService : new TotpService();
        if (!totp.verifyCode(user.getTotpSecret(), code)) {
            throw new IllegalArgumentException("Invalid 2FA verification code");
        }
        user.setTotpEnabled(true);
        userRepository.save(user);
        return Map.of("enabled", true, "message", "Two-factor authentication enabled");
    }

    public Map<String, String> forgotPassword(ForgotPasswordRequest request) {
        String email = request != null && request.email() != null ? request.email().trim() : null;
        createPasswordResetToken(email);
        return Map.of("message", FORGOT_PASSWORD_MESSAGE);
    }

    Optional<String> createPasswordResetToken(String email) {
        pruneExpiredTokens();
        if (isBlank(email)) {
            return Optional.empty();
        }
        return userRepository.findByEmail(email.trim()).map(user -> {
            byte[] bytes = new byte[32];
            SECURE_RANDOM.nextBytes(bytes);
            String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            resetTokens.put(hashToken(rawToken), new ResetTokenEntry(user.getId(), Instant.now().plus(RESET_TOKEN_TTL)));
            log.info("Generated password reset token for userId={}", user.getId());
            return rawToken;
        });
    }

    void storeResetTokenForTest(String rawToken, Long userId, Instant expiresAt) {
        resetTokens.put(hashToken(rawToken), new ResetTokenEntry(userId, expiresAt));
    }

    @Transactional
    public Map<String, String> resetPassword(ResetPasswordRequest request) {
        pruneExpiredTokens();
        if (request == null || isBlank(request.token())) {
            throw new IllegalArgumentException("Reset token is required");
        }
        if (isBlank(request.newPassword()) || request.newPassword().length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("New password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }

        String tokenHash = hashToken(request.token().strip());
        ResetTokenEntry entry = resetTokens.remove(tokenHash);
        if (entry == null || entry.expiresAt().isBefore(Instant.now())) {
            throw new IllegalArgumentException("Invalid or expired password reset token");
        }

        User user = userRepository.findById(entry.userId())
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired password reset token"));

        user.setPassword(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        return Map.of("message", "Mot de passe réinitialisé avec succès.");
    }

    private String createRefreshToken(User user) {
        pruneExpiredRefreshTokens();
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        if (user.getId() != null) {
            refreshTokens.put(hashToken(rawToken),
                    new RefreshTokenEntry(user.getId(), Instant.now().plusMillis(refreshExpirationMs)));
        }
        return rawToken;
    }

    private void pruneExpiredTokens() {
        Instant now = Instant.now();
        resetTokens.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(now));
    }

    private void pruneExpiredRefreshTokens() {
        Instant now = Instant.now();
        refreshTokens.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(now));
    }

    private static String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
