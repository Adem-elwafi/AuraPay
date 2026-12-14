package com.smartwallet.dto;

import com.smartwallet.model.CategorizationRule;

import java.time.LocalDateTime;

public record CategorizationRuleResponse(
        Long id,
        String pattern,
        String category,
        int priority,
        boolean enabled,
        LocalDateTime createdAt
) {
    public static CategorizationRuleResponse fromEntity(CategorizationRule rule) {
        return new CategorizationRuleResponse(
                rule.getId(),
                rule.getPattern(),
                rule.getCategory(),
                rule.getPriority(),
                rule.isEnabled(),
                rule.getCreatedAt()
        );
    }
}
