package com.nexora.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.nexora.enums.BadgeLevel;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // =========================
    // BASIC INFO
    // =========================
    @Column(nullable = false)
    private String name;

    @Column(unique = true, nullable = false)
    private String email;

    @JsonIgnore
    @Column(nullable = false)
    private String password;

    @Column(length = 500)
    private String bio;

    @Column(length = 120)
    private String headline;

    @Column(length = 30)
    private String availabilityStatus;

    @Column(length = 30)
    private String bannerTheme;

    private String githubLink;

    private String portfolioLink;

    private String mobile;

    private String profileImage; // store filename or DB image path

    @JsonIgnore
    @Lob
    @Column(columnDefinition = "LONGBLOB")
    private byte[] imageData;

    private String imageContentType;

    @JsonIgnore
    private String otp;
    @JsonIgnore
    private LocalDateTime otpExpiry;

    // =========================
    // 🔐 ROLE (UPDATED)
    // =========================
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    // =========================
    // 🛡️ SECURITY FIELDS
    // =========================
    @Builder.Default
    @Column(nullable = false)
    private boolean isActive = true;

    @Builder.Default
    @Column(nullable = false)
    private boolean isLocked = false;

    @Builder.Default
    @Column(nullable = false)
    private boolean emailVerified = true;

    // =========================
    // SOFT DELETE FLAG
    // =========================
    @Builder.Default
    @Column(nullable = false)
    private boolean deleted = false; // false = active, true = soft-deleted

    // =========================
    // 📊 DEV METRICS
    // =========================
    @Builder.Default
    private Integer devScore = 0;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BadgeLevel badge = BadgeLevel.NONE;

    // =========================
    // ⏱️ TIMESTAMPS
    // =========================
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    // =========================
    // 🔗 RELATIONS
    // =========================
    @JsonIgnore
    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<UserSkill> skills;

    @JsonIgnore
    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<com.nexora.entity.Endorsement> endorsements;

    // =========================
    // 🔁 AUTO TIMESTAMPS
    // =========================
    @PrePersist
    public void onCreate() {
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();

        if (this.badge == null) {
            this.badge = BadgeLevel.NONE;
        }

        if (this.role == null) {
            this.role = Role.USER; // default role
        }
    }

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}