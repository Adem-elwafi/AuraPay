package com.smartwallet.controller;

import com.smartwallet.dto.ExpenseRequest;
import com.smartwallet.dto.DepositRequest;
import com.smartwallet.dto.TransactionPageResponse;
import com.smartwallet.dto.TransactionResponse;
import com.smartwallet.dto.TransferRequest;
import com.smartwallet.dto.UpdateTransactionRequest;
import com.smartwallet.exception.InsufficientBalanceException;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import com.smartwallet.service.WalletService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/transactions")
@RequiredArgsConstructor
@Slf4j
public class TransactionController {

    private static final int MAX_PAGE_SIZE = 200;

    private final WalletService walletService;
    private final TransactionRepository transactionRepository;
    private final WalletRepository walletRepository;
    private final UserRepository userRepository;

    /**
     * Initie un virement d'argent d'un compte à un autre
     */
    @PostMapping("/transfer")
    public ResponseEntity<?> initiateTransfer(
            Authentication authentication,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody TransferRequest transferRequest) {
        try {
            TransactionResponse response = walletService.transfer(
                    authentication.getName(),
                    transferRequest,
                    idempotencyKey
            );
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (InsufficientBalanceException | IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found: " + e.getMessage()));
        } catch (Exception e) {
            return internalError("Transfer failed", e);
        }
    }

    /**
     * Récupère l'historique des transactions de l'utilisateur connecté
     */
    @GetMapping("/history")
    public ResponseEntity<?> getTransactionHistory(Authentication authentication) {
        try {
            // Récupérer l'utilisateur par son username (email)
            var user = userRepository.findByUsername(authentication.getName())
                    .orElseThrow(() -> new UsernameNotFoundException("User not found"));

            // Récupérer le wallet de l'utilisateur
            Wallet userWallet = walletRepository.findByUserId(user.getId())
                    .orElseThrow(() -> new RuntimeException("Wallet not found"));

            // Récupérer les transactions
            List<TransactionResponse> transactions = transactionRepository
                    .findAllByWalletId(userWallet.getId())
                    .stream()
                    .map(TransactionResponse::fromEntity)
                    .collect(Collectors.toList());

            return ResponseEntity.ok(transactions);
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found"));
        } catch (Exception e) {
            return internalError("Failed to retrieve transactions", e);
        }
    }

    /**
     * Historique paginé par curseur, avec filtres optionnels. Le curseur d'une page suivante est
     * le {@code nextCursor} de la réponse précédente ({@code timestamp|id}, à encoder dans l'URL).
     */
    @GetMapping
    public ResponseEntity<?> getTransactionPage(
            Authentication authentication,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "50") int limit,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q) {
        try {
            Cursor after;
            Transaction.TransactionType typeFilter;
            try {
                after = Cursor.parse(cursor);
                typeFilter = parseType(type);
            } catch (IllegalArgumentException e) {
                return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
            }

            var user = userRepository.findByUsername(authentication.getName())
                    .orElseThrow(() -> new UsernameNotFoundException("User not found"));
            Wallet userWallet = walletRepository.findByUserId(user.getId())
                    .orElseThrow(() -> new RuntimeException("Wallet not found"));

            int pageSize = Math.max(1, Math.min(limit, MAX_PAGE_SIZE));
            String categoryFilter = blankToNull(category);
            String search = blankToNull(q);

            // Une ligne de plus que demandé indique s'il existe une page suivante
            List<Transaction> rows = transactionRepository.findPageByWalletId(
                    userWallet.getId(),
                    after != null ? after.timestamp() : null,
                    after != null ? after.id() : null,
                    categoryFilter,
                    typeFilter,
                    search,
                    PageRequest.of(0, pageSize + 1));

            boolean hasMore = rows.size() > pageSize;
            List<Transaction> page = hasMore ? rows.subList(0, pageSize) : rows;
            String nextCursor = hasMore ? Cursor.of(page.get(page.size() - 1)).encode() : null;
            long totalCount = transactionRepository.countFilteredByWalletId(
                    userWallet.getId(), categoryFilter, typeFilter, search);

            return ResponseEntity.ok(new TransactionPageResponse(
                    page.stream().map(TransactionResponse::fromEntity).collect(Collectors.toList()),
                    nextCursor,
                    totalCount,
                    hasMore));
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found"));
        } catch (Exception e) {
            return internalError("Failed to retrieve transactions", e);
        }
    }

    // Paramètre ou ID non numérique : erreur du client, pas du serveur
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<?> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        return ResponseEntity.badRequest().body(new ErrorResponse("Invalid value for " + e.getName()));
    }

    private static Transaction.TransactionType parseType(String raw) {
        String value = blankToNull(raw);
        if (value == null) {
            return null;
        }
        try {
            return Transaction.TransactionType.valueOf(value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Type must be DEBIT or CREDIT");
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    /**
     * Enregistre une dépense catégorisée pour l'utilisateur connecté
     */
    @PostMapping("/expense")
    public ResponseEntity<?> createExpense(
            Authentication authentication,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody ExpenseRequest expenseRequest) {
        try {
            if (authentication == null || authentication.getName() == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(new ErrorResponse("Unauthorized"));
            }

            TransactionResponse response = walletService.createExpense(
                    authentication.getName(),
                    expenseRequest.amount(),
                    expenseRequest.category(),
                    expenseRequest.description(),
                    expenseRequest.timestamp(),
                    idempotencyKey
            );
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (InsufficientBalanceException | IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found: " + e.getMessage()));
        } catch (Exception e) {
            return internalError("Expense creation failed", e);
        }
    }

    /**
     * Effectue un dépôt sur le wallet de l'utilisateur connecté
     */
    @PostMapping("/deposit")
    public ResponseEntity<?> createDeposit(
            Authentication authentication,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody DepositRequest depositRequest) {
        try {
            TransactionResponse response = walletService.deposit(
                    authentication.getName(),
                    depositRequest.amount(),
                    depositRequest.description(),
                    depositRequest.timestamp(),
                    idempotencyKey
            );
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found: " + e.getMessage()));
        } catch (Exception e) {
            return internalError("Deposit failed", e);
        }
    }

    /**
     * Annule / Supprime une transaction et recalcule le solde
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteTransaction(Authentication authentication, @PathVariable Long id) {
        try {
            walletService.undoTransaction(authentication.getName(), id);
            return ResponseEntity.ok(Map.of("message", "Transaction annulée avec succès", "id", id));
        } catch (InsufficientBalanceException | IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found: " + e.getMessage()));
        } catch (Exception e) {
            return internalError("Failed to undo transaction", e);
        }
    }

    @PostMapping("/{id}/undo")
    public ResponseEntity<?> undoTransactionPost(Authentication authentication, @PathVariable Long id) {
        return deleteTransaction(authentication, id);
    }

    @PatchMapping("/{id}")
    public ResponseEntity<?> updateTransaction(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody UpdateTransactionRequest request) {
        try {
            return ResponseEntity.ok(walletService.updateTransaction(authentication.getName(), id, request));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        } catch (UsernameNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new ErrorResponse("User not found: " + e.getMessage()));
        } catch (Exception e) {
            return internalError("Failed to update transaction", e);
        }
    }

    // Erreur inattendue : détail journalisé, jamais renvoyé au client
    private ResponseEntity<ErrorResponse> internalError(String message, Exception e) {
        log.error(message, e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ErrorResponse(message));
    }

    /** Position de la dernière ligne d'une page */
    private record Cursor(LocalDateTime timestamp, Long id) {

        static Cursor of(Transaction transaction) {
            return new Cursor(transaction.getTimestamp(), transaction.getId());
        }

        static Cursor parse(String raw) {
            if (raw == null || raw.isBlank()) {
                return null;
            }
            String[] parts = raw.split("\\|", -1);
            if (parts.length == 2) {
                try {
                    return new Cursor(LocalDateTime.parse(parts[0]), Long.parseLong(parts[1]));
                } catch (DateTimeParseException | NumberFormatException e) {
                    // signalé ci-dessous
                }
            }
            throw new IllegalArgumentException("Invalid cursor");
        }

        String encode() {
            return timestamp + "|" + id;
        }
    }

    /**
     * DTO interne pour les réponses d'erreur
     */
    private static class ErrorResponse {
        public String message;

        public ErrorResponse(String message) {
            this.message = message;
        }
    }
}
