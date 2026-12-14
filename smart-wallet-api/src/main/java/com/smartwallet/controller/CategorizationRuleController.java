package com.smartwallet.controller;

import com.smartwallet.dto.CategorizationRuleRequest;
import com.smartwallet.dto.CategorizationRuleResponse;
import com.smartwallet.service.CategorizationRuleService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/rules")
@RequiredArgsConstructor
public class CategorizationRuleController {

    private final CategorizationRuleService categorizationRuleService;

    @GetMapping
    public ResponseEntity<List<CategorizationRuleResponse>> getRules(Authentication authentication) {
        return ResponseEntity.ok(categorizationRuleService.getRules(authentication.getName()));
    }

    @PostMapping
    public ResponseEntity<CategorizationRuleResponse> createRule(
            Authentication authentication,
            @RequestBody CategorizationRuleRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(categorizationRuleService.createRule(authentication.getName(), request));
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<CategorizationRuleResponse> toggleRule(
            Authentication authentication,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(categorizationRuleService.toggleRule(authentication.getName(), id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteRule(
            Authentication authentication,
            @PathVariable Long id
    ) {
        categorizationRuleService.deleteRule(authentication.getName(), id);
        return ResponseEntity.ok(Map.of("message", "Rule deleted", "id", id));
    }
}
