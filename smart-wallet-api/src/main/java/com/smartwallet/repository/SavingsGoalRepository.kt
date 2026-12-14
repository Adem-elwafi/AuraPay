// kotlin
package com.smartwallet.repository

import com.smartwallet.model.SavingsGoal
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface SavingsGoalRepository : JpaRepository<SavingsGoal, Long> {
    fun findAllByUserIdOrderByCreatedAtDesc(userId: Long): List<SavingsGoal>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<SavingsGoal>

    fun deleteAllByUserId(userId: Long)
}
