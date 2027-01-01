package com.superfast.delivery.repository;

import com.superfast.delivery.entity.OrderEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<OrderEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM OrderEntity o WHERE o.id = :id")
    Optional<OrderEntity> findByIdForUpdate(@Param("id") String id);

    @Query("SELECT o.id FROM OrderEntity o WHERE LOWER(o.waybillCode) = LOWER(:waybillCode)")
    Optional<String> findIdByWaybillCodeIgnoreCase(@Param("waybillCode") String waybillCode);

    Optional<OrderEntity> findByWaybillCodeIgnoreCase(String waybillCode);
    List<OrderEntity> findAllByCustomerIdOrderByCreatedAtDesc(String customerId);
    boolean existsByWaybillCodeIgnoreCase(String waybillCode);
}
