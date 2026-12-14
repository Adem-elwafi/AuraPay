package com.smartwallet.dto;

import java.math.BigDecimal;

public record UpdateCardRequest(
        String label,
        String status,
        BigDecimal dailyLimit,
        BigDecimal monthlyLimit,
        Boolean onlineEnabled,
        Boolean contactlessEnabled
) {}
