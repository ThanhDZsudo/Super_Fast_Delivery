package com.superfast.delivery.repository;

import com.superfast.delivery.entity.CustomerProfileEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface CustomerProfileRepository extends JpaRepository<CustomerProfileEntity, String> {
    Optional<CustomerProfileEntity> findByUserId(String userId);
}
