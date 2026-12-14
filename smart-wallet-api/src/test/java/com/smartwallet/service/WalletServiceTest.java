package com.smartwallet.service;

import com.smartwallet.dto.InterWalletTransferRequest;
import com.smartwallet.dto.TransactionResponse;
import com.smartwallet.dto.TransactionSplit;
import com.smartwallet.dto.TransferRequest;
import com.smartwallet.dto.UpdateTransactionRequest;
import com.smartwallet.exception.InsufficientBalanceException;
import com.smartwallet.model.Card;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.Transaction.TransactionType;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.CardRepository;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WalletServiceTest {

    private static final Long TX_ID = 100L;

    @Mock
    private WalletRepository walletRepository;
    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private CardRepository cardRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private WalletService walletService;

    // alice détient volontairement l'ID de wallet le plus élevé, pour tester l'ordre des verrous
    private final Wallet alice = wallet(2L, "alice", "100.000");
    private final Wallet bob = wallet(1L, "bob", "50.000");

    private static Wallet wallet(Long id, String username, String balance) {
        User user = User.builder().id(id * 10).username(username).build();
        return Wallet.builder().id(id).user(user).accountNumber("SW-" + id).balance(new BigDecimal(balance)).build();
    }

    private void givenUser(Wallet wallet) {
        User user = wallet.getUser();
        when(userRepository.findByUsername(user.getUsername())).thenReturn(Optional.of(user));
    }

    private void givenOwnWalletId(Wallet wallet) {
        givenUser(wallet);
        when(walletRepository.findIdByUserId(wallet.getUser().getId())).thenReturn(Optional.of(wallet.getId()));
    }

    private void givenLockable(Wallet... wallets) {
        for (Wallet wallet : wallets) {
            when(walletRepository.findByIdForUpdate(wallet.getId())).thenReturn(Optional.of(wallet));
        }
    }

    private Transaction givenTransaction(TransactionType type, Wallet sender, Wallet receiver, String amount, LocalDateTime timestamp) {
        Transaction transaction = Transaction.builder()
                .id(TX_ID)
                .type(type)
                .category(TransactionCategory.AUTRE.name())
                .senderWallet(sender)
                .receiverWallet(receiver)
                .amount(new BigDecimal(amount))
                .timestamp(timestamp)
                .build();
        when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(transaction));
        return transaction;
    }

    private void givenStillExists() {
        when(transactionRepository.lockById(TX_ID)).thenReturn(Optional.of(TX_ID));
    }

    private void givenTransferBetween(Wallet sender, Wallet receiver) {
        givenUser(sender);
        when(walletRepository.findIdByUserId(sender.getUser().getId())).thenReturn(Optional.of(sender.getId()));
        when(walletRepository.findIdByAccountNumber(receiver.getAccountNumber())).thenReturn(Optional.of(receiver.getId()));
        givenLockable(sender, receiver);
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> "expected " + expected + " but was " + actual);
    }

    private void assertNothingChanged() {
        assertAmount("100.000", alice.getBalance());
        assertAmount("50.000", bob.getBalance());
        verify(transactionRepository, never()).delete(any(Transaction.class));
        verify(walletRepository, never()).save(any(Wallet.class));
    }

    @Test
    void transferConservesMoneyAndLocksInAscendingIdOrder() {
        givenTransferBetween(alice, bob);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        walletService.transfer("alice", new TransferRequest("SW-1", new BigDecimal("30.500"), "loyer"));

        assertAmount("69.500", alice.getBalance());
        assertAmount("80.500", bob.getBalance());
        InOrder order = inOrder(walletRepository);
        order.verify(walletRepository).findByIdForUpdate(1L);
        order.verify(walletRepository).findByIdForUpdate(2L);
    }

    @Test
    void transferToOwnAccountIsRejected() {
        givenUser(alice);
        when(walletRepository.findIdByUserId(alice.getUser().getId())).thenReturn(Optional.of(2L));
        when(walletRepository.findIdByAccountNumber("SW-2")).thenReturn(Optional.of(2L));

        assertThrows(IllegalArgumentException.class,
                () -> walletService.transfer("alice", new TransferRequest("SW-2", BigDecimal.ONE, null)));

        verify(walletRepository, never()).findByIdForUpdate(anyLong());
        assertNothingChanged();
    }

    @Test
    void transferAboveBalanceIsRejected() {
        givenTransferBetween(alice, bob);

        assertThrows(InsufficientBalanceException.class,
                () -> walletService.transfer("alice", new TransferRequest("SW-1", new BigDecimal("100.001"), null)));

        assertNothingChanged();
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "0.0001"})
    void invalidAmountsAreRejected(String amount) {
        assertThrows(IllegalArgumentException.class,
                () -> walletService.transfer("alice", new TransferRequest("SW-1", new BigDecimal(amount), null)));
        assertThrows(IllegalArgumentException.class,
                () -> walletService.deposit("alice", new BigDecimal(amount)));

        verifyNoInteractions(walletRepository, transactionRepository);
    }

    @Test
    void oneMillimeIsAValidAmount() {
        givenTransferBetween(alice, bob);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        walletService.transfer("alice", new TransferRequest("SW-1", new BigDecimal("0.001"), null));

        assertAmount("99.999", alice.getBalance());
        assertAmount("50.001", bob.getBalance());
    }

    @Test
    void depositKeepsCustomDescriptionAndDefaultsWhenBlank() {
        givenUser(alice);
        when(walletRepository.findByUserIdForUpdate(alice.getUser().getId())).thenReturn(Optional.of(alice));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        assertEquals("Salaire", walletService.deposit("alice", BigDecimal.ONE, "Salaire", null).description());
        assertEquals("Dépôt d'argent (Top-up)", walletService.deposit("alice", BigDecimal.ONE, " ", null).description());
    }

    @Test
    void recipientCannotUndoSendersTransfer() {
        givenOwnWalletId(bob);
        givenTransaction(TransactionType.DEBIT, alice, bob, "10", LocalDateTime.now());

        assertThrows(IllegalArgumentException.class, () -> walletService.undoTransaction("bob", TX_ID));

        assertNothingChanged();
    }

    @Test
    void thirdPartyCannotUndoDeposit() {
        givenOwnWalletId(bob);
        givenTransaction(TransactionType.CREDIT, alice, alice, "10", LocalDateTime.now());

        assertThrows(IllegalArgumentException.class, () -> walletService.undoTransaction("bob", TX_ID));

        assertNothingChanged();
    }

    @Test
    void undoTransferLocksAscendingEvenWhenCallerHasHigherWalletId() {
        givenOwnWalletId(alice);
        givenLockable(alice, bob);
        Transaction transaction = givenTransaction(TransactionType.DEBIT, alice, bob, "10", LocalDateTime.now().minusMinutes(14));
        givenStillExists();
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        walletService.undoTransaction("alice", TX_ID);

        assertAmount("110.000", alice.getBalance());
        assertAmount("40.000", bob.getBalance());
        assertTrue(transaction.isReversed());
        InOrder order = inOrder(walletRepository, transactionRepository);
        order.verify(walletRepository).findByIdForUpdate(1L);
        order.verify(walletRepository).findByIdForUpdate(2L);
        order.verify(transactionRepository).lockById(TX_ID);
        verify(transactionRepository, never()).delete(any(Transaction.class));

        ArgumentCaptor<Transaction> savedCaptor = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository, times(2)).save(savedCaptor.capture());
        Transaction reversal = savedCaptor.getAllValues().get(1);
        assertEquals("REVERSAL", reversal.getCategory());
        assertEquals(TX_ID, reversal.getReversalOfId());
        assertEquals(TransactionType.CREDIT, reversal.getType());
        assertAmount("10", reversal.getAmount());
        assertFalse(reversal.isReversed());
        assertEquals(bob, reversal.getSenderWallet());
        assertEquals(alice, reversal.getReceiverWallet());

        // aucun verrou sur le wallet de l'appelant avant l'ordre croissant
        verify(walletRepository, never()).findByUserIdForUpdate(anyLong());
    }

    @Test
    void undoTransferAfterFifteenMinutesIsRejected() {
        givenOwnWalletId(alice);
        givenTransaction(TransactionType.DEBIT, alice, bob, "10", LocalDateTime.now().minusMinutes(16));

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> walletService.undoTransaction("alice", TX_ID));

        assertEquals("P2P transfer reversal window (15 minutes) has expired", error.getMessage());
        assertNothingChanged();
    }

    @Test
    void undoTransferIsRejectedWhenRecipientSpentTheFunds() {
        givenOwnWalletId(alice);
        givenLockable(alice, bob);
        givenTransaction(TransactionType.DEBIT, alice, bob, "60", LocalDateTime.now());
        givenStillExists();

        InsufficientBalanceException error = assertThrows(InsufficientBalanceException.class,
                () -> walletService.undoTransaction("alice", TX_ID));

        assertEquals("Recipient has insufficient balance to reverse transfer", error.getMessage());
        assertNothingChanged();
    }

    @Test
    void undoExpenseRefundsWallet() {
        givenOwnWalletId(alice);
        givenLockable(alice);
        Transaction tx = givenTransaction(TransactionType.DEBIT, alice, null, "10", LocalDateTime.now().minusDays(3));
        givenStillExists();
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        walletService.undoTransaction("alice", TX_ID);

        assertAmount("110.000", alice.getBalance());
        assertTrue(tx.isReversed());
        verify(transactionRepository, never()).delete(any(Transaction.class));
        ArgumentCaptor<Transaction> savedCaptor = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository, times(2)).save(savedCaptor.capture());
        Transaction reversal = savedCaptor.getAllValues().get(1);
        assertEquals("REVERSAL", reversal.getCategory());
        assertEquals(TX_ID, reversal.getReversalOfId());
        assertEquals(TransactionType.CREDIT, reversal.getType());
    }

    @Test
    void undoDepositDeductsWallet() {
        givenOwnWalletId(alice);
        givenLockable(alice);
        Transaction tx = givenTransaction(TransactionType.CREDIT, alice, alice, "10", LocalDateTime.now().minusDays(3));
        givenStillExists();
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        walletService.undoTransaction("alice", TX_ID);

        assertAmount("90.000", alice.getBalance());
        assertTrue(tx.isReversed());
        verify(transactionRepository, never()).delete(any(Transaction.class));
        ArgumentCaptor<Transaction> savedCaptor = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository, times(2)).save(savedCaptor.capture());
        Transaction reversal = savedCaptor.getAllValues().get(1);
        assertEquals("REVERSAL", reversal.getCategory());
        assertEquals(TX_ID, reversal.getReversalOfId());
        assertEquals(TransactionType.DEBIT, reversal.getType());
    }

    @Test
    void undoAlreadyReversedTransactionIsRejected() {
        givenOwnWalletId(alice);
        Transaction tx = givenTransaction(TransactionType.DEBIT, alice, null, "10", LocalDateTime.now());
        tx.setReversed(true);

        IllegalStateException err = assertThrows(IllegalStateException.class,
                () -> walletService.undoTransaction("alice", TX_ID));

        assertEquals("Transaction already reversed", err.getMessage());
        assertNothingChanged();
    }

    @Test
    void idempotencyKeyDeduplicatesExpenseDepositAndTransferWithoutTouchingBalance() {
        givenUser(alice);
        Transaction existingExpense = Transaction.builder()
                .id(501L)
                .amount(new BigDecimal("25.000"))
                .type(TransactionType.DEBIT)
                .category("CAFE")
                .description("Latte")
                .idempotencyKey("idem-exp-1")
                .senderWallet(alice)
                .build();
        when(transactionRepository.findByIdempotencyKey("idem-exp-1")).thenReturn(Optional.of(existingExpense));

        TransactionResponse expRes = walletService.createExpense(
                "alice", new BigDecimal("25.000"), "CAFE", "Latte", null, "idem-exp-1");
        assertEquals(501L, expRes.id());

        Transaction existingDeposit = Transaction.builder()
                .id(502L)
                .amount(new BigDecimal("40.000"))
                .type(TransactionType.CREDIT)
                .category("REVENUS")
                .description("Bonus")
                .idempotencyKey("idem-dep-1")
                .senderWallet(alice)
                .receiverWallet(alice)
                .build();
        when(transactionRepository.findByIdempotencyKey("idem-dep-1")).thenReturn(Optional.of(existingDeposit));

        TransactionResponse depRes = walletService.deposit(
                "alice", new BigDecimal("40.000"), "Bonus", null, "idem-dep-1");
        assertEquals(502L, depRes.id());

        Transaction existingTransfer = Transaction.builder()
                .id(503L)
                .amount(new BigDecimal("15.000"))
                .type(TransactionType.DEBIT)
                .category("AUTRE")
                .description("P2P")
                .idempotencyKey("idem-tx-1")
                .senderWallet(alice)
                .receiverWallet(bob)
                .build();
        when(transactionRepository.findByIdempotencyKey("idem-tx-1")).thenReturn(Optional.of(existingTransfer));

        TransactionResponse txRes = walletService.transfer(
                "alice", new TransferRequest("SW-1", new BigDecimal("15.000"), "P2P"), "idem-tx-1");
        assertEquals(503L, txRes.id());

        verify(walletRepository, never()).findByUserIdForUpdate(anyLong());
        verify(walletRepository, never()).findByIdForUpdate(anyLong());
        verify(transactionRepository, never()).save(any(Transaction.class));
        assertNothingChanged();
    }

    @Test
    void concurrentlyDeletedTransactionIsNotReversedTwice() {
        givenOwnWalletId(alice);
        givenLockable(alice);
        givenTransaction(TransactionType.DEBIT, alice, null, "10", LocalDateTime.now());
        when(transactionRepository.lockById(TX_ID)).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class, () -> walletService.undoTransaction("alice", TX_ID));

        assertNothingChanged();
    }

    @Test
    void createExpenseRejectsInsufficientBalanceConsistently() {
        givenUser(alice);
        when(walletRepository.findByUserIdForUpdate(alice.getUser().getId())).thenReturn(Optional.of(alice));

        assertThrows(InsufficientBalanceException.class, () ->
                walletService.createExpense("alice", new BigDecimal("150.000"), TransactionCategory.AUTRE, "Expensive"));
        assertNothingChanged();
    }

    @Test
    void expenseStoresNormalizedCustomCategoryAndMaySpendTheWholeBalance() {
        givenUser(alice);
        when(walletRepository.findByUserIdForUpdate(alice.getUser().getId())).thenReturn(Optional.of(alice));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        assertEquals("SPORT_CLUB", walletService
                .createExpense("alice", new BigDecimal("100.000"), " sport_club ", "Abonnement", null).category());
        assertAmount("0", alice.getBalance());
    }

    @Test
    void categoryNormalizationDefaultsAndLimitsLength() {
        assertEquals("AUTRE", TransactionCategory.normalize(null));
        assertEquals("AUTRE", TransactionCategory.normalize("  "));
        assertEquals("A".repeat(50), TransactionCategory.normalize(" " + "a".repeat(50) + " "));
        assertThrows(IllegalArgumentException.class, () -> TransactionCategory.normalize("a".repeat(51)));
    }

    @Test
    void expenseRequestAcceptsExtendedFrontendCategoriesLikeCafe() throws Exception {
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        com.smartwallet.dto.ExpenseRequest req = mapper.readValue(
                "{\"amount\":10.500,\"category\":\"CAFE\",\"description\":\"Espresso\"}",
                com.smartwallet.dto.ExpenseRequest.class
        );
        assertEquals("CAFE", req.category().toString());
    }

    @Test
    void createExpenseRejectsFrozenCardAndDailyLimitExceeded() {
        givenUser(alice);
        when(walletRepository.findByUserIdForUpdate(alice.getUser().getId())).thenReturn(Optional.of(alice));

        Card frozenCard = Card.builder()
                .id(1L)
                .user(alice.getUser())
                .wallet(alice)
                .status(Card.CardStatus.FROZEN)
                .dailyLimit(new BigDecimal("100.000"))
                .monthlyLimit(new BigDecimal("500.000"))
                .build();
        when(cardRepository.findFirstByWalletIdOrderByCreatedAtDesc(2L)).thenReturn(Optional.of(frozenCard));

        IllegalArgumentException frozenError = assertThrows(IllegalArgumentException.class, () ->
                walletService.createExpense("alice", new BigDecimal("10.000"), TransactionCategory.CAFE, "Coffee"));
        assertEquals("Card is frozen", frozenError.getMessage());

        Card activeCard = Card.builder()
                .id(1L)
                .user(alice.getUser())
                .wallet(alice)
                .status(Card.CardStatus.ACTIVE)
                .dailyLimit(new BigDecimal("50.000"))
                .monthlyLimit(new BigDecimal("500.000"))
                .build();
        when(cardRepository.findFirstByWalletIdOrderByCreatedAtDesc(2L)).thenReturn(Optional.of(activeCard));
        when(transactionRepository.sumOutgoingBetween(anyLong(), any(), any())).thenReturn(new BigDecimal("45.000"));

        IllegalArgumentException limitError = assertThrows(IllegalArgumentException.class, () ->
                walletService.createExpense("alice", new BigDecimal("10.000"), TransactionCategory.CAFE, "Coffee"));
        assertEquals("Daily card limit exceeded", limitError.getMessage());
        assertNothingChanged();
    }

    @Test
    void createExpenseSucceedsWhenActiveCardIsWithinLimits() {
        givenUser(alice);
        when(walletRepository.findByUserIdForUpdate(alice.getUser().getId())).thenReturn(Optional.of(alice));
        Card activeCard = Card.builder()
                .id(1L)
                .user(alice.getUser())
                .wallet(alice)
                .status(Card.CardStatus.ACTIVE)
                .dailyLimit(new BigDecimal("100.000"))
                .monthlyLimit(new BigDecimal("500.000"))
                .build();
        when(cardRepository.findFirstByWalletIdOrderByCreatedAtDesc(2L)).thenReturn(Optional.of(activeCard));
        when(transactionRepository.sumOutgoingBetween(anyLong(), any(), any())).thenReturn(new BigDecimal("20.000"));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        TransactionResponse res = walletService.createExpense(
                "alice", new BigDecimal("15.000"), TransactionCategory.CAFE, "Brunch");

        assertAmount("85.000", alice.getBalance());
        assertEquals("CAFE", res.category());
    }

    @Test
    void updateTransactionUpdatesMetadataSplitsAndClearsNotesAndReceipt() {
        givenUser(alice);
        Transaction tx = givenTransaction(TransactionType.DEBIT, alice, null, "50.000", LocalDateTime.now());
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        LocalDateTime newTime = LocalDateTime.of(2026, 12, 14, 10, 30);
        TransactionResponse updated = walletService.updateTransaction("alice", TX_ID, new UpdateTransactionRequest(
                "shopping",
                "Courses",
                newTime,
                "Ticket de caisse",
                List.of("pro", "urgent", "pro"),
                List.of(
                        new TransactionSplit("ALIMENTATION", new BigDecimal("30.000"), "Epicerie"),
                        new TransactionSplit("CAFE", new BigDecimal("20.000"), null)
                ),
                "https://cdn.example.com/r.png"
        ));

        assertEquals("SHOPPING", updated.category());
        assertEquals("Courses", updated.description());
        assertEquals(newTime, updated.timestamp());
        assertEquals("Ticket de caisse", updated.notes());
        assertEquals(List.of("pro", "urgent"), updated.tags());
        assertEquals(2, updated.splits().size());
        assertEquals("https://cdn.example.com/r.png", updated.receiptUrl());

        TransactionResponse cleared = walletService.updateTransaction("alice", TX_ID, new UpdateTransactionRequest(
                null, null, null, "", List.of(), List.of(), "   "
        ));
        assertNull(cleared.notes());
        assertNull(cleared.receiptUrl());
        assertTrue(cleared.tags().isEmpty());
        assertTrue(cleared.splits().isEmpty());
    }

    @Test
    void updateTransactionRejectsExcessiveSplitsAndUnauthorizedUser() {
        givenUser(alice);
        givenUser(bob);
        givenTransaction(TransactionType.DEBIT, alice, null, "50.000", LocalDateTime.now());

        assertThrows(IllegalArgumentException.class, () -> walletService.updateTransaction("alice", TX_ID,
                new UpdateTransactionRequest(null, null, null, null, null,
                        List.of(new TransactionSplit("CAFE", new BigDecimal("50.001"), null)), null)));

        assertThrows(IllegalArgumentException.class, () -> walletService.updateTransaction("bob", TX_ID,
                new UpdateTransactionRequest("CAFE", null, null, null, null, null, null)));
    }

    @Test
    void transferBetweenWalletsConvertsFxAndLocksAscending() {
        User user = alice.getUser();
        Wallet eurWallet = Wallet.builder()
                .id(5L)
                .user(user)
                .accountNumber("SW-EUR")
                .balance(new BigDecimal("100.000"))
                .currency("EUR")
                .label("Voyage EUR")
                .walletType("TRAVEL")
                .isPrimary(false)
                .build();
        Wallet tndWallet = Wallet.builder()
                .id(2L)
                .user(user)
                .accountNumber("SW-TND")
                .balance(new BigDecimal("50.000"))
                .currency("TND")
                .label("Compte Principal")
                .walletType("MAIN")
                .isPrimary(true)
                .build();

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(walletRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(tndWallet));
        when(walletRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(eurWallet));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        TransactionResponse res = walletService.transferBetweenWallets("alice",
                new InterWalletTransferRequest(5L, 2L, new BigDecimal("10.000"), "Conversion EUR->TND"));

        assertAmount("90.000", eurWallet.getBalance());
        assertAmount("83.500", tndWallet.getBalance());
        assertEquals("TRANSFERT", res.category());

        InOrder order = inOrder(walletRepository);
        order.verify(walletRepository).findByIdForUpdate(2L);
        order.verify(walletRepository).findByIdForUpdate(5L);

        assertThrows(IllegalArgumentException.class, () -> walletService.transferBetweenWallets("alice",
                new InterWalletTransferRequest(2L, 2L, BigDecimal.ONE, null)));
    }
}
