// kotlin
package com.smartwallet.repository

import com.smartwallet.model.Transaction
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import org.springframework.stereotype.Repository
import java.math.BigDecimal
import java.time.LocalDateTime
import java.util.Optional

@Repository
interface TransactionRepository : JpaRepository<Transaction, Long> {
    /**
     * Récupère toutes les transactions d'un portefeuille (envoyées ou reçues)
     * @param walletId L'ID du portefeuille
     * @return La liste des transactions impliquant ce portefeuille
     */
    @Query("""
        SELECT t FROM Transaction t 
        LEFT JOIN t.receiverWallet rw
        WHERE t.senderWallet.id = :walletId OR rw.id = :walletId
        ORDER BY t.timestamp DESC
    """)
    fun findAllByWalletId(@Param("walletId") walletId: Long): List<Transaction>

    /**
     * Récupère les transactions envoyées par un portefeuille
     * @param walletId L'ID du portefeuille
     * @return La liste des transactions envoyées
     */
    fun findBySenderWalletIdOrderByTimestampDesc(walletId: Long): List<Transaction>

    /**
     * Récupère les transactions reçues par un portefeuille
     * @param walletId L'ID du portefeuille
     * @return La liste des transactions reçues
     */
    fun findByReceiverWalletIdOrderByTimestampDesc(walletId: Long): List<Transaction>

    /**
     * Verrouille la ligne (SELECT ... FOR UPDATE) et lit son état committé,
     * même si la transaction a déjà été chargée dans le contexte de persistance.
     */
    @Query(value = "SELECT id FROM transactions WHERE id = :id FOR UPDATE", nativeQuery = true)
    fun lockById(@Param("id") id: Long): Optional<Long>

    /**
     * Page de transactions par curseur (keyset) : les plus récentes d'abord, l'ID départageant les ex æquo.
     * Les paramètres nuls désactivent le filtre correspondant.
     */
    @Query("""
        SELECT t FROM Transaction t
        LEFT JOIN t.receiverWallet rw
        WHERE (t.senderWallet.id = :walletId OR rw.id = :walletId)
          AND (:category IS NULL OR UPPER(t.category) = UPPER(:category))
          AND (:type IS NULL OR t.type = :type)
          AND (:q IS NULL OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(t.category) LIKE LOWER(CONCAT('%', :q, '%')))
          AND (:cursorTs IS NULL OR t.timestamp < :cursorTs
               OR (t.timestamp = :cursorTs AND (:cursorId IS NULL OR t.id < :cursorId)))
        ORDER BY t.timestamp DESC, t.id DESC
    """)
    fun findPageByWalletId(
        @Param("walletId") walletId: Long,
        @Param("cursorTs") cursorTs: LocalDateTime?,
        @Param("cursorId") cursorId: Long?,
        @Param("category") category: String?,
        @Param("type") type: Transaction.TransactionType?,
        @Param("q") q: String?,
        pageable: Pageable
    ): List<Transaction>

    /** Nombre total de transactions correspondant aux filtres de [findPageByWalletId], curseur exclu. */
    @Query("""
        SELECT COUNT(t) FROM Transaction t
        LEFT JOIN t.receiverWallet rw
        WHERE (t.senderWallet.id = :walletId OR rw.id = :walletId)
          AND (:category IS NULL OR UPPER(t.category) = UPPER(:category))
          AND (:type IS NULL OR t.type = :type)
          AND (:q IS NULL OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(t.category) LIKE LOWER(CONCAT('%', :q, '%')))
    """)
    fun countFilteredByWalletId(
        @Param("walletId") walletId: Long,
        @Param("category") category: String?,
        @Param("type") type: Transaction.TransactionType?,
        @Param("q") q: String?
    ): Long

    /** Total des entrées sur [start, end[ : dépôts et virements reçus. */
    @Query("""
        SELECT COALESCE(SUM(t.amount), 0) FROM Transaction t
        LEFT JOIN t.receiverWallet rw
        WHERE rw.id = :walletId
          AND (t.senderWallet IS NULL OR t.senderWallet.id <> :walletId
               OR t.type = com.smartwallet.model.Transaction.TransactionType.CREDIT)
          AND t.timestamp >= :start AND t.timestamp < :end
    """)
    fun sumIncomingBetween(
        @Param("walletId") walletId: Long,
        @Param("start") start: LocalDateTime,
        @Param("end") end: LocalDateTime
    ): BigDecimal

    /** Total des sorties sur [start, end[ : dépenses et virements envoyés. */
    @Query("""
        SELECT COALESCE(SUM(t.amount), 0) FROM Transaction t
        LEFT JOIN t.receiverWallet rw
        WHERE t.senderWallet.id = :walletId
          AND (rw IS NULL OR rw.id <> :walletId
               OR (rw.id = :walletId AND t.type = com.smartwallet.model.Transaction.TransactionType.DEBIT))
          AND t.timestamp >= :start AND t.timestamp < :end
    """)
    fun sumOutgoingBetween(
        @Param("walletId") walletId: Long,
        @Param("start") start: LocalDateTime,
        @Param("end") end: LocalDateTime
    ): BigDecimal

    /** Transactions du portefeuille sur [start, end[, les plus anciennes d'abord. */
    @Query("""
        SELECT t FROM Transaction t
        LEFT JOIN t.receiverWallet rw
        WHERE (t.senderWallet.id = :walletId OR rw.id = :walletId)
          AND t.timestamp >= :start AND t.timestamp < :end
        ORDER BY t.timestamp ASC, t.id ASC
    """)
    fun findByWalletIdAndTimestampBetween(
        @Param("walletId") walletId: Long,
        @Param("start") start: LocalDateTime,
        @Param("end") end: LocalDateTime
    ): List<Transaction>

    fun findByIdempotencyKey(idempotencyKey: String): Optional<Transaction>

    @Query("""
        SELECT COALESCE(SUM(
            CASE WHEN (rw.id = :walletId AND (sw IS NULL OR sw.id <> :walletId OR t.type = com.smartwallet.model.Transaction.TransactionType.CREDIT))
                 THEN t.amount
                 ELSE -t.amount
            END
        ), 0)
        FROM Transaction t
        LEFT JOIN t.receiverWallet rw
        LEFT JOIN t.senderWallet sw
        WHERE sw.id = :walletId OR rw.id = :walletId
    """)
    fun sumAllSignedByWalletId(@Param("walletId") walletId: Long): BigDecimal

    @Modifying
    @Query("DELETE FROM Transaction t WHERE t.senderWallet.id = :walletId OR t.receiverWallet.id = :walletId")
    fun deleteAllByWalletId(@Param("walletId") walletId: Long)
}
