package com.nexora.controller;

import com.nexora.dto.ChatMessage;
import com.nexora.entity.User;
import com.nexora.repository.MessageRepository;
import com.nexora.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/message")
@RequiredArgsConstructor
public class MessageController {

    private final MessageRepository messageRepository;
    private final UserRepository userRepository;

    @GetMapping("/chat/{senderId}/{receiverId}")
    public List<ChatMessage> getChat(
            @PathVariable Long senderId,
            @PathVariable Long receiverId) {

        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        User currentUser = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        if (!currentUser.getId().equals(senderId) && !currentUser.getId().equals(receiverId)) {
            throw new AccessDeniedException("You are not allowed to access these messages");
        }

        return messageRepository.findChatMessages(senderId, receiverId)
                .stream()
                .map(msg -> ChatMessage.builder()
                        .id(msg.getId())
                        .senderId(msg.getSender().getId())
                        .receiverId(msg.getReceiver().getId())
                        .content(msg.getContent())
                        .timestamp(msg.getTimestamp())
                        .seen(msg.isSeen())
                        .build())
                .toList();
    }
}