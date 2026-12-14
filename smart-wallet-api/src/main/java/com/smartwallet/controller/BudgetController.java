package com.smartwallet.controller;

import com.smartwallet.dto.BudgetRequest;
import com.smartwallet.dto.BudgetResponse;
import com.smartwallet.service.BudgetService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/budgets")
@RequiredArgsConstructor
public class BudgetController {

    private final BudgetService budgetService;

    @GetMapping
    public ResponseEntity<List<BudgetResponse>> getBudgets(
            Authentication authentication,
            @RequestParam(required = false) String monthYear
    ) {
        return ResponseEntity.ok(budgetService.getBudgets(authentication.getName(), monthYear));
    }

    @PutMapping
    public ResponseEntity<BudgetResponse> upsertBudget(
            Authentication authentication,
            @RequestBody BudgetRequest request
    ) {
        return ResponseEntity.ok(budgetService.upsertBudget(authentication.getName(), request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteBudget(
            Authentication authentication,
            @PathVariable Long id
    ) {
        budgetService.deleteBudget(authentication.getName(), id);
        return ResponseEntity.ok(Map.of("message", "Budget deleted", "id", id));
    }
}
