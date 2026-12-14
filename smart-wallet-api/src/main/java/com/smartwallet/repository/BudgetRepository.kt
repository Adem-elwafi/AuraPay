// kotlin
package com.smartwallet.repository

import com.smartwallet.model.Budget
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface BudgetRepository : JpaRepository<Budget, Long> {
    fun findAllByUserIdAndMonthYearOrderByCategoryAsc(userId: Long, monthYear: String): List<Budget>

    fun findAllByUserIdOrderByMonthYearDescCategoryAsc(userId: Long): List<Budget>

    fun findByUserIdAndCategoryAndMonthYear(userId: Long, category: String, monthYear: String): Optional<Budget>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<Budget>

    fun deleteAllByUserId(userId: Long)
}
