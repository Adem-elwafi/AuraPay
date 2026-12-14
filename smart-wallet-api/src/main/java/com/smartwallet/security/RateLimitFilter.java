package com.smartwallet.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final int AUTH_LIMIT_PER_MIN = 20;
    private static final int TRANSFER_LIMIT_PER_MIN = 30;
    private static final long WINDOW_SECONDS = 60L;

    private final boolean enabled;
    private final ConcurrentHashMap<String, WindowBucket> buckets = new ConcurrentHashMap<>();

    @Autowired
    public RateLimitFilter(@Value("${security.ratelimit.enabled:true}") boolean enabled) {
        this.enabled = enabled;
    }

    public RateLimitFilter() {
        this(true);
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        if (!enabled) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = resolvePath(request);
        RouteRule rule = matchRule(path);
        if (rule == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = extractClientIp(request);
        String bucketKey = clientIp + "|" + rule.group();
        long currentWindow = Instant.now().getEpochSecond() / WINDOW_SECONDS;

        if (buckets.size() > 10_000) {
            buckets.entrySet().removeIf(e -> e.getValue().window < currentWindow);
        }

        WindowBucket bucket = buckets.compute(bucketKey, (k, existing) -> {
            if (existing == null || existing.window != currentWindow) {
                return new WindowBucket(currentWindow);
            }
            return existing;
        });

        int count = bucket.counter.incrementAndGet();
        if (count > rule.maxRequestsPerMinute()) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", "60");
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write("{\"message\":\"Too many requests\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static String resolvePath(HttpServletRequest request) {
        String servletPath = request.getServletPath();
        if (servletPath != null && !servletPath.isEmpty()) {
            return servletPath;
        }
        String uri = request.getRequestURI();
        return uri != null ? uri : "";
    }

    private static RouteRule matchRule(String path) {
        if (path.startsWith("/api/auth/") || path.startsWith("/api/v1/auth/")) {
            return new RouteRule("auth", AUTH_LIMIT_PER_MIN);
        }
        if (path.equals("/api/v1/transactions/transfer") || path.startsWith("/api/v1/transactions/transfer/")) {
            return new RouteRule("transfer", TRANSFER_LIMIT_PER_MIN);
        }
        return null;
    }

    private static String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            String first = (comma >= 0 ? forwarded.substring(0, comma) : forwarded).strip();
            if (!first.isEmpty()) {
                return first;
            }
        }
        String remote = request.getRemoteAddr();
        return remote != null ? remote : "unknown";
    }

    private record RouteRule(String group, int maxRequestsPerMinute) {}

    private static final class WindowBucket {
        final long window;
        final AtomicInteger counter = new AtomicInteger(0);

        WindowBucket(long window) {
            this.window = window;
        }
    }
}
