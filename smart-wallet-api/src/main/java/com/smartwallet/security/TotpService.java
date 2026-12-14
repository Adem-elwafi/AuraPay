package com.smartwallet.security;

import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Locale;

@Service
public class TotpService {

    private static final String BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final int SECRET_BYTE_LENGTH = 20;
    private static final int DIGITS = 6;
    private static final int MODULO = 1_000_000;
    private static final long TIME_STEP_SECONDS = 30L;
    private static final String HMAC_ALGORITHM = "HmacSHA1";
    private static final String ISSUER = "Vaultis";

    private final SecureRandom secureRandom = new SecureRandom();

    public String generateSecret() {
        byte[] bytes = new byte[SECRET_BYTE_LENGTH];
        secureRandom.nextBytes(bytes);
        return encodeBase32(bytes);
    }

    public String buildOtpAuthUri(String accountName, String secret) {
        String labelAccount = (accountName == null || accountName.isBlank()) ? "user" : accountName.strip();
        String encodedIssuer = urlEncode(ISSUER);
        String encodedAccount = urlEncode(labelAccount);
        return "otpauth://totp/" + encodedIssuer + ":" + encodedAccount
                + "?secret=" + urlEncode(secret)
                + "&issuer=" + encodedIssuer
                + "&algorithm=SHA1&digits=" + DIGITS
                + "&period=" + TIME_STEP_SECONDS;
    }

    public boolean verifyCode(String secret, String code) {
        return verifyCode(secret, code, Instant.now());
    }

    public boolean verifyCode(String secret, String code, Instant atTime) {
        if (secret == null || secret.isBlank() || code == null) {
            return false;
        }
        String normalizedCode = code.strip();
        if (!normalizedCode.matches("\\d{6}")) {
            return false;
        }

        byte[] keyBytes = decodeBase32(secret);
        if (keyBytes.length == 0) {
            return false;
        }

        long currentStep = (atTime != null ? atTime : Instant.now()).getEpochSecond() / TIME_STEP_SECONDS;
        byte[] targetBytes = normalizedCode.getBytes(StandardCharsets.US_ASCII);

        for (long offset = -1; offset <= 1; offset++) {
            String candidate = generateCodeForStep(keyBytes, currentStep + offset);
            if (MessageDigest.isEqual(candidate.getBytes(StandardCharsets.US_ASCII), targetBytes)) {
                return true;
            }
        }
        return false;
    }

    public String generateCodeForStep(String base32Secret, long step) {
        return generateCodeForStep(decodeBase32(base32Secret), step);
    }

    private String generateCodeForStep(byte[] keyBytes, long step) {
        try {
            byte[] data = ByteBuffer.allocate(8).putLong(step).array();
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(keyBytes, HMAC_ALGORITHM));
            byte[] hmac = mac.doFinal(data);

            int offset = hmac[hmac.length - 1] & 0x0F;
            int binary = ((hmac[offset] & 0x7F) << 24)
                    | ((hmac[offset + 1] & 0xFF) << 16)
                    | ((hmac[offset + 2] & 0xFF) << 8)
                    | (hmac[offset + 3] & 0xFF);

            int otp = binary % MODULO;
            return String.format(Locale.ROOT, "%06d", otp);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Failed to compute TOTP HMAC", e);
        }
    }

    static String encodeBase32(byte[] data) {
        StringBuilder sb = new StringBuilder((data.length * 8 + 4) / 5);
        int buffer = 0;
        int bitsLeft = 0;
        for (byte b : data) {
            buffer = (buffer << 8) | (b & 0xFF);
            bitsLeft += 8;
            while (bitsLeft >= 5) {
                int index = (buffer >> (bitsLeft - 5)) & 0x1F;
                sb.append(BASE32_ALPHABET.charAt(index));
                bitsLeft -= 5;
            }
        }
        if (bitsLeft > 0) {
            int index = (buffer << (5 - bitsLeft)) & 0x1F;
            sb.append(BASE32_ALPHABET.charAt(index));
        }
        return sb.toString();
    }

    static byte[] decodeBase32(String input) {
        String cleaned = input.strip()
                .replace("=", "")
                .replace(" ", "")
                .replace("-", "")
                .toUpperCase(Locale.ROOT);
        if (cleaned.isEmpty()) {
            return new byte[0];
        }
        byte[] out = new byte[(cleaned.length() * 5) / 8];
        int buffer = 0;
        int bitsLeft = 0;
        int outPos = 0;
        for (int i = 0; i < cleaned.length(); i++) {
            char c = cleaned.charAt(i);
            int val = BASE32_ALPHABET.indexOf(c);
            if (val < 0) {
                throw new IllegalArgumentException("Invalid Base32 character in TOTP secret");
            }
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8) {
                out[outPos++] = (byte) ((buffer >> (bitsLeft - 8)) & 0xFF);
                bitsLeft -= 8;
            }
        }
        return out;
    }

    private static String urlEncode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
