// kotlin
package com.smartwallet.repository

import com.smartwallet.model.AuditEvent
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository

@Repository
interface AuditEventRepository : JpaRepository<AuditEvent, Long> {
    fun findAllByUserIdOrderByCreatedAtDescIdDesc(userId: Long, pageable: Pageable): List<AuditEvent>
}
