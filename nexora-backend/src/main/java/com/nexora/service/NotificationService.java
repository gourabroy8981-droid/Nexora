package com.nexora.service;

import com.nexora.dto.NotificationResponse;
import com.nexora.entity.Notification;
import com.nexora.entity.User;
import com.nexora.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final SimpMessagingTemplate messagingTemplate;

    // 🔔 Create Notification (Follow, Like, etc.)
    public void createNotification(User receiver, String message) {
        createNotification(receiver, message, null);
    }

    public void createNotification(User receiver, String message, String targetUrl) {

        Notification notification = Notification.builder()
                .receiver(receiver)
                .message(message)
                .targetUrl(targetUrl)
                .isRead(false)
                .createdAt(LocalDateTime.now())
                .build();

        // ✅ Save to DB
        Notification saved = notificationRepository.save(notification);

        NotificationResponse payload = toResponse(saved);

        // ✅ Send real-time update via WebSocket
        messagingTemplate.convertAndSend(
                "/topic/notifications/" + receiver.getId(),
                payload
        );
    }

    // 📩 Get Notifications (Secure - logged-in user only)
    public List<NotificationResponse> getCurrentUserNotifications() {

        String email = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        return notificationRepository
                .findByReceiverEmailOrderByCreatedAtDesc(email)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    // 🔢 Get Unread Count (Secure - logged-in user only)
    public long getCurrentUserUnreadCount() {

        String email = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        return notificationRepository
                .countByReceiverEmailAndIsReadFalse(email);
    }

    // ✅ Mark as Read
    public void markAsRead(Long notificationId) {

        String email = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found"));

        if (notification.getReceiver() == null || !notification.getReceiver().getEmail().equals(email)) {
            throw new AccessDeniedException("You are not allowed to update this notification");
        }

        notification.setRead(true);
        notificationRepository.save(notification);
    }

    public void markAllAsRead() {
        String email = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        List<Notification> unread = notificationRepository.findByReceiverEmailAndIsReadFalse(email);
        if (unread.isEmpty()) {
            return;
        }
        for (Notification n : unread) {
            n.setRead(true);
        }
        notificationRepository.saveAll(unread);
    }

    private NotificationResponse toResponse(Notification notification) {
        return NotificationResponse.builder()
                .id(notification.getId())
                .message(notification.getMessage())
                .targetUrl(notification.getTargetUrl())
                .read(notification.isRead())
                .createdAt(notification.getCreatedAt())
                .build();
    }
}