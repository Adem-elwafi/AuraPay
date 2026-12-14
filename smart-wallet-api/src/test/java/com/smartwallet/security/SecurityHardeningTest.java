package com.smartwallet.security;

import com.smartwallet.config.RequestCorrelationFilter;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.WalletRepository;
import com.smartwallet.service.ReconciliationService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SecurityHardeningTest {

    @Test
    void totpServiceGeneratesSecretBuildsUriAndVerifiesWithClockSkewWindow() {
        TotpService totpService = new TotpService();
        String secret = totpService.generateSecret();

        assertNotNull(secret);
        assertEquals(32, secret.length());

        String uri = totpService.buildOtpAuthUri("alice@vaultis.tn", secret);
        assertTrue(uri.startsWith("otpauth://totp/Vaultis:alice%40vaultis.tn"));
        assertTrue(uri.contains("secret=" + secret));
        assertTrue(uri.contains("issuer=Vaultis"));

        Instant now = Instant.ofEpochSecond(1_700_000_015L);
        long step = now.getEpochSecond() / 30L;

        String currentCode = totpService.generateCodeForStep(secret, step);
        String prevCode = totpService.generateCodeForStep(secret, step - 1);
        String nextCode = totpService.generateCodeForStep(secret, step + 1);
        String staleCode = totpService.generateCodeForStep(secret, step - 2);

        assertTrue(totpService.verifyCode(secret, currentCode, now));
        assertTrue(totpService.verifyCode(secret, prevCode, now));
        assertTrue(totpService.verifyCode(secret, nextCode, now));
        assertFalse(totpService.verifyCode(secret, staleCode, now));
        assertFalse(totpService.verifyCode(secret, "12345", now));
        assertFalse(totpService.verifyCode(secret, "abcdef", now));
        assertFalse(totpService.verifyCode(secret, null, now));
    }

    @Test
    void tokenRevocationServiceStoresHashAndEvictsExpiredEntries() {
        TokenRevocationService service = new TokenRevocationService();
        String activeToken = "eyJhbGciOiJIUzI1NiJ9.active.sig";
        String expiredToken = "eyJhbGciOiJIUzI1NiJ9.expired.sig";

        assertFalse(service.isRevoked(activeToken));

        service.revoke(activeToken, Instant.now().plusSeconds(300));
        service.revoke(expiredToken, Instant.now().minusSeconds(10));

        assertTrue(service.isRevoked(activeToken));
        assertFalse(service.isRevoked(expiredToken));

        service.evictExpired();
        assertEquals(1, service.size());
    }

    @Test
    void rateLimitFilterEnforces429OnAuthAndTransferRoutesPerClientIp() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(true);
        FilterChain passThrough = (req, res) -> ((HttpServletResponse) res).setStatus(200);

        for (int i = 0; i < 20; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/login");
            req.setServletPath("/api/v1/auth/login");
            req.setRemoteAddr("10.0.0.1");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, passThrough);
            assertEquals(200, res.getStatus());
        }

        MockHttpServletRequest blockedAuthReq = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        blockedAuthReq.setServletPath("/api/v1/auth/login");
        blockedAuthReq.setRemoteAddr("10.0.0.1");
        MockHttpServletResponse blockedAuthRes = new MockHttpServletResponse();
        filter.doFilter(blockedAuthReq, blockedAuthRes, passThrough);
        assertEquals(429, blockedAuthRes.getStatus());
        assertEquals("60", blockedAuthRes.getHeader("Retry-After"));
        assertEquals("{\"message\":\"Too many requests\"}", blockedAuthRes.getContentAsString());

        // Different IP has its own bucket
        MockHttpServletRequest otherIpReq = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        otherIpReq.setServletPath("/api/v1/auth/login");
        otherIpReq.setRemoteAddr("10.0.0.2");
        MockHttpServletResponse otherIpRes = new MockHttpServletResponse();
        filter.doFilter(otherIpReq, otherIpRes, passThrough);
        assertEquals(200, otherIpRes.getStatus());

        // Transfer route allows 30/min
        for (int i = 0; i < 30; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/transactions/transfer");
            req.setServletPath("/api/v1/transactions/transfer");
            req.setRemoteAddr("10.0.0.5");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, passThrough);
            assertEquals(200, res.getStatus());
        }
        MockHttpServletRequest blockedTransferReq = new MockHttpServletRequest("POST", "/api/v1/transactions/transfer");
        blockedTransferReq.setServletPath("/api/v1/transactions/transfer");
        blockedTransferReq.setRemoteAddr("10.0.0.5");
        MockHttpServletResponse blockedTransferRes = new MockHttpServletResponse();
        filter.doFilter(blockedTransferReq, blockedTransferRes, passThrough);
        assertEquals(429, blockedTransferRes.getStatus());
    }

    @Test
    void requestCorrelationFilterGeneratesAndPropagatesRequestIdAndClearsMdc() throws Exception {
        RequestCorrelationFilter filter = new RequestCorrelationFilter();
        AtomicReference<String> observedMdc = new AtomicReference<>();

        MockHttpServletRequest reqWithoutHeader = new MockHttpServletRequest("GET", "/api/v1/wallets");
        MockHttpServletResponse resWithoutHeader = new MockHttpServletResponse();
        filter.doFilter(reqWithoutHeader, resWithoutHeader, (req, res) -> observedMdc.set(MDC.get("requestId")));

        String generatedId = resWithoutHeader.getHeader("X-Request-Id");
        assertNotNull(generatedId);
        assertFalse(generatedId.isBlank());
        assertEquals(generatedId, observedMdc.get());
        assertNull(MDC.get("requestId"));

        MockHttpServletRequest reqWithHeader = new MockHttpServletRequest("GET", "/api/v1/wallets");
        reqWithHeader.addHeader("X-Request-Id", "req-abc-123");
        MockHttpServletResponse resWithHeader = new MockHttpServletResponse();
        filter.doFilter(reqWithHeader, resWithHeader, (req, res) -> observedMdc.set(MDC.get("requestId")));

        assertEquals("req-abc-123", resWithHeader.getHeader("X-Request-Id"));
        assertEquals("req-abc-123", observedMdc.get());
        assertNull(MDC.get("requestId"));
    }

    @Test
    void reconciliationServiceReportsBalancedAndDiscrepancyWallets() {
        WalletRepository walletRepository = mock(WalletRepository.class);
        TransactionRepository transactionRepository = mock(TransactionRepository.class);
        ReconciliationService service = new ReconciliationService(walletRepository, transactionRepository);

        Wallet balancedWallet = Wallet.builder().id(1L).balance(new BigDecimal("125.500")).build();
        when(walletRepository.findById(1L)).thenReturn(Optional.of(balancedWallet));
        when(transactionRepository.sumAllSignedByWalletId(1L)).thenReturn(new BigDecimal("125.500"));

        ReconciliationService.ReconciliationReport balanced = service.reconcileWallet(1L);
        assertTrue(balanced.balanced());
        assertEquals(0, BigDecimal.ZERO.compareTo(balanced.discrepancy()));

        Wallet skewedWallet = Wallet.builder().id(2L).balance(new BigDecimal("200.000")).build();
        when(walletRepository.findById(2L)).thenReturn(Optional.of(skewedWallet));
        when(transactionRepository.sumAllSignedByWalletId(2L)).thenReturn(new BigDecimal("180.000"));

        ReconciliationService.ReconciliationReport skewed = service.reconcileWallet(2L);
        assertFalse(skewed.balanced());
        assertEquals(0, new BigDecimal("20.000").compareTo(skewed.discrepancy()));
    }
}
