package com.smartwallet.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ExpenseRequest(
        BigDecimal amount,
        String category,
        String description,
        LocalDateTime timestamp
) {
    public ExpenseRequest(BigDecimal amount, String category, String description) {
        this(amount, category, description, null);
    }
}
