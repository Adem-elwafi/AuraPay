package com.smartwallet.dto;

import java.math.BigDecimal;

public record SavingsGoalAmountRequest(
        BigDecimal amount
) {}
