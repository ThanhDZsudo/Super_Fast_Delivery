package com.superfast.delivery.repository;

import com.superfast.delivery.entity.SavedAddressEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavedAddressRepository extends JpaRepository<SavedAddressEntity, String> {
}
