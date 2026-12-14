package com.smartwallet.service;

import com.smartwallet.dto.SavingsGoalAmountRequest;
import com.smartwallet.dto.SavingsGoalRequest;
import com.smartwallet.dto.SavingsGoalResponse;
import com.smartwallet.dto.WalletResponse;
import com.smartwallet.exception.InsufficientBalanceException;
import com.smartwallet.model.SavingsGoal;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.SavingsGoalRepository;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SavingsGoalService {

    private final SavingsGoalRepository savingsGoalRepository;
    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public List<SavingsGoalResponse> getGoals(String username) {
        User user = findUser(username);
        return savingsGoalRepository.findAllByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(SavingsGoalResponse::fromEntity)
                .toList();
    }

    @Transactional
    public SavingsGoalResponse createGoal(String username, SavingsGoalRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Savings goal request is required");
        }
        if (request.name() == null || request.name().isBlank()) {
            throw new IllegalArgumentException("Savings goal name is required");
        }
        BigDecimal targetAmount = validateAmount(request.targetAmount(), "Target");

        User user = findUser(username);
        String icon = (request.icon() == null || request.icon().isBlank())
                ? "piggy-bank"
                : request.icon().strip();

        SavingsGoal goal = SavingsGoal.builder()
                .user(user)
                .name(request.name().strip())
                .icon(icon)
                .targetAmount(targetAmount)
                .currentAmount(BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP))
                .targetDate(request.targetDate())
                .roundUpEnabled(Boolean.TRUE.equals(request.roundUpEnabled()))
                .build();

        return SavingsGoalResponse.fromEntity(savingsGoalRepository.save(goal));
    }

    @Transactional
    public SavingsGoalResponse fundGoal(String username, Long goalId, SavingsGoalAmountRequest request) {
        if (goalId == null) {
            throw new IllegalArgumentException("Savings goal id is required");
        }
        BigDecimal amount = validateAmount(request != null ? request.amount() : null, "Fund");

        User user = findUser(username);
        Wallet wallet = walletRepository.findByUserIdForUpdate(user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Wallet not found for this user"));
        SavingsGoal goal = savingsGoalRepository.findByIdAndUserId(goalId, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Savings goal not found"));

        if (wallet.getBalance().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Insufficient balance");
        }

        wallet.setBalance(wallet.getBalance().subtract(amount));
        goal.setCurrentAmount(goal.getCurrentAmount().add(amount));

        walletRepository.save(wallet);
        SavingsGoal savedGoal = savingsGoalRepository.save(goal);

        Transaction ledgerTx = Transaction.builder()
                .amount(amount)
                .timestamp(LocalDateTime.now())
                .type(Transaction.TransactionType.DEBIT)
                .category(TransactionCategory.AUTRE.name())
                .description("Épargne: " + goal.getName())
                .senderWallet(wallet)
                .receiverWallet(null)
                .build();
        transactionRepository.save(ledgerTx);

        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(wallet));

        return SavingsGoalResponse.fromEntity(savedGoal);
    }

    @Transactional
    public SavingsGoalResponse withdrawGoal(String username, Long goalId, SavingsGoalAmountRequest request) {
        if (goalId == null) {
            throw new IllegalArgumentException("Savings goal id is required");
        }
        BigDecimal amount = validateAmount(request != null ? request.amount() : null, "Withdraw");

        User user = findUser(username);
        Wallet wallet = walletRepository.findByUserIdForUpdate(user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Wallet not found for this user"));
        SavingsGoal goal = savingsGoalRepository.findByIdAndUserId(goalId, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Savings goal not found"));

        if (goal.getCurrentAmount().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Insufficient goal balance");
        }

        goal.setCurrentAmount(goal.getCurrentAmount().subtract(amount));
        wallet.setBalance(wallet.getBalance().add(amount));

        SavingsGoal savedGoal = savingsGoalRepository.save(goal);
        walletRepository.save(wallet);

        Transaction ledgerTx = Transaction.builder()
                .amount(amount)
                .timestamp(LocalDateTime.now())
                .type(Transaction.TransactionType.CREDIT)
                .category(TransactionCategory.REVENUS.name())
                .description("Retrait épargne: " + goal.getName())
                .senderWallet(wallet)
                .receiverWallet(wallet)
                .build();
        transactionRepository.save(ledgerTx);

        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(wallet));

        return SavingsGoalResponse.fromEntity(savedGoal);
    }

    @Transactional
    public void deleteGoal(String username, Long goalId) {
        if (goalId == null) {
            throw new IllegalArgumentException("Savings goal id is required");
        }
        User user = findUser(username);
        SavingsGoal goal = savingsGoalRepository.findByIdAndUserId(goalId, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Savings goal not found"));
        savingsGoalRepository.delete(goal);
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    private static BigDecimal validateAmount(BigDecimal amount, String field) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(field + " amount must be greater than zero");
        }
        if (amount.stripTrailingZeros().scale() > 3) {
            throw new IllegalArgumentException(field + " amount cannot have more than 3 decimal places");
        }
        return amount.setScale(3, RoundingMode.HALF_UP);
    }
}
