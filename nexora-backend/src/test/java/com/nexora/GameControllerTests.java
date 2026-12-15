package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.repository.MessageRepository;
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

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class GameControllerTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private NotificationRepository notificationRepository;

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
    void submitsHighScoreAndReturnsLeaderboardExcludingAdmin() throws Exception {
        long ts = System.currentTimeMillis();
        User player = userRepository.save(User.builder()
                .name("ArcadePlayer-" + ts)
                .email("arcade-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        User admin = userRepository.save(User.builder()
                .name("ArcadeAdmin-" + ts)
                .email("arcade-admin-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.ADMIN)
                .isActive(true)
                .build());

        String playerToken = jwtUtil.generateToken(player);
        String adminToken = jwtUtil.generateToken(admin);

        mockMvc.perform(post("/api/games/snake/score")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"score\": 80}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.highScore").value(80))
                .andExpect(jsonPath("$.gamesPlayed").value(1))
                .andExpect(jsonPath("$.newRecord").value(true));

        // Lower score increments gamesPlayed without lowering highScore
        mockMvc.perform(post("/api/games/snake/score")
                        .header("Authorization", "Bearer " + playerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"score\": 40}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.highScore").value(80))
                .andExpect(jsonPath("$.gamesPlayed").value(2))
                .andExpect(jsonPath("$.newRecord").value(false));

        // Admin submits higher score but should be excluded from public arcade leaderboard
        mockMvc.perform(post("/api/games/snake/score")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"score\": 999}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/games/my-scores")
                        .header("Authorization", "Bearer " + playerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.snake.highScore").value(80))
                .andExpect(jsonPath("$.snake.gamesPlayed").value(2));

        mockMvc.perform(get("/api/games/snake/leaderboard")
                        .header("Authorization", "Bearer " + playerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name", hasItem(player.getName())))
                .andExpect(jsonPath("$[*].name", not(hasItem(admin.getName()))));
    }

    @Test
    void rejectsUnknownGameSlug() throws Exception {
        long ts = System.currentTimeMillis();
        User player = userRepository.save(User.builder()
                .name("InvalidSlugPlayer")
                .email("bad-slug-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        String token = jwtUtil.generateToken(player);

        mockMvc.perform(post("/api/games/unknown-game/score")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"score\": 10}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void multiplayerInviteCreatesChatMessageNotificationAndPlaysToWin() throws Exception {
        long ts = System.currentTimeMillis();
        User p1 = userRepository.save(User.builder()
                .name("P1-" + ts)
                .email("p1-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        User p2 = userRepository.save(User.builder()
                .name("P2-" + ts)
                .email("p2-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        String t1 = jwtUtil.generateToken(p1);
        String t2 = jwtUtil.generateToken(p2);

        String roomJson = mockMvc.perform(post("/api/multiplayer/invite")
                        .header("Authorization", "Bearer " + t1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"receiverId\": " + p2.getId() + ", \"gameSlug\": \"multi-ttt\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gameSlug").value("multi-ttt"))
                .andExpect(jsonPath("$.status").value("WAITING"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        String roomId = roomJson.replaceAll(".*\"roomId\":\"([^\"]+)\".*", "$1");

        // Invite saved in Chat messages and Notification Bell
        var msgs = messageRepository.findChatMessages(p1.getId(), p2.getId());
        org.junit.jupiter.api.Assertions.assertTrue(
                msgs.stream().anyMatch(m -> m.getContent().startsWith("__GAME_INVITE__|" + roomId))
        );
        org.junit.jupiter.api.Assertions.assertTrue(
                notificationRepository.countByReceiverEmailAndIsReadFalse(p2.getEmail()) >= 1
        );

        // P2 joins -> ACTIVE
        mockMvc.perform(post("/api/multiplayer/rooms/" + roomId + "/join")
                        .header("Authorization", "Bearer " + t2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        // Play moves: P1 wins top row (0, 1, 2)
        mockMvc.perform(post("/api/multiplayer/rooms/" + roomId + "/move")
                        .header("Authorization", "Bearer " + t1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"index\": 0}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/multiplayer/rooms/" + roomId + "/move")
                        .header("Authorization", "Bearer " + t2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"index\": 3}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/multiplayer/rooms/" + roomId + "/move")
                        .header("Authorization", "Bearer " + t1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"index\": 1}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/multiplayer/rooms/" + roomId + "/move")
                        .header("Authorization", "Bearer " + t2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"index\": 4}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/multiplayer/rooms/" + roomId + "/move")
                        .header("Authorization", "Bearer " + t1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"index\": 2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FINISHED"))
                .andExpect(jsonPath("$.winnerId").value(p1.getId()));
    }

    @Test
    void chessAndPartyGroupRoomInviteJoinStartAndMoveWork() throws Exception {
        long ts = System.currentTimeMillis();
        User host = userRepository.save(User.builder()
                .name("Host-" + ts)
                .email("host-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());
        User f1 = userRepository.save(User.builder()
                .name("Friend1-" + ts)
                .email("f1-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());
        User f2 = userRepository.save(User.builder()
                .name("Friend2-" + ts)
                .email("f2-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        String tHost = jwtUtil.generateToken(host);
        String tF1 = jwtUtil.generateToken(f1);
        String tF2 = jwtUtil.generateToken(f2);

        // 1. Chess 1v1 legal opening move (White e2->e4 = 52->36)
        String chessJson = mockMvc.perform(post("/api/multiplayer/invite")
                        .header("Authorization", "Bearer " + tHost)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"receiverId\": " + f1.getId() + ", \"gameSlug\": \"chess\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gameSlug").value("chess"))
                .andReturn()
                .getResponse()
                .getContentAsString();
        String chessRoomId = chessJson.replaceAll(".*\"roomId\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(post("/api/multiplayer/rooms/" + chessRoomId + "/move")
                        .header("Authorization", "Bearer " + tHost)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"from\": 52, \"to\": 36}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state.lastMove").value("52-36"));

        // 2. Party UNO (up to 6P): invite 2 friends, both join -> 3 players -> host starts -> draw move
        String partyJson = mockMvc.perform(post("/api/party/invite")
                        .header("Authorization", "Bearer " + tHost)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"gameSlug\": \"uno\", \"maxPlayers\": 6, \"receiverIds\": [" + f1.getId() + ", " + f2.getId() + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gameSlug").value("uno"))
                .andExpect(jsonPath("$.maxPlayers").value(6))
                .andReturn()
                .getResponse()
                .getContentAsString();
        String partyRoomId = partyJson.replaceAll(".*\"roomId\":\"([^\"]+)\".*", "$1");

        org.junit.jupiter.api.Assertions.assertTrue(
                messageRepository.findChatMessages(host.getId(), f1.getId())
                        .stream().anyMatch(m -> m.getContent().startsWith("__PARTY_INVITE__|" + partyRoomId))
        );

        mockMvc.perform(post("/api/party/rooms/" + partyRoomId + "/join")
                        .header("Authorization", "Bearer " + tF1))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/party/rooms/" + partyRoomId + "/join")
                        .header("Authorization", "Bearer " + tF2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players", hasSize(3)));

        mockMvc.perform(post("/api/party/rooms/" + partyRoomId + "/start")
                        .header("Authorization", "Bearer " + tHost))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        mockMvc.perform(post("/api/party/rooms/" + partyRoomId + "/move")
                        .header("Authorization", "Bearer " + tHost)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"DRAW\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentTurnIndex").value(1));
    }
}
