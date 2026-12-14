package com.smartwallet.dto;

import java.math.BigDecimal;

public record CreateCardRequest(
        Long walletId,
        String label,
        BigDecimal dailyLimit,
        BigDecimal monthlyLimit,
        Boolean onlineEnabled,
        Boolean contactlessEnabled
) {}
