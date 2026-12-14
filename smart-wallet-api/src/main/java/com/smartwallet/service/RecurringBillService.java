package com.smartwallet.service;

import com.smartwallet.dto.RecurringBillRequest;
import com.smartwallet.dto.RecurringBillResponse;
import com.smartwallet.model.RecurringBill;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.repository.RecurringBillRepository;
import com.smartwallet.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class RecurringBillService {

    private final RecurringBillRepository recurringBillRepository;
    private final UserRepository userRepository;
    private final WalletService walletService;

    @Transactional(readOnly = true)
    public List<RecurringBillResponse> getBills(String username) {
        User user = findUser(username);
        return recurringBillRepository.findAllByUserIdOrderByNextDueDateAsc(user.getId())
                .stream()
                .map(RecurringBillResponse::fromEntity)
                .toList();
    }

    @Transactional
    public RecurringBillResponse createBill(String username, RecurringBillRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Recurring bill request is required");
        }
        if (request.name() == null || request.name().isBlank()) {
            throw new IllegalArgumentException("Recurring bill name is required");
        }
        if (request.nextDueDate() == null) {
            throw new IllegalArgumentException("Next due date is required");
        }
        BigDecimal amount = validateAmount(request.amount());
        Transaction.TransactionType type = parseType(request.type());
        RecurringBill.Cadence cadence = parseCadence(request.cadence());
        String category = (request.category() == null || request.category().isBlank())
                ? TransactionCategory.FACTURES.name()
                : TransactionCategory.normalize(request.category());

        User user = findUser(username);
        String provider = (request.provider() == null || request.provider().isBlank())
                ? null
                : request.provider().strip();

        RecurringBill bill = RecurringBill.builder()
                .user(user)
                .name(request.name().strip())
                .provider(provider)
                .category(category)
                .amount(amount)
                .type(type)
                .cadence(cadence)
                .nextDueDate(request.nextDueDate())
                .autoPay(Boolean.TRUE.equals(request.autoPay()))
                .active(request.active() == null || request.active())
                .build();

        return RecurringBillResponse.fromEntity(recurringBillRepository.save(bill));
    }

    @Transactional
    public RecurringBillResponse payBill(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Recurring bill id is required");
        }
        User user = findUser(username);
        RecurringBill bill = recurringBillRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Recurring bill not found"));

        String description = (bill.getProvider() != null && !bill.getProvider().isBlank())
                ? bill.getName() + " (" + bill.getProvider() + ")"
                : bill.getName();

        if (bill.getType() == Transaction.TransactionType.CREDIT) {
            walletService.deposit(username, bill.getAmount(), description, null);
        } else {
            walletService.createExpense(username, bill.getAmount(), bill.getCategory(), description, null);
        }

        bill.setNextDueDate(advanceDueDate(bill.getNextDueDate(), bill.getCadence()));
        return RecurringBillResponse.fromEntity(recurringBillRepository.save(bill));
    }

    @Transactional
    public RecurringBillResponse toggleBill(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Recurring bill id is required");
        }
        User user = findUser(username);
        RecurringBill bill = recurringBillRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Recurring bill not found"));

        bill.setActive(!bill.isActive());
        return RecurringBillResponse.fromEntity(recurringBillRepository.save(bill));
    }

    @Transactional
    public void deleteBill(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Recurring bill id is required");
        }
        User user = findUser(username);
        RecurringBill bill = recurringBillRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Recurring bill not found"));
        recurringBillRepository.delete(bill);
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    private static LocalDate advanceDueDate(LocalDate current, RecurringBill.Cadence cadence) {
        return switch (cadence) {
            case WEEKLY -> current.plusWeeks(1);
            case MONTHLY -> current.plusMonths(1);
            case QUARTERLY -> current.plusMonths(3);
            case YEARLY -> current.plusYears(1);
        };
    }

    private static Transaction.TransactionType parseType(String raw) {
        if (raw == null || raw.isBlank()) {
            return Transaction.TransactionType.DEBIT;
        }
        try {
            return Transaction.TransactionType.valueOf(raw.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid type: must be DEBIT or CREDIT");
        }
    }

    private static RecurringBill.Cadence parseCadence(String raw) {
        if (raw == null || raw.isBlank()) {
            return RecurringBill.Cadence.MONTHLY;
        }
        try {
            return RecurringBill.Cadence.valueOf(raw.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid cadence: must be WEEKLY, MONTHLY, QUARTERLY, or YEARLY");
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
