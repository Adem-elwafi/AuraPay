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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CardServiceTest {

    @Mock
    private CardRepository cardRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private WalletRepository walletRepository;

    @InjectMocks
    private CardService cardService;

    private final User alice = User.builder().id(10L).username("alice").build();
    private final User bob = User.builder().id(20L).username("bob").build();
    private final Wallet primaryWallet = Wallet.builder().id(1L).user(alice).accountNumber("SW-1").build();

    @Test
    void createCardIssuesActiveCardWithDefaultsOnPrimaryWallet() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(walletRepository.findByUserId(10L)).thenReturn(Optional.of(primaryWallet));
        when(cardRepository.save(any(Card.class))).thenAnswer(inv -> {
            Card c = inv.getArgument(0);
            c.setId(100L);
            return c;
        });

        CardResponse response = cardService.createCard("alice", null);

        assertEquals(100L, response.id());
        assertEquals(1L, response.walletId());
        assertEquals("Vaultis Platinum", response.label());
        assertEquals("ACTIVE", response.status());
        assertEquals(4, response.last4().length());
        assertTrue(response.maskedPan().endsWith(response.last4()));
        assertEquals(0, new BigDecimal("1000.000").compareTo(response.dailyLimit()));
        assertEquals(0, new BigDecimal("5000.000").compareTo(response.monthlyLimit()));
        assertTrue(response.onlineEnabled());
        assertTrue(response.contactlessEnabled());
    }

    @Test
    void createCardRejectsDailyLimitAboveMonthlyOrUnownedWallet() {
        Wallet bobWallet = Wallet.builder().id(2L).user(bob).accountNumber("SW-2").build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(walletRepository.findByUserId(10L)).thenReturn(Optional.of(primaryWallet));
        when(walletRepository.findById(2L)).thenReturn(Optional.of(bobWallet));

        assertThrows(IllegalArgumentException.class, () -> cardService.createCard("alice",
                new CreateCardRequest(null, "Travel", new BigDecimal("2000"), new BigDecimal("1000"), true, true)));

        assertThrows(IllegalArgumentException.class, () -> cardService.createCard("alice",
                new CreateCardRequest(2L, "Hijack", new BigDecimal("100"), new BigDecimal("500"), true, true)));

        verify(cardRepository, never()).save(any());
    }

    @Test
    void updateCardFreezesUpdatesLimitsAndRejectsCancelledReactivation() {
        Card card = Card.builder()
                .id(7L)
                .user(alice)
                .wallet(primaryWallet)
                .label("Vaultis Platinum")
                .maskedPan("4532 •••• •••• 1234")
                .last4("1234")
                .expiry("12/29")
                .status(Card.CardStatus.ACTIVE)
                .dailyLimit(new BigDecimal("1000.000"))
                .monthlyLimit(new BigDecimal("5000.000"))
                .onlineEnabled(true)
                .contactlessEnabled(true)
                .build();

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(cardRepository.findByIdAndUserId(7L, 10L)).thenReturn(Optional.of(card));
        when(cardRepository.save(any(Card.class))).thenAnswer(inv -> inv.getArgument(0));

        CardResponse frozen = cardService.updateCard("alice", 7L,
                new UpdateCardRequest("Voyage", "FROZEN", new BigDecimal("300.000"), null, false, null));

        assertEquals("FROZEN", frozen.status());
        assertEquals("Voyage", frozen.label());
        assertEquals(0, new BigDecimal("300.000").compareTo(frozen.dailyLimit()));
        assertFalse(frozen.onlineEnabled());
        assertTrue(frozen.contactlessEnabled());

        card.setStatus(Card.CardStatus.CANCELLED);
        assertThrows(IllegalArgumentException.class, () ->
                cardService.updateCard("alice", 7L, new UpdateCardRequest(null, "ACTIVE", null, null, null, null)));
    }

    @Test
    void getCardsReturnsUserCards() {
        Card card = Card.builder()
                .id(7L).user(alice).wallet(primaryWallet)
                .label("Vaultis Platinum").maskedPan("4532 •••• •••• 1234").last4("1234").expiry("12/29")
                .build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(cardRepository.findAllByUserIdOrderByCreatedAtDesc(10L)).thenReturn(List.of(card));

        List<CardResponse> cards = cardService.getCards("alice");

        assertEquals(1, cards.size());
        assertEquals("1234", cards.get(0).last4());
    }
}
