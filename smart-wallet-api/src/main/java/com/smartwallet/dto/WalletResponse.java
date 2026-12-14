package com.smartwallet.dto;

import com.smartwallet.model.Wallet;

import java.math.BigDecimal;

public record WalletResponse(
        Long id,
        String accountNumber,
        BigDecimal balance,
        String currency,
        String label,
        String walletType,
        boolean isPrimary
) {
    public WalletResponse(String accountNumber, BigDecimal balance, String currency) {
        this(null, accountNumber, balance, currency, "Compte Principal", "MAIN", true);
    }

    public static WalletResponse fromEntity(Wallet wallet) {
        return new WalletResponse(
                wallet.getId(),
                wallet.getAccountNumber(),
                wallet.getBalance(),
                wallet.getCurrency(),
                wallet.getLabel(),
                wallet.getWalletType(),
                wallet.isPrimary()
        );
    }
}
