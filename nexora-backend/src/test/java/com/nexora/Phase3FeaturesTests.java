package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.entity.*;
import com.nexora.repository.*;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class Phase3FeaturesTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private CommentRepository commentRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter springSecurityFilterChain;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders
                .webAppContextSetup(context)
                .addFilters(springSecurityFilterChain)
                .build();
    }

    @Test
    void threadedCommentsReturnParentIdAndRecursiveDeleteWorks() throws Exception {
        long ts = System.currentTimeMillis();
        User author = userRepository.save(User.builder()
                .name("Author")
                .email("author-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User replier = userRepository.save(User.builder()
                .name("Replier")
                .email("replier-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        Project project = projectRepository.save(Project.builder()
                .title("Nexora Demo")
                .description("Desc")
                .techStack("Java,React")
                .user(author)
                .build());

        String authorToken = jwtUtil.generateToken(author);
        String replierToken = jwtUtil.generateToken(replier);

        mockMvc.perform(post("/api/comments/" + project.getId())
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Parent comment\"}"))
                .andExpect(status().isOk());

        List<Comment> savedComments = commentRepository.findByProject_IdOrderByCreatedAtDesc(project.getId());
        assertEquals(1, savedComments.size());
        Long parentId = savedComments.get(0).getId();

        mockMvc.perform(post("/api/comments/" + project.getId())
                        .header("Authorization", "Bearer " + replierToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Child reply\",\"parentId\":\"" + parentId + "\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/comments/" + project.getId())
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("\"parentId\":" + parentId)))
                .andExpect(content().string(containsString(author.getEmail())));

        // Non-owner cannot delete parent comment
        mockMvc.perform(delete("/api/comments/" + parentId)
                        .header("Authorization", "Bearer " + replierToken))
                .andExpect(status().isForbidden());

        // Owner deletes parent comment -> recursively removes child reply too
        mockMvc.perform(delete("/api/comments/" + parentId)
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk());

        assertTrue(commentRepository.findByProject_IdOrderByCreatedAtDesc(project.getId()).isEmpty());
    }

    @Test
    void profileUpdateSavesGithubAndPortfolioLinks() throws Exception {
        long ts = System.currentTimeMillis();
        User user = userRepository.save(User.builder()
                .name("DevUser")
                .email("dev-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        String token = jwtUtil.generateToken(user);

        mockMvc.perform(multipart("/api/users/profile")
                        .with(req -> {
                            req.setMethod("PUT");
                            return req;
                        })
                        .param("mobile", "9999999999")
                        .param("bio", "Fullstack Dev")
                        .param("githubLink", "https://github.com/nexora")
                        .param("portfolioLink", "https://nexora.dev")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/users/" + user.getId() + "/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.githubLink").value("https://github.com/nexora"))
                .andExpect(jsonPath("$.portfolioLink").value("https://nexora.dev"));
    }

    @Test
    void skillsAndEndorsementsFlowUpdatesScoreAndTogglesCleanly() throws Exception {
        long ts = System.currentTimeMillis();
        User owner = userRepository.save(User.builder()
                .name("SkillOwner")
                .email("skill-owner-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User peer = userRepository.save(User.builder()
                .name("Peer")
                .email("peer-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        String ownerToken = jwtUtil.generateToken(owner);
        String peerToken = jwtUtil.generateToken(peer);

        // Invalid proficiency rejected
        mockMvc.perform(post("/api/skills")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"skillName\":\"Spring Boot\",\"proficiencyLevel\":9}"))
                .andExpect(status().isBadRequest());

        String responseBody = mockMvc.perform(post("/api/skills")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"skillName\":\"Spring Boot\",\"proficiencyLevel\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skillName").value("Spring Boot"))
                .andReturn().getResponse().getContentAsString();

        // Extract skillId from JSON
        long skillId = Long.parseLong(responseBody.replaceAll(".*\"skillId\":(\\d+).*", "$1"));

        // Self-endorsement blocked
        mockMvc.perform(post("/api/skills/" + owner.getId() + "/endorse/" + skillId)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isBadRequest());

        // Peer endorses skill -> count = 1, devScore = 5
        mockMvc.perform(post("/api/skills/" + owner.getId() + "/endorse/" + skillId)
                        .header("Authorization", "Bearer " + peerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.endorsements").value(1))
                .andExpect(jsonPath("$.endorsedByCurrentUser").value(true));

        assertEquals(5, userRepository.findById(owner.getId()).orElseThrow().getDevScore());

        // Peer toggles off endorsement -> count = 0
        mockMvc.perform(post("/api/skills/" + owner.getId() + "/endorse/" + skillId)
                        .header("Authorization", "Bearer " + peerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.endorsements").value(0))
                .andExpect(jsonPath("$.endorsedByCurrentUser").value(false));

        // Owner removes skill cleanly even after endorsements existed
        mockMvc.perform(delete("/api/skills/" + skillId)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk());
    }

    @Test
    void markAllNotificationsReadAndChatSummaryWork() throws Exception {
        long ts = System.currentTimeMillis();
        User me = userRepository.save(User.builder()
                .name("Me")
                .email("me-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User friend = userRepository.save(User.builder()
                .name("Friend")
                .email("friend-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        notificationRepository.save(Notification.builder()
                .receiver(me)
                .message("N1")
                .createdAt(LocalDateTime.now())
                .build());
        notificationRepository.save(Notification.builder()
                .receiver(me)
                .message("N2")
                .createdAt(LocalDateTime.now())
                .build());

        messageRepository.save(Message.builder()
                .sender(friend)
                .receiver(me)
                .content("Hey there!")
                .timestamp(LocalDateTime.now())
                .seen(false)
                .build());

        String meToken = jwtUtil.generateToken(me);

        mockMvc.perform(get("/api/notifications/unread-count")
                        .header("Authorization", "Bearer " + meToken))
                .andExpect(status().isOk())
                .andExpect(content().string("2"));

        mockMvc.perform(put("/api/notifications/read-all")
                        .header("Authorization", "Bearer " + meToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications/unread-count")
                        .header("Authorization", "Bearer " + meToken))
                .andExpect(status().isOk())
                .andExpect(content().string("0"));

        mockMvc.perform(get("/api/chat/summary")
                        .header("Authorization", "Bearer " + meToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$['" + friend.getId() + "'].unreadCount").value(1))
                .andExpect(jsonPath("$['" + friend.getId() + "'].lastMessage").value("Hey there!"));
    }

    @Test
    void forgotAndResetPasswordFlowWorksEndToEnd() throws Exception {
        long ts = System.currentTimeMillis();
        String email = "otp-" + ts + "@nexora.local";
        userRepository.save(User.builder()
                .name("OtpUser")
                .email(email)
                .password(passwordEncoder.encode("oldpass"))
                .role(Role.USER)
                .build());

        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\"}"))
                .andExpect(status().isOk());

        User updated = userRepository.findByEmail(email).orElseThrow();
        assertNotNull(updated.getOtp());
        assertEquals(6, updated.getOtp().length());
        assertNotNull(updated.getOtpExpiry());

        // Wrong OTP rejected
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"otp\":\"000000\",\"newPassword\":\"newpass123\"}"))
                .andExpect(status().isBadRequest());

        // Valid OTP succeeds
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"otp\":\"" + updated.getOtp() + "\",\"newPassword\":\"newpass123\"}"))
                .andExpect(status().isOk());

        // Can now login with new password
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"newpass123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }
}
