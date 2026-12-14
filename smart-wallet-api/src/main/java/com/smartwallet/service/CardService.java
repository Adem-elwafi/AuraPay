package com.smartwallet.service;

import com.smartwallet.dto.CardResponse;
import com.smartwallet.dto.CreateCardRequest;
import com.smartwallet.dto.UpdateCardRequest;
import com.smartwallet.model.Card;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.CardRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class CardService {

    private static final BigDecimal DEFAULT_DAILY_LIMIT = new BigDecimal("1000.000");
    private static final BigDecimal DEFAULT_MONTHLY_LIMIT = new BigDecimal("5000.000");
    private static final String DEFAULT_LABEL = "Vaultis Platinum";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final DateTimeFormatter EXPIRY_FORMAT = DateTimeFormatter.ofPattern("MM/yy");

    private final CardRepository cardRepository;
    private final UserRepository userRepository;
    private final WalletRepository walletRepository;

    @Transactional(readOnly = true)
    public List<CardResponse> getCards(String username) {
        User user = findUser(username);
        return cardRepository.findAllByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(CardResponse::fromEntity)
                .toList();
    }

    @Transactional
    public CardResponse createCard(String username, CreateCardRequest request) {
        User user = findUser(username);
        Wallet wallet = resolveWallet(user, request != null ? request.walletId() : null);

        BigDecimal dailyLimit = request != null && request.dailyLimit() != null
                ? validateLimit(request.dailyLimit(), "Daily limit")
                : DEFAULT_DAILY_LIMIT;
        BigDecimal monthlyLimit = request != null && request.monthlyLimit() != null
                ? validateLimit(request.monthlyLimit(), "Monthly limit")
                : DEFAULT_MONTHLY_LIMIT;

        if (dailyLimit.compareTo(monthlyLimit) > 0) {
            throw new IllegalArgumentException("Daily limit cannot exceed monthly limit");
        }

        String label = (request != null && request.label() != null && !request.label().isBlank())
                ? request.label().strip()
                : DEFAULT_LABEL;
        String last4 = String.format("%04d", RANDOM.nextInt(10000));
        String maskedPan = "4532 •••• •••• " + last4;
        String expiry = YearMonth.now().plusYears(3).format(EXPIRY_FORMAT);

        Card card = Card.builder()
                .user(user)
                .wallet(wallet)
                .label(label)
                .maskedPan(maskedPan)
                .last4(last4)
                .expiry(expiry)
                .status(Card.CardStatus.ACTIVE)
                .dailyLimit(dailyLimit)
                .monthlyLimit(monthlyLimit)
                .onlineEnabled(request == null || request.onlineEnabled() == null || request.onlineEnabled())
                .contactlessEnabled(request == null || request.contactlessEnabled() == null || request.contactlessEnabled())
                .build();

        return CardResponse.fromEntity(cardRepository.save(card));
    }

    @Transactional
    public CardResponse updateCard(String username, Long cardId, UpdateCardRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Update card request is required");
        }
        User user = findUser(username);
        Card card = cardRepository.findByIdAndUserId(cardId, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Card not found"));

        if (request.status() != null && !request.status().isBlank()) {
            Card.CardStatus nextStatus = parseStatus(request.status());
            if (card.getStatus() == Card.CardStatus.CANCELLED && nextStatus != Card.CardStatus.CANCELLED) {
                throw new IllegalArgumentException("Cancelled card cannot be reactivated");
            }
            card.setStatus(nextStatus);
        }

        BigDecimal nextDaily = request.dailyLimit() != null
                ? validateLimit(request.dailyLimit(), "Daily limit")
                : card.getDailyLimit();
        BigDecimal nextMonthly = request.monthlyLimit() != null
                ? validateLimit(request.monthlyLimit(), "Monthly limit")
                : card.getMonthlyLimit();

        if (nextDaily.compareTo(nextMonthly) > 0) {
            throw new IllegalArgumentException("Daily limit cannot exceed monthly limit");
        }

        card.setDailyLimit(nextDaily);
        card.setMonthlyLimit(nextMonthly);

        if (request.label() != null && !request.label().isBlank()) {
            card.setLabel(request.label().strip());
        }
        if (request.onlineEnabled() != null) {
            card.setOnlineEnabled(request.onlineEnabled());
        }
        if (request.contactlessEnabled() != null) {
            card.setContactlessEnabled(request.contactlessEnabled());
        }

        return CardResponse.fromEntity(cardRepository.save(card));
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    private Wallet resolveWallet(User user, Long walletId) {
        if (walletId != null) {
            Wallet wallet = walletRepository.findById(walletId)
                    .orElseThrow(() -> new IllegalArgumentException("Wallet not found"));
            if (wallet.getUser() == null || !user.getId().equals(wallet.getUser().getId())) {
                throw new IllegalArgumentException("Wallet does not belong to user");
            }
            return wallet;
        }
        return walletRepository.findByUserId(user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Wallet not found for this user"));
    }

    private static Card.CardStatus parseStatus(String raw) {
        try {
            return Card.CardStatus.valueOf(raw.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid card status: must be ACTIVE, FROZEN, or CANCELLED");
        }
    }

    private static BigDecimal validateLimit(BigDecimal limit, String field) {
        if (limit == null || limit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(field + " must be greater than zero");
        }
        if (limit.stripTrailingZeros().scale() > 3) {
            throw new IllegalArgumentException(field + " cannot have more than 3 decimal places");
        }
        return limit.setScale(3, RoundingMode.HALF_UP);
    }
}
