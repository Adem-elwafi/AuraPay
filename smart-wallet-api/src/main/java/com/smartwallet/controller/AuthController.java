package com.smartwallet.controller;

import com.smartwallet.dto.AuthenticationResponse;
import com.smartwallet.dto.ForgotPasswordRequest;
import com.smartwallet.dto.LoginRequest;
import com.smartwallet.dto.RegisterRequest;
import com.smartwallet.dto.ResetPasswordRequest;
import com.smartwallet.service.AuthService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping({"/api/auth", "/api/v1/auth"})
public class AuthController {

    private static final String REFRESH_COOKIE_NAME = "sw_refresh_token";
    private static final long DEFAULT_REFRESH_EXPIRATION_MS = 604_800_000L;

    private final AuthService authService;
    private final boolean cookieSecure;
    private final long refreshExpirationMs;

    public AuthController(AuthService authService) {
        this(authService, false, DEFAULT_REFRESH_EXPIRATION_MS);
    }

    @Autowired
    public AuthController(
            AuthService authService,
            @Value("${security.cookie.secure:false}") boolean cookieSecure,
            @Value("${security.jwt.refresh-expiration-time:604800000}") long refreshExpirationMs
    ) {
        this.authService = authService;
        this.cookieSecure = cookieSecure;
        this.refreshExpirationMs = refreshExpirationMs > 0 ? refreshExpirationMs : DEFAULT_REFRESH_EXPIRATION_MS;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthenticationResponse> register(
            @RequestBody RegisterRequest request
    ) {
        AuthService.AuthTokens tokens = authService.registerWithRefresh(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(tokens.refreshToken(), Duration.ofMillis(refreshExpirationMs)).toString())
                .body(tokens.response());
    }

    @PostMapping({"/login", "/authenticate"})
    public ResponseEntity<AuthenticationResponse> authenticate(
            @RequestBody LoginRequest request
    ) {
        AuthService.AuthTokens tokens = authService.authenticateWithRefresh(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(tokens.refreshToken(), Duration.ofMillis(refreshExpirationMs)).toString())
                .body(tokens.response());
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String refreshToken
    ) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Refresh token cookie is missing"));
        }
        try {
            AuthService.AuthTokens tokens = authService.refresh(refreshToken);
            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(tokens.refreshToken(), Duration.ofMillis(refreshExpirationMs)).toString())
                    .body(tokens.response());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.SET_COOKIE, buildRefreshCookie("", Duration.ZERO).toString())
                    .body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorizationHeader,
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String refreshToken
    ) {
        authService.logout(authorizationHeader, refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie("", Duration.ZERO).toString())
                .body(Map.of("message", "Logged out"));
    }

    @PostMapping("/2fa/setup")
    public ResponseEntity<?> setup2fa(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized"));
        }
        return ResponseEntity.ok(authService.setup2fa(authentication.getName()));
    }

    @PostMapping("/2fa/verify")
    public ResponseEntity<?> verify2fa(
            Authentication authentication,
            @RequestBody Map<String, String> body
    ) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized"));
        }
        String code = body != null ? body.get("code") : null;
        return ResponseEntity.ok(authService.verify2fa(authentication.getName(), code));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @RequestBody(required = false) ForgotPasswordRequest request
    ) {
        return ResponseEntity.ok(authService.forgotPassword(request));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(
            @RequestBody ResetPasswordRequest request
    ) {
        return ResponseEntity.ok(authService.resetPassword(request));
    }

    private ResponseCookie buildRefreshCookie(String value, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, value)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Strict")
                .path("/api")
                .maxAge(maxAge)
                .build();
    }
}
