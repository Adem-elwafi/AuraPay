package com.smartwallet.security;

import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;

import java.security.Principal;

@Component
@RequiredArgsConstructor
public class JwtChannelInterceptor implements ChannelInterceptor {

    private static final String TOPIC_PREFIX = "/topic/";
    private static final String WALLET_TOPIC_PREFIX = "/topic/wallet/";
    // Caractères qui font d'une destination un motif Ant pour le SimpleBroker
    private static final String PATTERN_CHARS = "*#?{";

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor == null) {
            return message;
        }

        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
            accessor.setUser(authenticate(accessor.getFirstNativeHeader("Authorization")));
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            // Un utilisateur ne peut écouter que le topic de son propre wallet
            checkSubscription(accessor.getUser(), accessor.getDestination());
        } else if (SimpMessageType.MESSAGE.equals(accessor.getMessageType())) {
            // SEND (ou trame MESSAGE forgée) : seul le serveur publie sur les topics
            String destination = accessor.getDestination();
            if (destination != null && destination.startsWith(TOPIC_PREFIX)) {
                throw new AccessDeniedException("Clients cannot publish directly to wallet topics");
            }
        }
        return message;
    }

    private void checkSubscription(Principal user, String destination) {
        if (user == null) {
            throw new AccessDeniedException("Unauthenticated STOMP session");
        }
        if (destination == null) {
            return;
        }
        if (destination.chars().anyMatch(c -> PATTERN_CHARS.indexOf(c) >= 0)) {
            throw new AccessDeniedException("Wildcard subscriptions are not allowed");
        }
        if (destination.startsWith(TOPIC_PREFIX) && !destination.equals(WALLET_TOPIC_PREFIX + user.getName())) {
            throw new AccessDeniedException("Cannot subscribe to another user's wallet");
        }
    }

    private UsernamePasswordAuthenticationToken authenticate(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            throw new AccessDeniedException("Missing bearer token");
        }

        String jwt = authHeader.substring(7);
        try {
            String username = jwtService.extractUsername(jwt);
            UserDetails userDetails = this.userDetailsService.loadUserByUsername(username);

            if (!jwtService.isTokenValid(jwt, userDetails)) {
                throw new AccessDeniedException("Invalid token");
            }
            return new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
        } catch (JwtException | IllegalArgumentException | UsernameNotFoundException ex) {
            throw new AccessDeniedException("Invalid token");
        }
    }
}
