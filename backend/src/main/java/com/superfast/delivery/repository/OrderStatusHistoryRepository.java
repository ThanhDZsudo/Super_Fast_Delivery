package com.superfast.delivery.repository;

import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface OrderStatusHistoryRepository extends JpaRepository<OrderStatusHistoryEntity, String> {
    List<OrderStatusHistoryEntity> findAllByOrderIdOrderByCreatedAtDesc(String orderId);
}
