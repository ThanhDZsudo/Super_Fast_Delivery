package com.superfast.delivery.repository;

import com.superfast.delivery.entity.OrderEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<OrderEntity, String> {
    Optional<OrderEntity> findByWaybillCodeIgnoreCase(String waybillCode);
    List<OrderEntity> findAllByCustomerIdOrderByCreatedAtDesc(String customerId);
    boolean existsByWaybillCodeIgnoreCase(String waybillCode);
}
