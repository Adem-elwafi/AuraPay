package com.smartwallet.service;

import com.smartwallet.dto.BeneficiaryRequest;
import com.smartwallet.dto.BeneficiaryResponse;
import com.smartwallet.dto.RecipientLookupResponse;
import com.smartwallet.model.Beneficiary;
import com.smartwallet.model.User;
import com.smartwallet.model.Wallet;
import com.smartwallet.repository.BeneficiaryRepository;
import com.smartwallet.repository.UserRepository;
import com.smartwallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class BeneficiaryService {

    private final BeneficiaryRepository beneficiaryRepository;
    private final UserRepository userRepository;
    private final WalletRepository walletRepository;

    @Transactional(readOnly = true)
    public List<BeneficiaryResponse> getBeneficiaries(String username) {
        User user = findUser(username);
        return beneficiaryRepository.findAllByUserIdOrderByFavoriteDescNameAsc(user.getId())
                .stream()
                .map(BeneficiaryResponse::fromEntity)
                .toList();
    }

    @Transactional
    public BeneficiaryResponse createBeneficiary(String username, BeneficiaryRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Beneficiary request is required");
        }
        if (request.name() == null || request.name().isBlank()) {
            throw new IllegalArgumentException("Beneficiary name is required");
        }
        if (request.accountNumber() == null || request.accountNumber().isBlank()) {
            throw new IllegalArgumentException("Account number is required");
        }

        User user = findUser(username);
        String normalizedAccount = normalizeAccountNumber(request.accountNumber());

        if (beneficiaryRepository.findByUserIdAndAccountNumber(user.getId(), normalizedAccount).isPresent()) {
            throw new IllegalArgumentException("Beneficiary with this account number already exists");
        }

        Beneficiary beneficiary = Beneficiary.builder()
                .user(user)
                .name(request.name().strip())
                .accountNumber(normalizedAccount)
                .handle(trimToNull(request.handle()))
                .email(trimToNull(request.email()))
                .phone(trimToNull(request.phone()))
                .favorite(Boolean.TRUE.equals(request.favorite()))
                .build();

        return BeneficiaryResponse.fromEntity(beneficiaryRepository.save(beneficiary));
    }

    @Transactional
    public void deleteBeneficiary(String username, Long id) {
        if (id == null) {
            throw new IllegalArgumentException("Beneficiary id is required");
        }
        User user = findUser(username);
        Beneficiary beneficiary = beneficiaryRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("Beneficiary not found"));
        beneficiaryRepository.delete(beneficiary);
    }

    @Transactional(readOnly = true)
    public RecipientLookupResponse lookupRecipient(String username, String query) {
        User caller = findUser(username);
        if (query == null || query.isBlank()) {
            throw new IllegalArgumentException("Search query is required");
        }

        String trimmed = query.strip();
        String normalizedAccount = normalizeAccountNumber(trimmed);
        Wallet matchedWallet = walletRepository.findByAccountNumber(normalizedAccount).orElse(null);
        if (matchedWallet != null && matchedWallet.getUser() != null
                && !matchedWallet.getUser().getId().equals(caller.getId())) {
            User target = matchedWallet.getUser();
            return new RecipientLookupResponse(
                    matchedWallet.getAccountNumber(),
                    target.getFullName(),
                    target.getUsername()
            );
        }

        String normalizedHandle = trimmed.startsWith("@") ? trimmed.substring(1).strip() : trimmed;
        if (!normalizedHandle.isEmpty()) {
            User target = userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase(normalizedHandle, trimmed)
                    .orElse(null);
            if (target != null && !target.getId().equals(caller.getId())) {
                Wallet targetWallet = walletRepository.findByUserId(target.getId()).orElse(null);
                if (targetWallet != null) {
                    return new RecipientLookupResponse(
                            targetWallet.getAccountNumber(),
                            target.getFullName(),
                            target.getUsername()
                    );
                }
            }
        }

        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Recipient not found");
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    private static String normalizeAccountNumber(String raw) {
        return raw.strip().replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
    }

    private static String trimToNull(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return raw.strip();
    }
}
