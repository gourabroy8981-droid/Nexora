package com.nexora.controller;

import com.nexora.dto.ActivityResponse;
import com.nexora.entity.User;
import com.nexora.repository.ActivityRepository;
import com.nexora.repository.FollowRepository;
import com.nexora.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@RestController
@RequestMapping("/api/activity")
@RequiredArgsConstructor
public class ActivityController {

    private final ActivityRepository activityRepository;
    private final FollowRepository followRepository;
    private final UserRepository userRepository;

    @GetMapping
    public ResponseEntity<List<ActivityResponse>> getFeed() {

        String email = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        List<Long> actorIds = new ArrayList<>(followRepository.findFollowingUserIds(user.getId()));
        actorIds.add(user.getId());

        List<ActivityResponse> feed = activityRepository.findByActorIdInOrderByCreatedAtDesc(actorIds)
                .stream()
                .map(activity -> ActivityResponse.builder()
                        .id(activity.getId())
                        .type(activity.getType())
                        .referenceId(activity.getReferenceId())
                        .description(activity.getDescription())
                        .createdAt(activity.getCreatedAt())
                        .actor(activity.getActor() != null
                                ? ActivityResponse.ActorDto.builder()
                                        .id(activity.getActor().getId())
                                        .name(activity.getActor().getName())
                                        .profileImage(activity.getActor().getProfileImage())
                                        .build()
                                : null)
                        .build())
                .toList();

        return ResponseEntity.ok(feed);
    }
}