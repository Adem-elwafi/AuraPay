package com.smartwallet.controller;

import com.smartwallet.exception.GlobalExceptionHandler;
import com.smartwallet.model.User;
import com.smartwallet.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProfileControllerTest {

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final UserRepository userRepository = mock(UserRepository.class);
    private final User user = User.builder().id(1L).username("alice").email("alice@smartwallet.com")
            .password(passwordEncoder.encode("oldpass123")).build();

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        mockMvc = MockMvcBuilders
                .standaloneSetup(new ProfileController(userRepository, passwordEncoder))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private ResultActions changePassword(String currentPassword, String newPassword) throws Exception {
        return mockMvc.perform(put("/api/v1/profile/password")
                .principal(new TestingAuthenticationToken("alice", null))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"" + currentPassword + "\",\"newPassword\":\"" + newPassword + "\"}"));
    }

    private void assertPasswordUnchanged() {
        verify(userRepository, never()).save(user);
        assertTrue(passwordEncoder.matches("oldpass123", user.getPassword()));
    }

    @Test
    void validPasswordUpdateStoresTheNewHash() throws Exception {
        changePassword("oldpass123", "newpass123").andExpect(status().isOk());

        verify(userRepository).save(user);
        assertTrue(passwordEncoder.matches("newpass123", user.getPassword()));
    }

    @Test
    void wrongCurrentPasswordIsRejected() throws Exception {
        changePassword("wrongpass", "newpass123").andExpect(status().isBadRequest());

        assertPasswordUnchanged();
    }

    @Test
    void shortNewPasswordIsRejected() throws Exception {
        changePassword("oldpass123", "short12").andExpect(status().isBadRequest());

        assertPasswordUnchanged();
    }

    @Test
    void blankNewPasswordIsRejected() throws Exception {
        changePassword("oldpass123", "        ").andExpect(status().isBadRequest());

        assertPasswordUnchanged();
    }
}
