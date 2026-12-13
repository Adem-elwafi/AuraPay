package com.smartwallet.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record DepositRequest(
        BigDecimal amount,
        String description,
        LocalDateTime timestamp
) {
    public DepositRequest(BigDecimal amount, String description) {
        this(amount, description, null);
    }
}
