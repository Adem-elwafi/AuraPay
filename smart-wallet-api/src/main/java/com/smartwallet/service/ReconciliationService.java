package com.smartwallet.service;

import com.smartwallet.model.Wallet;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class ReconciliationService {

    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;

    public record ReconciliationReport(
            Long walletId,
            BigDecimal recordedBalance,
            BigDecimal ledgerSum,
            BigDecimal discrepancy,
            boolean balanced
    ) {}

    @Transactional(readOnly = true)
    public ReconciliationReport reconcileWallet(Long walletId) {
        Wallet wallet = walletRepository.findById(walletId)
                .orElseThrow(() -> new IllegalArgumentException("Wallet not found"));

        BigDecimal recordedBalance = wallet.getBalance() != null ? wallet.getBalance() : BigDecimal.ZERO;
        BigDecimal ledgerSum = transactionRepository.sumAllSignedByWalletId(walletId);
        if (ledgerSum == null) {
            ledgerSum = BigDecimal.ZERO;
        }
        BigDecimal discrepancy = recordedBalance.subtract(ledgerSum);
        boolean balanced = discrepancy.compareTo(BigDecimal.ZERO) == 0;

        return new ReconciliationReport(walletId, recordedBalance, ledgerSum, discrepancy, balanced);
    }
}
