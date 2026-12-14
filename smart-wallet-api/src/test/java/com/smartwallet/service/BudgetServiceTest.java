package com.smartwallet.service;

import com.smartwallet.dto.BudgetRequest;
import com.smartwallet.dto.BudgetResponse;
import com.smartwallet.model.Budget;
import com.smartwallet.model.User;
import com.smartwallet.repository.BudgetRepository;
import com.smartwallet.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BudgetServiceTest {

    @Mock
    private BudgetRepository budgetRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private BudgetService budgetService;

    private final User alice = User.builder().id(10L).username("alice").email("alice@smartwallet.com").build();

    @Test
    void upsertBudgetCreatesNormalizedBudgetAndDefaultsRolloverFalse() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(budgetRepository.findByUserIdAndCategoryAndMonthYear(10L, "CAFE", "2026-12"))
                .thenReturn(Optional.empty());
        when(budgetRepository.save(any(Budget.class))).thenAnswer(inv -> {
            Budget b = inv.getArgument(0);
            b.setId(1L);
            return b;
        });

        BudgetResponse response = budgetService.upsertBudget("alice",
                new BudgetRequest(" cafe ", new BigDecimal("250.5"), "2026-12", null));

        assertEquals(1L, response.id());
        assertEquals("CAFE", response.category());
        assertEquals(0, new BigDecimal("250.500").compareTo(response.monthlyLimit()));
        assertEquals("2026-12", response.monthYear());
        assertFalse(response.rollover());
    }

    @Test
    void upsertBudgetUpdatesExistingRecordAndRollover() {
        Budget existing = Budget.builder()
                .id(5L)
                .user(alice)
                .category("ALIMENTATION")
                .monthlyLimit(new BigDecimal("400.000"))
                .monthYear("2026-12")
                .rollover(false)
                .build();

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(budgetRepository.findByUserIdAndCategoryAndMonthYear(10L, "ALIMENTATION", "2026-12"))
                .thenReturn(Optional.of(existing));
        when(budgetRepository.save(any(Budget.class))).thenAnswer(inv -> inv.getArgument(0));

        BudgetResponse response = budgetService.upsertBudget("alice",
                new BudgetRequest("ALIMENTATION", new BigDecimal("650.000"), "2026-12", true));

        assertEquals(5L, response.id());
        assertEquals(0, new BigDecimal("650.000").compareTo(response.monthlyLimit()));
        assertTrue(response.rollover());
    }

    @Test
    void upsertBudgetRejectsInvalidLimitOrMonthFormat() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));

        assertThrows(IllegalArgumentException.class, () ->
                budgetService.upsertBudget("alice", new BudgetRequest("CAFE", BigDecimal.ZERO, "2026-12", false)));
        assertThrows(IllegalArgumentException.class, () ->
                budgetService.upsertBudget("alice", new BudgetRequest("CAFE", new BigDecimal("10.1234"), "2026-12", false)));
        assertThrows(IllegalArgumentException.class, () ->
                budgetService.upsertBudget("alice", new BudgetRequest("CAFE", new BigDecimal("100"), "12-2026", false)));

        verify(budgetRepository, never()).save(any());
    }

    @Test
    void getBudgetsFiltersByMonthOrReturnsAll() {
        Budget b1 = Budget.builder().id(1L).user(alice).category("CAFE")
                .monthlyLimit(new BigDecimal("100.000")).monthYear("2026-12").rollover(false).build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(budgetRepository.findAllByUserIdAndMonthYearOrderByCategoryAsc(10L, "2026-12")).thenReturn(List.of(b1));
        when(budgetRepository.findAllByUserIdOrderByMonthYearDescCategoryAsc(10L)).thenReturn(List.of(b1));

        List<BudgetResponse> filtered = budgetService.getBudgets("alice", "2026-12");
        List<BudgetResponse> all = budgetService.getBudgets("alice", null);

        assertEquals(1, filtered.size());
        assertEquals(1, all.size());
        assertEquals(YearMonth.of(2026, 12).toString(), filtered.get(0).monthYear());
    }

    @Test
    void deleteBudgetRemovesOwnedBudgetAndRejectsMissing() {
        Budget owned = Budget.builder().id(9L).user(alice).category("CAFE")
                .monthlyLimit(new BigDecimal("100.000")).monthYear("2026-12").build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(budgetRepository.findByIdAndUserId(9L, 10L)).thenReturn(Optional.of(owned));
        when(budgetRepository.findByIdAndUserId(99L, 10L)).thenReturn(Optional.empty());

        budgetService.deleteBudget("alice", 9L);
        verify(budgetRepository).delete(owned);

        assertThrows(IllegalArgumentException.class, () -> budgetService.deleteBudget("alice", 99L));
    }
}
