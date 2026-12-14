package com.smartwallet.controller;

import com.smartwallet.model.AuditEvent;
import com.smartwallet.model.User;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/v1/audit")
@RequiredArgsConstructor
public class AuditController {

    private final AuditService auditService;
    private final UserRepository userRepository;

    @GetMapping
    public ResponseEntity<List<AuditEventResponse>> getMyAuditEvents(
            Authentication authentication,
            @RequestParam(defaultValue = "50") int limit
    ) {
        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        List<AuditEventResponse> events = auditService.getRecentEventsForUser(user.getId(), limit)
                .stream()
                .map(AuditEventResponse::fromEntity)
                .toList();
        return ResponseEntity.ok(events);
    }

    public record AuditEventResponse(
            Long id,
            String action,
            String entityType,
            String entityId,
            String details,
            String ipAddress,
            String requestId,
            LocalDateTime createdAt
    ) {
        public static AuditEventResponse fromEntity(AuditEvent event) {
            return new AuditEventResponse(
                    event.getId(),
                    event.getAction(),
                    event.getEntityType(),
                    event.getEntityId(),
                    event.getDetails(),
                    event.getIpAddress(),
                    event.getRequestId(),
                    event.getCreatedAt()
            );
        }
    }
}
