package com.smartwallet.dto;

import com.smartwallet.model.SavingsGoal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record SavingsGoalResponse(
        Long id,
        String name,
        String icon,
        BigDecimal targetAmount,
        BigDecimal currentAmount,
        LocalDate targetDate,
        boolean roundUpEnabled,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static SavingsGoalResponse fromEntity(SavingsGoal goal) {
        return new SavingsGoalResponse(
                goal.getId(),
                goal.getName(),
                goal.getIcon(),
                goal.getTargetAmount(),
                goal.getCurrentAmount(),
                goal.getTargetDate(),
                goal.isRoundUpEnabled(),
                goal.getCreatedAt(),
                goal.getUpdatedAt()
        );
    }
}
