package com.smartwallet.dto;

import com.smartwallet.model.Card;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record CardResponse(
        Long id,
        Long walletId,
        String label,
        String maskedPan,
        String last4,
        String expiry,
        String status,
        BigDecimal dailyLimit,
        BigDecimal monthlyLimit,
        boolean onlineEnabled,
        boolean contactlessEnabled,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static CardResponse fromEntity(Card card) {
        return new CardResponse(
                card.getId(),
                card.getWallet() != null ? card.getWallet().getId() : null,
                card.getLabel(),
                card.getMaskedPan(),
                card.getLast4(),
                card.getExpiry(),
                card.getStatus().name(),
                card.getDailyLimit(),
                card.getMonthlyLimit(),
                card.isOnlineEnabled(),
                card.isContactlessEnabled(),
                card.getCreatedAt(),
                card.getUpdatedAt()
        );
    }
}
