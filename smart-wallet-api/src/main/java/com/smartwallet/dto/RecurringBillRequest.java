package com.smartwallet.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RecurringBillRequest(
        String name,
        String provider,
        String category,
        BigDecimal amount,
        String type,
        String cadence,
        LocalDate nextDueDate,
        Boolean autoPay,
        Boolean active
) {}
