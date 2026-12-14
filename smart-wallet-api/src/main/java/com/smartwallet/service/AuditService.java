package com.smartwallet.service;

import com.smartwallet.config.RequestCorrelationFilter;
import com.smartwallet.model.AuditEvent;
import com.smartwallet.repository.AuditEventRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditEventRepository auditEventRepository;

    public AuditEvent log(
            Long userId,
            String username,
            String action,
            String entityType,
            String entityId,
            String details
    ) {
        AuditEvent event = AuditEvent.builder()
                .userId(userId)
                .username(username)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .details(details)
                .ipAddress(resolveClientIp())
                .requestId(MDC.get(RequestCorrelationFilter.MDC_KEY))
                .createdAt(LocalDateTime.now())
                .build();
        return auditEventRepository.save(event);
    }

    public List<AuditEvent> getRecentEventsForUser(Long userId, int limit) {
        int clamped = Math.max(1, Math.min(limit, 200));
        return auditEventRepository.findAllByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(0, clamped));
    }

    private static String resolveClientIp() {
        try {
            RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
            if (attrs instanceof ServletRequestAttributes servletAttrs) {
                HttpServletRequest request = servletAttrs.getRequest();
                String forwarded = request.getHeader("X-Forwarded-For");
                if (forwarded != null && !forwarded.isBlank()) {
                    int comma = forwarded.indexOf(',');
                    return (comma >= 0 ? forwarded.substring(0, comma) : forwarded).strip();
                }
                return request.getRemoteAddr();
            }
        } catch (Exception ignored) {
            // Best-effort outside servlet request context
        }
        return null;
    }
}
