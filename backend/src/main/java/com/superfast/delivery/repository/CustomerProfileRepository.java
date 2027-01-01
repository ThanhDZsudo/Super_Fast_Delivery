package com.superfast.delivery.repository;

import com.superfast.delivery.entity.CustomerProfileEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface CustomerProfileRepository extends JpaRepository<CustomerProfileEntity, String> {
    Optional<CustomerProfileEntity> findByUserId(String userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CustomerProfileEntity c WHERE c.userId = :userId")
    Optional<CustomerProfileEntity> findByUserIdForUpdate(@Param("userId") String userId);
}
