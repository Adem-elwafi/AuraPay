package com.smartwallet.service;

import com.smartwallet.dto.RecurringBillRequest;
import com.smartwallet.dto.RecurringBillResponse;
import com.smartwallet.dto.SavingsGoalAmountRequest;
import com.smartwallet.dto.SavingsGoalRequest;
import com.smartwallet.dto.SavingsGoalResponse;
import com.smartwallet.dto.TransactionResponse;
import com.smartwallet.exception.InsufficientBalanceException;
import com.smartwallet.model.RecurringBill;
import com.smartwallet.model.SavingsGoal;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.RecurringBillRepository;
import com.smartwallet.repository.SavingsGoalRepository;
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
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SavingsGoalAndRecurringServiceTest {

    @Mock
    private SavingsGoalRepository savingsGoalRepository;
    @Mock
    private RecurringBillRepository recurringBillRepository;
    @Mock
    private WalletRepository walletRepository;
    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private WalletService walletService;

    @InjectMocks
    private SavingsGoalService savingsGoalService;

    @InjectMocks
    private RecurringBillService recurringBillService;

    private final User alice = User.builder().id(10L).username("alice").email("alice@smartwallet.com").build();

    @Test
    void createFundAndWithdrawSavingsGoalUpdatesWalletGoalAndLedger() {
        Wallet wallet = Wallet.builder()
                .id(1L).user(alice).accountNumber("SW-1").balance(new BigDecimal("200.000")).build();
        SavingsGoal goal = SavingsGoal.builder()
                .id(5L).user(alice).name("Vacances").icon("plane")
                .targetAmount(new BigDecimal("1000.000"))
                .currentAmount(new BigDecimal("50.000"))
                .build();

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(savingsGoalRepository.save(any(SavingsGoal.class))).thenAnswer(inv -> {
            SavingsGoal g = inv.getArgument(0);
            if (g.getId() == null) {
                g.setId(5L);
            }
            return g;
        });

        SavingsGoalResponse created = savingsGoalService.createGoal("alice",
                new SavingsGoalRequest("Vacances", null, new BigDecimal("1000"), LocalDate.of(2027, 6, 1), true));
        assertEquals("piggy-bank", created.icon());
        assertTrue(created.roundUpEnabled());
        assertEquals(0, BigDecimal.ZERO.compareTo(created.currentAmount()));

        when(walletRepository.findByUserIdForUpdate(10L)).thenReturn(Optional.of(wallet));
        when(savingsGoalRepository.findByIdAndUserId(5L, 10L)).thenReturn(Optional.of(goal));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        SavingsGoalResponse funded = savingsGoalService.fundGoal("alice", 5L,
                new SavingsGoalAmountRequest(new BigDecimal("120.500")));
        assertEquals(0, new BigDecimal("170.500").compareTo(funded.currentAmount()));
        assertEquals(0, new BigDecimal("79.500").compareTo(wallet.getBalance()));
        verify(transactionRepository).save(argThat(tx ->
                tx.getType() == Transaction.TransactionType.DEBIT
                        && tx.getDescription().equals("Épargne: Vacances")));

        assertThrows(InsufficientBalanceException.class, () ->
                savingsGoalService.fundGoal("alice", 5L, new SavingsGoalAmountRequest(new BigDecimal("500.000"))));

        SavingsGoalResponse withdrawn = savingsGoalService.withdrawGoal("alice", 5L,
                new SavingsGoalAmountRequest(new BigDecimal("70.500")));
        assertEquals(0, new BigDecimal("100.000").compareTo(withdrawn.currentAmount()));
        assertEquals(0, new BigDecimal("150.000").compareTo(wallet.getBalance()));
        verify(transactionRepository).save(argThat(tx ->
                tx.getType() == Transaction.TransactionType.CREDIT
                        && tx.getDescription().equals("Retrait épargne: Vacances")));

        assertThrows(InsufficientBalanceException.class, () ->
                savingsGoalService.withdrawGoal("alice", 5L, new SavingsGoalAmountRequest(new BigDecimal("200.000"))));

        savingsGoalService.deleteGoal("alice", 5L);
        verify(savingsGoalRepository).delete(goal);
    }

    @Test
    void recurringBillCreatePayAdvancesDueDateAcrossCadencesAndToggles() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(recurringBillRepository.save(any(RecurringBill.class))).thenAnswer(inv -> {
            RecurringBill b = inv.getArgument(0);
            if (b.getId() == null) {
                b.setId(11L);
            }
            return b;
        });

        RecurringBillResponse created = recurringBillService.createBill("alice",
                new RecurringBillRequest("Fibre", "Topnet", null, new BigDecimal("59.9"),
                        null, "MONTHLY", LocalDate.of(2026, 12, 1), true, null));

        assertEquals(11L, created.id());
        assertEquals("FACTURES", created.category());
        assertEquals("DEBIT", created.type());
        assertEquals("MONTHLY", created.cadence());
        assertTrue(created.active());

        RecurringBill monthlyBill = RecurringBill.builder()
                .id(11L).user(alice).name("Fibre").provider("Topnet").category("FACTURES")
                .amount(new BigDecimal("59.900")).type(Transaction.TransactionType.DEBIT)
                .cadence(RecurringBill.Cadence.MONTHLY).nextDueDate(LocalDate.of(2026, 12, 1))
                .autoPay(true).active(true).build();
        when(recurringBillRepository.findByIdAndUserId(11L, 10L)).thenReturn(Optional.of(monthlyBill));
        when(walletService.createExpense(anyString(), any(), anyString(), anyString(), isNull()))
                .thenReturn(mock(TransactionResponse.class));

        RecurringBillResponse paidMonthly = recurringBillService.payBill("alice", 11L);
        assertEquals(LocalDate.of(2027, 1, 1), paidMonthly.nextDueDate());
        verify(walletService).createExpense("alice", new BigDecimal("59.900"), "FACTURES", "Fibre (Topnet)", null);

        RecurringBill quarterlyCredit = RecurringBill.builder()
                .id(12L).user(alice).name("Dividende").category("REVENUS")
                .amount(new BigDecimal("300.000")).type(Transaction.TransactionType.CREDIT)
                .cadence(RecurringBill.Cadence.QUARTERLY).nextDueDate(LocalDate.of(2026, 12, 15))
                .active(true).build();
        when(recurringBillRepository.findByIdAndUserId(12L, 10L)).thenReturn(Optional.of(quarterlyCredit));
        when(walletService.deposit(anyString(), any(), anyString(), isNull()))
                .thenReturn(mock(TransactionResponse.class));

        RecurringBillResponse paidQuarterly = recurringBillService.payBill("alice", 12L);
        assertEquals(LocalDate.of(2027, 3, 15), paidQuarterly.nextDueDate());
        verify(walletService).deposit("alice", new BigDecimal("300.000"), "Dividende", null);

        RecurringBill weeklyBill = RecurringBill.builder()
                .id(13L).user(alice).name("Panier").category("ALIMENTATION")
                .amount(new BigDecimal("25.000")).type(Transaction.TransactionType.DEBIT)
                .cadence(RecurringBill.Cadence.WEEKLY).nextDueDate(LocalDate.of(2026, 12, 1))
                .active(true).build();
        when(recurringBillRepository.findByIdAndUserId(13L, 10L)).thenReturn(Optional.of(weeklyBill));
        assertEquals(LocalDate.of(2026, 12, 8), recurringBillService.payBill("alice", 13L).nextDueDate());

        RecurringBill yearlyBill = RecurringBill.builder()
                .id(14L).user(alice).name("Assurance").category("FACTURES")
                .amount(new BigDecimal("400.000")).type(Transaction.TransactionType.DEBIT)
                .cadence(RecurringBill.Cadence.YEARLY).nextDueDate(LocalDate.of(2026, 12, 1))
                .active(true).build();
        when(recurringBillRepository.findByIdAndUserId(14L, 10L)).thenReturn(Optional.of(yearlyBill));
        assertEquals(LocalDate.of(2027, 12, 1), recurringBillService.payBill("alice", 14L).nextDueDate());

        RecurringBillResponse toggled = recurringBillService.toggleBill("alice", 11L);
        assertFalse(toggled.active());

        recurringBillService.deleteBill("alice", 11L);
        verify(recurringBillRepository).delete(monthlyBill);

        when(savingsGoalRepository.findAllByUserIdOrderByCreatedAtDesc(10L)).thenReturn(List.of());
        when(recurringBillRepository.findAllByUserIdOrderByNextDueDateAsc(10L)).thenReturn(List.of());
        assertTrue(savingsGoalService.getGoals("alice").isEmpty());
        assertTrue(recurringBillService.getBills("alice").isEmpty());
    }
}
