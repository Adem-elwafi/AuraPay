package com.smartwallet.service;

import com.smartwallet.dto.ChartDataPoint;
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
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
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

    private final Wallet mine = Wallet.builder().id(1L).balance(new BigDecimal("500")).build();
    private final Wallet other = Wallet.builder().id(2L).build();

    private final LocalDateTime currentStart = YearMonth.now().atDay(1).atStartOfDay();
    private final LocalDateTime previousStart = currentStart.minusMonths(1);
    private final LocalDateTime nextStart = currentStart.plusMonths(1);

    private static Transaction tx(TransactionType type, Wallet sender, Wallet receiver, String amount, LocalDateTime at) {
        return Transaction.builder()
                .type(type)
                .senderWallet(sender)
                .receiverWallet(receiver)
                .amount(new BigDecimal(amount))
                .timestamp(at)
                .build();
    }

    private void givenAlice() {
        User user = User.builder().id(10L).username("alice").build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(walletRepository.findByUserId(10L)).thenReturn(Optional.of(mine));
    }

    /** Totaux renvoyés par les agrégats SQL, pour les bornes exactes du mois courant et du précédent. */
    private DashboardStatsResponse statsFor(String revenues, String expenses, String previousRevenues, String previousExpenses) {
        givenAlice();
        when(transactionRepository.sumIncomingBetween(1L, currentStart, nextStart)).thenReturn(new BigDecimal(revenues));
        when(transactionRepository.sumOutgoingBetween(1L, currentStart, nextStart)).thenReturn(new BigDecimal(expenses));
        when(transactionRepository.sumIncomingBetween(1L, previousStart, currentStart)).thenReturn(new BigDecimal(previousRevenues));
        when(transactionRepository.sumOutgoingBetween(1L, previousStart, currentStart)).thenReturn(new BigDecimal(previousExpenses));
        DashboardStatsResponse stats = analyticsService.getDashboardStats("alice");
        verify(transactionRepository, never()).findAllByWalletId(1L);
        return stats;
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> "expected " + expected + " but was " + actual);
    }

    @Test
    void monthlyRevenuesExpensesAndSavings() {
        DashboardStatsResponse stats = statsFor("1000", "250", "0", "0");

        assertAmount("1000", stats.totalRevenues());
        assertAmount("250", stats.totalExpenses());
        assertAmount("750", stats.totalSavings());
    }

    @Test
    void incomingTransferIsRevenueNotSpending() {
        DashboardStatsResponse stats = statsFor("80", "0", "0", "0");

        assertAmount("80", stats.totalRevenues());
        assertAmount("0", stats.totalExpenses());
        assertAmount("80", stats.totalSavings());
    }

    @Test
    void trendsCompareWithPreviousMonth() {
        DashboardStatsResponse stats = statsFor("300", "50", "200", "100");

        assertEquals(50.0, stats.revenuesTrend(), 0.001);
        assertEquals(-50.0, stats.expensesTrend(), 0.001);
        assertEquals(150.0, stats.savingsTrend(), 0.001);
    }

    @Test
    void trendWithoutPreviousActivityIsFullOrZero() {
        DashboardStatsResponse stats = statsFor("10", "0", "0", "0");

        assertEquals(100.0, stats.revenuesTrend(), 0.001);
        assertEquals(0.0, stats.expensesTrend(), 0.001);
    }

    @Test
    void getChartData() {
        givenAlice();
        LocalDate today = LocalDate.now();
        LocalDate first = today.minusDays(29);
        LocalDateTime noon = today.atTime(12, 0);
        when(transactionRepository.findByWalletIdAndTimestampBetween(1L, first.atStartOfDay(), today.plusDays(1).atStartOfDay()))
                .thenReturn(List.of(
                        tx(TransactionType.CREDIT, mine, mine, "100", first.atTime(12, 0)),
                        tx(TransactionType.DEBIT, other, mine, "80", noon),
                        tx(TransactionType.DEBIT, mine, other, "30", noon),
                        tx(TransactionType.DEBIT, mine, null, "20", noon)));

        List<ChartDataPoint> points = analyticsService.getChartData("alice");

        // Solde d'ouverture : 500 - (100 + 80 - 30 - 20) = 370
        assertEquals(30, points.size());
        assertEquals(first.toString(), points.get(0).date());
        assertAmount("470", points.get(0).amount());
        assertAmount("470", points.get(28).amount());
        assertEquals(today.toString(), points.get(29).date());
        assertAmount("500", points.get(29).amount());
        verify(transactionRepository, never()).findAllByWalletId(1L);
    }
}
