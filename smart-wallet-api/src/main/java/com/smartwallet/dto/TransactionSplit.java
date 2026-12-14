package com.smartwallet.dto;

import java.math.BigDecimal;

public record TransactionSplit(
        String category,
        BigDecimal amount,
        String note
) {}
