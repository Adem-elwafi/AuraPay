package com.smartwallet.service;

import com.smartwallet.dto.BudgetRequest;
import com.smartwallet.dto.BudgetResponse;
import com.smartwallet.model.Budget;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.repository.BudgetRepository;
import com.smartwallet.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;

@Service
@RequiredArgsConstructor
public class BudgetService {

    private final BudgetRepository budgetRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<BudgetResponse> getBudgets(String username, String monthYear) {
        User user = findUser(username);
        if (monthYear != null && !monthYear.isBlank()) {
            String normalizedMonth = normalizeMonthYear(monthYear);
            return budgetRepository.findAllByUserIdAndMonthYearOrderByCategoryAsc(user.getId(), normalizedMonth)
                    .stream()
                    .map(BudgetResponse::fromEntity)
                    .toList();
        }
        return budgetRepository.findAllByUserIdOrderByMonthYearDescCategoryAsc(user.getId())
                .stream()
                .map(BudgetResponse::fromEntity)
                .toList();
    }

    @Transactional
    public BudgetResponse upsertBudget(String username, BudgetRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Budget request is required");
        }
        User user = findUser(username);
        String category = TransactionCategory.normalize(request.category());
        BigDecimal limit = validateMonthlyLimit(request.monthlyLimit());
        String monthYear = (request.monthYear() == null || request.monthYear().isBlank())
                ? YearMonth.now().toString()
                : normalizeMonthYear(request.monthYear());

        Budget budget = budgetRepository
                .findByUserIdAndCategoryAndMonthYear(user.getId(), category, monthYear)
                .orElseGet(() -> Budget.builder()
                        .user(user)
                        .category(category)
                        .monthYear(monthYear)
                        .rollover(false)
                        .build());

        budget.setMonthlyLimit(limit);
        if (request.rollover() != null) {
            budget.setRollover(request.rollover());
        }

        return BudgetResponse.fromEntity(budgetRepository.save(budget));
    }

    @Transactional
    public void deleteBudget(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Budget id is required");
        }
        User user = findUser(username);
        Budget budget = budgetRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Budget not found"));
        budgetRepository.delete(budget);
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    private static BigDecimal validateMonthlyLimit(BigDecimal limit) {
        if (limit == null || limit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Monthly limit must be greater than zero");
        }
        if (limit.stripTrailingZeros().scale() > 3) {
            throw new IllegalArgumentException("Monthly limit cannot have more than 3 decimal places");
        }
        return limit.setScale(3, RoundingMode.HALF_UP);
    }

    private static String normalizeMonthYear(String raw) {
        try {
            return YearMonth.parse(raw.strip()).toString();
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Invalid monthYear format, expected YYYY-MM");
        }
    }
}
