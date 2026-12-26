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

import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
    private final JdbcTemplate jdbcTemplate;

    @Value("${app.google.client-id:}")
    private String googleClientId;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${app.mail.brevo-api-key:}")
    private String brevoApiKey;

    @Value("${app.mail.from:}")
    private String mailFrom;

    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;

    private String buildNexoraOtpHtml(String heading, String intro, String otp, boolean hasInlineLogo) {
        String logoMarkup = hasInlineLogo
                ? "<img src=\"cid:nexoraLogo\" alt=\"Nexora\" width=\"36\" height=\"36\" style=\"border-radius:10px;vertical-align:middle;margin-right:10px;display:inline-block;\" />"
                : "<div style=\"display:inline-block;width:36px;height:36px;line-height:36px;border-radius:10px;background:rgba(255,255,255,0.18);color:#ffffff;font-weight:900;font-size:20px;vertical-align:middle;margin-right:8px;\">N</div>";
        return """
                <div style="margin:0;padding:24px;background:#090d16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
                  <div style="max-width:480px;margin:0 auto;background:#111827;border:1px solid #1f2937;border-radius:16px;overflow:hidden;">
                    <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed,#06b6d4);padding:20px 24px;text-align:center;">
                      %s
                      <span style="color:#ffffff;font-size:22px;font-weight:800;letter-spacing:0.3px;vertical-align:middle;">Nexora</span>
                    </div>
                    <div style="padding:28px 24px;color:#e2e8f0;text-align:center;">
                      <h2 style="margin:0 0 8px;font-size:20px;color:#ffffff;">%s</h2>
                      <p style="margin:0 0 22px;font-size:14px;line-height:1.5;color:#94a3b8;">%s</p>
                      <div style="display:inline-block;padding:14px 28px;background:#0f172a;border:1px solid #4f46e5;border-radius:12px;font-size:30px;font-weight:900;letter-spacing:8px;color:#38bdf8;">%s</div>
                      <p style="margin:22px 0 0;font-size:12px;color:#64748b;">This OTP expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>
                    </div>
                    <div style="padding:14px 24px;background:#0b1120;border-top:1px solid #1f2937;text-align:center;font-size:11px;color:#94a3b8;">
                      © 2027 Nexora • Developed by <a href="https://gourabroy.online/" target="_blank" rel="noopener noreferrer" style="color:#818cf8;font-weight:700;text-decoration:none;">Gourab Roy</a>
                    </div>
                  </div>
                </div>
                """.formatted(logoMarkup, heading, intro, otp);
    }

    private void sendOtpMail(String toEmail, String subject, String text, String devLabel, String otp) {
        String heading = subject.toLowerCase().contains("reset")
                ? "Reset Your Password"
                : "Verify Your Email";

        // 1) Prefer Brevo HTTPS API (works on Render free tier where outbound SMTP ports are blocked)
        if (brevoApiKey != null && !brevoApiKey.isBlank()) {
            try {
                String senderEmail = (mailFrom != null && !mailFrom.isBlank())
                        ? mailFrom.trim()
                        : (mailUsername != null && !mailUsername.isBlank() ? mailUsername.trim() : "noreply@nexora.app");
                org.springframework.http.client.SimpleClientHttpRequestFactory rf =
                        new org.springframework.http.client.SimpleClientHttpRequestFactory();
                rf.setConnectTimeout(5000);
                rf.setReadTimeout(5000);
                RestTemplate rt = new RestTemplate(rf);

                org.springframework.http.HttpHeaders headers = new org.springframework.http.HttpHeaders();
                headers.setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
                headers.set("api-key", brevoApiKey.trim());

                Map<String, Object> body = new java.util.HashMap<>();
                body.put("sender", Map.of("name", "Nexora", "email", senderEmail));
                body.put("to", List.of(Map.of("email", toEmail)));
                body.put("subject", subject);
                body.put("htmlContent", buildNexoraOtpHtml(heading, text.replace("\n", "<br/>"), otp, false));

                rt.postForEntity(
                        "https://api.brevo.com/v3/smtp/email",
                        new org.springframework.http.HttpEntity<>(body, headers),
                        String.class
                );
                return;
            } catch (Exception e) {
                System.out.println("Brevo mail send failed for " + toEmail + ": " + e.getMessage());
            }
        }

        // 2) Fallback to SMTP (local dev / non-blocked hosts)
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender != null && mailHost != null && !mailHost.isBlank()
                && mailUsername != null && !mailUsername.isBlank()) {
            try {
                MimeMessage mime = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
                helper.setFrom(mailUsername, "Nexora");
                helper.setTo(toEmail);
                helper.setSubject(subject);
                ClassPathResource logoRes = new ClassPathResource("nexora-logo.png");
                boolean hasLogo = logoRes.exists();
                helper.setText(buildNexoraOtpHtml(heading, text.replace("\n", "<br/>"), otp, hasLogo), true);
                if (hasLogo) {
                    helper.addInline("nexoraLogo", logoRes, "image/png");
                }
                mailSender.send(mime);
                return;
            } catch (Exception e) {
                System.out.println("Mail send failed, fallback OTP log for " + toEmail + ": " + otp + " (" + e.getMessage() + ")");
                return;
            }
        }
        System.out.println("[" + devLabel + "] OTP for " + toEmail + ": " + otp);
    }

    // =========================
    // Register User (with Email OTP Verification)
    // =========================
    public String register(RegisterRequest request) {

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered!");
        }

        String otp = String.format("%06d", new SecureRandom().nextInt(1_000_000));
        User user = User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.USER)
                .isActive(true)
                .isLocked(false)
                .emailVerified(false)
                .deleted(false)
                .devScore(0)
                .otp(otp)
                .otpExpiry(LocalDateTime.now().plusMinutes(10))
                .build();

        userRepository.save(user);
        otpFailedAttempts.remove(user.getEmail().toLowerCase());

        sendOtpMail(
                user.getEmail(),
                "Nexora Email Verification OTP",
                "Welcome to Nexora!\nYour email verification OTP is: " + otp + "\nThis OTP expires in 10 minutes.",
                "DEV VERIFY OTP",
                otp
        );

        return "Registration successful! Please verify the OTP sent to your email.";
    }

    public String verifyEmail(String email, String otp) {
        if (email == null || email.isBlank() || otp == null || otp.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email and OTP are required");
        }
        User user = userRepository.findByEmail(email.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (user.isEmailVerified()) {
            return "Email already verified!";
        }
        if (user.getOtpExpiry() == null || user.getOtpExpiry().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Verification OTP has expired");
        }
        String key = user.getEmail().toLowerCase();
        if (user.getOtp() == null || !user.getOtp().equals(otp.trim())) {
            int attempts = otpFailedAttempts.merge(key, 1, Integer::sum);
            if (attempts >= 5) {
                user.setOtp(null);
                user.setOtpExpiry(null);
                userRepository.save(user);
                otpFailedAttempts.remove(key);
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many invalid OTP attempts. Please resend OTP.");
            }
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid verification OTP");
        }

        otpFailedAttempts.remove(key);
        user.setEmailVerified(true);
        user.setOtp(null);
        user.setOtpExpiry(null);
        userRepository.save(user);
        return "Email verified successfully! You can now login.";
    }

    public String resendVerificationOtp(String email) {
        if (email == null || email.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email is required");
        }
        User user = userRepository.findByEmail(email.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (user.isEmailVerified()) {
            return "Email is already verified!";
        }
        String otp = String.format("%06d", new SecureRandom().nextInt(1_000_000));
        user.setOtp(otp);
        user.setOtpExpiry(LocalDateTime.now().plusMinutes(10));
        otpFailedAttempts.remove(user.getEmail().toLowerCase());
        userRepository.save(user);

        sendOtpMail(
                user.getEmail(),
                "Nexora Email Verification OTP",
                "Your email verification OTP is: " + otp + "\nThis OTP expires in 10 minutes.",
                "DEV VERIFY OTP",
                otp
        );
        return "Verification OTP sent to your email!";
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

        if (!user.isEmailVerified()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Please verify your email with the OTP sent to your inbox.");
        }

        String token = jwtUtil.generateToken(user);

        return new LoginResponse(token, user.getId());
    }

    // =========================
    // 🌐 GOOGLE OAUTH LOGIN
    // =========================
    public LoginResponse googleLogin(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Google ID token is required");
        }
        try {
            String url = "https://oauth2.googleapis.com/tokeninfo?id_token="
                    + URLEncoder.encode(idToken.trim(), StandardCharsets.UTF_8);
            @SuppressWarnings("unchecked")
            Map<String, Object> info = new RestTemplate().getForObject(url, Map.class);

            if (info == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google token");
            }
            boolean verified = "true".equalsIgnoreCase(String.valueOf(info.get("email_verified")));
            String email = info.get("email") != null ? String.valueOf(info.get("email")) : "";
            String name = info.get("name") != null ? String.valueOf(info.get("name")) : "Nexora Developer";
            String picture = info.get("picture") != null ? String.valueOf(info.get("picture")) : "";
            String aud = info.get("aud") != null ? String.valueOf(info.get("aud")) : "";

            if (!verified || email.isBlank()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google account email is not verified");
            }
            if (googleClientId != null && !googleClientId.isBlank() && !googleClientId.equals(aud)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch");
            }

            User user = userRepository.findByEmail(email).orElseGet(() -> userRepository.save(User.builder()
                    .name(name)
                    .email(email)
                    .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                    .profileImage(picture.isBlank() ? null : picture)
                    .role(Role.USER)
                    .isActive(true)
                    .isLocked(false)
                    .emailVerified(true)
                    .deleted(false)
                    .devScore(0)
                    .build()));

            if (user.isDeleted() || !user.isActive() || user.isLocked()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account is inactive, locked, or deleted");
            }
            boolean changed = false;
            if (!user.isEmailVerified()) {
                user.setEmailVerified(true);
                changed = true;
            }
            if ((user.getImageData() == null || user.getImageData().length == 0) && !picture.isBlank()) {
                try {
                    ResponseEntity<byte[]> picRes = new RestTemplate().getForEntity(picture, byte[].class);
                    byte[] bytes = picRes.getBody();
                    if (bytes != null && bytes.length > 0 && bytes.length <= MAX_IMAGE_BYTES) {
                        user.setImageData(bytes);
                        user.setImageContentType(
                                picRes.getHeaders().getContentType() != null
                                        ? picRes.getHeaders().getContentType().toString()
                                        : "image/jpeg"
                        );
                        user.setProfileImage("/api/users/" + user.getId() + "/image");
                        changed = true;
                    }
                } catch (Exception ignored) {
                    // keep URL fallback if avatar fetch fails
                }
            }
            if (changed) {
                userRepository.save(user);
            }

            return new LoginResponse(jwtUtil.generateToken(user), user.getId());
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google sign-in verification failed");
        }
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
        otpFailedAttempts.remove(user.getEmail().toLowerCase());
        userRepository.save(user);

        sendOtpMail(
                user.getEmail(),
                "Nexora Password Reset OTP",
                "Your password reset OTP is: " + otp + "\nThis OTP expires in 10 minutes.",
                "DEV OTP",
                otp
        );

        return "OTP sent to your email!";
    }

    private final java.util.concurrent.ConcurrentHashMap<String, Integer> otpFailedAttempts = new java.util.concurrent.ConcurrentHashMap<>();

    public String resetPassword(ResetPasswordRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found with this email"));

        if (user.getOtpExpiry() == null || user.getOtpExpiry().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "OTP has expired");
        }

        String key = user.getEmail().toLowerCase();
        if (user.getOtp() == null || !user.getOtp().equals(request.getOtp().trim())) {
            int attempts = otpFailedAttempts.merge(key, 1, Integer::sum);
            if (attempts >= 5) {
                user.setOtp(null);
                user.setOtpExpiry(null);
                userRepository.save(user);
                otpFailedAttempts.remove(key);
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many invalid OTP attempts. Please request a new OTP.");
            }
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid OTP");
        }

        otpFailedAttempts.remove(key);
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
                follower.getName() + " started following you.",
                "/profile/" + follower.getId()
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

        boolean isSelf = currentUser != null && currentUser.getId().equals(user.getId());

        return new ProfileResponse(
                user.getId(),
                user.getName(),
                user.getBio(),
                user.getHeadline(),
                user.getAvailabilityStatus(),
                user.getBannerTheme(),
                user.getGithubLink(),
                user.getPortfolioLink(),
                user.getDevScore() != null ? user.getDevScore() : 0,
                user.getBadge() != null ? user.getBadge().name() : "NONE",
                rank,
                followers,
                following,
                projectCount,
                totalLikes,
                isSelf ? user.getMobile() : null,
                profileImage,
                user.getCreatedAt(),
                isFollowing // ✅ ADD THIS
        );

    }

    public ProfileResponse getUserProfileByEmail(String email) {
        String currentEmail = SecurityContextHolder.getContext().getAuthentication().getName();
        User currentUser = userRepository.findByEmail(currentEmail).orElse(null);
        boolean isAdmin = currentUser != null && currentUser.getRole() == Role.ADMIN;
        if (!isAdmin && !currentEmail.equalsIgnoreCase(email)) {
            throw new AccessDeniedException("You can only view your own profile by email");
        }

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
    public String updateProfile(String mobile, String bio, String githubLink, String portfolioLink,
                                String headline, String availabilityStatus, String bannerTheme, MultipartFile file) {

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
        if (headline != null) {
            user.setHeadline(headline.trim());
        }
        if (availabilityStatus != null) {
            user.setAvailabilityStatus(availabilityStatus.trim());
        }
        if (bannerTheme != null) {
            user.setBannerTheme(bannerTheme.trim());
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
        return jdbcTemplate.query(
                """
                SELECT id, name, email, role, dev_score, badge, is_active, is_locked, profile_image,
                       CASE WHEN image_data IS NOT NULL AND OCTET_LENGTH(image_data) > 0 THEN 1 ELSE 0 END AS has_img
                FROM users
                WHERE is_active = true AND deleted = false AND role <> 'ADMIN'
                """,
                (rs, rowNum) -> {
                    long id = rs.getLong("id");
                    String rawImg = rs.getString("profile_image");
                    boolean hasImg = rs.getInt("has_img") == 1;
                    String avatar = hasImg
                            ? "/api/users/" + id + "/image"
                            : (rawImg != null && (rawImg.startsWith("http://") || rawImg.startsWith("https://")) ? rawImg : null);
                    int devScore = rs.getInt("dev_score");
                    if (rs.wasNull()) devScore = 0;
                    String badge = rs.getString("badge");
                    return UserResponse.builder()
                            .id(id)
                            .name(rs.getString("name"))
                            .email(rs.getString("email"))
                            .role(rs.getString("role"))
                            .devScore(devScore)
                            .badge(badge != null ? badge : "NONE")
                            .active(rs.getBoolean("is_active"))
                            .locked(rs.getBoolean("is_locked"))
                            .profileImage(avatar)
                            .build();
                }
        );
    }
}