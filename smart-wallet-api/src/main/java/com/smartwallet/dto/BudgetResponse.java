package com.smartwallet.dto;

import com.smartwallet.model.Budget;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record BudgetResponse(
        Long id,
        String category,
        BigDecimal monthlyLimit,
        String monthYear,
        boolean rollover,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static BudgetResponse fromEntity(Budget budget) {
        return new BudgetResponse(
                budget.getId(),
                budget.getCategory(),
                budget.getMonthlyLimit(),
                budget.getMonthYear(),
                budget.isRollover(),
                budget.getCreatedAt(),
                budget.getUpdatedAt()
        );
    }
}
