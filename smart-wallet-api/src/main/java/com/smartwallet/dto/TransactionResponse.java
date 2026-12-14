package com.smartwallet.dto;

import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import com.smartwallet.model.Transaction;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record TransactionResponse(
        Long id,
        BigDecimal amount,
        LocalDateTime timestamp,
        String type,
        String category,
        String description,
        String senderAccountNumber,
        String recipientAccountNumber,
        String notes,
        List<String> tags,
        List<TransactionSplit> splits,
        String receiptUrl,
        boolean reversed,
        Long reversalOfId
) {
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<TransactionSplit>> SPLIT_LIST_TYPE = new TypeReference<>() {};

    public TransactionResponse(
            Long id,
            BigDecimal amount,
            LocalDateTime timestamp,
            String type,
            String category,
            String description,
            String senderAccountNumber,
            String recipientAccountNumber
    ) {
        this(
                id,
                amount,
                timestamp,
                type,
                category,
                description,
                senderAccountNumber,
                recipientAccountNumber,
                null,
                List.of(),
                List.of(),
                null,
                false,
                null
        );
    }

    public TransactionResponse(
            Long id,
            BigDecimal amount,
            LocalDateTime timestamp,
            String type,
            String category,
            String description,
            String senderAccountNumber,
            String recipientAccountNumber,
            String notes,
            List<String> tags,
            List<TransactionSplit> splits,
            String receiptUrl
    ) {
        this(
                id,
                amount,
                timestamp,
                type,
                category,
                description,
                senderAccountNumber,
                recipientAccountNumber,
                notes,
                tags,
                splits,
                receiptUrl,
                false,
                null
        );
    }

    public static TransactionResponse fromEntity(Transaction transaction) {
        return new TransactionResponse(
                transaction.getId(),
                transaction.getAmount(),
                transaction.getTimestamp(),
                transaction.getType().toString(),
                transaction.getCategory(),
                transaction.getDescription(),
                transaction.getSenderWallet() != null ? transaction.getSenderWallet().getAccountNumber() : null,
                transaction.getReceiverWallet() != null ? transaction.getReceiverWallet().getAccountNumber() : null,
                transaction.getNotes(),
                parseTags(transaction.getTagsJson()),
                parseSplits(transaction.getSplitsJson()),
                transaction.getReceiptUrl(),
                transaction.isReversed(),
                transaction.getReversalOfId()
        );
    }

    private static List<String> parseTags(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<String> parsed = OBJECT_MAPPER.readValue(json, STRING_LIST_TYPE);
            return parsed != null ? parsed : List.of();
        } catch (JacksonException e) {
            return List.of();
        }
    }

    private static List<TransactionSplit> parseSplits(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<TransactionSplit> parsed = OBJECT_MAPPER.readValue(json, SPLIT_LIST_TYPE);
            return parsed != null ? parsed : List.of();
        } catch (JacksonException e) {
            return List.of();
        }
    }
}
