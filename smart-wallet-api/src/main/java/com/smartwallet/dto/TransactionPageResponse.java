package com.smartwallet.dto;

import java.util.List;

public record TransactionPageResponse(
        List<TransactionResponse> items,
        String nextCursor,
        long totalCount,
        boolean hasMore
) {}
