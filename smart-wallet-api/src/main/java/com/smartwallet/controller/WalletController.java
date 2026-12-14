package com.smartwallet.controller;

import com.smartwallet.dto.CreateWalletRequest;
import com.smartwallet.dto.InterWalletTransferRequest;
import com.smartwallet.dto.TransactionResponse;
import com.smartwallet.dto.WalletResponse;
import com.smartwallet.service.WalletService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class WalletController {

    private final WalletService walletService;

    @GetMapping("/wallet/me")
    public ResponseEntity<WalletResponse> getMyWallet(Authentication authentication) {
        // authentication.getName() retourne l'email (username) défini dans le JwtFilter
        return ResponseEntity.ok(walletService.getWalletByUsername(authentication.getName()));
    }

    @GetMapping("/wallets")
    public ResponseEntity<List<WalletResponse>> getAllMyWallets(Authentication authentication) {
        return ResponseEntity.ok(walletService.getAllWalletsByUsername(authentication.getName()));
    }

    @PostMapping("/wallets")
    public ResponseEntity<WalletResponse> createWallet(
            Authentication authentication,
            @RequestBody(required = false) CreateWalletRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(walletService.createSubWallet(authentication.getName(), request));
    }

    @PostMapping("/wallets/transfer")
    public ResponseEntity<TransactionResponse> transferBetweenWallets(
            Authentication authentication,
            @RequestBody InterWalletTransferRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(walletService.transferBetweenWallets(authentication.getName(), request));
    }
}
