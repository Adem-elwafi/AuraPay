package com.smartwallet.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "transactions", indexes = {
        @Index(name = "idx_transactions_sender_timestamp", columnList = "sender_wallet_id, timestamp"),
        @Index(name = "idx_transactions_receiver_timestamp", columnList = "receiver_wallet_id, timestamp"),
        @Index(name = "idx_transactions_category_timestamp", columnList = "category, timestamp")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Transaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, precision = 19, scale = 3)
    private BigDecimal amount;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime timestamp = LocalDateTime.now();

    @Column(nullable = false)
    @Enumerated(EnumType.STRING)
    private TransactionType type;

    @Column(nullable = false, length = 50)
    private String category;

    @Column(length = 255)
    private String description;

    @Column(length = 1000)
    private String notes;

    @Column(name = "tags_json", columnDefinition = "TEXT")
    private String tagsJson;

    @Column(name = "splits_json", columnDefinition = "TEXT")
    private String splitsJson;

    @Lob
    @Column(name = "receipt_url", columnDefinition = "LONGTEXT")
    private String receiptUrl;

    @Column(nullable = false)
    @Builder.Default
    private boolean reversed = false;

    @Column(name = "reversal_of_id")
    private Long reversalOfId;

    @Column(name = "idempotency_key", unique = true, length = 128)
    private String idempotencyKey;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "sender_wallet_id", nullable = true)
    private Wallet senderWallet;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "receiver_wallet_id", nullable = true)
    private Wallet receiverWallet;

    public enum TransactionType {
        DEBIT,
        CREDIT
    }
}
