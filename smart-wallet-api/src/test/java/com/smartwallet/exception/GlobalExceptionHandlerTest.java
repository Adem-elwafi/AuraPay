package com.smartwallet.exception;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void unexpectedExceptionNeverLeaksInternalErrorMessage() {
        RuntimeException sensitiveError = new RuntimeException("JDBC failure on jdbc:mysql://prod-db:3306/secret_db");

        ResponseEntity<String> response = handler.handleGeneralException(sensitiveError);

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertNotNull(response.getBody());
        assertTrue(response.getBody().startsWith("Internal server error (ref: "), "Expected sanitized error ref");
        assertFalse(response.getBody().contains("JDBC"), "Must not expose internal JDBC error details");
        assertFalse(response.getBody().contains("secret_db"), "Must not expose internal database names");
    }

    @Test
    void errorResponseExceptionPreservesSpringHttpStatus() {
        NoResourceFoundException notFound = new NoResourceFoundException(HttpMethod.GET, "/api/v1/missing", "missing");
        ResponseEntity<String> notFoundResponse = handler.handleErrorResponse(notFound);
        assertEquals(HttpStatus.NOT_FOUND, notFoundResponse.getStatusCode());

        HttpRequestMethodNotSupportedException methodNotAllowed = new HttpRequestMethodNotSupportedException("PATCH");
        ResponseEntity<String> methodResponse = handler.handleErrorResponse(methodNotAllowed);
        assertEquals(HttpStatus.METHOD_NOT_ALLOWED, methodResponse.getStatusCode());

        ErrorResponseException customStatus = new ErrorResponseException(HttpStatus.BAD_GATEWAY);
        ResponseEntity<String> customResponse = handler.handleErrorResponse(customStatus);
        assertEquals(HttpStatus.BAD_GATEWAY, customResponse.getStatusCode());
    }
}
