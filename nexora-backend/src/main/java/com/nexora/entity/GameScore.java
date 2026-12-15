package com.nexora.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "game_scores",
        uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "game_slug"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GameScore {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "game_slug", nullable = false, length = 50)
    private String gameSlug;

    @Builder.Default
    @Column(nullable = false)
    private int highScore = 0;

    @Builder.Default
    @Column(nullable = false)
    private int gamesPlayed = 0;

    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() {
        updatedAt = LocalDateTime.now();
    }
}
