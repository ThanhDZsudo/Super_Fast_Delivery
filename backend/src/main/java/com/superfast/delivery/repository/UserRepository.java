package com.superfast.delivery.repository;

import com.superfast.delivery.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<UserEntity, String> {
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    Optional<UserEntity> findByPhone(String phone);
    Optional<UserEntity> findFirstBySuperAdminTrue();
    List<UserEntity> findAllByRole(String role);
    long countByRoleAndSuperAdminTrueAndAccountStatus(String role, String accountStatus);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByPhone(String phone);
}
