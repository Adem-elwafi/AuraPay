package com.smartwallet.dto;

import com.smartwallet.model.MoneyRequest;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record MoneyRequestResponse(
        Long id,
        String direction,
        String counterpartyName,
        String counterpartyAccount,
        BigDecimal amount,
        String note,
        String status,
        LocalDateTime createdAt,
        LocalDateTime resolvedAt
) {
    public static MoneyRequestResponse fromEntity(MoneyRequest request) {
        return new MoneyRequestResponse(
                request.getId(),
                request.getDirection().name(),
                request.getCounterpartyName(),
                request.getCounterpartyAccount(),
                request.getAmount(),
                request.getNote(),
                request.getStatus().name(),
                request.getCreatedAt(),
                request.getResolvedAt()
        );
    }
}
