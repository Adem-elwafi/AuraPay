package com.smartwallet.service;

import com.smartwallet.dto.CategorizationRuleRequest;
import com.smartwallet.dto.CategorizationRuleResponse;
import com.smartwallet.model.CategorizationRule;
import com.smartwallet.model.TransactionCategory;
import com.smartwallet.model.User;
import com.smartwallet.repository.CategorizationRuleRepository;
import com.smartwallet.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CategorizationRuleService {

    private final CategorizationRuleRepository categorizationRuleRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<CategorizationRuleResponse> getRules(String username) {
        User user = findUser(username);
        return categorizationRuleRepository.findAllByUserIdOrderByPriorityAscIdAsc(user.getId())
                .stream()
                .map(CategorizationRuleResponse::fromEntity)
                .toList();
    }

    @Transactional
    public CategorizationRuleResponse createRule(String username, CategorizationRuleRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Categorization rule request is required");
        }
        if (request.pattern() == null || request.pattern().isBlank()) {
            throw new IllegalArgumentException("Pattern is required");
        }
        String pattern = request.pattern().strip();
        if (pattern.length() > 255) {
            throw new IllegalArgumentException("Pattern cannot exceed 255 characters");
        }
        int priority = request.priority() != null ? request.priority() : 10;
        if (priority < 0) {
            throw new IllegalArgumentException("Priority must be non-negative");
        }

        User user = findUser(username);
        String category = TransactionCategory.normalize(request.category());

        CategorizationRule rule = CategorizationRule.builder()
                .user(user)
                .pattern(pattern)
                .category(category)
                .priority(priority)
                .enabled(request.enabled() == null || request.enabled())
                .build();

        return CategorizationRuleResponse.fromEntity(categorizationRuleRepository.save(rule));
    }

    @Transactional
    public CategorizationRuleResponse toggleRule(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Rule id is required");
        }
        User user = findUser(username);
        CategorizationRule rule = categorizationRuleRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Categorization rule not found"));
        rule.setEnabled(!rule.isEnabled());
        return CategorizationRuleResponse.fromEntity(categorizationRuleRepository.save(rule));
    }

    @Transactional
    public void deleteRule(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Rule id is required");
        }
        User user = findUser(username);
        CategorizationRule rule = categorizationRuleRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Categorization rule not found"));
        categorizationRuleRepository.delete(rule);
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }
}
