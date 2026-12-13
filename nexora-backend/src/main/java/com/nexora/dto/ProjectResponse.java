package com.nexora.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
@AllArgsConstructor
public class ProjectResponse {

    private Long id;
    private String title;
    private String description;
    private String techStack;
    private String githubLink;
    private String liveDemoLink;
    private int likeCount;

    private Long ownerId;
    private String ownerName;
    private String ownerEmail;
    private String ownerProfileImage;
    private String image;
    private LocalDateTime createdAt;
    private boolean likedByCurrentUser;
    private boolean bookmarkedByCurrentUser;
}
