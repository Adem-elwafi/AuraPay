package com.smartwallet.dto;

import com.smartwallet.model.RecurringBill;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record RecurringBillResponse(
        Long id,
        String name,
        String provider,
        String category,
        BigDecimal amount,
        String type,
        String cadence,
        LocalDate nextDueDate,
        boolean autoPay,
        boolean active,
        LocalDateTime createdAt
) {
    public static RecurringBillResponse fromEntity(RecurringBill bill) {
        return new RecurringBillResponse(
                bill.getId(),
                bill.getName(),
                bill.getProvider(),
                bill.getCategory(),
                bill.getAmount(),
                bill.getType().name(),
                bill.getCadence().name(),
                bill.getNextDueDate(),
                bill.isAutoPay(),
                bill.isActive(),
                bill.getCreatedAt()
        );
    }
}
