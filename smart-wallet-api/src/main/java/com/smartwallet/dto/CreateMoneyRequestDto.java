package com.smartwallet.dto;

import java.math.BigDecimal;

public record CreateMoneyRequestDto(
        String direction,
        String counterpartyName,
        String counterpartyAccount,
        BigDecimal amount,
        String note
) {}
