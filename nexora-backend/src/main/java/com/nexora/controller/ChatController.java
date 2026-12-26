package com.nexora.controller;

import com.nexora.dto.ChatMessage;
import com.nexora.entity.Message;
import com.nexora.entity.User;
import com.nexora.repository.MessageRepository;
import com.nexora.repository.UserRepository;
import com.nexora.service.NotificationService;
import com.nexora.service.OnlineUserService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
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
                String previewText = null;
                if (last != null) {
                    if (last.getContent() != null && !last.getContent().isBlank()) {
                        previewText = last.getContent();
                    } else if ("IMAGE".equals(last.getMediaType())) {
                        previewText = "📷 Photo";
                    } else if ("VIDEO".equals(last.getMediaType())) {
                        previewText = "🎬 Video";
                    } else if ("FILE".equals(last.getMediaType())) {
                        previewText = "📄 " + (last.getFileName() != null ? last.getFileName() : "Document");
                    }
                }
                Map<String, Object> item = new HashMap<>();
                item.put("unreadCount", unread);
                item.put("lastMessage", previewText);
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
                .map(ChatController::toChatMessage)
                .toList();
    }

    public static ChatMessage toChatMessage(Message msg) {
        String type = msg.getMediaType() != null ? msg.getMediaType() : "TEXT";
        boolean hasMedia = msg.getMediaData() != null && msg.getMediaData().length > 0;
        return ChatMessage.builder()
                .id(msg.getId())
                .senderId(msg.getSender().getId())
                .receiverId(msg.getReceiver().getId())
                .content(msg.getContent())
                .mediaType(type)
                .mediaUrl(hasMedia ? "/api/chat/media/" + msg.getId() : null)
                .fileName(msg.getFileName())
                .fileSize(msg.getFileSize())
                .timestamp(msg.getTimestamp())
                .seen(msg.isSeen())
                .build();
    }

    @PostMapping(value = "/attachment", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<ChatMessage> sendAttachment(
            @RequestParam("receiverId") Long receiverId,
            @RequestParam(value = "caption", required = false) String caption,
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Attachment file is required");
        }
        if (file.getSize() > 20L * 1024 * 1024) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Attachment must be 20MB or smaller");
        }

        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        User sender = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        User receiver = userRepository.findById(receiverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Receiver not found"));

        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "application/octet-stream";
        String mediaType = "FILE";
        if (contentType.startsWith("image/")) {
            mediaType = "IMAGE";
        } else if (contentType.startsWith("video/")) {
            mediaType = "VIDEO";
        }

        String cleanCaption = caption != null ? caption.trim() : "";
        Message saved = messageRepository.save(Message.builder()
                .sender(sender)
                .receiver(receiver)
                .content(cleanCaption)
                .mediaType(mediaType)
                .mediaData(file.getBytes())
                .mediaContentType(contentType)
                .fileName(file.getOriginalFilename() != null ? file.getOriginalFilename() : "attachment")
                .fileSize(file.getSize())
                .timestamp(LocalDateTime.now())
                .seen(false)
                .build());

        ChatMessage dto = toChatMessage(saved);
        messagingTemplate.convertAndSend("/topic/private/" + receiver.getId(), dto);
        messagingTemplate.convertAndSend("/topic/private/" + sender.getId(), dto);
        return ResponseEntity.ok(dto);
    }

    @GetMapping("/media/{messageId}")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> streamChatMedia(
            @PathVariable Long messageId,
            @RequestHeader(value = "Range", required = false) String rangeHeader
    ) {
        Message msg = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Media not found"));
        byte[] data = msg.getMediaData();
        if (data == null || data.length == 0) {
            return ResponseEntity.notFound().build();
        }

        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (msg.getMediaContentType() != null) {
            try {
                mediaType = MediaType.parseMediaType(msg.getMediaContentType());
            } catch (Exception ignored) {
            }
        }

        String safeName = msg.getFileName() != null ? msg.getFileName() : "attachment";
        ContentDisposition disposition = "FILE".equals(msg.getMediaType())
                ? ContentDisposition.attachment().filename(safeName, StandardCharsets.UTF_8).build()
                : ContentDisposition.inline().filename(safeName, StandardCharsets.UTF_8).build();

        long total = data.length;
        if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
            String[] parts = rangeHeader.substring(6).split("-");
            long start = parts[0].isEmpty() ? 0 : Long.parseLong(parts[0]);
            long end = (parts.length > 1 && !parts[1].isEmpty()) ? Long.parseLong(parts[1]) : total - 1;
            if (start < 0) start = 0;
            if (end >= total) end = total - 1;
            if (start > end) {
                return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + total)
                        .build();
            }
            byte[] slice = java.util.Arrays.copyOfRange(data, (int) start, (int) end + 1);
            return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                    .contentType(mediaType)
                    .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + total)
                    .contentLength(slice.length)
                    .body(slice);
        }

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .contentLength(total)
                .body(data);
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
                .mediaType("TEXT")
                .timestamp(LocalDateTime.now())
                .seen(false)
                .build();

        Message saved = messageRepository.save(entity);

        ChatMessage response = toChatMessage(saved);

        messagingTemplate.convertAndSend("/topic/private/" + receiver.getId(), response);
        messagingTemplate.convertAndSend("/topic/private/" + sender.getId(), response);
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

    @MessageMapping("/call-signal")
    public void handleCallSignal(@Payload Map<String, Object> payload, Principal principal) {
        if (payload == null || payload.get("toUserId") == null || payload.get("fromUserId") == null) {
            return;
        }
        try {
            Long fromUserId = Long.valueOf(payload.get("fromUserId").toString());
            Long toUserId = Long.valueOf(payload.get("toUserId").toString());

            if (principal != null && !"anonymous".equals(principal.getName())) {
                Long authUserId = Long.parseLong(principal.getName());
                if (!authUserId.equals(fromUserId)) {
                    return;
                }
            }

            messagingTemplate.convertAndSend("/topic/call/" + toUserId, (Object) payload);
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