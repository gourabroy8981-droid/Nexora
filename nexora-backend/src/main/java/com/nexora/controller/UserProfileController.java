package com.nexora.controller;

import com.nexora.dto.*;
import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import com.nexora.service.DevScoreService;
import com.nexora.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserProfileController {

    private final DevScoreService devScoreService;
    private final UserService userService;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;

    // =========================
    // LOGIN USER
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@RequestBody LoginRequest request) {

        LoginResponse response = userService.login(request);

        return ResponseEntity.ok(response);
    }

    // =========================
    // Update DevScore
    // =========================
    @PostMapping("/{userId}/update-devscore")
    public ResponseEntity<?> updateDevScore(@PathVariable Long userId) {

        int score = devScoreService.getDevScore(userId);

        Map<String, Object> response = new HashMap<>();
        response.put("message", "DevScore fetched successfully");
        response.put("devScore", score);

        return ResponseEntity.ok(response);
    }

    // =========================
    // Follow User
    // =========================
    @PostMapping("/{followerId}/follow/{followingId}")
    public String followUser(@PathVariable Long followerId,
                             @PathVariable Long followingId) {

        return userService.followUser(followerId, followingId);
    }

    // =========================
    // Leaderboard
    // =========================
    @GetMapping("/leaderboard")
    public ResponseEntity<List<LeaderboardResponse>> getLeaderboard() {

        return ResponseEntity.ok(userService.getTopUsers());
    }

    // =========================
    // Recalculate Badge
    // =========================
    @PostMapping("/{userId}/recalculate-badge")
    public ResponseEntity<String> recalculateBadge(@PathVariable Long userId) {

        devScoreService.recalculateBadge(userId);

        return ResponseEntity.ok("Badge recalculated successfully");
    }

    // =========================
    // Get Profile
    // =========================
    @GetMapping("/{userId}/profile")
    public ResponseEntity<ProfileResponse> getUserProfile(@PathVariable Long userId) {

        return ResponseEntity.ok(userService.getUserProfile(userId));
    }

    @GetMapping("/{userId}/image")
    public ResponseEntity<byte[]> getUserImage(@PathVariable Long userId) {
        User user = userService.getUserWithImage(userId);
        MediaType mediaType = MediaType.IMAGE_JPEG;
        if (user.getImageContentType() != null && !user.getImageContentType().isBlank()) {
            try {
                mediaType = MediaType.parseMediaType(user.getImageContentType());
            } catch (Exception ignored) {
                mediaType = MediaType.IMAGE_JPEG;
            }
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(10)).cachePublic())
                .body(user.getImageData());
    }

    @GetMapping("/me")
    public ResponseEntity<ProfileResponse> getCurrentUserProfile() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return ResponseEntity.ok(userService.getUserProfileByEmail(email));
    }

    // =========================
    // Get Profile by Email
    // =========================
    @GetMapping("/email/{email}")
    public ResponseEntity<ProfileResponse> getProfileByEmail(@PathVariable String email) {

        return ResponseEntity.ok(userService.getUserProfileByEmail(email));
    }

    // =========================
    // Unfollow User
    // =========================
    @DeleteMapping("/{followerId}/unfollow/{followingId}")
    public ResponseEntity<String> unfollowUser(
            @PathVariable Long followerId,
            @PathVariable Long followingId) {

        return ResponseEntity.ok(
                userService.unfollowUser(followerId, followingId)
        );
    }

    // =========================
    // Suggested Developers
    // =========================
    @GetMapping("/{userId}/suggested")
    public ResponseEntity<List<SuggestedUserResponse>> getSuggestedDevelopers(
            @PathVariable Long userId) {

        return ResponseEntity.ok(
                userService.getSuggestedDevelopers(userId)
        );
    }

    @GetMapping("/{userId}/developers")
    public ResponseEntity<List<SuggestedUserResponse>> getDeveloperDirectory(
            @PathVariable Long userId) {

        return ResponseEntity.ok(
                userService.getDeveloperDirectory(userId)
        );
    }

    @GetMapping("/{userId}/followers")
    public ResponseEntity<List<SuggestedUserResponse>> getFollowers(@PathVariable Long userId) {
        return ResponseEntity.ok(userService.getFollowers(userId));
    }

    @GetMapping("/{userId}/following")
    public ResponseEntity<List<SuggestedUserResponse>> getFollowing(@PathVariable Long userId) {
        return ResponseEntity.ok(userService.getFollowing(userId));
    }

    // =========================
    // Update Profile ✅ FIXED HERE ONLY
    // =========================
    // =========================
// Update Profile ✅ FIXED HERE ONLY
// =========================
    @PutMapping(value = "/profile", consumes = "multipart/form-data")
    public ResponseEntity<String> updateProfile(
            @RequestParam(value = "mobile", required = false) String mobile,
            @RequestParam(value = "bio", required = false) String bio,
            @RequestParam(value = "githubLink", required = false) String githubLink,
            @RequestParam(value = "portfolioLink", required = false) String portfolioLink,
            @RequestParam(value = "headline", required = false) String headline,
            @RequestParam(value = "availabilityStatus", required = false) String availabilityStatus,
            @RequestParam(value = "bannerTheme", required = false) String bannerTheme,
            @RequestParam(value = "file", required = false) MultipartFile file
    ) {
        return ResponseEntity.ok(
                userService.updateProfile(mobile, bio, githubLink, portfolioLink, headline, availabilityStatus, bannerTheme, file)
        );
    }
    // =========================
    // Get All Users (FOR CHAT)
    // =========================
    @GetMapping("/all")
    public ResponseEntity<List<UserResponse>> getAllUsers() {

        return ResponseEntity.ok(
                userService.getAllUsers()
        );
    }

    @GetMapping("/me/dashboard-summary")
    public ResponseEntity<Map<String, Object>> getMyDashboardSummary() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        Long uid = user.getId();
        Long postsCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM posts WHERE user_id = ?", Long.class, uid);
        Long skillsCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_skills WHERE user_id = ?", Long.class, uid);
        Long unreadNotifications = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification WHERE receiver_id = ? AND is_read = false", Long.class, uid);
        Integer topGameScore = jdbcTemplate.queryForObject(
                "SELECT COALESCE(MAX(high_score), 0) FROM game_scores WHERE user_id = ?", Integer.class, uid);
        Integer totalGamesPlayed = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(games_played), 0) FROM game_scores WHERE user_id = ?", Integer.class, uid);

        boolean hasImage = (user.getProfileImage() != null && !user.getProfileImage().isBlank())
                || (user.getImageData() != null && user.getImageData().length > 0);

        Map<String, Object> summary = new HashMap<>();
        summary.put("postsCount", postsCount != null ? postsCount : 0L);
        summary.put("skillsCount", skillsCount != null ? skillsCount : 0L);
        summary.put("unreadNotifications", unreadNotifications != null ? unreadNotifications : 0L);
        summary.put("topGameScore", topGameScore != null ? topGameScore : 0);
        summary.put("totalGamesPlayed", totalGamesPlayed != null ? totalGamesPlayed : 0);
        summary.put("hasImage", hasImage);
        summary.put("hasBio", user.getBio() != null && !user.getBio().isBlank());
        summary.put("hasLinks", (user.getGithubLink() != null && !user.getGithubLink().isBlank())
                || (user.getPortfolioLink() != null && !user.getPortfolioLink().isBlank()));
        return ResponseEntity.ok(summary);
    }

}