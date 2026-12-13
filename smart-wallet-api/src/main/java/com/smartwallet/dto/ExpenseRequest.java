package com.smartwallet.dto;

import com.smartwallet.model.TransactionCategory;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ExpenseRequest(
        BigDecimal amount,
        TransactionCategory category,
        String description,
        LocalDateTime timestamp
) {
    public ExpenseRequest(BigDecimal amount, TransactionCategory category, String description) {
        this(amount, category, description, null);
    }
}
