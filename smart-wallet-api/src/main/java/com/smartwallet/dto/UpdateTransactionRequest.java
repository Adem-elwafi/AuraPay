package com.smartwallet.dto;

import java.time.LocalDateTime;
import java.util.List;

public record UpdateTransactionRequest(
        String category,
        String description,
        LocalDateTime timestamp,
        String notes,
        List<String> tags,
        List<TransactionSplit> splits,
        String receiptUrl
) {}
