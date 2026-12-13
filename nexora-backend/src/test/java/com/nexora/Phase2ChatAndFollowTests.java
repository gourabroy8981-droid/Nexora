package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.config.UserHandshakeHandler;
import com.nexora.config.WebSocketEventListener;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import com.nexora.service.OnlineUserService;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.messaging.SessionConnectEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;
import java.util.HashMap;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class Phase2ChatAndFollowTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private OnlineUserService onlineUserService;

    @Autowired
    private WebSocketEventListener webSocketEventListener;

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
    void followLogsActivityUpdatesDevScoreAndNotifiesTarget() throws Exception {
        long ts = System.currentTimeMillis();
        User follower = userRepository.save(User.builder()
                .name("FollowerUser")
                .email("follower-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        User target = userRepository.save(User.builder()
                .name("TargetUser")
                .email("target-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        String followerToken = jwtUtil.generateToken(follower);
        String targetToken = jwtUtil.generateToken(target);

        mockMvc.perform(post("/api/users/" + follower.getId() + "/follow/" + target.getId())
                        .header("Authorization", "Bearer " + followerToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("followed successfully")));

        User updatedTarget = userRepository.findById(target.getId()).orElseThrow();
        assertEquals(10, updatedTarget.getDevScore());

        mockMvc.perform(get("/api/activity")
                        .header("Authorization", "Bearer " + followerToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("USER_FOLLOWED")))
                .andExpect(content().string(containsString("FollowerUser followed TargetUser")));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("FollowerUser started following you")));
    }

    @Test
    void deletedAndLockedUsersAreExcludedFromChatContactsAndSuggestions() throws Exception {
        long ts = System.currentTimeMillis();
        User viewer = userRepository.save(User.builder()
                .name("Viewer-" + ts)
                .email("viewer-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());

        userRepository.save(User.builder()
                .name("DeletedDev-" + ts)
                .email("deleted-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .deleted(true)
                .isActive(false)
                .build());

        userRepository.save(User.builder()
                .name("LockedDev-" + ts)
                .email("locked-dev-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isLocked(true)
                .devScore(9999)
                .build());

        String viewerToken = jwtUtil.generateToken(viewer);

        mockMvc.perform(get("/api/users/all")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("DeletedDev-" + ts))));

        mockMvc.perform(get("/api/users/" + viewer.getId() + "/suggested")
                        .header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("DeletedDev-" + ts))))
                .andExpect(content().string(not(containsString("LockedDev-" + ts))));
    }

    @Test
    void webSocketHandshakeAndEventListenerTrackOnlineUsers() throws Exception {
        class TestHandshakeHandler extends UserHandshakeHandler {
            Principal resolve(ServletServerHttpRequest req) {
                return determineUser(req, mock(WebSocketHandler.class), new HashMap<>());
            }
        }

        MockHttpServletRequest servletReq = new MockHttpServletRequest("GET", "/ws");
        servletReq.setQueryString("userId=424242");
        Principal principal = new TestHandshakeHandler().resolve(new ServletServerHttpRequest(servletReq));
        assertNotNull(principal);
        assertEquals("424242", principal.getName());

        StompHeaderAccessor connectAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        connectAccessor.setSessionId("test-session-1");
        connectAccessor.setUser(principal);
        Message<byte[]> connectMsg = MessageBuilder.createMessage(new byte[0], connectAccessor.getMessageHeaders());
        webSocketEventListener.handleConnect(new SessionConnectEvent(this, connectMsg, principal));

        assertTrue(onlineUserService.getOnlineUsers().contains(424242L));

        User authUser = userRepository.save(User.builder()
                .name("OnlineChecker")
                .email("online-" + System.currentTimeMillis() + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .build());
        String token = jwtUtil.generateToken(authUser);

        mockMvc.perform(get("/api/chat/online-users")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("424242")));

        StompHeaderAccessor disconnectAccessor = StompHeaderAccessor.create(StompCommand.DISCONNECT);
        disconnectAccessor.setSessionId("test-session-1");
        disconnectAccessor.setUser(principal);
        Message<byte[]> disconnectMsg = MessageBuilder.createMessage(new byte[0], disconnectAccessor.getMessageHeaders());
        webSocketEventListener.handleDisconnect(new SessionDisconnectEvent(this, disconnectMsg, "test-session-1", null));

        assertFalse(onlineUserService.getOnlineUsers().contains(424242L));
    }
}
