package com.superfast.delivery.repository;

import com.superfast.delivery.entity.SavedAddressEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SavedAddressRepository extends JpaRepository<SavedAddressEntity, String> {
    List<SavedAddressEntity> findAllByCustomerIdOrderByDefaultAddressDescLabelAsc(String customerId);
}
