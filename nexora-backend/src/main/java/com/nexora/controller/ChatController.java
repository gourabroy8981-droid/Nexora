package com.nexora.controller;

import com.nexora.dto.ChatMessage;
import com.nexora.entity.Message;
import com.nexora.entity.User;
import com.nexora.repository.MessageRepository;
import com.nexora.repository.UserRepository;
import com.nexora.service.NotificationService;
import com.nexora.service.OnlineUserService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import org.springframework.transaction.annotation.Transactional;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/chat")
public class ChatController {

    private final SimpMessagingTemplate messagingTemplate;
    private final MessageRepository messageRepository;
    private final UserRepository userRepository;
    private final OnlineUserService onlineUserService;
    private final NotificationService notificationService;

    @GetMapping("/online-users")
    public Set<Long> getOnlineUsers() {
        return onlineUserService.getOnlineUsers();
    }

    @GetMapping("/summary")
    public Map<Long, Map<String, Object>> getChatSummary() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        User currentUser = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        Map<Long, Map<String, Object>> summary = new HashMap<>();
        List<User> others = userRepository.findAll()
                .stream()
                .filter(u -> u.isActive()
                        && !u.isDeleted()
                        && u.getRole() != com.nexora.entity.Role.ADMIN
                        && !u.getId().equals(currentUser.getId()))
                .toList();

        for (User other : others) {
            long unread = messageRepository.countBySender_IdAndReceiver_IdAndSeenFalse(other.getId(), currentUser.getId());
            List<Message> lastList = messageRepository.findLastMessage(currentUser.getId(), other.getId());
            Message last = lastList.isEmpty() ? null : lastList.get(0);

            if (unread > 0 || last != null) {
                Map<String, Object> item = new HashMap<>();
                item.put("unreadCount", unread);
                item.put("lastMessage", last != null ? last.getContent() : null);
                item.put("lastTimestamp", last != null ? last.getTimestamp() : null);
                summary.put(other.getId(), item);
            }
        }
        return summary;
    }

    // =========================
    // ✅ FETCH OLD MESSAGES
    // =========================
    @GetMapping("/messages/{user1}/{user2}")
    public List<ChatMessage> getChatMessages(
            @PathVariable Long user1,
            @PathVariable Long user2) {

        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        User currentUser = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        if (!currentUser.getId().equals(user1) && !currentUser.getId().equals(user2)) {
            throw new AccessDeniedException("You are not allowed to access these messages");
        }

        return messageRepository.findChatMessages(user1, user2)
                .stream()
                .map(msg -> ChatMessage.builder()
                        .id(msg.getId())
                        .senderId(msg.getSender().getId())
                        .receiverId(msg.getReceiver().getId())
                        .content(msg.getContent())
                        .timestamp(msg.getTimestamp())
                        .seen(msg.isSeen())
                        .build()
                )
                .toList();
    }

    // =========================
    // 📩 SEND MESSAGE
    // =========================
    @MessageMapping("/private-message")
    @Transactional
    public void sendPrivateMessage(@Payload ChatMessage message, Principal principal) {

        if (message == null ||
                message.getSenderId() == null ||
                message.getReceiverId() == null ||
                message.getContent() == null ||
                message.getContent().isBlank()) {
            return;
        }

        if (principal != null && !"anonymous".equals(principal.getName())) {
            try {
                Long authUserId = Long.parseLong(principal.getName());
                if (!authUserId.equals(message.getSenderId())) {
                    return;
                }
            } catch (NumberFormatException ignored) {
                return;
            }
        }

        User sender = userRepository.findById(message.getSenderId()).orElse(null);
        User receiver = userRepository.findById(message.getReceiverId()).orElse(null);

        if (sender == null || receiver == null) return;

        Message entity = Message.builder()
                .sender(sender)
                .receiver(receiver)
                .content(message.getContent())
                .timestamp(LocalDateTime.now())
                .seen(false)
                .build();

        Message saved = messageRepository.save(entity);

        ChatMessage response = ChatMessage.builder()
                .id(saved.getId())
                .senderId(sender.getId())
                .receiverId(receiver.getId())
                .content(saved.getContent())
                .timestamp(saved.getTimestamp())
                .seen(saved.isSeen())
                .build();

        messagingTemplate.convertAndSend("/topic/private/" + receiver.getId(), response);
        messagingTemplate.convertAndSend("/topic/private/" + sender.getId(), response);

        if (!sender.getId().equals(receiver.getId())) {
            String raw = saved.getContent() != null ? saved.getContent().trim() : "";
            String preview = raw.length() > 60 ? raw.substring(0, 60) + "..." : raw;
            notificationService.createNotification(
                    receiver,
                    sender.getName() + " sent you a message: \"" + preview + "\""
            );
        }
    }

    // =========================
    // 👁 SEEN (FINAL FIX)
    // =========================
    @MessageMapping("/seen")
    @Transactional
    public void markAsSeen(@Payload Map<String, Object> payload, Principal principal) {

        try {
            if (payload == null || payload.get("senderId") == null || payload.get("receiverId") == null) {
                return;
            }

            Long senderId = Long.valueOf(payload.get("senderId").toString());
            Long receiverId = Long.valueOf(payload.get("receiverId").toString());

            if (principal != null && !"anonymous".equals(principal.getName())) {
                Long authUserId = Long.parseLong(principal.getName());
                if (!authUserId.equals(receiverId)) {
                    return;
                }
            }

            // ✅ Update DB
            List<Message> messages = messageRepository
                    .findBySender_IdAndReceiver_IdAndSeenFalse(senderId, receiverId);

            for (Message msg : messages) {
                msg.setSeen(true);
            }

            messageRepository.saveAll(messages);

            // ✅ Create event
            ChatMessage seenEvent = ChatMessage.builder()
                    .senderId(senderId)
                    .receiverId(receiverId)
                    .seen(true)
                    .content(null)
                    .build();

            System.out.println("📤 SENDING SEEN EVENT");

            // 🔥 Send to BOTH (guaranteed delivery)
            messagingTemplate.convertAndSend("/topic/private/" + senderId, seenEvent);
            messagingTemplate.convertAndSend("/topic/private/" + receiverId, seenEvent);

        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    // =========================
    // ✍️ TYPING
    // =========================
    @MessageMapping("/typing")
    public void typing(@Payload Map<String, Object> payload, Principal principal) {
        if (payload == null || payload.get("senderId") == null || payload.get("receiverId") == null) {
            return;
        }
        try {
            Long senderId = Long.valueOf(payload.get("senderId").toString());
            Long receiverId = Long.valueOf(payload.get("receiverId").toString());
            boolean typing = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("typing", true)));

            if (principal != null && !"anonymous".equals(principal.getName())) {
                Long authUserId = Long.parseLong(principal.getName());
                if (!authUserId.equals(senderId)) {
                    return;
                }
            }

            messagingTemplate.convertAndSend(
                    "/topic/typing/" + receiverId,
                    (Object) Map.of("senderId", senderId, "typing", typing)
            );
        } catch (Exception ignored) {
        }
    }

    // =========================
    // 🟢 USER JOINED
    // =========================
    @MessageMapping("/user-joined")
    public void userJoined(@Payload String username) {
        messagingTemplate.convertAndSend("/topic/user-joined", username);
    }

    // =========================
    // 🔴 USER LEFT
    // =========================
    @MessageMapping("/user-left")
    public void userLeft(@Payload String username) {
        messagingTemplate.convertAndSend("/topic/user-left", username);
    }
}