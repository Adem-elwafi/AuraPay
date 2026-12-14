package com.smartwallet.dto;

import com.smartwallet.model.Beneficiary;

import java.time.LocalDateTime;

public record BeneficiaryResponse(
        Long id,
        String name,
        String accountNumber,
        String handle,
        String email,
        String phone,
        boolean favorite,
        LocalDateTime createdAt
) {
    public static BeneficiaryResponse fromEntity(Beneficiary beneficiary) {
        return new BeneficiaryResponse(
                beneficiary.getId(),
                beneficiary.getName(),
                beneficiary.getAccountNumber(),
                beneficiary.getHandle(),
                beneficiary.getEmail(),
                beneficiary.getPhone(),
                beneficiary.isFavorite(),
                beneficiary.getCreatedAt()
        );
    }
}
