// kotlin
package com.smartwallet.repository

import com.smartwallet.model.Card
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface CardRepository : JpaRepository<Card, Long> {
    fun findAllByUserIdOrderByCreatedAtDesc(userId: Long): List<Card>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<Card>

    fun findFirstByWalletIdOrderByCreatedAtDesc(walletId: Long): Optional<Card>

    fun deleteAllByUserId(userId: Long)
}
