package com.smartwallet.controller;

import com.smartwallet.dto.CardResponse;
import com.smartwallet.dto.CreateCardRequest;
import com.smartwallet.dto.UpdateCardRequest;
import com.smartwallet.service.CardService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/cards")
@RequiredArgsConstructor
public class CardController {

    private final CardService cardService;

    @GetMapping
    public ResponseEntity<List<CardResponse>> getCards(Authentication authentication) {
        return ResponseEntity.ok(cardService.getCards(authentication.getName()));
    }

    @PostMapping
    public ResponseEntity<CardResponse> createCard(
            Authentication authentication,
            @RequestBody(required = false) CreateCardRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(cardService.createCard(authentication.getName(), request));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<CardResponse> updateCard(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody UpdateCardRequest request
    ) {
        return ResponseEntity.ok(cardService.updateCard(authentication.getName(), id, request));
    }
}
