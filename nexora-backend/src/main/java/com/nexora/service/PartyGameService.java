package com.nexora.service;

import com.nexora.dto.ChatMessage;
import com.nexora.entity.Message;
import com.nexora.entity.User;
import com.nexora.repository.MessageRepository;
import com.nexora.repository.UserRepository;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class PartyGameService {

    public static final Map<String, String> PARTY_GAMES = Map.of(
            "ludo", "Ludo Party",
            "uno", "UNO Cards",
            "carrom", "Carrom Board"
    );

    private static final List<String> UNO_COLORS = List.of("RED", "BLUE", "GREEN", "YELLOW");
    private static final List<String> UNO_VALUES = List.of(
            "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "SKIP", "REVERSE", "+2"
    );
    private static final int[] LUDO_START_OFFSET = {0, 13, 26, 39};
    private static final Set<Integer> LUDO_SAFE_TRACK = Set.of(0, 8, 13, 21, 26, 34, 39, 47);

    private int getGlobalLudoCell(int playerIdx, int pos) {
        if (pos < 0 || pos > 50) return -1;
        return (LUDO_START_OFFSET[playerIdx % 4] + pos) % 52;
    }

    private final Map<String, PartyRoom> rooms = new ConcurrentHashMap<>();
    private final UserRepository userRepository;
    private final MessageRepository messageRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final NotificationService notificationService;

    @Data
    @AllArgsConstructor
    public static class PartyPlayer {
        private Long id;
        private String name;
        private String avatar;
        private int score;
    }

    @Data
    @AllArgsConstructor
    public static class PartyRoom {
        private String roomId;
        private String gameSlug;
        private String gameTitle;
        private Long hostId;
        private int maxPlayers;
        private List<PartyPlayer> players;
        private String status; // WAITING | ACTIVE | FINISHED
        private int currentTurnIndex;
        private Long winnerId;
        private String winnerName;
        private Map<String, Object> state;
        private LocalDateTime updatedAt;
    }

    public PartyRoom createPartyInvite(User host, String gameSlug, int maxPlayers, List<Long> receiverIds) {
        String title = PARTY_GAMES.get(gameSlug);
        if (title == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown party game: " + gameSlug);
        }
        int maxAllowed = "uno".equals(gameSlug) ? 6 : 4;
        int clampedMax = Math.max(2, Math.min(maxAllowed, maxPlayers));

        String roomId = "p-" + UUID.randomUUID().toString().substring(0, 6);
        List<PartyPlayer> players = new ArrayList<>();
        players.add(new PartyPlayer(host.getId(), host.getName(), UserService.resolveProfileImageUrl(host), 0));

        PartyRoom room = new PartyRoom(
                roomId,
                gameSlug,
                title,
                host.getId(),
                clampedMax,
                players,
                "WAITING",
                0,
                null,
                null,
                new HashMap<>(),
                LocalDateTime.now()
        );
        rooms.put(roomId, room);

        if (receiverIds != null) {
            String inviteContent = "__PARTY_INVITE__|" + roomId + "|" + gameSlug + "|" + title + "|" + clampedMax;
            for (Long rid : receiverIds.stream().distinct().toList()) {
                if (rid == null || rid.equals(host.getId())) continue;
                User receiver = userRepository.findById(rid).orElse(null);
                if (receiver == null) continue;

                Message saved = messageRepository.save(Message.builder()
                        .sender(host)
                        .receiver(receiver)
                        .content(inviteContent)
                        .timestamp(LocalDateTime.now())
                        .seen(false)
                        .build());

                ChatMessage chatDto = ChatMessage.builder()
                        .id(saved.getId())
                        .senderId(host.getId())
                        .receiverId(receiver.getId())
                        .content(inviteContent)
                        .timestamp(saved.getTimestamp())
                        .seen(false)
                        .build();

                messagingTemplate.convertAndSend("/topic/private/" + receiver.getId(), chatDto);
                messagingTemplate.convertAndSend("/topic/private/" + host.getId(), chatDto);

                notificationService.createNotification(
                        receiver,
                        host.getName() + " invited you to a " + title + " party! Click to join.",
                        "/games/party-room/" + roomId
                );
            }
        }

        return room;
    }

    public PartyRoom getRoom(String roomId) {
        PartyRoom room = rooms.get(roomId);
        if (room == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Party room not found or expired");
        }
        return room;
    }

    public PartyRoom joinRoom(String roomId, User user) {
        PartyRoom room = getRoom(roomId);
        synchronized (room) {
            boolean alreadyIn = room.getPlayers().stream().anyMatch(p -> p.getId().equals(user.getId()));
            if (!alreadyIn) {
                if (room.getPlayers().size() >= room.getMaxPlayers()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Party room is full");
                }
                if (!"WAITING".equals(room.getStatus())) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Match already started");
                }
                room.getPlayers().add(new PartyPlayer(
                        user.getId(), user.getName(), UserService.resolveProfileImageUrl(user), 0
                ));
                if (room.getPlayers().size() >= room.getMaxPlayers()) {
                    startRoomInternal(room);
                }
                room.setUpdatedAt(LocalDateTime.now());
                broadcast(room);
            }
            return room;
        }
    }

    public PartyRoom startRoom(String roomId, Long userId) {
        PartyRoom room = getRoom(roomId);
        synchronized (room) {
            if (!room.getHostId().equals(userId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can start early");
            }
            if (room.getPlayers().size() < 2) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Need at least 2 players to start");
            }
            if ("WAITING".equals(room.getStatus())) {
                startRoomInternal(room);
                room.setUpdatedAt(LocalDateTime.now());
                broadcast(room);
            }
            return room;
        }
    }

    public PartyRoom handleMove(String roomId, Long userId, Map<String, Object> payload) {
        PartyRoom room = getRoom(roomId);
        synchronized (room) {
            if (!"ACTIVE".equals(room.getStatus())) {
                return room;
            }
            int turnIdx = room.getCurrentTurnIndex();
            int actorIdx = -1;
            for (int i = 0; i < room.getPlayers().size(); i++) {
                if (room.getPlayers().get(i).getId().equals(userId)) {
                    actorIdx = i;
                    break;
                }
            }
            if (actorIdx == -1) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not in this party room");
            }
            String action = String.valueOf(payload != null ? payload.getOrDefault("action", "") : "");
            boolean isOutOfTurnUno = "uno".equals(room.getGameSlug())
                    && ("CALL_UNO".equals(action) || "CATCH_UNO".equals(action));
            if (!isOutOfTurnUno && actorIdx != turnIdx) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Not your turn");
            }

            switch (room.getGameSlug()) {
                case "ludo" -> applyLudoMove(room, actorIdx, payload);
                case "uno" -> applyUnoMove(room, actorIdx, payload);
                case "carrom" -> applyCarromMove(room, actorIdx, payload);
                default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported party game");
            }

            room.setUpdatedAt(LocalDateTime.now());
            broadcast(room);
            return room;
        }
    }

    public PartyRoom rematch(String roomId) {
        PartyRoom room = getRoom(roomId);
        synchronized (room) {
            room.getPlayers().forEach(p -> p.setScore(0));
            startRoomInternal(room);
            room.setUpdatedAt(LocalDateTime.now());
            broadcast(room);
            return room;
        }
    }

    private void startRoomInternal(PartyRoom room) {
        room.setStatus("ACTIVE");
        room.setWinnerId(null);
        room.setWinnerName(null);
        room.setCurrentTurnIndex(0);
        room.setState(createInitialState(room.getGameSlug(), room.getPlayers().size()));
    }

    private Map<String, Object> createInitialState(String gameSlug, int playerCount) {
        Map<String, Object> s = new HashMap<>();
        switch (gameSlug) {
            case "ludo" -> {
                List<List<Integer>> tokens = new ArrayList<>();
                for (int i = 0; i < playerCount; i++) {
                    tokens.add(new ArrayList<>(List.of(-1, -1, -1, -1)));
                }
                s.put("tokens", tokens);
                s.put("dice", null);
                s.put("playerDice", new ArrayList<>(Collections.nCopies(playerCount, null)));
                s.put("consecutiveSixes", 0);
                s.put("phase", "ROLL"); // ROLL | MOVE
                s.put("log", "Roll the dice to begin!");
            }
            case "uno" -> {
                List<Map<String, String>> deck = buildUnoDeck();
                Collections.shuffle(deck);
                List<List<Map<String, String>>> hands = new ArrayList<>();
                for (int p = 0; p < playerCount; p++) {
                    List<Map<String, String>> hand = new ArrayList<>();
                    for (int c = 0; c < 7; c++) hand.add(deck.remove(0));
                    hands.add(hand);
                }
                Map<String, String> topCard = deck.remove(0);
                while ("WILD".equals(topCard.get("color"))) {
                    deck.add(topCard);
                    topCard = deck.remove(0);
                }
                s.put("hands", hands);
                s.put("deck", deck);
                s.put("topCard", topCard);
                s.put("activeColor", topCard.get("color"));
                s.put("direction", 1);
                List<Boolean> unoSafe = new ArrayList<>(Collections.nCopies(playerCount, false));
                s.put("unoSafe", unoSafe);
                s.put("canPassAfterDraw", false);
                s.put("log", "UNO started! Match color or value.");
            }
            case "carrom" -> {
                // 9 white (10pts), 9 black (10pts), 1 red queen (50pts) in center cluster
                List<Map<String, Object>> coins = new ArrayList<>();
                coins.add(coin(0, 0, "RED"));
                for (int i = 0; i < 6; i++) {
                    double angle = i * Math.PI / 3;
                    coins.add(coin(Math.cos(angle) * 20, Math.sin(angle) * 20, i % 2 == 0 ? "WHITE" : "BLACK"));
                }
                for (int i = 0; i < 12; i++) {
                    double angle = i * Math.PI / 6;
                    coins.add(coin(Math.cos(angle) * 38, Math.sin(angle) * 38, i % 2 == 0 ? "BLACK" : "WHITE"));
                }
                s.put("coins", coins);
                s.put("log", "Aim striker and shoot!");
            }
        }
        return s;
    }

    private Map<String, Object> coin(double x, double y, String color) {
        Map<String, Object> m = new HashMap<>();
        m.put("x", x);
        m.put("y", y);
        m.put("color", color);
        m.put("pocketed", false);
        return m;
    }

    @SuppressWarnings("unchecked")
    private void applyLudoMove(PartyRoom room, int pIdx, Map<String, Object> payload) {
        String action = String.valueOf(payload.getOrDefault("action", ""));
        Map<String, Object> s = room.getState();
        List<List<Integer>> tokens = (List<List<Integer>>) s.get("tokens");
        int n = room.getPlayers().size();

        if ("ROLL".equals(action)) {
            int dice = new Random().nextInt(6) + 1;
            int consecutiveSixes = ((Number) s.getOrDefault("consecutiveSixes", 0)).intValue();
            List<Integer> playerDice = (List<Integer>) s.computeIfAbsent(
                    "playerDice", k -> new ArrayList<>(Collections.nCopies(n, null))
            );
            playerDice.set(pIdx, dice);
            s.put("dice", dice);

            if (dice == 6 && consecutiveSixes >= 2) {
                s.put("consecutiveSixes", 0);
                s.put("phase", "ROLL");
                int nextIdx = (pIdx + 1) % n;
                playerDice.set(nextIdx, null);
                s.put("log", room.getPlayers().get(pIdx).getName() + " rolled three 6s! Turn forfeited → "
                        + room.getPlayers().get(nextIdx).getName());
                room.setCurrentTurnIndex(nextIdx);
                return;
            }

            List<Integer> myTokens = tokens.get(pIdx);
            boolean canMove = myTokens.stream().anyMatch(pos ->
                    (pos == -1 && dice == 6) || (pos >= 0 && pos < 57 && pos + dice <= 57)
            );
            if (!canMove) {
                s.put("consecutiveSixes", 0);
                s.put("phase", "ROLL");
                int nextIdx = (pIdx + 1) % n;
                playerDice.set(nextIdx, null);
                s.put("log", room.getPlayers().get(pIdx).getName() + " rolled " + dice + " (no valid moves).");
                room.setCurrentTurnIndex(nextIdx);
            } else {
                s.put("consecutiveSixes", dice == 6 ? consecutiveSixes + 1 : 0);
                s.put("phase", "MOVE");
                s.put("log", room.getPlayers().get(pIdx).getName() + " rolled " + dice + "! Pick a token.");
            }
            return;
        }

        if ("MOVE".equals(action)) {
            Integer dice = (Integer) s.get("dice");
            int tIdx = ((Number) payload.get("tokenIndex")).intValue();
            if (dice == null || tIdx < 0 || tIdx >= 4) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Ludo move");
            }
            List<Integer> myTokens = tokens.get(pIdx);
            int cur = myTokens.get(tIdx);
            int newPos;
            if (cur == -1) {
                if (dice != 6) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Need 6 to unlock token");
                newPos = 0;
            } else if (cur + dice <= 57) {
                newPos = cur + dice;
            } else {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Overshoots home");
            }
            myTokens.set(tIdx, newPos);

            // Real Ludo capture on non-safe outer-track cells
            String capturedName = null;
            int landedGlobal = getGlobalLudoCell(pIdx, newPos);
            if (landedGlobal != -1 && !LUDO_SAFE_TRACK.contains(landedGlobal)) {
                for (int opIdx = 0; opIdx < tokens.size(); opIdx++) {
                    if (opIdx == pIdx) continue;
                    List<Integer> oppTokens = tokens.get(opIdx);
                    for (int ot = 0; ot < 4; ot++) {
                        if (getGlobalLudoCell(opIdx, oppTokens.get(ot)) == landedGlobal) {
                            oppTokens.set(ot, -1);
                            capturedName = room.getPlayers().get(opIdx).getName();
                        }
                    }
                }
            }

            if (myTokens.stream().allMatch(pos -> pos == 57)) {
                room.setStatus("FINISHED");
                room.setWinnerId(room.getPlayers().get(pIdx).getId());
                room.setWinnerName(room.getPlayers().get(pIdx).getName());
                s.put("log", room.getWinnerName() + " brought all tokens home and WON!");
                return;
            }

            s.put("phase", "ROLL");
            List<Integer> playerDice = (List<Integer>) s.computeIfAbsent(
                    "playerDice", k -> new ArrayList<>(Collections.nCopies(n, null))
            );
            if (capturedName != null) {
                playerDice.set(pIdx, null);
                s.put("log", "💥 " + room.getPlayers().get(pIdx).getName() + " captured " + capturedName + "'s token! Bonus roll!");
            } else if (dice == 6) {
                playerDice.set(pIdx, null);
                s.put("log", room.getPlayers().get(pIdx).getName() + " rolled 6 and gets another turn!");
            } else {
                s.put("consecutiveSixes", 0);
                int nextIdx = (pIdx + 1) % n;
                playerDice.set(nextIdx, null);
                room.setCurrentTurnIndex(nextIdx);
                s.put("log", room.getPlayers().get(nextIdx).getName() + "'s turn.");
            }
        }
    }

    @SuppressWarnings("unchecked")
    private void applyUnoMove(PartyRoom room, int pIdx, Map<String, Object> payload) {
        String action = String.valueOf(payload.getOrDefault("action", ""));
        Map<String, Object> s = room.getState();
        List<List<Map<String, String>>> hands = (List<List<Map<String, String>>>) s.get("hands");
        List<Map<String, String>> deck = (List<Map<String, String>>) s.get("deck");
        Map<String, String> topCard = (Map<String, String>) s.get("topCard");
        String activeColor = String.valueOf(s.get("activeColor"));
        int dir = ((Number) s.get("direction")).intValue();
        int n = room.getPlayers().size();
        List<Boolean> unoSafe = (List<Boolean>) s.computeIfAbsent("unoSafe",
                k -> new ArrayList<>(Collections.nCopies(n, false)));

        if ("CALL_UNO".equals(action)) {
            if (hands.get(pIdx).size() <= 2) {
                unoSafe.set(pIdx, true);
                s.put("log", "📣 " + room.getPlayers().get(pIdx).getName() + " shouted UNO!");
            }
            return;
        }

        if ("CATCH_UNO".equals(action)) {
            int targetIdx = ((Number) payload.getOrDefault("targetIndex", -1)).intValue();
            if (targetIdx >= 0 && targetIdx < n && targetIdx != pIdx
                    && hands.get(targetIdx).size() == 1 && !Boolean.TRUE.equals(unoSafe.get(targetIdx))) {
                for (int i = 0; i < 2; i++) {
                    if (deck.isEmpty()) {
                        deck.addAll(buildUnoDeck());
                        Collections.shuffle(deck);
                    }
                    hands.get(targetIdx).add(deck.remove(0));
                }
                unoSafe.set(targetIdx, false);
                s.put("log", "🚨 GOTCHA! " + room.getPlayers().get(targetIdx).getName() + " forgot UNO and drew +2!");
            }
            return;
        }

        if ("DRAW".equals(action)) {
            if (Boolean.TRUE.equals(s.get("canPassAfterDraw"))) return;
            if (deck.isEmpty()) {
                deck.addAll(buildUnoDeck());
                Collections.shuffle(deck);
            }
            Map<String, String> drawn = deck.remove(0);
            hands.get(pIdx).add(drawn);
            unoSafe.set(pIdx, false);
            boolean playableDrawn = "WILD".equals(drawn.get("color"))
                    || drawn.get("color").equals(activeColor)
                    || drawn.get("value").equals(topCard.get("value"));
            if (playableDrawn) {
                s.put("canPassAfterDraw", true);
                s.put("log", room.getPlayers().get(pIdx).getName() + " drew a playable card! Play it or Pass.");
            } else {
                s.put("canPassAfterDraw", false);
                s.put("log", room.getPlayers().get(pIdx).getName() + " drew a card.");
                room.setCurrentTurnIndex((pIdx + dir + n) % n);
            }
            return;
        }

        if ("PASS".equals(action)) {
            s.put("canPassAfterDraw", false);
            int nextIdx = (pIdx + dir + n) % n;
            s.put("log", room.getPlayers().get(pIdx).getName() + " passed → " + room.getPlayers().get(nextIdx).getName() + "'s turn.");
            room.setCurrentTurnIndex(nextIdx);
            return;
        }

        if ("PLAY".equals(action)) {
            s.put("canPassAfterDraw", false);
            int cardIdx = ((Number) payload.get("cardIndex")).intValue();
            List<Map<String, String>> hand = hands.get(pIdx);
            if (cardIdx < 0 || cardIdx >= hand.size()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid card");
            }
            Map<String, String> card = hand.get(cardIdx);
            String color = card.get("color");
            String value = card.get("value");

            boolean playable = "WILD".equals(color)
                    || color.equals(activeColor)
                    || value.equals(topCard.get("value"));
            if (!playable) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Card does not match color or value");
            }

            hand.remove(cardIdx);
            if (hand.size() != 1) {
                unoSafe.set(pIdx, false);
            }
            s.put("topCard", card);
            String chosenColor = "WILD".equals(color)
                    ? String.valueOf(payload.getOrDefault("chosenColor", "RED")).toUpperCase()
                    : color;
            s.put("activeColor", UNO_COLORS.contains(chosenColor) ? chosenColor : "RED");

            if (hand.isEmpty()) {
                room.setStatus("FINISHED");
                room.setWinnerId(room.getPlayers().get(pIdx).getId());
                room.setWinnerName(room.getPlayers().get(pIdx).getName());
                s.put("log", room.getWinnerName() + " played their last card and WON UNO!");
                return;
            }

            int step = 1;
            if ("REVERSE".equals(value)) {
                if (n == 2) step = 2;
                else dir = -dir;
                s.put("direction", dir);
            } else if ("SKIP".equals(value)) {
                step = 2;
            } else if ("+2".equals(value) || "+4".equals(value)) {
                int drawCount = "+4".equals(value) ? 4 : 2;
                int victim = (pIdx + dir + n) % n;
                for (int i = 0; i < drawCount; i++) {
                    if (deck.isEmpty()) {
                        deck.addAll(buildUnoDeck());
                        Collections.shuffle(deck);
                    }
                    hands.get(victim).add(deck.remove(0));
                }
                unoSafe.set(victim, false);
                step = 2;
            }

            int nextTurn = ((pIdx + dir * step) % n + n) % n;
            room.setCurrentTurnIndex(nextTurn);
            s.put("log", room.getPlayers().get(pIdx).getName() + " played " + color + " " + value + "!");
        }
    }

    @SuppressWarnings("unchecked")
    private void applyCarromMove(PartyRoom room, int pIdx, Map<String, Object> payload) {
        Map<String, Object> s = room.getState();
        List<Map<String, Object>> updatedCoins = (List<Map<String, Object>>) payload.get("coins");
        int pointsGained = ((Number) payload.getOrDefault("pointsGained", 0)).intValue();
        int oppPoints = ((Number) payload.getOrDefault("oppPoints", 0)).intValue();
        if (updatedCoins != null) {
            s.put("coins", updatedCoins);
        }
        PartyPlayer player = room.getPlayers().get(pIdx);
        player.setScore(player.getScore() + Math.max(0, pointsGained));
        if (oppPoints > 0) {
            int oppIdx = (pIdx + 1) % room.getPlayers().size();
            PartyPlayer opp = room.getPlayers().get(oppIdx);
            opp.setScore(opp.getScore() + oppPoints);
        }

        List<Map<String, Object>> coins = (List<Map<String, Object>>) s.get("coins");
        boolean allPocketed = coins != null && coins.stream().allMatch(c -> Boolean.TRUE.equals(c.get("pocketed")));
        if (allPocketed) {
            if (room.getPlayers().size() == 4) {
                int teamA = room.getPlayers().get(0).getScore() + room.getPlayers().get(2).getScore();
                int teamB = room.getPlayers().get(1).getScore() + room.getPlayers().get(3).getScore();
                boolean aWins = teamA >= teamB;
                PartyPlayer lead = aWins ? room.getPlayers().get(0) : room.getPlayers().get(1);
                String teamName = aWins
                        ? "Team A (" + room.getPlayers().get(0).getName() + " & " + room.getPlayers().get(2).getName() + ")"
                        : "Team B (" + room.getPlayers().get(1).getName() + " & " + room.getPlayers().get(3).getName() + ")";
                room.setStatus("FINISHED");
                room.setWinnerId(lead.getId());
                room.setWinnerName(teamName);
                s.put("log", teamName + " won Carrom 2v2 with " + Math.max(teamA, teamB) + " pts!");
            } else {
                PartyPlayer best = room.getPlayers().stream()
                        .max(Comparator.comparingInt(PartyPlayer::getScore))
                        .orElse(player);
                room.setStatus("FINISHED");
                room.setWinnerId(best.getId());
                room.setWinnerName(best.getName());
                s.put("log", best.getName() + " won Carrom with " + best.getScore() + " pts!");
            }
            return;
        }

        if (pointsGained <= 0) {
            room.setCurrentTurnIndex((pIdx + 1) % room.getPlayers().size());
        }
        s.put("log", pointsGained > 0
                ? player.getName() + " pocketed +" + pointsGained + " pts! Shoot again."
                : room.getPlayers().get(room.getCurrentTurnIndex()).getName() + "'s turn.");
    }

    private List<Map<String, String>> buildUnoDeck() {
        List<Map<String, String>> deck = new ArrayList<>();
        for (String c : UNO_COLORS) {
            for (String v : UNO_VALUES) {
                deck.add(Map.of("color", c, "value", v));
                if (!"0".equals(v)) deck.add(Map.of("color", c, "value", v));
            }
        }
        for (int i = 0; i < 4; i++) {
            deck.add(Map.of("color", "WILD", "value", "WILD"));
            deck.add(Map.of("color", "WILD", "value", "+4"));
        }
        return deck;
    }

    private void broadcast(PartyRoom room) {
        messagingTemplate.convertAndSend("/topic/party-room/" + room.getRoomId(), room);
    }
}
