package com.smartwallet.dto;

import java.math.BigDecimal;

public record ChartDataPoint(
        String label,
        BigDecimal amount,
        String date
) {
    public ChartDataPoint(String label, BigDecimal amount) {
        this(label, amount, null);
    }
}
