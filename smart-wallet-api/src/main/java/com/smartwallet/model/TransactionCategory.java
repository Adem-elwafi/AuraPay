package com.smartwallet.model;

import java.util.Locale;

/**
 * Catégories par défaut. La colonne stocke une chaîne libre : les utilisateurs peuvent créer les leurs.
 */
public enum TransactionCategory {
    ALIMENTATION,
    TRANSPORT,
    LOISIRS,
    SHOPPING,
    REVENUS,
    CAFE,
    LOGEMENT,
    FACTURES,
    SANTE,
    AUTRE;

    public static final int MAX_LENGTH = 50;

    /**
     * Identifiant de catégorie canonique : sans espaces autour, en majuscules, {@code AUTRE} si absent.
     *
     * @throws IllegalArgumentException si l'identifiant dépasse {@link #MAX_LENGTH} caractères
     */
    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return AUTRE.name();
        }
        String category = raw.strip().toUpperCase(Locale.ROOT);
        if (category.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("Category cannot exceed " + MAX_LENGTH + " characters");
        }
        return category;
    }
}