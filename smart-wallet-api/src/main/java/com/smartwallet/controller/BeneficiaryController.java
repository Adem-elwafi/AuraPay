package com.smartwallet.controller;

import com.smartwallet.dto.BeneficiaryRequest;
import com.smartwallet.dto.BeneficiaryResponse;
import com.smartwallet.dto.RecipientLookupResponse;
import com.smartwallet.service.BeneficiaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/beneficiaries")
@RequiredArgsConstructor
public class BeneficiaryController {

    private final BeneficiaryService beneficiaryService;

    @GetMapping
    public ResponseEntity<List<BeneficiaryResponse>> getBeneficiaries(Authentication authentication) {
        return ResponseEntity.ok(beneficiaryService.getBeneficiaries(authentication.getName()));
    }

    @PostMapping
    public ResponseEntity<BeneficiaryResponse> createBeneficiary(
            Authentication authentication,
            @RequestBody BeneficiaryRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(beneficiaryService.createBeneficiary(authentication.getName(), request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteBeneficiary(
            Authentication authentication,
            @PathVariable Long id
    ) {
        beneficiaryService.deleteBeneficiary(authentication.getName(), id);
        return ResponseEntity.ok(Map.of("message", "Beneficiary deleted", "id", id));
    }

    @GetMapping("/lookup")
    public ResponseEntity<RecipientLookupResponse> lookupRecipient(
            Authentication authentication,
            @RequestParam("q") String query
    ) {
        return ResponseEntity.ok(beneficiaryService.lookupRecipient(authentication.getName(), query));
    }
}
