package com.smartwallet.controller;

import com.smartwallet.dto.SavingsGoalAmountRequest;
import com.smartwallet.dto.SavingsGoalRequest;
import com.smartwallet.dto.SavingsGoalResponse;
import com.smartwallet.service.SavingsGoalService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/goals")
@RequiredArgsConstructor
public class SavingsGoalController {

    private final SavingsGoalService savingsGoalService;

    @GetMapping
    public ResponseEntity<List<SavingsGoalResponse>> getGoals(Authentication authentication) {
        return ResponseEntity.ok(savingsGoalService.getGoals(authentication.getName()));
    }

    @PostMapping
    public ResponseEntity<SavingsGoalResponse> createGoal(
            Authentication authentication,
            @RequestBody SavingsGoalRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(savingsGoalService.createGoal(authentication.getName(), request));
    }

    @PostMapping("/{id}/fund")
    public ResponseEntity<SavingsGoalResponse> fundGoal(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody SavingsGoalAmountRequest request
    ) {
        return ResponseEntity.ok(savingsGoalService.fundGoal(authentication.getName(), id, request));
    }

    @PostMapping("/{id}/withdraw")
    public ResponseEntity<SavingsGoalResponse> withdrawGoal(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody SavingsGoalAmountRequest request
    ) {
        return ResponseEntity.ok(savingsGoalService.withdrawGoal(authentication.getName(), id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteGoal(
            Authentication authentication,
            @PathVariable Long id
    ) {
        savingsGoalService.deleteGoal(authentication.getName(), id);
        return ResponseEntity.ok(Map.of("message", "Savings goal deleted", "id", id));
    }
}
