package com.nexora.dto;

import lombok.*;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatMessage {

    private Long id; // ✅ MUST

    private Long senderId;
    private Long receiverId;
    private String content;

    private String mediaType;
    private String mediaUrl;
    private String fileName;
    private Long fileSize;

    private LocalDateTime timestamp;

    @Builder.Default
    private Boolean seen = false;

    @Builder.Default
    private Boolean edited = false;

    @Builder.Default
    private Boolean deletedForEveryone = false;

    private String eventType;

    private Long replyToId;
    private String replyToSenderName;
    private String replyToContent;
    private String replyToMediaType;
}