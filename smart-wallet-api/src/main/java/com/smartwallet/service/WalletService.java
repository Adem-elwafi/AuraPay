package com.smartwallet.service;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.smartwallet.dto.CreateWalletRequest;
import com.smartwallet.dto.InterWalletTransferRequest;
import com.smartwallet.dto.TransactionResponse;
import com.smartwallet.dto.TransactionSplit;
import com.smartwallet.dto.TransferRequest;
import com.smartwallet.dto.UpdateTransactionRequest;
import com.smartwallet.dto.WalletResponse;
import com.smartwallet.exception.InsufficientBalanceException;
import com.smartwallet.model.Card;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.CardRepository;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class WalletService {

    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final CardRepository cardRepository;
    private static final String PREFIX = "SW-";
    private static final SecureRandom random = new SecureRandom();
    private static final int P2P_REVERSAL_WINDOW_MINUTES = 15;
    private static final int MAX_NOTES_LENGTH = 1000;
    private static final String DEFAULT_DEPOSIT_DESCRIPTION = "Dépôt d'argent (Top-up)";
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final Map<String, BigDecimal> FX_TO_TND = Map.of(
            "TND", BigDecimal.ONE,
            "EUR", new BigDecimal("3.35"),
            "USD", new BigDecimal("3.1")
    );
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Autowired(required = false)
    private AuditService auditService;

    public Wallet createWalletForUser(User user) {
        Wallet wallet = Wallet.builder()
                .accountNumber(generateUniqueAccountNumber())
                .balance(BigDecimal.ZERO)
                .currency("TND")
                .label("Compte Principal")
                .walletType("MAIN")
                .isPrimary(true)
                .user(user)
                .build();

        return walletRepository.save(wallet);
    }

    private String generateUniqueAccountNumber() {
        String accountNumber;
        do {
            StringBuilder sb = new StringBuilder(PREFIX);
            for (int i = 0; i < 10; i++) {
                sb.append(random.nextInt(10));
            }
            accountNumber = sb.toString();
        } while (walletRepository.findByAccountNumber(accountNumber).isPresent());

        return accountNumber;
    }

    public WalletResponse getWalletByUsername(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        Wallet wallet = walletRepository.findByUserId(user.getId())
                .orElseThrow(() -> new RuntimeException("Wallet not found for this user"));

        return WalletResponse.fromEntity(wallet);
    }

    @Transactional(readOnly = true)
    public List<WalletResponse> getAllWalletsByUsername(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        return walletRepository.findAllByUserIdOrderByIsPrimaryDescIdAsc(user.getId())
                .stream()
                .map(WalletResponse::fromEntity)
                .toList();
    }

    @Transactional
    public WalletResponse createSubWallet(String username, CreateWalletRequest request) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        String currency = normalizeCurrency(request != null ? request.currency() : null);
        String walletType = normalizeWalletType(request != null ? request.walletType() : null);
        String label = (request != null && request.label() != null && !request.label().isBlank())
                ? request.label().strip()
                : "Portefeuille " + currency;
        if (label.length() > 100) {
            throw new IllegalArgumentException("Wallet label cannot exceed 100 characters");
        }

        boolean isPrimary = walletRepository.findAllByUserIdOrderByIsPrimaryDescIdAsc(user.getId()).isEmpty();
        if (isPrimary && (request == null || request.label() == null || request.label().isBlank())) {
            label = "Compte Principal";
            walletType = "MAIN";
        }

        Wallet wallet = Wallet.builder()
                .accountNumber(generateUniqueAccountNumber())
                .balance(BigDecimal.ZERO)
                .currency(currency)
                .label(label)
                .walletType(walletType)
                .isPrimary(isPrimary)
                .user(user)
                .build();

        return WalletResponse.fromEntity(walletRepository.save(wallet));
    }

    /**
     * Effectue un virement atomique d'un compte à un autre
     * @param senderUsername L'utilisateur effectuant le virement
     * @param transferRequest Les détails du virement
     * @return La transaction créée
     * @throws IllegalArgumentException si le montant est invalide, le compte destinataire n'existe pas, ou le virement est vers soi-même
     * @throws InsufficientBalanceException si le solde est insuffisant
     */
    @Transactional
    public TransactionResponse transfer(String senderUsername, TransferRequest transferRequest) {
        return transfer(senderUsername, transferRequest, null);
    }

    @Transactional
    public TransactionResponse transfer(String senderUsername, TransferRequest transferRequest, String idempotencyKey) {
        BigDecimal amount = transferRequest.amount();
        validateAmount(amount, "Transfer");

        String recipientAccountNumber = transferRequest.recipientAccountNumber();
        if (recipientAccountNumber == null || recipientAccountNumber.isBlank()) {
            throw new IllegalArgumentException("Recipient account number is required");
        }
        String normalizedKey = normalizeIdempotencyKey(idempotencyKey);

        User sender = userRepository.findByUsername(senderUsername)
                .orElseThrow(() -> new UsernameNotFoundException("Sender user not found"));

        if (normalizedKey != null) {
            var existing = transactionRepository.findByIdempotencyKey(normalizedKey);
            if (existing.isPresent()) {
                verifyIdempotencyOwnership(sender, existing.get());
                return TransactionResponse.fromEntity(existing.get());
            }
        }

        Long senderWalletId = walletRepository.findIdByUserId(sender.getId())
                .orElseThrow(() -> new RuntimeException("Sender wallet not found"));
        Long receiverWalletId = walletRepository.findIdByAccountNumber(recipientAccountNumber.trim())
                .orElseThrow(() -> new IllegalArgumentException("Recipient account not found"));

        // Vérifier que l'expéditeur ne s'envoie pas d'argent à lui-même
        if (senderWalletId.equals(receiverWalletId)) {
            throw new IllegalArgumentException("Cannot transfer money to the same account");
        }

        // Verrouiller les deux wallets toujours dans le même ordre (ID croissant) pour éviter les deadlocks
        Wallet first = lockWallet(Math.min(senderWalletId, receiverWalletId));
        Wallet second = lockWallet(Math.max(senderWalletId, receiverWalletId));
        Wallet senderWallet = first.getId().equals(senderWalletId) ? first : second;
        Wallet receiverWallet = first.getId().equals(senderWalletId) ? second : first;

        // Vérifier que le solde est suffisant
        if (senderWallet.getBalance().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Insufficient balance");
        }

        // Effectuer le transfert : débiter l'expéditeur et créditer le destinataire
        senderWallet.setBalance(senderWallet.getBalance().subtract(amount));
        receiverWallet.setBalance(receiverWallet.getBalance().add(amount));

        // Sauvegarder les wallets
        walletRepository.save(senderWallet);
        walletRepository.save(receiverWallet);

        // Une seule ligne est enregistrée : DEBIT du point de vue de l'expéditeur ;
        // le destinataire la lit comme un crédit (receiverWallet == son wallet)
        Transaction senderTransaction = Transaction.builder()
                .amount(amount)
                .timestamp(LocalDateTime.now())
                .type(Transaction.TransactionType.DEBIT)
                .category(TransactionCategory.AUTRE.name())
                .description(transferRequest.description())
                .idempotencyKey(normalizedKey)
                .senderWallet(senderWallet)
                .receiverWallet(receiverWallet)
                .build();

        Transaction savedTransaction = transactionRepository.save(senderTransaction);

        // Notifier l'expéditeur et le destinataire du nouveau solde via WebSocket
        notificationService.sendWalletUpdate(senderUsername, WalletResponse.fromEntity(senderWallet));
        notificationService.sendWalletUpdate(receiverWallet.getUser().getUsername(), WalletResponse.fromEntity(receiverWallet));

        return TransactionResponse.fromEntity(savedTransaction);
    }

    @Transactional
    public TransactionResponse transferBetweenWallets(String username, InterWalletTransferRequest request) {
        if (request == null || request.fromWalletId() == null || request.toWalletId() == null) {
            throw new IllegalArgumentException("Source and destination wallet IDs are required");
        }
        if (request.fromWalletId().equals(request.toWalletId())) {
            throw new IllegalArgumentException("Source and destination wallets must be different");
        }
        BigDecimal amount = request.amount();
        validateAmount(amount, "Transfer");

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        Long fromId = request.fromWalletId();
        Long toId = request.toWalletId();

        Wallet first = lockWallet(Math.min(fromId, toId));
        Wallet second = lockWallet(Math.max(fromId, toId));
        Wallet fromWallet = first.getId().equals(fromId) ? first : second;
        Wallet toWallet = first.getId().equals(fromId) ? second : first;

        if (fromWallet.getUser() == null || !user.getId().equals(fromWallet.getUser().getId())
                || toWallet.getUser() == null || !user.getId().equals(toWallet.getUser().getId())) {
            throw new IllegalArgumentException("You are not authorized to access one or both wallets");
        }

        if (fromWallet.getBalance().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Insufficient balance");
        }

        BigDecimal creditedAmount = convertFx(amount, fromWallet.getCurrency(), toWallet.getCurrency());

        fromWallet.setBalance(fromWallet.getBalance().subtract(amount));
        toWallet.setBalance(toWallet.getBalance().add(creditedAmount));
        walletRepository.save(fromWallet);
        walletRepository.save(toWallet);

        String description = (request.description() == null || request.description().isBlank())
                ? "Transfert multi-portefeuille"
                : request.description().strip();

        Transaction transferTx = Transaction.builder()
                .amount(amount)
                .timestamp(LocalDateTime.now())
                .type(Transaction.TransactionType.DEBIT)
                .category("TRANSFERT")
                .description(description)
                .senderWallet(fromWallet)
                .receiverWallet(toWallet)
                .build();

        Transaction savedTx = transactionRepository.save(transferTx);

        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(fromWallet));
        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(toWallet));

        return TransactionResponse.fromEntity(savedTx);
    }

    @Transactional
    public TransactionResponse createExpense(String username, BigDecimal amount, TransactionCategory category, String description) {
        return createExpense(username, amount, category.name(), description, null, null);
    }

    @Transactional
    public TransactionResponse createExpense(String username, BigDecimal amount, String category, String description, LocalDateTime timestamp) {
        return createExpense(username, amount, category, description, timestamp, null);
    }

    @Transactional
    public TransactionResponse createExpense(String username, BigDecimal amount, String category, String description, LocalDateTime timestamp, String idempotencyKey) {
        validateAmount(amount, "Expense");
        String normalizedCategory = TransactionCategory.normalize(category);
        String normalizedKey = normalizeIdempotencyKey(idempotencyKey);

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        if (normalizedKey != null) {
            var existing = transactionRepository.findByIdempotencyKey(normalizedKey);
            if (existing.isPresent()) {
                verifyIdempotencyOwnership(user, existing.get());
                return TransactionResponse.fromEntity(existing.get());
            }
        }

        Wallet wallet = walletRepository.findByUserIdForUpdate(user.getId())
                .orElseThrow(() -> new RuntimeException("Wallet not found for this user"));

        enforceCardControls(wallet, amount);

        if (wallet.getBalance().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Insufficient balance");
        }

        wallet.setBalance(wallet.getBalance().subtract(amount));
        walletRepository.save(wallet);

        Transaction expenseTransaction = Transaction.builder()
                .amount(amount)
                .timestamp(timestamp != null ? timestamp : LocalDateTime.now())
                .type(Transaction.TransactionType.DEBIT)
                .category(normalizedCategory)
                .description(description)
                .idempotencyKey(normalizedKey)
                .senderWallet(wallet)
                .receiverWallet(null)
                .build();

        Transaction savedExpense = transactionRepository.save(expenseTransaction);

        // Notifier l'utilisateur de la mise à jour de son solde
        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(wallet));

        return TransactionResponse.fromEntity(savedExpense);
    }

    @Transactional
    public TransactionResponse deposit(String username, BigDecimal amount) {
        return deposit(username, amount, null);
    }

    @Transactional
    public TransactionResponse deposit(String username, BigDecimal amount, LocalDateTime timestamp) {
        return deposit(username, amount, null, timestamp, null);
    }

    @Transactional
    public TransactionResponse deposit(String username, BigDecimal amount, String description, LocalDateTime timestamp) {
        return deposit(username, amount, description, timestamp, null);
    }

    @Transactional
    public TransactionResponse deposit(String username, BigDecimal amount, String description, LocalDateTime timestamp, String idempotencyKey) {
        validateAmount(amount, "Deposit");
        String normalizedKey = normalizeIdempotencyKey(idempotencyKey);

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        if (normalizedKey != null) {
            var existing = transactionRepository.findByIdempotencyKey(normalizedKey);
            if (existing.isPresent()) {
                verifyIdempotencyOwnership(user, existing.get());
                return TransactionResponse.fromEntity(existing.get());
            }
        }

        Wallet wallet = walletRepository.findByUserIdForUpdate(user.getId())
                .orElseThrow(() -> new RuntimeException("Wallet not found for this user"));

        wallet.setBalance(wallet.getBalance().add(amount));
        walletRepository.save(wallet);

        Transaction depositTransaction = Transaction.builder()
                .amount(amount)
                .timestamp(timestamp != null ? timestamp : LocalDateTime.now())
                .type(Transaction.TransactionType.CREDIT)
                .category(TransactionCategory.REVENUS.name())
                .description(description == null || description.isBlank() ? DEFAULT_DEPOSIT_DESCRIPTION : description)
                .idempotencyKey(normalizedKey)
                .senderWallet(wallet) // Auto-référence pour éviter NULL
                .receiverWallet(wallet)
                .build();

        Transaction savedDeposit = transactionRepository.save(depositTransaction);

        // Notifier l'utilisateur de la mise à jour de son solde
        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(wallet));

        return TransactionResponse.fromEntity(savedDeposit);
    }

    @Transactional
    public TransactionResponse updateTransaction(String username, Long transactionId, UpdateTransactionRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Update transaction request is required");
        }

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        Transaction transaction = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found"));

        verifyTransactionOwnership(user, transaction);

        if (request.category() != null && !request.category().isBlank()) {
            transaction.setCategory(TransactionCategory.normalize(request.category()));
        }
        if (request.description() != null) {
            transaction.setDescription(request.description().isBlank() ? null : request.description().strip());
        }
        if (request.timestamp() != null) {
            transaction.setTimestamp(request.timestamp());
        }
        if (request.notes() != null) {
            String notes = request.notes().strip();
            if (notes.length() > MAX_NOTES_LENGTH) {
                throw new IllegalArgumentException("Notes cannot exceed " + MAX_NOTES_LENGTH + " characters");
            }
            transaction.setNotes(notes.isEmpty() ? null : notes);
        }
        if (request.tags() != null) {
            List<String> sanitizedTags = request.tags().stream()
                    .filter(Objects::nonNull)
                    .map(String::strip)
                    .filter(t -> !t.isEmpty())
                    .distinct()
                    .toList();
            transaction.setTagsJson(toJson(sanitizedTags));
        }
        if (request.splits() != null) {
            List<TransactionSplit> sanitizedSplits = validateAndNormalizeSplits(request.splits(), transaction.getAmount());
            transaction.setSplitsJson(toJson(sanitizedSplits));
        }
        if (request.receiptUrl() != null) {
            String receiptUrl = request.receiptUrl().strip();
            transaction.setReceiptUrl(receiptUrl.isEmpty() ? null : receiptUrl);
        }

        return TransactionResponse.fromEntity(transactionRepository.save(transaction));
    }

    /**
     * Annule / Supprime une transaction et restitue le solde du portefeuille.
     * La transaction est lue sans verrouiller de wallet, puis les wallets sont verrouillés
     * par ID croissant (même ordre que {@link #transfer}) pour éviter les deadlocks.
     */
    @Transactional
    public void undoTransaction(String username, Long transactionId) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        Transaction transaction = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found"));

        // Comparer des IDs uniquement : charger un Wallet avant le verrou laisserait un solde
        // périmé dans le contexte de persistance (le SELECT ... FOR UPDATE ne le rafraîchit pas)
        Long ownWalletId = walletRepository.findIdByUserId(user.getId())
                .orElseThrow(() -> new RuntimeException("Wallet not found for this user"));
        Long senderId = transaction.getSenderWallet() != null ? transaction.getSenderWallet().getId() : null;
        Long receiverId = transaction.getReceiverWallet() != null ? transaction.getReceiverWallet().getId() : null;

        // DEBIT : seul l'expéditeur peut annuler ; CREDIT : seul le bénéficiaire
        boolean isDebit = transaction.getType() == Transaction.TransactionType.DEBIT;
        if (!ownWalletId.equals(isDebit ? senderId : receiverId)) {
            throw new IllegalArgumentException("You are not authorized to undo this transaction");
        }
        if (transaction.isReversed()) {
            throw new IllegalStateException("Transaction already reversed");
        }
        if (transaction.getReversalOfId() != null || "REVERSAL".equals(transaction.getCategory())) {
            throw new IllegalStateException("Reversal transaction cannot be reversed");
        }

        boolean isTransfer = isDebit && receiverId != null && !receiverId.equals(senderId);
        if (isTransfer) {
            reverseTransfer(transaction, senderId, receiverId);
        } else {
            Wallet wallet = lockWallet(ownWalletId);
            requireStillExists(transactionId);
            BigDecimal amount = transaction.getAmount();
            // Dépense → remboursement ; dépôt → retrait
            wallet.setBalance(isDebit ? wallet.getBalance().add(amount) : wallet.getBalance().subtract(amount));
            saveAndNotify(wallet, username);
        }

        transaction.setReversed(true);
        transactionRepository.save(transaction);

        Wallet reversalSender = isTransfer
                ? transaction.getReceiverWallet()
                : (isDebit ? transaction.getSenderWallet() : transaction.getReceiverWallet());
        Wallet reversalReceiver = isTransfer
                ? transaction.getSenderWallet()
                : (isDebit ? transaction.getSenderWallet() : transaction.getReceiverWallet());

        Transaction reversal = Transaction.builder()
                .amount(transaction.getAmount())
                .timestamp(LocalDateTime.now())
                .type(isDebit ? Transaction.TransactionType.CREDIT : Transaction.TransactionType.DEBIT)
                .category("REVERSAL")
                .description("Annulation #" + transaction.getId())
                .reversalOfId(transaction.getId())
                .reversed(false)
                .senderWallet(reversalSender)
                .receiverWallet(reversalReceiver)
                .build();
        transactionRepository.save(reversal);

        if (auditService != null) {
            auditService.log(
                    user.getId(),
                    username,
                    "TRANSACTION_REVERSED",
                    "TRANSACTION",
                    String.valueOf(transaction.getId()),
                    "Reversal created for amount=" + transaction.getAmount()
            );
        }
    }

    private void enforceCardControls(Wallet wallet, BigDecimal amount) {
        if (cardRepository == null || wallet.getId() == null) {
            return;
        }
        Card card = cardRepository.findFirstByWalletIdOrderByCreatedAtDesc(wallet.getId()).orElse(null);
        if (card == null) {
            return;
        }
        if (card.getStatus() == Card.CardStatus.FROZEN) {
            throw new IllegalArgumentException("Card is frozen");
        }
        if (card.getStatus() == Card.CardStatus.CANCELLED) {
            throw new IllegalArgumentException("Card is cancelled");
        }

        LocalDate today = LocalDate.now();
        LocalDateTime dayStart = today.atStartOfDay();
        LocalDateTime dayEnd = today.plusDays(1).atStartOfDay();
        YearMonth month = YearMonth.from(today);
        LocalDateTime monthStart = month.atDay(1).atStartOfDay();
        LocalDateTime monthEnd = month.plusMonths(1).atDay(1).atStartOfDay();

        BigDecimal dailySpent = safeAmount(transactionRepository.sumOutgoingBetween(wallet.getId(), dayStart, dayEnd));
        if (card.getDailyLimit() != null && dailySpent.add(amount).compareTo(card.getDailyLimit()) > 0) {
            throw new IllegalArgumentException("Daily card limit exceeded");
        }

        BigDecimal monthlySpent = safeAmount(transactionRepository.sumOutgoingBetween(wallet.getId(), monthStart, monthEnd));
        if (card.getMonthlyLimit() != null && monthlySpent.add(amount).compareTo(card.getMonthlyLimit()) > 0) {
            throw new IllegalArgumentException("Monthly card limit exceeded");
        }
    }

    private void verifyTransactionOwnership(User user, Transaction transaction) {
        boolean isDebit = transaction.getType() == Transaction.TransactionType.DEBIT;
        Wallet ownerWallet = isDebit
                ? transaction.getSenderWallet()
                : (transaction.getReceiverWallet() != null ? transaction.getReceiverWallet() : transaction.getSenderWallet());

        if (ownerWallet == null) {
            throw new IllegalArgumentException("You are not authorized to update this transaction");
        }
        if (ownerWallet.getUser() != null) {
            if (!user.getId().equals(ownerWallet.getUser().getId())) {
                throw new IllegalArgumentException("You are not authorized to update this transaction");
            }
            return;
        }

        boolean ownsWallet = walletRepository.findAllByUserIdOrderByIsPrimaryDescIdAsc(user.getId())
                .stream()
                .anyMatch(w -> w.getId().equals(ownerWallet.getId()));
        if (!ownsWallet) {
            throw new IllegalArgumentException("You are not authorized to update this transaction");
        }
    }

    private List<TransactionSplit> validateAndNormalizeSplits(List<TransactionSplit> splits, BigDecimal txAmount) {
        BigDecimal total = BigDecimal.ZERO;
        java.util.ArrayList<TransactionSplit> normalized = new java.util.ArrayList<>(splits.size());
        for (TransactionSplit split : splits) {
            if (split == null) {
                throw new IllegalArgumentException("Split entry cannot be null");
            }
            validateAmount(split.amount(), "Split");
            String splitCategory = TransactionCategory.normalize(split.category());
            String note = split.note() != null && !split.note().isBlank() ? split.note().strip() : null;
            total = total.add(split.amount());
            normalized.add(new TransactionSplit(splitCategory, split.amount(), note));
        }
        if (total.compareTo(txAmount) > 0) {
            throw new IllegalArgumentException("Split total exceeds transaction amount");
        }
        return normalized;
    }

    private static String toJson(Object value) {
        try {
            return OBJECT_MAPPER.writeValueAsString(value);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Failed to serialize transaction metadata", e);
        }
    }

    private static BigDecimal convertFx(BigDecimal amount, String fromCurrency, String toCurrency) {
        String from = normalizeCurrency(fromCurrency);
        String to = normalizeCurrency(toCurrency);
        if (from.equals(to)) {
            return amount.setScale(3, RoundingMode.HALF_UP);
        }
        BigDecimal fromRate = FX_TO_TND.get(from);
        BigDecimal toRate = FX_TO_TND.get(to);
        return amount.multiply(fromRate).divide(toRate, 3, RoundingMode.HALF_UP);
    }

    private static String normalizeCurrency(String raw) {
        if (raw == null || raw.isBlank()) {
            return "TND";
        }
        String normalized = raw.strip().toUpperCase(Locale.ROOT);
        if (!FX_TO_TND.containsKey(normalized)) {
            throw new IllegalArgumentException("Unsupported currency: " + normalized);
        }
        return normalized;
    }

    private static String normalizeWalletType(String raw) {
        if (raw == null || raw.isBlank()) {
            return "SAVINGS";
        }
        String normalized = raw.strip().toUpperCase(Locale.ROOT);
        if (normalized.length() > 20) {
            throw new IllegalArgumentException("Wallet type cannot exceed 20 characters");
        }
        return normalized;
    }

    private static BigDecimal safeAmount(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private void reverseTransfer(Transaction transaction, Long senderId, Long receiverId) {
        if (transaction.getTimestamp() != null
                && transaction.getTimestamp().isBefore(LocalDateTime.now().minusMinutes(P2P_REVERSAL_WINDOW_MINUTES))) {
            throw new IllegalArgumentException("P2P transfer reversal window (15 minutes) has expired");
        }

        Wallet first = lockWallet(Math.min(senderId, receiverId));
        Wallet second = lockWallet(Math.max(senderId, receiverId));
        Wallet senderWallet = first.getId().equals(senderId) ? first : second;
        Wallet receiverWallet = first.getId().equals(senderId) ? second : first;
        requireStillExists(transaction.getId());

        BigDecimal amount = transaction.getAmount();
        if (receiverWallet.getBalance().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Recipient has insufficient balance to reverse transfer");
        }

        senderWallet.setBalance(senderWallet.getBalance().add(amount));
        receiverWallet.setBalance(receiverWallet.getBalance().subtract(amount));
        saveAndNotify(senderWallet, senderWallet.getUser().getUsername());
        saveAndNotify(receiverWallet, receiverWallet.getUser().getUsername());
    }

    // Empêche deux annulations concurrentes d'ajuster le solde deux fois
    private void requireStillExists(Long transactionId) {
        transactionRepository.lockById(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Transaction not found"));
    }

    private void saveAndNotify(Wallet wallet, String username) {
        walletRepository.save(wallet);
        notificationService.sendWalletUpdate(username, WalletResponse.fromEntity(wallet));
    }

    private Wallet lockWallet(Long walletId) {
        return walletRepository.findByIdForUpdate(walletId)
                .orElseThrow(() -> new IllegalArgumentException("Wallet not found"));
    }

    /**
     * Le montant doit être strictement positif et avoir au plus 3 décimales
     * (pour supporter les millimes tunisiens TND).
     */
    private String normalizeIdempotencyKey(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return null;
        }
        String trimmed = idempotencyKey.strip();
        if (trimmed.length() > 128) {
            throw new IllegalArgumentException("Idempotency-Key cannot exceed 128 characters");
        }
        return trimmed;
    }

    private void verifyIdempotencyOwnership(User user, Transaction existing) {
        if (user == null || user.getId() == null) {
            return;
        }
        Long ownerId = existing.getType() == Transaction.TransactionType.DEBIT
                ? (existing.getSenderWallet() != null && existing.getSenderWallet().getUser() != null
                        ? existing.getSenderWallet().getUser().getId() : null)
                : (existing.getReceiverWallet() != null && existing.getReceiverWallet().getUser() != null
                        ? existing.getReceiverWallet().getUser().getId() : null);
        if (ownerId != null && !ownerId.equals(user.getId())) {
            throw new IllegalArgumentException("Idempotency-Key belongs to another user");
        }
    }

    private void validateAmount(BigDecimal amount, String operation) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(operation + " amount must be greater than zero");
        }
        if (amount.stripTrailingZeros().scale() > 3) {
            throw new IllegalArgumentException(operation + " amount cannot have more than 3 decimal places");
        }
    }

}
