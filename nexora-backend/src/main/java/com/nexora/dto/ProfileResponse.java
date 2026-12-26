package com.nexora.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@AllArgsConstructor
public class ProfileResponse {

    private Long id;
    private String name;
    private String bio;
    private String headline;
    private String availabilityStatus;
    private String bannerTheme;
    private String githubLink;
    private String portfolioLink;

    private int devScore;
    private String badge;
    private int rank;

    private long followers;
    private long following;
    private long projects;
    private long totalLikesReceived;

    private String mobile;
    private String profileImage;
    private LocalDateTime createdAt;

    private boolean followingUser; // ✅ rename
}