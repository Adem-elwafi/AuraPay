// kotlin
package com.smartwallet.repository

import com.smartwallet.model.CategorizationRule
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface CategorizationRuleRepository : JpaRepository<CategorizationRule, Long> {
    fun findAllByUserIdOrderByPriorityAscIdAsc(userId: Long): List<CategorizationRule>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<CategorizationRule>

    fun deleteAllByUserId(userId: Long)
}
