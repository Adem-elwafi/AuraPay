package com.smartwallet.service;

import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.BeneficiaryRepository;
import com.smartwallet.repository.BudgetRepository;
import com.smartwallet.repository.CardRepository;
import com.smartwallet.repository.CategorizationRuleRepository;
import com.smartwallet.repository.MoneyRequestRepository;
import com.smartwallet.repository.RecurringBillRepository;
import com.smartwallet.repository.SavingsGoalRepository;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AccountDeletionService {

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final CardRepository cardRepository;
    private final BudgetRepository budgetRepository;
    private final BeneficiaryRepository beneficiaryRepository;
    private final MoneyRequestRepository moneyRequestRepository;
    private final SavingsGoalRepository savingsGoalRepository;
    private final RecurringBillRepository recurringBillRepository;
    private final CategorizationRuleRepository categorizationRuleRepository;

    @Autowired(required = false)
    private AuditService auditService;

    @Transactional
    public void deleteAccount(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        Long userId = user.getId();

        // Delete dependent records in FK-safe order before wallets and user
        cardRepository.deleteAllByUserId(userId);
        List<Wallet> wallets = walletRepository.findAllByUserIdOrderByIsPrimaryDescIdAsc(userId);
        for (Wallet wallet : wallets) {
            transactionRepository.deleteAllByWalletId(wallet.getId());
        }
        budgetRepository.deleteAllByUserId(userId);
        beneficiaryRepository.deleteAllByUserId(userId);
        moneyRequestRepository.deleteAllByUserId(userId);
        savingsGoalRepository.deleteAllByUserId(userId);
        recurringBillRepository.deleteAllByUserId(userId);
        categorizationRuleRepository.deleteAllByUserId(userId);
        walletRepository.deleteAllByUserId(userId);
        userRepository.delete(user);

        if (auditService != null) {
            auditService.log(
                    userId,
                    username,
                    "ACCOUNT_DELETED",
                    "USER",
                    String.valueOf(userId),
                    "Self-service account deletion"
            );
        }
    }
}
