package com.smartwallet.service;

import com.smartwallet.dto.CategorizationRuleRequest;
import com.smartwallet.dto.CategorizationRuleResponse;
import com.smartwallet.model.CategorizationRule;
import com.smartwallet.model.User;
import com.smartwallet.repository.CategorizationRuleRepository;
import com.smartwallet.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CategorizationRuleServiceTest {

    @Mock
    private CategorizationRuleRepository categorizationRuleRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private CategorizationRuleService categorizationRuleService;

    private final User alice = User.builder().id(10L).username("alice").email("alice@smartwallet.com").build();

    @Test
    void createToggleAndDeleteRule() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(categorizationRuleRepository.save(any(CategorizationRule.class))).thenAnswer(inv -> {
            CategorizationRule r = inv.getArgument(0);
            if (r.getId() == null) {
                r.setId(3L);
            }
            return r;
        });

        CategorizationRuleResponse created = categorizationRuleService.createRule("alice",
                new CategorizationRuleRequest(" starbucks ", " cafe ", null, null));

        assertEquals(3L, created.id());
        assertEquals("starbucks", created.pattern());
        assertEquals("CAFE", created.category());
        assertEquals(10, created.priority());
        assertTrue(created.enabled());

        CategorizationRule entity = CategorizationRule.builder()
                .id(3L).user(alice).pattern("starbucks").category("CAFE").priority(10).enabled(true).build();
        when(categorizationRuleRepository.findByIdAndUserId(3L, 10L)).thenReturn(Optional.of(entity));
        when(categorizationRuleRepository.findAllByUserIdOrderByPriorityAscIdAsc(10L)).thenReturn(List.of(entity));

        assertEquals(1, categorizationRuleService.getRules("alice").size());

        CategorizationRuleResponse toggled = categorizationRuleService.toggleRule("alice", 3L);
        assertFalse(toggled.enabled());

        categorizationRuleService.deleteRule("alice", 3L);
        verify(categorizationRuleRepository).delete(entity);
    }

    @Test
    void rejectsInvalidPatternPriorityAndMissingRule() {
        assertThrows(IllegalArgumentException.class, () ->
                categorizationRuleService.createRule("alice", new CategorizationRuleRequest("  ", "CAFE", 1, true)));
        assertThrows(IllegalArgumentException.class, () ->
                categorizationRuleService.createRule("alice", new CategorizationRuleRequest("uber", "TRANSPORT", -1, true)));

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(categorizationRuleRepository.findByIdAndUserId(99L, 10L)).thenReturn(Optional.empty());
        assertThrows(IllegalArgumentException.class, () -> categorizationRuleService.deleteRule("alice", 99L));
        assertThrows(IllegalArgumentException.class, () -> categorizationRuleService.toggleRule("alice", 99L));
    }
}
