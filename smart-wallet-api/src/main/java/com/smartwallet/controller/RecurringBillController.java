package com.smartwallet.controller;

import com.smartwallet.dto.RecurringBillRequest;
import com.smartwallet.dto.RecurringBillResponse;
import com.smartwallet.service.RecurringBillService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/recurring")
@RequiredArgsConstructor
public class RecurringBillController {

    private final RecurringBillService recurringBillService;

    @GetMapping
    public ResponseEntity<List<RecurringBillResponse>> getBills(Authentication authentication) {
        return ResponseEntity.ok(recurringBillService.getBills(authentication.getName()));
    }

    @PostMapping
    public ResponseEntity<RecurringBillResponse> createBill(
            Authentication authentication,
            @RequestBody RecurringBillRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(recurringBillService.createBill(authentication.getName(), request));
    }

    @PostMapping("/{id}/pay")
    public ResponseEntity<RecurringBillResponse> payBill(
            Authentication authentication,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(recurringBillService.payBill(authentication.getName(), id));
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<RecurringBillResponse> toggleBill(
            Authentication authentication,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(recurringBillService.toggleBill(authentication.getName(), id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteBill(
            Authentication authentication,
            @PathVariable Long id
    ) {
        recurringBillService.deleteBill(authentication.getName(), id);
        return ResponseEntity.ok(Map.of("message", "Recurring bill deleted", "id", id));
    }
}
