package com.smartwallet.controller;

import com.smartwallet.exception.GlobalExceptionHandler;
import com.smartwallet.model.Transaction;
import com.smartwallet.model.Transaction.TransactionType;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.TransactionRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import com.smartwallet.service.WalletService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TransactionControllerPaginationTest {

    private static final LocalDateTime NOON = LocalDateTime.of(2026, 3, 10, 12, 0);

    private final TransactionRepository transactionRepository = mock(TransactionRepository.class);
    private final WalletRepository walletRepository = mock(WalletRepository.class);
    private final UserRepository userRepository = mock(UserRepository.class);

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        User user = User.builder().id(10L).username("alice").build();
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(walletRepository.findByUserId(10L)).thenReturn(Optional.of(Wallet.builder().id(1L).build()));
        mockMvc = MockMvcBuilders
                .standaloneSetup(new TransactionController(
                        mock(WalletService.class), transactionRepository, walletRepository, userRepository))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private static MockHttpServletRequestBuilder page() {
        return get("/api/v1/transactions").principal(new TestingAuthenticationToken("alice", null));
    }

    private static List<Transaction> rows(int count) {
        return LongStream.range(0, count)
                .mapToObj(i -> Transaction.builder()
                        .id(1000 - i)
                        .amount(BigDecimal.ONE)
                        .type(TransactionType.DEBIT)
                        .category("CAFE")
                        .timestamp(NOON.minusMinutes(i))
                        .build())
                .toList();
    }

    private void givenPage(int pageSize, List<Transaction> rows) {
        when(transactionRepository.findPageByWalletId(1L, null, null, null, null, null, PageRequest.of(0, pageSize + 1)))
                .thenReturn(rows);
    }

    @Test
    void extraRowMeansThereIsANextPage() throws Exception {
        givenPage(2, rows(3));
        when(transactionRepository.countFilteredByWalletId(1L, null, null, null)).thenReturn(7L);

        mockMvc.perform(page().param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[1].id").value(999))
                .andExpect(jsonPath("$.nextCursor").value("2026-03-10T11:59|999"))
                .andExpect(jsonPath("$.totalCount").value(7))
                .andExpect(jsonPath("$.hasMore").value(true));
    }

    @Test
    void lastPageHasNoCursor() throws Exception {
        givenPage(50, rows(2));

        mockMvc.perform(page())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.nextCursor").isEmpty())
                .andExpect(jsonPath("$.hasMore").value(false));
    }

    @ParameterizedTest
    @CsvSource({"-5, 1", "0, 1", "200, 200", "5000, 200"})
    void limitIsClamped(String requested, int applied) throws Exception {
        givenPage(applied, List.of());

        mockMvc.perform(page().param("limit", requested)).andExpect(status().isOk());

        verify(transactionRepository)
                .findPageByWalletId(1L, null, null, null, null, null, PageRequest.of(0, applied + 1));
    }

    @Test
    void cursorAndFiltersReachTheQueries() throws Exception {
        mockMvc.perform(page()
                        .param("cursor", "2026-03-10T11:59:30.123456|999")
                        .param("category", " cafe ")
                        .param("type", "debit")
                        .param("q", "latte"))
                .andExpect(status().isOk());

        verify(transactionRepository).findPageByWalletId(1L,
                LocalDateTime.of(2026, 3, 10, 11, 59, 30, 123_456_000), 999L,
                "cafe", TransactionType.DEBIT, "latte", PageRequest.of(0, 51));
        verify(transactionRepository).countFilteredByWalletId(1L, "cafe", TransactionType.DEBIT, "latte");
    }

    @Test
    void blankParametersDisableTheFilters() throws Exception {
        mockMvc.perform(page().param("cursor", "").param("category", " ").param("type", "").param("q", "  "))
                .andExpect(status().isOk());

        verify(transactionRepository)
                .findPageByWalletId(1L, null, null, null, null, null, PageRequest.of(0, 51));
    }

    @ParameterizedTest
    @ValueSource(strings = {"garbage", "2026-03-10T12:00", "2026-03-10T12:00|", "|5",
            "yesterday|5", "2026-03-10T12:00|abc", "2026-03-10T12:00|5|6"})
    void malformedCursorIsRejected(String cursor) throws Exception {
        mockMvc.perform(page().param("cursor", cursor))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid cursor"));

        verifyNoInteractions(transactionRepository);
    }

    @Test
    void unknownTypeIsRejected() throws Exception {
        mockMvc.perform(page().param("type", "REFUND")).andExpect(status().isBadRequest());

        verifyNoInteractions(transactionRepository);
    }

    @Test
    void nonNumericLimitIsRejected() throws Exception {
        mockMvc.perform(page().param("limit", "many")).andExpect(status().isBadRequest());

        verifyNoInteractions(transactionRepository);
    }
}
