package com.smartwallet.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SavingsGoalRequest(
        String name,
        String icon,
        BigDecimal targetAmount,
        LocalDate targetDate,
        Boolean roundUpEnabled
) {}
