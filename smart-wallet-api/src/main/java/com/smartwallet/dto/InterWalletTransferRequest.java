package com.smartwallet.dto;

import java.math.BigDecimal;

public record InterWalletTransferRequest(
        Long fromWalletId,
        Long toWalletId,
        BigDecimal amount,
        String description
) {}
