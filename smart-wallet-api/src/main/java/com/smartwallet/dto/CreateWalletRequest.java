package com.smartwallet.dto;

public record CreateWalletRequest(
        String label,
        String currency,
        String walletType
) {}
