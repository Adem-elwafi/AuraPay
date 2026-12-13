package com.smartwallet.security;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;

import java.security.Principal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtChannelInterceptorTest {

    @Mock
    private JwtService jwtService;
    @Mock
    private UserDetailsService userDetailsService;
    @Mock
    private MessageChannel channel;

    @InjectMocks
    private JwtChannelInterceptor interceptor;

    private final Principal alice = new UsernamePasswordAuthenticationToken("alice", null, List.of());

    private static Message<byte[]> frame(StompCommand command, String destination, Principal user) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        accessor.setDestination(destination);
        accessor.setUser(user);
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    @Test
    void connectWithValidTokenAuthenticatesSession() {
        UserDetails details = User.withUsername("alice").password("x").authorities(List.of()).build();
        when(jwtService.extractUsername("good")).thenReturn("alice");
        when(userDetailsService.loadUserByUsername("alice")).thenReturn(details);
        when(jwtService.isTokenValid("good", details)).thenReturn(true);
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader("Authorization", "Bearer good");
        accessor.setLeaveMutable(true);

        interceptor.preSend(MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders()), channel);

        assertEquals("alice", accessor.getUser().getName());
    }

    @Test
    void connectWithoutTokenIsRejected() {
        Message<byte[]> connect = frame(StompCommand.CONNECT, null, null);

        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(connect, channel));
    }

    @Test
    void subscribeToOwnWalletIsAllowed() {
        Message<byte[]> subscribe = frame(StompCommand.SUBSCRIBE, "/topic/wallet/alice", alice);

        assertSame(subscribe, interceptor.preSend(subscribe, channel));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/topic/wallet/victim",
            "/topic/other",
            "/topic/**",
            "/topic/wallet/*",
            "/topic/wallet/#",
            "/**",
            "/topi?/wallet/victim",
            "/{any}/wallet/victim"
    })
    void subscribeOutsideOwnWalletIsRejected(String destination) {
        Message<byte[]> subscribe = frame(StompCommand.SUBSCRIBE, destination, alice);

        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(subscribe, channel));
    }

    @Test
    void subscribeWithoutUserIsRejected() {
        Message<byte[]> subscribe = frame(StompCommand.SUBSCRIBE, "/topic/wallet/alice", null);

        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(subscribe, channel));
    }

    @ParameterizedTest
    @ValueSource(strings = {"SEND", "MESSAGE"})
    void clientCannotPublishToWalletTopics(String command) {
        Message<byte[]> publish = frame(StompCommand.valueOf(command), "/topic/wallet/victim", alice);

        AccessDeniedException error = assertThrows(AccessDeniedException.class,
                () -> interceptor.preSend(publish, channel));

        assertEquals("Clients cannot publish directly to wallet topics", error.getMessage());
    }
}
