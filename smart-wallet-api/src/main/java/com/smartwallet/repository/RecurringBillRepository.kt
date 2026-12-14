// kotlin
package com.smartwallet.repository

import com.smartwallet.model.RecurringBill
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface RecurringBillRepository : JpaRepository<RecurringBill, Long> {
    fun findAllByUserIdOrderByNextDueDateAsc(userId: Long): List<RecurringBill>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<RecurringBill>

    fun deleteAllByUserId(userId: Long)
}
