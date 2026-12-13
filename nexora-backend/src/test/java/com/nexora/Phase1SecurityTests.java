package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.entity.*;
import com.nexora.enums.ActivityType;
import com.nexora.repository.ActivityRepository;
import com.nexora.repository.NotificationRepository;
import com.nexora.repository.UserRepository;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class Phase1SecurityTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private ActivityRepository activityRepository;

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
    void userBuilderSetsActiveDefaultTrue() {
        User user = User.builder()
                .name("Test")
                .email("builder-test@nexora.local")
                .password("encoded")
                .role(Role.USER)
                .build();

        assertTrue(user.isActive());
        assertFalse(user.isLocked());
        assertFalse(user.isDeleted());
        assertEquals(0, user.getDevScore());
    }

    @Test
    void registerValidationAndDuplicateEmailReturnProperErrors() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"email\":\"bad-email\",\"password\":\"\"}"))
                .andExpect(status().isBadRequest());

        String email = "phase1-dup-" + System.currentTimeMillis() + "@nexora.local";
        String body = String.format("{\"name\":\"Alice\",\"email\":\"%s\",\"password\":\"pass123\"}", email);

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        User saved = userRepository.findByEmail(email).orElseThrow();
        assertTrue(saved.isActive(), "Newly registered user must be active");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict());
    }

    @Test
    void chatEndpointsRequireAuthenticationAndParticipantOwnership() throws Exception {
        mockMvc.perform(get("/api/chat/messages/1/2"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/message/chat/1/2"))
                .andExpect(status().isForbidden());

        User alice = userRepository.save(User.builder()
                .name("Alice")
                .email("alice-" + System.currentTimeMillis() + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        String aliceToken = jwtUtil.generateToken(alice);

        mockMvc.perform(get("/api/chat/messages/" + (alice.getId() + 100) + "/" + (alice.getId() + 200))
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/chat/messages/" + alice.getId() + "/" + (alice.getId() + 200))
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk());
    }

    @Test
    void followAndNotificationEndpointsEnforceOwnershipAndHidePasswords() throws Exception {
        User alice = userRepository.save(User.builder()
                .name("Alice")
                .email("alice-own-" + System.currentTimeMillis() + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User bob = userRepository.save(User.builder()
                .name("Bob")
                .email("bob-own-" + System.currentTimeMillis() + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        Notification bobNotif = notificationRepository.save(Notification.builder()
                .receiver(bob)
                .message("Hello Bob")
                .createdAt(LocalDateTime.now())
                .build());

        activityRepository.save(Activity.builder()
                .actor(alice)
                .type(ActivityType.PROJECT_CREATED)
                .referenceId(1L)
                .description("Alice created a new project")
                .createdAt(LocalDateTime.now())
                .build());

        String aliceToken = jwtUtil.generateToken(alice);
        String bobToken = jwtUtil.generateToken(bob);

        // Alice cannot follow on Bob's behalf
        mockMvc.perform(post("/api/users/" + bob.getId() + "/follow/" + alice.getId())
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isForbidden());

        // Alice cannot mark Bob's notification as read
        mockMvc.perform(put("/api/notifications/" + bobNotif.getId() + "/read")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isForbidden());

        // Bob's notification response does not leak password hash
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("password"))));

        // Alice's activity feed does not leak password hash
        mockMvc.perform(get("/api/activity")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Alice")))
                .andExpect(content().string(not(containsString("password"))));
    }

    @Test
    void lockedOrDeletedUserTokenIsRejected() throws Exception {
        User lockedUser = userRepository.save(User.builder()
                .name("Locked")
                .email("locked-" + System.currentTimeMillis() + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isLocked(true)
                .build());

        String token = jwtUtil.generateToken(lockedUser);

        mockMvc.perform(get("/api/projects")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }
}
