package com.nexora.service;

import com.nexora.dto.*;
import com.nexora.entity.Follow;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.enums.ActivityType;
import com.nexora.repository.FollowRepository;
import com.nexora.repository.ProjectLikeRepository;
import com.nexora.repository.ProjectRepository;
import com.nexora.repository.UserRepository;
import com.nexora.config.JwtUtil;

import lombok.RequiredArgsConstructor;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final FollowRepository followRepository;
    private final JwtUtil jwtUtil;
    private final DevScoreService devScoreService;
    private final ProjectRepository projectRepository;
    private final ProjectLikeRepository projectLikeRepository;
    private final NotificationService notificationService;
    private final ActivityService activityService;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;


    // =========================
    // Register User
    // =========================
    public String register(RegisterRequest request) {

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered!");
        }

        User user = User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.USER)
                .isActive(true)
                .isLocked(false)
                .deleted(false)
                .devScore(0)
                .build();

        userRepository.save(user);

        return "User registered successfully!";
    }

    // =========================
    // Login User
    // =========================
    public LoginResponse login(LoginRequest request) {

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        if (user.isDeleted()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account has been deleted");
        }

        if (!user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is inactive");
        }

        if (user.isLocked()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is locked");
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        String token = jwtUtil.generateToken(user);

        return new LoginResponse(token, user.getId());
    }

    // =========================
    // 👨‍💼 ADMIN LOGIN
    // =========================
    public LoginResponse adminLogin(LoginRequest request) {

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));

        if (user.isDeleted() || !user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is inactive or deleted");
        }

        if (user.isLocked()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is locked");
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        if (user.getRole() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: Admin only");
        }

        String token = jwtUtil.generateToken(user);

        return new LoginResponse(token, user.getId());
    }

    // =========================
    // Forgot Password / OTP Reset
    // =========================
    public String forgotPassword(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found with this email"));

        if (user.isDeleted() || user.isLocked()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is locked or deleted");
        }

        String otp = String.format("%06d", new SecureRandom().nextInt(1_000_000));
        user.setOtp(otp);
        user.setOtpExpiry(LocalDateTime.now().plusMinutes(10));
        userRepository.save(user);

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender != null) {
            try {
                SimpleMailMessage msg = new SimpleMailMessage();
                msg.setTo(user.getEmail());
                msg.setSubject("Nexora Password Reset OTP");
                msg.setText("Your password reset OTP is: " + otp + "\nThis OTP expires in 10 minutes.");
                mailSender.send(msg);
            } catch (Exception e) {
                System.out.println("Mail send failed, fallback OTP log for " + user.getEmail() + ": " + otp);
            }
        } else {
            System.out.println("[DEV OTP] Password reset OTP for " + user.getEmail() + ": " + otp);
        }

        return "OTP sent to your email!";
    }

    public String resetPassword(ResetPasswordRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found with this email"));

        if (user.getOtp() == null || !user.getOtp().equals(request.getOtp().trim())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid OTP");
        }

        if (user.getOtpExpiry() == null || user.getOtpExpiry().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "OTP has expired");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setOtp(null);
        user.setOtpExpiry(null);
        userRepository.save(user);

        return "Password reset successfully!";
    }

    // =========================
    // Follow User
    // =========================
    public String followUser(Long followerId, Long followingId) {

        String currentEmail = SecurityContextHolder.getContext().getAuthentication().getName();
        User currentUser = userRepository.findByEmail(currentEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));

        if (!currentUser.getId().equals(followerId)) {
            throw new AccessDeniedException("You cannot follow users on behalf of another account");
        }

        if (followerId.equals(followingId)) {
            return "You cannot follow yourself!";
        }

        User follower = currentUser;

        User following = userRepository.findById(followingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User to follow not found"));

        if (followRepository
                .findByFollower_IdAndFollowing_Id(followerId, followingId)
                .isPresent()) {
            return "You already follow this user!";
        }

        Follow follow = Follow.builder()
                .follower(follower)
                .following(following)
                .build();

        followRepository.save(follow);

        devScoreService.addPoints(following, 10);

        activityService.log(
                follower,
                ActivityType.USER_FOLLOWED,
                following.getId(),
                follower.getName() + " followed " + following.getName()
        );

        notificationService.createNotification(
                following,
                follower.getName() + " started following you."
        );

        return "User followed successfully!";
    }

    // =========================
    // Unfollow User
    // =========================
    public String unfollowUser(Long followerId, Long followingId) {

        String currentEmail = SecurityContextHolder.getContext().getAuthentication().getName();
        User currentUser = userRepository.findByEmail(currentEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found"));

        if (!currentUser.getId().equals(followerId)) {
            throw new AccessDeniedException("You cannot unfollow users on behalf of another account");
        }

        Follow follow = followRepository
                .findByFollower_IdAndFollowing_Id(followerId, followingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "You are not following this user"));

        followRepository.delete(follow);

        return "User unfollowed successfully!";
    }

    // =========================
    // Leaderboard (SAFE)
    // =========================
    public List<LeaderboardResponse> getTopUsers() {

        List<User> users = userRepository.findAll()
                .stream()
                .filter(u -> u.isActive() && !u.isDeleted() && u.getRole() != Role.ADMIN)
                .sorted((u1, u2) -> Integer.compare(
                        u2.getDevScore() != null ? u2.getDevScore() : 0,
                        u1.getDevScore() != null ? u1.getDevScore() : 0
                ))
                .limit(10)
                .toList();
        List<LeaderboardResponse> leaderboard = new ArrayList<>();

        int rank = 1;

        for (User user : users) {

            int score = user.getDevScore() != null ? user.getDevScore() : 0;

            String badge = user.getBadge() != null ? user.getBadge().name() : "NONE";

            leaderboard.add(new LeaderboardResponse(
                    rank++,
                    user.getId(),
                    user.getName(),
                    score,
                    badge,
                    resolveProfileImageUrl(user)
            ));
        }

        return leaderboard;
    }

    public static String resolveProfileImageUrl(User user) {
        if (user == null) {
            return null;
        }
        if (user.getImageData() != null && user.getImageData().length > 0) {
            return "/api/users/" + user.getId() + "/image";
        }
        if (user.getProfileImage() != null
                && (user.getProfileImage().startsWith("http://") || user.getProfileImage().startsWith("https://"))) {
            return user.getProfileImage();
        }
        return null;
    }

    // =========================
    // Get User Profile
    // =========================
    public ProfileResponse getUserProfile(Long userId) {

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        // 🔥 GET LOGGED-IN USER
        String currentUserEmail = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        User currentUser = userRepository.findByEmail(currentUserEmail)
                .orElse(null);

// 🔥 CHECK FOLLOW STATUS
        boolean isFollowing = false;

        if (currentUser != null) {
            isFollowing = followRepository
                    .existsByFollowerAndFollowing(currentUser, user);
        }

        long higherScores = userRepository.countByDevScoreGreaterThan(user.getDevScore());
        int rank = (int) higherScores + 1;

        long followers = followRepository.countByFollowing_Id(userId);
        long following = followRepository.countByFollower_Id(userId);

        long projectCount = projectRepository.countByUserId(userId);
        long totalLikes = projectLikeRepository.countByProject_User_Id(userId);

        System.out.println("LOGGED-IN EMAIL: " + currentUserEmail);
        System.out.println("CURRENT USER: " + (currentUser != null ? currentUser.getId() : "NULL"));
        System.out.println("TARGET USER: " + userId);
        System.out.println("IS FOLLOWING: " + isFollowing);

        String profileImage = null;
        if (user.getImageData() != null && user.getImageData().length > 0) {
            profileImage = "/api/users/" + user.getId() + "/image";
        } else if (user.getProfileImage() != null
                && (user.getProfileImage().startsWith("http://") || user.getProfileImage().startsWith("https://"))) {
            profileImage = user.getProfileImage();
        }

        return new ProfileResponse(
                user.getId(),
                user.getName(),
                user.getBio(),
                user.getGithubLink(),
                user.getPortfolioLink(),
                user.getDevScore() != null ? user.getDevScore() : 0,
                user.getBadge() != null ? user.getBadge().name() : "NONE",
                rank,
                followers,
                following,
                projectCount,
                totalLikes,
                user.getMobile(),
                profileImage,
                isFollowing // ✅ ADD THIS
        );

    }

    public ProfileResponse getUserProfileByEmail(String email) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        return getUserProfile(user.getId());
    }

    public List<SuggestedUserResponse> getFollowers(Long userId) {
        List<Long> viewerFollowingIds = getCurrentViewerFollowingIds();
        return followRepository.findByFollowing_Id(userId)
                .stream()
                .map(Follow::getFollower)
                .filter(u -> u != null && u.isActive() && !u.isDeleted() && u.getRole() != Role.ADMIN)
                .map(u -> toSuggestedUserResponse(u, viewerFollowingIds.contains(u.getId())))
                .toList();
    }

    public List<SuggestedUserResponse> getFollowing(Long userId) {
        List<Long> viewerFollowingIds = getCurrentViewerFollowingIds();
        return followRepository.findByFollower_Id(userId)
                .stream()
                .map(Follow::getFollowing)
                .filter(u -> u != null && u.isActive() && !u.isDeleted() && u.getRole() != Role.ADMIN)
                .map(u -> toSuggestedUserResponse(u, viewerFollowingIds.contains(u.getId())))
                .toList();
    }

    // =========================
    // Suggested Developers (All non-followed non-admin developers)
    // =========================
    public List<SuggestedUserResponse> getSuggestedDevelopers(Long currentUserId) {

        List<Long> followingIds = followRepository
                .findByFollower_Id(currentUserId)
                .stream()
                .filter(f -> f.getFollowing() != null)
                .map(f -> f.getFollowing().getId())
                .toList();

        return userRepository.findAll()
                .stream()
                .filter(user ->
                        user.getId() != null &&
                                user.isActive() &&
                                !user.isDeleted() &&
                                !user.isLocked() &&
                                user.getRole() != Role.ADMIN &&
                                !user.getId().equals(currentUserId) &&
                                !followingIds.contains(user.getId()))
                .sorted((u1, u2) -> Long.compare(u2.getId(), u1.getId()))
                .map(user -> toSuggestedUserResponse(user, false))
                .toList();
    }

    public List<SuggestedUserResponse> getDeveloperDirectory(Long currentUserId) {
        List<Long> followingIds = followRepository
                .findByFollower_Id(currentUserId)
                .stream()
                .filter(f -> f.getFollowing() != null)
                .map(f -> f.getFollowing().getId())
                .toList();

        return userRepository.findAll()
                .stream()
                .filter(user ->
                        user.getId() != null &&
                                user.isActive() &&
                                !user.isDeleted() &&
                                !user.isLocked() &&
                                user.getRole() != Role.ADMIN &&
                                !user.getId().equals(currentUserId))
                .sorted((u1, u2) -> Long.compare(u2.getId(), u1.getId()))
                .map(user -> toSuggestedUserResponse(user, followingIds.contains(user.getId())))
                .toList();
    }

    private List<Long> getCurrentViewerFollowingIds() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getName() == null) {
            return List.of();
        }
        return userRepository.findByEmail(auth.getName())
                .map(viewer -> followRepository.findByFollower_Id(viewer.getId())
                        .stream()
                        .filter(f -> f.getFollowing() != null)
                        .map(f -> f.getFollowing().getId())
                        .toList())
                .orElse(List.of());
    }

    private SuggestedUserResponse toSuggestedUserResponse(User user, boolean following) {
        return new SuggestedUserResponse(
                user.getId(),
                user.getName(),
                user.getDevScore() != null ? user.getDevScore() : 0,
                user.getBadge() != null ? user.getBadge().name() : "NONE",
                resolveProfileImageUrl(user),
                user.getBio(),
                following
        );
    }

    // =========================
// Update Profile
// =========================
    public String updateProfile(String mobile, String bio, String githubLink, String portfolioLink, MultipartFile file) {

        String email = SecurityContextHolder
                .getContext()
                .getAuthentication()
                .getName();

        // ✅ AUTH CHECK
        if (email == null || email.isEmpty()) {
            throw new RuntimeException("Invalid token / user not authenticated");
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (mobile != null) {
            user.setMobile(mobile);
        }
        if (bio != null) {
            user.setBio(bio);
        }
        if (githubLink != null) {
            user.setGithubLink(githubLink.trim());
        }
        if (portfolioLink != null) {
            user.setPortfolioLink(portfolioLink.trim());
        }

        if (file != null && !file.isEmpty()) {
            if (file.getSize() > MAX_IMAGE_BYTES) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image must be 5MB or smaller");
            }
            try {
                user.setImageData(file.getBytes());
                String contentType = file.getContentType();
                user.setImageContentType(
                        contentType != null && !contentType.isBlank() ? contentType : "image/jpeg"
                );
                user.setProfileImage("/api/users/" + user.getId() + "/image");
            } catch (Exception e) {
                throw new RuntimeException("Image upload failed: " + e.getMessage());
            }
        }

        userRepository.save(user);

        return "Profile updated successfully!";
    }

    @Transactional(readOnly = true)
    public User getUserWithImage(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (user.getImageData() == null || user.getImageData().length == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Profile image not found");
        }
        return user;
    }
    // =========================
    // Get All Users
    // =========================
    public List<UserResponse> getAllUsers() {

        return userRepository.findAll()
                .stream()
                .filter(user -> user.isActive() && !user.isDeleted() && user.getRole() != Role.ADMIN)
                .map(user -> UserResponse.builder()
                        .id(user.getId())
                        .name(user.getName())
                        .email(user.getEmail())
                        .role(user.getRole().toString())
                        .devScore(user.getDevScore() != null ? user.getDevScore() : 0)
                        .badge(user.getBadge() != null ? user.getBadge().name() : "NONE")
                        .active(user.isActive())
                        .locked(user.isLocked())
                        .profileImage(resolveProfileImageUrl(user))
                        .build()
                )
                .toList();
    }
}