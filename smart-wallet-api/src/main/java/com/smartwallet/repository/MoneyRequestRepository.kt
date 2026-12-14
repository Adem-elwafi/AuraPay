// kotlin
package com.smartwallet.repository

import com.smartwallet.model.MoneyRequest
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface MoneyRequestRepository : JpaRepository<MoneyRequest, Long> {
    fun findAllByUserIdOrderByCreatedAtDesc(userId: Long): List<MoneyRequest>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<MoneyRequest>

    fun deleteAllByUserId(userId: Long)
}
