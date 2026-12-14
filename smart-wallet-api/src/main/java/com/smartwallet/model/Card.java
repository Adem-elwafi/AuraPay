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
@Table(name = "cards")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Card {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "wallet_id")
    private Wallet wallet;

    @Column(nullable = false)
    @Builder.Default
    private String label = "Vaultis Platinum";

    @Column(name = "masked_pan", nullable = false)
    private String maskedPan;

    @Column(nullable = false, length = 4)
    private String last4;

    @Column(nullable = false, length = 5)
    private String expiry;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private CardStatus status = CardStatus.ACTIVE;

    @Column(name = "daily_limit", nullable = false, precision = 19, scale = 3)
    @Builder.Default
    private BigDecimal dailyLimit = new BigDecimal("1000.000");

    @Column(name = "monthly_limit", nullable = false, precision = 19, scale = 3)
    @Builder.Default
    private BigDecimal monthlyLimit = new BigDecimal("5000.000");

    @Column(name = "online_enabled", nullable = false)
    @Builder.Default
    private boolean onlineEnabled = true;

    @Column(name = "contactless_enabled", nullable = false)
    @Builder.Default
    private boolean contactlessEnabled = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    public enum CardStatus {
        ACTIVE,
        FROZEN,
        CANCELLED
    }
}
