// kotlin
package com.smartwallet.repository

import com.smartwallet.model.Beneficiary
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.Optional

@Repository
interface BeneficiaryRepository : JpaRepository<Beneficiary, Long> {
    fun findAllByUserIdOrderByFavoriteDescNameAsc(userId: Long): List<Beneficiary>

    fun findByIdAndUserId(id: Long, userId: Long): Optional<Beneficiary>

    fun findByUserIdAndAccountNumber(userId: Long, accountNumber: String): Optional<Beneficiary>

    fun deleteAllByUserId(userId: Long)
}
