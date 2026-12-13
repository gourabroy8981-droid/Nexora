package com.nexora.service;

import com.nexora.entity.User;
import com.nexora.enums.ActivityType;
import com.nexora.enums.BadgeLevel;
import com.nexora.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class DevScoreService {

    private final UserRepository userRepository;
    private final ActivityService activityService;
    private final NotificationService notificationService;

    // 🔹 Add points to a user (MAIN METHOD)
    public void addPoints(User user, int points) {
        int current = user.getDevScore() != null ? user.getDevScore() : 0;
        int newScore = Math.max(0, current + points);
        BadgeLevel oldBadge = user.getBadge() != null ? user.getBadge() : BadgeLevel.NONE;
        BadgeLevel newBadge = getBadgeLevel(newScore);

        user.setDevScore(newScore);
        user.setBadge(newBadge);
        userRepository.save(user);

        if (newBadge.ordinal() > oldBadge.ordinal()) {
            activityService.log(
                    user,
                    ActivityType.BADGE_EARNED,
                    user.getId(),
                    user.getName() + " earned the " + newBadge.name() + " badge!"
            );
            notificationService.createNotification(
                    user,
                    "Congratulations! You earned the " + newBadge.name() + " badge 🏅"
            );
        }
    }

    // 🔹 Subtract points safely (e.g. when unliking a project)
    public void subtractPoints(User user, int points) {
        int current = user.getDevScore() != null ? user.getDevScore() : 0;
        int newScore = Math.max(0, current - points);
        user.setDevScore(newScore);
        user.setBadge(getBadgeLevel(newScore));
        userRepository.save(user);
    }

    // 🔹 Add points using userId
    public void addPoints(Long userId, int points) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        addPoints(user, points);
    }

    // 🔹 Get current DevScore
    public int getDevScore(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        return user.getDevScore() != null ? user.getDevScore() : 0;
    }

    // 🔹 Get Badge Level based on score
    private BadgeLevel getBadgeLevel(int devScore) {
        if (devScore >= 200) {
            return BadgeLevel.GOLD;
        } else if (devScore >= 100) {
            return BadgeLevel.SILVER;
        } else if (devScore >= 50) {
            return BadgeLevel.BRONZE;
        } else {
            return BadgeLevel.NONE;
        }
    }

    // 🔄 Recalculate badge manually (for data correction)
    public void recalculateBadge(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        int score = user.getDevScore() != null ? user.getDevScore() : 0;
        user.setBadge(getBadgeLevel(score));
        userRepository.save(user);
    }
}
