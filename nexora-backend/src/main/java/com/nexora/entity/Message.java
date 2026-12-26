package com.nexora.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "message") // 🔥 MUST match your DB table
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Message {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receiver_id", nullable = false)
    private User receiver;

    @Column(nullable = false, length = 2000)
    private String content;

    @Builder.Default
    @Column(length = 20)
    private String mediaType = "TEXT";

    @JsonIgnore
    @Lob
    @Column(columnDefinition = "LONGBLOB")
    private byte[] mediaData;

    private String mediaContentType;

    private String fileName;

    private Long fileSize;

    @Column(nullable = false)
    private LocalDateTime timestamp;

    // 🔥 IMPORTANT FIX HERE
    @Column(name = "seen", nullable = false)
    private boolean seen;
}