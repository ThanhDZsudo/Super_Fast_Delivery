package com.superfast.delivery.repository;

import com.superfast.delivery.entity.AiChatMessageEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AiChatMessageRepository extends JpaRepository<AiChatMessageEntity, String> {
    List<AiChatMessageEntity> findBySessionKeyOrderByCreatedAtAsc(String sessionKey);
    void deleteBySessionKey(String sessionKey);
}
