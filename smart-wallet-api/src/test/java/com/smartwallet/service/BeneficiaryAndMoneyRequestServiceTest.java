package com.smartwallet.service;

import com.smartwallet.dto.BeneficiaryRequest;
import com.smartwallet.dto.BeneficiaryResponse;
import com.smartwallet.dto.CreateMoneyRequestDto;
import com.smartwallet.dto.MoneyRequestResponse;
import com.smartwallet.dto.RecipientLookupResponse;
import com.smartwallet.dto.TransactionResponse;
import com.smartwallet.dto.TransferRequest;
import com.smartwallet.model.Beneficiary;
import com.smartwallet.model.MoneyRequest;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.BeneficiaryRepository;
import com.smartwallet.repository.MoneyRequestRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BeneficiaryAndMoneyRequestServiceTest {

    @Mock
    private BeneficiaryRepository beneficiaryRepository;
    @Mock
    private MoneyRequestRepository moneyRequestRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private WalletRepository walletRepository;
    @Mock
    private WalletService walletService;

    @InjectMocks
    private BeneficiaryService beneficiaryService;

    @InjectMocks
    private MoneyRequestService moneyRequestService;

    private final User alice = User.builder()
            .id(10L).username("alice").email("alice@smartwallet.com").fullName("Alice Ben Ali").build();
    private final User bob = User.builder()
            .id(20L).username("bob").email("bob@smartwallet.com").fullName("Bob Trabelsi").build();
    private final Wallet aliceWallet = Wallet.builder()
            .id(1L).user(alice).accountNumber("SW-1111111111").balance(new BigDecimal("500.000")).build();
    private final Wallet bobWallet = Wallet.builder()
            .id(2L).user(bob).accountNumber("SW-2222222222").balance(new BigDecimal("100.000")).build();

    @Test
    void createAndDeleteBeneficiaryNormalizesAccountAndRejectsDuplicate() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(beneficiaryRepository.findByUserIdAndAccountNumber(10L, "SW-2222222222"))
                .thenReturn(Optional.empty());
        when(beneficiaryRepository.save(any(Beneficiary.class))).thenAnswer(inv -> {
            Beneficiary b = inv.getArgument(0);
            b.setId(1L);
            return b;
        });

        BeneficiaryResponse created = beneficiaryService.createBeneficiary("alice",
                new BeneficiaryRequest("Bob", " sw-2222 222222 ", "@bob", "bob@smartwallet.com", null, true));

        assertEquals(1L, created.id());
        assertEquals("SW-2222222222", created.accountNumber());
        assertTrue(created.favorite());

        when(beneficiaryRepository.findByUserIdAndAccountNumber(10L, "SW-2222222222"))
                .thenReturn(Optional.of(Beneficiary.builder().id(1L).user(alice).accountNumber("SW-2222222222").build()));
        assertThrows(IllegalArgumentException.class, () -> beneficiaryService.createBeneficiary("alice",
                new BeneficiaryRequest("Bob", "SW-2222222222", null, null, null, false)));

        Beneficiary owned = Beneficiary.builder().id(1L).user(alice).name("Bob").accountNumber("SW-2222222222").build();
        when(beneficiaryRepository.findByIdAndUserId(1L, 10L)).thenReturn(Optional.of(owned));
        beneficiaryService.deleteBeneficiary("alice", 1L);
        verify(beneficiaryRepository).delete(owned);
    }

    @Test
    void lookupRecipientMatchesNormalizedAccountUsernameOrEmailAndExcludesSelf() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(walletRepository.findByAccountNumber("SW-2222222222")).thenReturn(Optional.of(bobWallet));

        RecipientLookupResponse byAccount = beneficiaryService.lookupRecipient("alice", " sw-2222 222222 ");
        assertEquals("SW-2222222222", byAccount.accountNumber());
        assertEquals("Bob Trabelsi", byAccount.fullName());
        assertEquals("bob", byAccount.username());

        when(walletRepository.findByAccountNumber("@BOB")).thenReturn(Optional.empty());
        when(userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase("bob", "@bob")).thenReturn(Optional.of(bob));
        when(walletRepository.findByUserId(20L)).thenReturn(Optional.of(bobWallet));

        RecipientLookupResponse byHandle = beneficiaryService.lookupRecipient("alice", "@bob");
        assertEquals("SW-2222222222", byHandle.accountNumber());

        when(walletRepository.findByAccountNumber("BOB@SMARTWALLET.COM")).thenReturn(Optional.empty());
        when(userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase("BOB@SMARTWALLET.COM", "BOB@SMARTWALLET.COM"))
                .thenReturn(Optional.of(bob));

        RecipientLookupResponse byEmail = beneficiaryService.lookupRecipient("alice", "BOB@SMARTWALLET.COM");
        assertEquals("SW-2222222222", byEmail.accountNumber());

        when(walletRepository.findByAccountNumber("SW-1111111111")).thenReturn(Optional.of(aliceWallet));
        ResponseStatusException selfEx = assertThrows(ResponseStatusException.class,
                () -> beneficiaryService.lookupRecipient("alice", "SW-1111111111"));
        assertEquals(HttpStatus.NOT_FOUND, selfEx.getStatusCode());

        when(walletRepository.findByAccountNumber("MISSING")).thenReturn(Optional.empty());
        when(userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase("missing", "missing"))
                .thenReturn(Optional.empty());
        ResponseStatusException missingEx = assertThrows(ResponseStatusException.class,
                () -> beneficiaryService.lookupRecipient("alice", "missing"));
        assertEquals(HttpStatus.NOT_FOUND, missingEx.getStatusCode());
    }

    @Test
    void moneyRequestCreatePayLocalWalletAndDecline() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(moneyRequestRepository.save(any(MoneyRequest.class))).thenAnswer(inv -> {
            MoneyRequest mr = inv.getArgument(0);
            if (mr.getId() == null) {
                mr.setId(7L);
            }
            return mr;
        });

        MoneyRequestResponse created = moneyRequestService.createMoneyRequest("alice",
                new CreateMoneyRequestDto("INCOMING", "Bob", "sw-2222 222222", new BigDecimal("45.5"), "Dîner"));

        assertEquals(7L, created.id());
        assertEquals("INCOMING", created.direction());
        assertEquals("SW-2222222222", created.counterpartyAccount());
        assertEquals("PENDING", created.status());

        MoneyRequest pendingLocal = MoneyRequest.builder()
                .id(7L)
                .user(alice)
                .direction(MoneyRequest.Direction.INCOMING)
                .counterpartyName("Bob")
                .counterpartyAccount("SW-2222222222")
                .amount(new BigDecimal("45.500"))
                .note("Dîner")
                .status(MoneyRequest.Status.PENDING)
                .build();
        when(moneyRequestRepository.findByIdAndUserId(7L, 10L)).thenReturn(Optional.of(pendingLocal));
        when(walletRepository.findByAccountNumber("SW-2222222222")).thenReturn(Optional.of(bobWallet));
        when(walletService.transfer(eq("alice"), any(TransferRequest.class))).thenReturn(mock(TransactionResponse.class));

        MoneyRequestResponse paidLocal = moneyRequestService.payMoneyRequest("alice", 7L);
        assertEquals("PAID", paidLocal.status());
        assertNotNull(paidLocal.resolvedAt());
        verify(walletService).transfer("alice", new TransferRequest("SW-2222222222", new BigDecimal("45.500"), "Dîner"));
        verify(walletService, never()).createExpense(anyString(), any(), anyString(), anyString(), any());

        MoneyRequest pendingExternal = MoneyRequest.builder()
                .id(8L)
                .user(alice)
                .direction(MoneyRequest.Direction.INCOMING)
                .counterpartyName("Externe")
                .counterpartyAccount("EXT-999")
                .amount(new BigDecimal("20.000"))
                .status(MoneyRequest.Status.PENDING)
                .build();
        when(moneyRequestRepository.findByIdAndUserId(8L, 10L)).thenReturn(Optional.of(pendingExternal));
        when(walletRepository.findByAccountNumber("EXT-999")).thenReturn(Optional.empty());

        MoneyRequestResponse paidExternal = moneyRequestService.payMoneyRequest("alice", 8L);
        assertEquals("PAID", paidExternal.status());
        verify(walletService).createExpense(eq("alice"), eq(new BigDecimal("20.000")),
                eq(TransactionCategory.AUTRE.name()), eq("Paiement demande: Externe"), isNull());

        MoneyRequest pendingDecline = MoneyRequest.builder()
                .id(9L)
                .user(alice)
                .direction(MoneyRequest.Direction.INCOMING)
                .counterpartyName("Charlie")
                .counterpartyAccount("SW-333")
                .amount(new BigDecimal("10.000"))
                .status(MoneyRequest.Status.PENDING)
                .build();
        when(moneyRequestRepository.findByIdAndUserId(9L, 10L)).thenReturn(Optional.of(pendingDecline));

        MoneyRequestResponse declined = moneyRequestService.declineMoneyRequest("alice", 9L);
        assertEquals("DECLINED", declined.status());
        assertNotNull(declined.resolvedAt());

        assertThrows(IllegalStateException.class, () -> moneyRequestService.payMoneyRequest("alice", 9L));
    }

    @Test
    void getBeneficiariesAndMoneyRequestsReturnLists() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(beneficiaryRepository.findAllByUserIdOrderByFavoriteDescNameAsc(10L)).thenReturn(List.of());
        when(moneyRequestRepository.findAllByUserIdOrderByCreatedAtDesc(10L)).thenReturn(List.of());

        assertTrue(beneficiaryService.getBeneficiaries("alice").isEmpty());
        assertTrue(moneyRequestService.getMoneyRequests("alice").isEmpty());
    }
}
