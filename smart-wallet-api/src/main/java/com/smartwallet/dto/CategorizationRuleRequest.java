package com.smartwallet.dto;

public record CategorizationRuleRequest(
        String pattern,
        String category,
        Integer priority,
        Boolean enabled
) {}
