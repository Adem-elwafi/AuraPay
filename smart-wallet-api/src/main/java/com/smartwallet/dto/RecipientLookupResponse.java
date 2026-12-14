package com.smartwallet.dto;

public record RecipientLookupResponse(
        String accountNumber,
        String fullName,
        String username
) {}
