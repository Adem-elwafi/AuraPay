package com.smartwallet.dto;

public record BeneficiaryRequest(
        String name,
        String accountNumber,
        String handle,
        String email,
        String phone,
        Boolean favorite
) {}
