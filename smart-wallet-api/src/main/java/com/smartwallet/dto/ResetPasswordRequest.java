package com.smartwallet.dto;

public record ResetPasswordRequest(String token, String newPassword) {}
