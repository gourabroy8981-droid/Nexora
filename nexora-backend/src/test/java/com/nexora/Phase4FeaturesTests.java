package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.controller.ChatController;
import com.nexora.dto.ChatMessage;
import com.nexora.entity.*;
import com.nexora.enums.BadgeLevel;
import com.nexora.repository.*;
import com.nexora.service.DevScoreService;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class Phase4FeaturesTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private FollowRepository followRepository;

    @Autowired
    private ChatController chatController;

    @Autowired
    private DevScoreService devScoreService;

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
    void chatMessageCreatesNotificationAndIncrementsUnreadCount() throws Exception {
        long ts = System.currentTimeMillis();
        User sender = userRepository.save(User.builder()
                .name("ChatSender")
                .email("chat-sender-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User receiver = userRepository.save(User.builder()
                .name("ChatReceiver")
                .email("chat-receiver-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        String receiverToken = jwtUtil.generateToken(receiver);

        chatController.sendPrivateMessage(
                ChatMessage.builder()
                        .senderId(sender.getId())
                        .receiverId(receiver.getId())
                        .content("Hello from chat notification test!")
                        .build(),
                () -> String.valueOf(sender.getId())
        );

        mockMvc.perform(get("/api/notifications/unread-count")
                        .header("Authorization", "Bearer " + receiverToken))
                .andExpect(status().isOk())
                .andExpect(content().string("1"));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + receiverToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("ChatSender sent you a message: \\\"Hello from chat notification test!\\\"")));
    }

    @Test
    void projectSearchFilterSortPaginationUnlikeBookmarkAndDeleteWork() throws Exception {
        long ts = System.currentTimeMillis();
        User owner = userRepository.save(User.builder()
                .name("ProjOwner")
                .email("proj-owner-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User viewer = userRepository.save(User.builder()
                .name("ProjViewer")
                .email("proj-viewer-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        Project p1 = projectRepository.save(Project.builder()
                .title("Alpha React App " + ts)
                .description("Frontend dashboard")
                .techStack("React, Tailwind")
                .likeCount(0)
                .user(owner)
                .build());

        Project p2 = projectRepository.save(Project.builder()
                .title("Beta Spring Service " + ts)
                .description("Backend API")
                .techStack("Java, Spring Boot")
                .likeCount(0)
                .user(owner)
                .build());

        String ownerToken = jwtUtil.generateToken(owner);
        String viewerToken = jwtUtil.generateToken(viewer);

        // Search & tech filter
        mockMvc.perform(get("/api/projects")
                        .param("search", "Alpha")
                        .param("tech", "React")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Alpha React App " + ts)))
                .andExpect(content().string(not(containsString("Beta Spring Service " + ts))));

        // Paged endpoint
        mockMvc.perform(get("/api/projects/paged")
                        .param("page", "0")
                        .param("size", "1")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(1))
                .andExpect(jsonPath("$.content.length()").value(1));

        // Like & Unlike
        mockMvc.perform(post("/api/projects/" + p1.getId() + "/like")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk());
        assertEquals(5, userRepository.findById(owner.getId()).orElseThrow().getDevScore());

        mockMvc.perform(get("/api/projects/" + p1.getId())
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likedByCurrentUser").value(true))
                .andExpect(jsonPath("$.likeCount").value(1));

        mockMvc.perform(delete("/api/projects/" + p1.getId() + "/like")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk());
        assertEquals(0, userRepository.findById(owner.getId()).orElseThrow().getDevScore());

        // Bookmark & Saved list
        mockMvc.perform(post("/api/projects/" + p2.getId() + "/bookmark")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookmarked").value(true));

        mockMvc.perform(get("/api/projects/bookmarked")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Beta Spring Service " + ts)));

        // Add comment on p2 then delete p2 cleanly (tests dependency cleanup)
        mockMvc.perform(post("/api/comments/" + p2.getId())
                        .header("Authorization", "Bearer " + viewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Nice API!\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/projects/" + p2.getId())
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk());
    }

    @Test
    void badgeUpgradeLogsActivityAndNotifiesUser() throws Exception {
        long ts = System.currentTimeMillis();
        User user = userRepository.save(User.builder()
                .name("BadgeUser")
                .email("badge-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .devScore(45)
                .badge(BadgeLevel.NONE)
                .build());

        devScoreService.addPoints(user, 10);

        User updated = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(55, updated.getDevScore());
        assertEquals(BadgeLevel.BRONZE, updated.getBadge());

        String token = jwtUtil.generateToken(updated);

        mockMvc.perform(get("/api/activity")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("BADGE_EARNED")))
                .andExpect(content().string(containsString("BRONZE")));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("BRONZE badge")));
    }

    @Test
    void followersFollowingListsAndAdminModerationWork() throws Exception {
        long ts = System.currentTimeMillis();
        User admin = userRepository.save(User.builder()
                .name("SuperAdmin")
                .email("admin-test-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.ADMIN)
                .build());

        User u1 = userRepository.save(User.builder()
                .name("UserOne")
                .email("u1-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User u2 = userRepository.save(User.builder()
                .name("UserTwo")
                .email("u2-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        followRepository.save(Follow.builder().follower(u1).following(u2).build());

        Project proj = projectRepository.save(Project.builder()
                .title("Spam Project " + ts)
                .description("Test moderation")
                .techStack("JS")
                .user(u1)
                .build());

        String userToken = jwtUtil.generateToken(u1);
        String adminToken = jwtUtil.generateToken(admin);

        mockMvc.perform(get("/api/users/" + u2.getId() + "/followers")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("UserOne")));

        mockMvc.perform(get("/api/users/" + u1.getId() + "/following")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("UserTwo")));

        // Normal user blocked from admin stats
        mockMvc.perform(get("/api/admin/stats")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        // Admin views stats and removes project
        mockMvc.perform(get("/api/admin/stats")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").isNumber())
                .andExpect(jsonPath("$.totalProjects").isNumber());

        mockMvc.perform(delete("/api/admin/projects/" + proj.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        assertFalse(projectRepository.findById(proj.getId()).isPresent());
    }
}
