package com.smartwallet.service;

import com.smartwallet.dto.DashboardStatsResponse;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.Transaction.TransactionType;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalyticsServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private WalletRepository walletRepository;
    @Mock
    private TransactionRepository transactionRepository;

    @InjectMocks
    private AnalyticsService analyticsService;

    private final Wallet mine = Wallet.builder().id(1L).build();
    private final Wallet other = Wallet.builder().id(2L).build();

    private final LocalDateTime thisMonth = YearMonth.now().atDay(1).atTime(12, 0);
    private final LocalDateTime lastMonth = thisMonth.minusMonths(1);

    private static Transaction tx(TransactionType type, Wallet sender, Wallet receiver, String amount, LocalDateTime at) {
        return Transaction.builder()
                .type(type)
                .senderWallet(sender)
                .receiverWallet(receiver)
                .amount(new BigDecimal(amount))
                .timestamp(at)
                .build();
    }

    private DashboardStatsResponse statsFor(Transaction... transactions) {
        User user = User.builder().id(10L).username("alice").build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(walletRepository.findByUserId(10L)).thenReturn(Optional.of(mine));
        when(transactionRepository.findAllByWalletId(1L)).thenReturn(List.of(transactions));
        return analyticsService.getDashboardStats("alice");
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> "expected " + expected + " but was " + actual);
    }

    @Test
    void monthlyRevenuesExpensesAndSavings() {
        DashboardStatsResponse stats = statsFor(
                tx(TransactionType.CREDIT, mine, mine, "1000", thisMonth),
                tx(TransactionType.DEBIT, mine, null, "200", thisMonth),
                tx(TransactionType.DEBIT, mine, other, "50", thisMonth));

        assertAmount("1000", stats.totalRevenues());
        assertAmount("250", stats.totalExpenses());
        assertAmount("750", stats.totalSavings());
    }

    @Test
    void incomingTransferIsRevenueNotSpending() {
        DashboardStatsResponse stats = statsFor(tx(TransactionType.DEBIT, other, mine, "80", thisMonth));

        assertAmount("80", stats.totalRevenues());
        assertAmount("0", stats.totalExpenses());
        assertAmount("80", stats.totalSavings());
    }

    @Test
    void trendsCompareWithPreviousMonth() {
        DashboardStatsResponse stats = statsFor(
                tx(TransactionType.CREDIT, mine, mine, "300", thisMonth),
                tx(TransactionType.DEBIT, mine, null, "50", thisMonth),
                tx(TransactionType.CREDIT, mine, mine, "200", lastMonth),
                tx(TransactionType.DEBIT, mine, null, "100", lastMonth));

        assertEquals(50.0, stats.revenuesTrend(), 0.001);
        assertEquals(-50.0, stats.expensesTrend(), 0.001);
        assertEquals(150.0, stats.savingsTrend(), 0.001);
    }

    @Test
    void trendWithoutPreviousActivityIsFullOrZero() {
        DashboardStatsResponse stats = statsFor(tx(TransactionType.CREDIT, mine, mine, "10", thisMonth));

        assertEquals(100.0, stats.revenuesTrend(), 0.001);
        assertEquals(0.0, stats.expensesTrend(), 0.001);
    }
}
