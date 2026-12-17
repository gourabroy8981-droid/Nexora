package com.nexora.controller;

import com.nexora.dto.ProjectResponse;
import com.nexora.entity.AdminAuditLog;
import com.nexora.entity.Post;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.enums.BadgeLevel;
import com.nexora.repository.*;
import com.nexora.service.NotificationService;
import com.nexora.service.ProjectService;
import com.nexora.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;
    private final ProjectLikeRepository projectLikeRepository;
    private final CommentRepository commentRepository;
    private final MessageRepository messageRepository;
    private final PostRepository postRepository;
    private final PostLikeRepository postLikeRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostBookmarkRepository postBookmarkRepository;
    private final ProjectService projectService;
    private final NotificationService notificationService;
    private final JdbcTemplate jdbcTemplate;
    private final AdminAuditLogRepository auditLogRepository;

    private void logAction(String action, String target, String details) {
        try {
            auditLogRepository.save(AdminAuditLog.builder()
                    .action(action)
                    .target(target)
                    .details(details)
                    .build());
        } catch (Exception ignored) {
            // Never fail admin action if audit logging fails
        }
    }

    // =========================
    // DASHBOARD ANALYTICS STATS
    // =========================
    @GetMapping("/stats")
    public Map<String, Object> getAdminStats() {
        List<User> allUsers = userRepository.findAll();
        long deletedCount = allUsers.stream().filter(User::isDeleted).count();
        long lockedCount = allUsers.stream().filter(u -> !u.isDeleted() && u.isLocked()).count();
        long activeCount = allUsers.stream().filter(u -> !u.isDeleted() && !u.isLocked() && u.isActive()).count();
        long unverifiedCount = allUsers.stream().filter(u -> !u.isDeleted() && !u.isEmailVerified()).count();
        List<Post> allPosts = postRepository.findAll();
        long imageCount = allPosts.stream().filter(p -> "IMAGE".equalsIgnoreCase(p.getMediaType())).count();
        long videoCount = allPosts.stream().filter(p -> "VIDEO".equalsIgnoreCase(p.getMediaType())).count();

        Map<String, Object> stats = new HashMap<>();
        stats.put("totalUsers", allUsers.size());
        stats.put("activeUsers", activeCount);
        stats.put("lockedUsers", lockedCount);
        stats.put("deletedUsers", deletedCount);
        stats.put("unverifiedUsers", unverifiedCount);
        stats.put("totalProjects", projectRepository.count());
        stats.put("totalPosts", allPosts.size());
        stats.put("totalImages", imageCount);
        stats.put("totalVideos", videoCount);
        stats.put("totalLikes", projectLikeRepository.count());
        stats.put("totalPostLikes", postLikeRepository.count());
        stats.put("totalComments", commentRepository.count());
        stats.put("totalPostComments", postCommentRepository.count());
        stats.put("totalMessages", messageRepository.count());
        return stats;
    }

    // =========================
    // POSTS & REELS MODERATION
    // =========================
    @GetMapping("/posts")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAllPostsForModeration() {
        return postRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(p -> {
                    Map<String, Object> dto = new LinkedHashMap<>();
                    dto.put("id", p.getId());
                    dto.put("caption", p.getCaption());
                    dto.put("mediaType", p.getMediaType());
                    String mediaUrl = (p.getMediaData() != null && p.getMediaData().length > 0)
                            ? "/api/posts/" + p.getId() + "/media"
                            : p.getExternalMediaUrl();
                    dto.put("mediaUrl", mediaUrl);
                    dto.put("authorName", p.getAuthor() != null ? p.getAuthor().getName() : "Unknown");
                    dto.put("likeCount", postLikeRepository.countByPost_Id(p.getId()));
                    dto.put("commentCount", postCommentRepository.countByPost_Id(p.getId()));
                    dto.put("createdAt", p.getCreatedAt());
                    return dto;
                })
                .toList();
    }

    @DeleteMapping("/posts/{postId}")
    @Transactional
    public ResponseEntity<String> deletePostAsAdmin(@PathVariable Long postId) {
        Post post = postRepository.findById(postId).orElse(null);
        if (post == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("Post not found");
        }
        postLikeRepository.deleteByPost_Id(postId);
        postCommentRepository.deleteByPost_Id(postId);
        postBookmarkRepository.deleteByPost_Id(postId);
        postRepository.delete(post);
        logAction("DELETE_POST", "Post #" + postId, post.getCaption() != null ? post.getCaption() : "Media post removed");
        return ResponseEntity.ok("Post removed by admin");
    }

    // =========================
    // BROADCAST ANNOUNCEMENT
    // =========================
    @PostMapping("/broadcast")
    public ResponseEntity<Map<String, Object>> broadcastAnnouncement(@RequestBody Map<String, Object> body) {
        String message = body != null && body.get("message") != null ? String.valueOf(body.get("message")).trim() : "";
        if (message.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Announcement message cannot be empty"));
        }
        String targetUrl = body.get("targetUrl") != null ? String.valueOf(body.get("targetUrl")) : null;

        java.util.Set<Long> selectedIds = new java.util.HashSet<>();
        Object rawIds = body.get("userIds");
        if (rawIds instanceof List<?> list) {
            for (Object item : list) {
                if (item != null) {
                    try {
                        selectedIds.add(Long.valueOf(String.valueOf(item)));
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
        }

        List<User> targets = userRepository.findAll().stream()
                .filter(u -> u.isActive() && !u.isDeleted() && !u.isLocked() && u.getRole() != Role.ADMIN)
                .filter(u -> selectedIds.isEmpty() || selectedIds.contains(u.getId()))
                .toList();

        for (User u : targets) {
            notificationService.createNotification(
                    u,
                    "📢 " + message,
                    (targetUrl != null && !targetUrl.isBlank()) ? targetUrl.trim() : "/dashboard"
            );
        }
        String targetLabel = selectedIds.isEmpty()
                ? "All active (" + targets.size() + " users)"
                : targets.size() + " selected user(s)";
        logAction("BROADCAST", targetLabel, message + " → " + ((targetUrl != null && !targetUrl.isBlank()) ? targetUrl.trim() : "/dashboard"));
        return ResponseEntity.ok(Map.of("sentCount", targets.size()));
    }

    // =========================
    // PROJECT MODERATION
    // =========================
    @GetMapping("/projects")
    public List<ProjectResponse> getAllProjectsForModeration() {
        return projectService.getAllProjects();
    }

    @DeleteMapping("/projects/{projectId}")
    public ResponseEntity<String> deleteProjectAsAdmin(@PathVariable Long projectId) {
        String res = projectService.adminDeleteProject(projectId);
        logAction("DELETE_PROJECT", "Project #" + projectId, "Removed by admin");
        return ResponseEntity.ok(res);
    }

    // =========================
    // AUDIT LOGS
    // =========================
    @GetMapping("/audit-logs")
    public List<AdminAuditLog> getAuditLogs() {
        return auditLogRepository.findTop50ByOrderByCreatedAtDesc();
    }

    // =========================
    // GET ALL USERS (SAFE)
    // =========================
    @GetMapping("/users")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAllUsers() {
        return userRepository.findAll()
                .stream()
                .map(user -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", user.getId());
                    map.put("name", user.getName());
                    map.put("email", user.getEmail());
                    map.put("role", user.getRole() != null ? user.getRole().name() : null);
                    map.put("devScore", user.getDevScore());
                    map.put("badge", user.getBadge() != null ? user.getBadge().name() : null);
                    map.put("active", user.isActive());
                    map.put("locked", user.isLocked());
                    map.put("deleted", user.isDeleted());
                    map.put("emailVerified", user.isEmailVerified());
                    map.put("profileImage", UserService.resolveProfileImageUrl(user));
                    map.put("bio", user.getBio());
                    map.put("githubLink", user.getGithubLink());
                    map.put("portfolioLink", user.getPortfolioLink());
                    map.put("createdAt", user.getCreatedAt());
                    return map;
                })
                .collect(Collectors.toList());
    }

    // =========================
    // BLOCK USER
    // =========================
    @PutMapping("/block/{id}")
    public ResponseEntity<String> blockUser(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> {
                    if (user.isDeleted()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body("Cannot block a deleted user!");
                    }
                    user.setLocked(true);
                    userRepository.save(user);
                    logAction("BLOCK_USER", user.getEmail(), "Blocked " + user.getName());
                    return ResponseEntity.ok("User blocked");
                })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body("User not found"));
    }

    // =========================
    // UNBLOCK USER
    // =========================
    @PutMapping("/unblock/{id}")
    public ResponseEntity<String> unblockUser(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> {
                    if (user.isDeleted()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body("Cannot unblock a deleted user!");
                    }
                    user.setLocked(false);
                    userRepository.save(user);
                    logAction("UNBLOCK_USER", user.getEmail(), "Unblocked " + user.getName());
                    return ResponseEntity.ok("User unblocked");
                })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body("User not found"));
    }

    // =========================
    // SOFT DELETE USER
    // =========================
    @DeleteMapping("/user/{id}")
    public ResponseEntity<String> deleteUser(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> {
                    if (user.getRole() != null && user.getRole().name().equals("ADMIN")) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body("Admin cannot be deleted!");
                    }
                    if (user.isDeleted()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body("User is already deleted!");
                    }
                    user.setDeleted(true);
                    user.setLocked(true);
                    user.setActive(false);
                    userRepository.save(user);
                    logAction("SOFT_DELETE_USER", user.getEmail(), "Soft-deleted " + user.getName());
                    return ResponseEntity.ok("User soft-deleted successfully");
                })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body("User not found"));
    }

    @PutMapping("/verify/{id}")
    public ResponseEntity<String> verifyUserEmail(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> {
                    user.setEmailVerified(true);
                    user.setOtp(null);
                    user.setOtpExpiry(null);
                    userRepository.save(user);
                    logAction("VERIFY_USER", user.getEmail(), "Verified email for " + user.getName());
                    return ResponseEntity.ok("User email verified");
                })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body("User not found"));
    }

    @PutMapping("/user/{id}/badge")
    public ResponseEntity<String> updateUserBadge(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String badgeName = body != null ? body.get("badge") : null;
        if (badgeName == null) {
            return ResponseEntity.badRequest().body("Badge is required");
        }
        BadgeLevel level;
        try {
            level = BadgeLevel.valueOf(badgeName.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body("Invalid badge level");
        }
        return userRepository.findById(id)
                .map(user -> {
                    user.setBadge(level);
                    userRepository.save(user);
                    logAction("UPDATE_BADGE", user.getEmail(), "Updated badge to " + level.name());
                    return ResponseEntity.ok("Badge updated to " + level.name());
                })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body("User not found"));
    }

    // =========================
    // HARD DELETE USER (FK-SAFE)
    // =========================
    @DeleteMapping("/user/hard/{id}")
    @Transactional
    public ResponseEntity<String> hardDeleteUser(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> {
                    if (user.getRole() != null && user.getRole().name().equals("ADMIN")) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body("Admin cannot be deleted!");
                    }
                    Long uid = user.getId();
                    jdbcTemplate.update("DELETE FROM activity WHERE actor_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM comment WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM endorsements WHERE user_id = ? OR endorsed_by = ?", uid, uid);
                    jdbcTemplate.update("DELETE FROM follow WHERE follower_id = ? OR following_id = ?", uid, uid);
                    jdbcTemplate.update("DELETE FROM game_scores WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM message WHERE sender_id = ? OR receiver_id = ?", uid, uid);
                    jdbcTemplate.update("DELETE FROM notification WHERE receiver_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM post_bookmarks WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM post_comments WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM post_likes WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM posts WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM project_bookmark WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM project_like WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM project WHERE user_id = ?", uid);
                    jdbcTemplate.update("DELETE FROM user_skills WHERE user_id = ?", uid);
                    userRepository.delete(user);
                    logAction("HARD_DELETE_USER", user.getEmail(), "Permanently deleted " + user.getName());
                    return ResponseEntity.ok("User permanently deleted");
                })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body("User not found"));
    }
}