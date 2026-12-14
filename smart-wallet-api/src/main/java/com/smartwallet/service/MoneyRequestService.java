package com.smartwallet.service;

import com.smartwallet.dto.CreateMoneyRequestDto;
import com.smartwallet.dto.MoneyRequestResponse;
import com.smartwallet.dto.TransferRequest;
import com.smartwallet.model.MoneyRequest;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.repository.MoneyRequestRepository;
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
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class MoneyRequestService {

    private final MoneyRequestRepository moneyRequestRepository;
    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final WalletService walletService;

    @Transactional(readOnly = true)
    public List<MoneyRequestResponse> getMoneyRequests(String username) {
        User user = findUser(username);
        return moneyRequestRepository.findAllByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(MoneyRequestResponse::fromEntity)
                .toList();
    }

    @Transactional
    public MoneyRequestResponse createMoneyRequest(String username, CreateMoneyRequestDto request) {
        if (request == null) {
            throw new IllegalArgumentException("Money request payload is required");
        }
        if (request.counterpartyName() == null || request.counterpartyName().isBlank()) {
            throw new IllegalArgumentException("Counterparty name is required");
        }
        if (request.counterpartyAccount() == null || request.counterpartyAccount().isBlank()) {
            throw new IllegalArgumentException("Counterparty account is required");
        }
        BigDecimal amount = validateAmount(request.amount());
        MoneyRequest.Direction direction = parseDirection(request.direction());

        User user = findUser(username);
        String normalizedAccount = request.counterpartyAccount().strip().replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
        String note = (request.note() == null || request.note().isBlank()) ? null : request.note().strip();

        MoneyRequest entity = MoneyRequest.builder()
                .user(user)
                .direction(direction)
                .counterpartyName(request.counterpartyName().strip())
                .counterpartyAccount(normalizedAccount)
                .amount(amount)
                .note(note)
                .status(MoneyRequest.Status.PENDING)
                .build();

        return MoneyRequestResponse.fromEntity(moneyRequestRepository.save(entity));
    }

    @Transactional
    public MoneyRequestResponse payMoneyRequest(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Money request id is required");
        }
        User user = findUser(username);
        MoneyRequest moneyRequest = moneyRequestRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Money request not found"));

        if (moneyRequest.getStatus() != MoneyRequest.Status.PENDING) {
            throw new IllegalStateException("Money request is already resolved");
        }

        String description = (moneyRequest.getNote() != null && !moneyRequest.getNote().isBlank())
                ? moneyRequest.getNote()
                : "Paiement demande: " + moneyRequest.getCounterpartyName();

        if (walletRepository.findByAccountNumber(moneyRequest.getCounterpartyAccount()).isPresent()) {
            walletService.transfer(username, new TransferRequest(
                    moneyRequest.getCounterpartyAccount(),
                    moneyRequest.getAmount(),
                    description
            ));
        } else {
            walletService.createExpense(
                    username,
                    moneyRequest.getAmount(),
                    TransactionCategory.AUTRE.name(),
                    description,
                    null
            );
        }

        moneyRequest.setStatus(MoneyRequest.Status.PAID);
        moneyRequest.setResolvedAt(LocalDateTime.now());
        return MoneyRequestResponse.fromEntity(moneyRequestRepository.save(moneyRequest));
    }

    @Transactional
    public MoneyRequestResponse declineMoneyRequest(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Money request id is required");
        }
        User user = findUser(username);
        MoneyRequest moneyRequest = moneyRequestRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Money request not found"));

        if (moneyRequest.getStatus() != MoneyRequest.Status.PENDING) {
            throw new IllegalStateException("Money request is already resolved");
        }

        moneyRequest.setStatus(MoneyRequest.Status.DECLINED);
        moneyRequest.setResolvedAt(LocalDateTime.now());
        return MoneyRequestResponse.fromEntity(moneyRequestRepository.save(moneyRequest));
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    private static MoneyRequest.Direction parseDirection(String raw) {
        if (raw == null || raw.isBlank()) {
            return MoneyRequest.Direction.OUTGOING;
        }
        try {
            return MoneyRequest.Direction.valueOf(raw.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid direction: must be OUTGOING or INCOMING");
        }
    }

    private static BigDecimal validateAmount(BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Amount must be greater than zero");
        }
        if (amount.stripTrailingZeros().scale() > 3) {
            throw new IllegalArgumentException("Amount cannot have more than 3 decimal places");
        }
        return amount.setScale(3, RoundingMode.HALF_UP);
    }
}
