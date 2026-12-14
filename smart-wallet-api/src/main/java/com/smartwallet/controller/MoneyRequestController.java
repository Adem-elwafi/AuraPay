package com.smartwallet.controller;

import com.smartwallet.dto.CreateMoneyRequestDto;
import com.smartwallet.dto.MoneyRequestResponse;
import com.smartwallet.service.MoneyRequestService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/money-requests")
@RequiredArgsConstructor
public class MoneyRequestController {

    private final MoneyRequestService moneyRequestService;

    @GetMapping
    public ResponseEntity<List<MoneyRequestResponse>> getMoneyRequests(Authentication authentication) {
        return ResponseEntity.ok(moneyRequestService.getMoneyRequests(authentication.getName()));
    }

    @PostMapping
    public ResponseEntity<MoneyRequestResponse> createMoneyRequest(
            Authentication authentication,
            @RequestBody CreateMoneyRequestDto request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(moneyRequestService.createMoneyRequest(authentication.getName(), request));
    }

    @PostMapping("/{id}/pay")
    public ResponseEntity<MoneyRequestResponse> payMoneyRequest(
            Authentication authentication,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(moneyRequestService.payMoneyRequest(authentication.getName(), id));
    }

    @PostMapping("/{id}/decline")
    public ResponseEntity<MoneyRequestResponse> declineMoneyRequest(
            Authentication authentication,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(moneyRequestService.declineMoneyRequest(authentication.getName(), id));
    }
}
