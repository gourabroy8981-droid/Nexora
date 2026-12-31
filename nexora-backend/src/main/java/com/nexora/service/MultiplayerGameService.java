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
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class MultiplayerGameService {

    public static final Map<String, String> MULTIPLAYER_GAMES = Map.of(
            "multi-ttt", "Tic-Tac-Toe 1v1",
            "connect-4", "Connect 4",
            "typer-battle", "Dev Typer Battle",
            "rps-duel", "Rock Paper Scissors",
            "chess", "Chess 1v1"
    );

    private static final List<String> BATTLE_SNIPPETS = List.of(
            "const room = await API.post('/multiplayer/invite', { receiverId, gameSlug });",
            "public ResponseEntity<GameRoom> joinRoom(@PathVariable String roomId) { return ResponseEntity.ok(service.join(roomId)); }",
            "SELECT u.name, g.high_score FROM game_scores g JOIN users u ON u.id = g.user_id ORDER BY g.high_score DESC;",
            "stompClient.subscribe('/topic/game-room/' + roomId, (frame) => setRoom(JSON.parse(frame.body)));"
    );

    private final Map<String, GameRoom> rooms = new ConcurrentHashMap<>();
    private final UserRepository userRepository;
    private final MessageRepository messageRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final NotificationService notificationService;

    @Data
    @AllArgsConstructor
    public static class GameRoom {
        private String roomId;
        private String gameSlug;
        private String gameTitle;
        private Long player1Id;
        private String player1Name;
        private String player1Avatar;
        private Long player2Id;
        private String player2Name;
        private String player2Avatar;
        private String status; // WAITING | ACTIVE | FINISHED
        private Long currentTurnUserId;
        private Long winnerId;
        private boolean draw;
        private Map<String, Object> state;
        private LocalDateTime updatedAt;
    }

    public GameRoom createInvite(User sender, Long receiverId, String gameSlug) {
        String title = MULTIPLAYER_GAMES.get(gameSlug);
        if (title == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown multiplayer game: " + gameSlug);
        }
        if (sender.getId().equals(receiverId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot invite yourself");
        }

        User receiver = userRepository.findById(receiverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Developer not found"));

        String roomId = UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> initialState = createInitialState(gameSlug, sender.getId(), receiver.getId());

        GameRoom room = new GameRoom(
                roomId,
                gameSlug,
                title,
                sender.getId(),
                sender.getName(),
                UserService.resolveProfileImageUrl(sender),
                receiver.getId(),
                receiver.getName(),
                UserService.resolveProfileImageUrl(receiver),
                "WAITING",
                sender.getId(),
                null,
                false,
                initialState,
                LocalDateTime.now()
        );
        rooms.put(roomId, room);

        String inviteContent = "__GAME_INVITE__|" + roomId + "|" + gameSlug + "|" + title;
        Message savedMsg = messageRepository.save(Message.builder()
                .sender(sender)
                .receiver(receiver)
                .content(inviteContent)
                .timestamp(LocalDateTime.now())
                .seen(false)
                .build());

        ChatMessage chatDto = ChatMessage.builder()
                .id(savedMsg.getId())
                .senderId(sender.getId())
                .receiverId(receiver.getId())
                .content(inviteContent)
                .timestamp(savedMsg.getTimestamp())
                .seen(false)
                .build();

        messagingTemplate.convertAndSend("/topic/private/" + receiver.getId(), chatDto);
        messagingTemplate.convertAndSend("/topic/private/" + sender.getId(), chatDto);

        notificationService.createNotification(
                receiver,
                sender.getName() + " invited you to play " + title + "! Click to join.",
                "/games/room/" + roomId
        );

        return room;
    }

    public GameRoom getRoom(String roomId, Long userId) {
        GameRoom room = rooms.get(roomId);
        if (room == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Game room not found or expired");
        }
        verifyParticipant(room, userId);
        return room;
    }

    public GameRoom joinRoom(String roomId, Long userId) {
        GameRoom room = getRoom(roomId, userId);
        synchronized (room) {
            if ("WAITING".equals(room.getStatus()) && room.getPlayer2Id().equals(userId)) {
                room.setStatus("ACTIVE");
                room.setUpdatedAt(LocalDateTime.now());
                broadcast(room);
            }
        }
        return room;
    }

    public GameRoom handleMove(String roomId, Long userId, Map<String, Object> payload) {
        GameRoom room = getRoom(roomId, userId);
        synchronized (room) {
            if ("FINISHED".equals(room.getStatus())) {
                return room;
            }
            if ("WAITING".equals(room.getStatus())) {
                room.setStatus("ACTIVE");
            }

            switch (room.getGameSlug()) {
                case "multi-ttt" -> applyTttMove(room, userId, payload);
                case "connect-4" -> applyConnect4Move(room, userId, payload);
                case "typer-battle" -> applyTyperMove(room, userId, payload);
                case "rps-duel" -> applyRpsMove(room, userId, payload);
                case "chess" -> applyChessMove(room, userId, payload);
                default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported game");
            }

            room.setUpdatedAt(LocalDateTime.now());
            broadcast(room);
            return room;
        }
    }

    public GameRoom rematch(String roomId, Long userId) {
        GameRoom room = getRoom(roomId, userId);
        synchronized (room) {
            room.setStatus("ACTIVE");
            room.setWinnerId(null);
            room.setDraw(false);
            room.setCurrentTurnUserId(room.getPlayer1Id());
            room.setState(createInitialState(room.getGameSlug(), room.getPlayer1Id(), room.getPlayer2Id()));
            room.setUpdatedAt(LocalDateTime.now());
            broadcast(room);
            return room;
        }
    }

    private Map<String, Object> createInitialState(String gameSlug, Long p1Id, Long p2Id) {
        Map<String, Object> state = new HashMap<>();
        switch (gameSlug) {
            case "multi-ttt" -> state.put("board", new ArrayList<>(Collections.nCopies(9, "")));
            case "connect-4" -> state.put("board", new ArrayList<>(Collections.nCopies(42, 0)));
            case "typer-battle" -> {
                String snippet = BATTLE_SNIPPETS.get(new Random().nextInt(BATTLE_SNIPPETS.size()));
                state.put("snippet", snippet);
                state.put("p1Progress", 0);
                state.put("p2Progress", 0);
                state.put("p1Wpm", 0);
                state.put("p2Wpm", 0);
            }
            case "rps-duel" -> {
                state.put("round", 1);
                state.put("p1Score", 0);
                state.put("p2Score", 0);
                state.put("p1Choice", "");
                state.put("p2Choice", "");
                state.put("lastRoundText", "Pick Rock, Paper, or Scissors!");
            }
            case "chess" -> {
                state.put("board", new ArrayList<>(List.of(
                        "r", "n", "b", "q", "k", "b", "n", "r",
                        "p", "p", "p", "p", "p", "p", "p", "p",
                        "", "", "", "", "", "", "", "",
                        "", "", "", "", "", "", "", "",
                        "", "", "", "", "", "", "", "",
                        "", "", "", "", "", "", "", "",
                        "P", "P", "P", "P", "P", "P", "P", "P",
                        "R", "N", "B", "Q", "K", "B", "N", "R"
                )));
                state.put("lastMove", "");
            }
        }
        return state;
    }

    @SuppressWarnings("unchecked")
    private void applyTttMove(GameRoom room, Long userId, Map<String, Object> payload) {
        if (!userId.equals(room.getCurrentTurnUserId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Not your turn");
        }
        int idx = ((Number) payload.get("index")).intValue();
        List<String> board = (List<String>) room.getState().get("board");
        if (idx < 0 || idx >= 9 || !board.get(idx).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid move");
        }

        String mark = userId.equals(room.getPlayer1Id()) ? "X" : "O";
        board.set(idx, mark);

        int[][] wins = {
                {0, 1, 2}, {3, 4, 5}, {6, 7, 8},
                {0, 3, 6}, {1, 4, 7}, {2, 5, 8},
                {0, 4, 8}, {2, 4, 6}
        };
        for (int[] w : wins) {
            if (!board.get(w[0]).isEmpty()
                    && board.get(w[0]).equals(board.get(w[1]))
                    && board.get(w[0]).equals(board.get(w[2]))) {
                room.setStatus("FINISHED");
                room.setWinnerId(userId);
                return;
            }
        }

        if (board.stream().noneMatch(String::isEmpty)) {
            room.setStatus("FINISHED");
            room.setDraw(true);
            return;
        }

        room.setCurrentTurnUserId(
                userId.equals(room.getPlayer1Id()) ? room.getPlayer2Id() : room.getPlayer1Id()
        );
    }

    @SuppressWarnings("unchecked")
    private void applyConnect4Move(GameRoom room, Long userId, Map<String, Object> payload) {
        if (!userId.equals(room.getCurrentTurnUserId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Not your turn");
        }
        int col = ((Number) payload.get("col")).intValue();
        if (col < 0 || col >= 7) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid column");
        }

        List<Integer> board = (List<Integer>) room.getState().get("board");
        int targetRow = -1;
        for (int r = 5; r >= 0; r--) {
            if (board.get(r * 7 + col) == 0) {
                targetRow = r;
                break;
            }
        }
        if (targetRow == -1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Column is full");
        }

        int piece = userId.equals(room.getPlayer1Id()) ? 1 : 2;
        board.set(targetRow * 7 + col, piece);

        if (hasConnect4Win(board, piece)) {
            room.setStatus("FINISHED");
            room.setWinnerId(userId);
            return;
        }

        if (board.stream().noneMatch(v -> v == 0)) {
            room.setStatus("FINISHED");
            room.setDraw(true);
            return;
        }

        room.setCurrentTurnUserId(
                userId.equals(room.getPlayer1Id()) ? room.getPlayer2Id() : room.getPlayer1Id()
        );
    }

    private boolean hasConnect4Win(List<Integer> b, int p) {
        for (int r = 0; r < 6; r++) {
            for (int c = 0; c < 7; c++) {
                if (c + 3 < 7 && b.get(r * 7 + c) == p && b.get(r * 7 + c + 1) == p
                        && b.get(r * 7 + c + 2) == p && b.get(r * 7 + c + 3) == p) return true;
                if (r + 3 < 6 && b.get(r * 7 + c) == p && b.get((r + 1) * 7 + c) == p
                        && b.get((r + 2) * 7 + c) == p && b.get((r + 3) * 7 + c) == p) return true;
                if (r + 3 < 6 && c + 3 < 7 && b.get(r * 7 + c) == p && b.get((r + 1) * 7 + c + 1) == p
                        && b.get((r + 2) * 7 + c + 2) == p && b.get((r + 3) * 7 + c + 3) == p) return true;
                if (r - 3 >= 0 && c + 3 < 7 && b.get(r * 7 + c) == p && b.get((r - 1) * 7 + c + 1) == p
                        && b.get((r - 2) * 7 + c + 2) == p && b.get((r - 3) * 7 + c + 3) == p) return true;
            }
        }
        return false;
    }

    private void applyTyperMove(GameRoom room, Long userId, Map<String, Object> payload) {
        int progress = Math.min(100, Math.max(0, ((Number) payload.getOrDefault("progress", 0)).intValue()));
        int wpm = Math.max(0, ((Number) payload.getOrDefault("wpm", 0)).intValue());

        if (userId.equals(room.getPlayer1Id())) {
            room.getState().put("p1Progress", progress);
            room.getState().put("p1Wpm", wpm);
        } else {
            room.getState().put("p2Progress", progress);
            room.getState().put("p2Wpm", wpm);
        }

        if (progress >= 100) {
            room.setStatus("FINISHED");
            room.setWinnerId(userId);
        }
    }

    private void applyRpsMove(GameRoom room, Long userId, Map<String, Object> payload) {
        String choice = String.valueOf(payload.getOrDefault("choice", "")).toUpperCase();
        if (!Set.of("ROCK", "PAPER", "SCISSORS").contains(choice)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid RPS choice");
        }

        Map<String, Object> s = room.getState();
        if (userId.equals(room.getPlayer1Id())) {
            s.put("p1Choice", choice);
        } else {
            s.put("p2Choice", choice);
        }

        String c1 = String.valueOf(s.get("p1Choice"));
        String c2 = String.valueOf(s.get("p2Choice"));
        if (c1.isEmpty() || c2.isEmpty()) {
            return;
        }

        int p1Score = ((Number) s.get("p1Score")).intValue();
        int p2Score = ((Number) s.get("p2Score")).intValue();
        int round = ((Number) s.get("round")).intValue();

        String summary;
        if (c1.equals(c2)) {
            summary = "Round " + round + ": Draw (" + c1 + " vs " + c2 + ")";
        } else if ((c1.equals("ROCK") && c2.equals("SCISSORS"))
                || (c1.equals("PAPER") && c2.equals("ROCK"))
                || (c1.equals("SCISSORS") && c2.equals("PAPER"))) {
            p1Score++;
            summary = "Round " + round + ": " + room.getPlayer1Name() + " won (" + c1 + " beats " + c2 + ")";
        } else {
            p2Score++;
            summary = "Round " + round + ": " + room.getPlayer2Name() + " won (" + c2 + " beats " + c1 + ")";
        }

        s.put("p1Score", p1Score);
        s.put("p2Score", p2Score);
        s.put("lastRoundText", summary);
        s.put("p1Choice", "");
        s.put("p2Choice", "");

        if (p1Score >= 3 || p2Score >= 3 || round >= 5) {
            room.setStatus("FINISHED");
            if (p1Score > p2Score) {
                room.setWinnerId(room.getPlayer1Id());
            } else if (p2Score > p1Score) {
                room.setWinnerId(room.getPlayer2Id());
            } else {
                room.setDraw(true);
            }
        } else {
            s.put("round", round + 1);
        }
    }

    @SuppressWarnings("unchecked")
    private void applyChessMove(GameRoom room, Long userId, Map<String, Object> payload) {
        if (!userId.equals(room.getCurrentTurnUserId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Not your turn");
        }
        int from = ((Number) payload.get("from")).intValue();
        int to = ((Number) payload.get("to")).intValue();
        List<String> board = (List<String>) room.getState().get("board");
        if (from < 0 || from >= 64 || to < 0 || to >= 64 || from == to) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid squares");
        }

        String piece = board.get(from);
        if (piece == null || piece.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No piece on source square");
        }
        boolean isWhiteTurn = userId.equals(room.getPlayer1Id());
        boolean isWhitePiece = Character.isUpperCase(piece.charAt(0));
        if (isWhiteTurn != isWhitePiece) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Not your piece");
        }

        String target = board.get(to);
        if (target != null && !target.isEmpty() && Character.isUpperCase(target.charAt(0)) == isWhiteTurn) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot capture your own piece");
        }

        String lastMoveStr = String.valueOf(room.getState().getOrDefault("lastMove", ""));
        if (!isValidChessMove(board, from, to, piece, target != null && !target.isEmpty(), lastMoveStr, true)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Illegal chess move");
        }

        String promotion = payload.get("promotion") != null ? String.valueOf(payload.get("promotion")) : "q";
        List<String> simulated = simulateChessMove(board, from, to, promotion);
        if (isChessKingInCheck(simulated, isWhiteTurn)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Move leaves your King in check");
        }

        for (int i = 0; i < 64; i++) {
            board.set(i, simulated.get(i));
        }
        String nextLastMove = from + "-" + to;
        room.getState().put("lastMove", nextLastMove);

        if ("k".equalsIgnoreCase(target)) {
            room.setStatus("FINISHED");
            room.setWinnerId(userId);
            return;
        }

        boolean nextWhiteTurn = !isWhiteTurn;
        boolean nextInCheck = isChessKingInCheck(board, nextWhiteTurn);
        boolean nextHasMoves = hasAnyLegalChessMove(board, nextWhiteTurn, nextLastMove);
        if (!nextHasMoves) {
            room.setStatus("FINISHED");
            if (nextInCheck) {
                room.setWinnerId(userId);
            } else {
                room.setDraw(true);
            }
            return;
        }

        room.setCurrentTurnUserId(
                userId.equals(room.getPlayer1Id()) ? room.getPlayer2Id() : room.getPlayer1Id()
        );
    }

    private List<String> simulateChessMove(List<String> board, int from, int to) {
        return simulateChessMove(board, from, to, "q");
    }

    private List<String> simulateChessMove(List<String> board, int from, int to, String promotion) {
        List<String> next = new ArrayList<>(board);
        String piece = next.get(from);
        int r1 = from / 8, c1 = from % 8;
        int r2 = to / 8, c2 = to % 8;

        if ("p".equalsIgnoreCase(piece) && c1 != c2 && (next.get(to) == null || next.get(to).isEmpty())) {
            next.set(r1 * 8 + c2, "");
        }
        if ("k".equalsIgnoreCase(piece) && Math.abs(c2 - c1) == 2) {
            if (c2 == 6) {
                next.set(r1 * 8 + 5, next.get(r1 * 8 + 7));
                next.set(r1 * 8 + 7, "");
            } else if (c2 == 2) {
                next.set(r1 * 8 + 3, next.get(r1 * 8 + 0));
                next.set(r1 * 8 + 0, "");
            }
        }
        String promo = (promotion != null && List.of("q", "r", "b", "n").contains(promotion.toLowerCase()))
                ? promotion.toLowerCase()
                : "q";
        String movedPiece = piece;
        if ("P".equals(piece) && r2 == 0) movedPiece = promo.toUpperCase();
        if ("p".equals(piece) && r2 == 7) movedPiece = promo.toLowerCase();
        next.set(to, movedPiece);
        next.set(from, "");
        return next;
    }

    private boolean isChessKingInCheck(List<String> board, boolean whiteKing) {
        String kingChar = whiteKing ? "K" : "k";
        int kingIdx = board.indexOf(kingChar);
        if (kingIdx == -1) return false;
        for (int i = 0; i < 64; i++) {
            String p = board.get(i);
            if (p != null && !p.isEmpty() && Character.isUpperCase(p.charAt(0)) != whiteKing) {
                if (isValidChessMove(board, i, kingIdx, p, true, "", false)) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean hasAnyLegalChessMove(List<String> board, boolean whiteTurn, String lastMove) {
        for (int from = 0; from < 64; from++) {
            String p = board.get(from);
            if (p == null || p.isEmpty() || Character.isUpperCase(p.charAt(0)) != whiteTurn) continue;
            for (int to = 0; to < 64; to++) {
                if (from == to) continue;
                String target = board.get(to);
                if (target != null && !target.isEmpty() && Character.isUpperCase(target.charAt(0)) == whiteTurn) continue;
                if (isValidChessMove(board, from, to, p, target != null && !target.isEmpty(), lastMove, true)) {
                    if (!isChessKingInCheck(simulateChessMove(board, from, to), whiteTurn)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private boolean isValidChessMove(List<String> board, int from, int to, String piece, boolean isCapture, String lastMove, boolean allowCastling) {
        int r1 = from / 8, c1 = from % 8;
        int r2 = to / 8, c2 = to % 8;
        int dr = r2 - r1, dc = c2 - c1;
        int adr = Math.abs(dr), adc = Math.abs(dc);
        char type = Character.toLowerCase(piece.charAt(0));
        boolean isWhite = Character.isUpperCase(piece.charAt(0));

        return switch (type) {
            case 'p' -> {
                int dir = isWhite ? -1 : 1;
                int startRow = isWhite ? 6 : 1;
                if (dc == 0 && !isCapture) {
                    if (dr == dir) yield true;
                    yield r1 == startRow && dr == 2 * dir && board.get((r1 + dir) * 8 + c1).isEmpty();
                }
                if (adc == 1 && dr == dir && isCapture) yield true;
                if (adc == 1 && dr == dir && !isCapture && lastMove != null && lastMove.contains("-")) {
                    String[] parts = lastMove.split("-");
                    int lmFrom = Integer.parseInt(parts[0]);
                    int lmTo = Integer.parseInt(parts[1]);
                    String enemyPawn = isWhite ? "p" : "P";
                    yield enemyPawn.equals(board.get(lmTo))
                            && Math.abs((lmTo / 8) - (lmFrom / 8)) == 2
                            && (lmTo / 8) == r1
                            && (lmTo % 8) == c2;
                }
                yield false;
            }
            case 'n' -> (adr == 2 && adc == 1) || (adr == 1 && adc == 2);
            case 'k' -> {
                if (adr <= 1 && adc <= 1) yield true;
                if (allowCastling && dr == 0 && adc == 2) {
                    int homeRow = isWhite ? 7 : 0;
                    String rookChar = isWhite ? "R" : "r";
                    if (r1 == homeRow && c1 == 4 && !isChessKingInCheck(board, isWhite)) {
                        if (c2 == 6 && rookChar.equals(board.get(homeRow * 8 + 7))
                                && board.get(homeRow * 8 + 5).isEmpty() && board.get(homeRow * 8 + 6).isEmpty()) {
                            yield !isChessKingInCheck(simulateChessMove(board, from, homeRow * 8 + 5), isWhite);
                        }
                        if (c2 == 2 && rookChar.equals(board.get(homeRow * 8 + 0))
                                && board.get(homeRow * 8 + 1).isEmpty() && board.get(homeRow * 8 + 2).isEmpty()
                                && board.get(homeRow * 8 + 3).isEmpty()) {
                            yield !isChessKingInCheck(simulateChessMove(board, from, homeRow * 8 + 3), isWhite);
                        }
                    }
                }
                yield false;
            }
            case 'r' -> (dr == 0 || dc == 0) && isPathClear(board, r1, c1, r2, c2);
            case 'b' -> adr == adc && isPathClear(board, r1, c1, r2, c2);
            case 'q' -> (dr == 0 || dc == 0 || adr == adc) && isPathClear(board, r1, c1, r2, c2);
            default -> false;
        };
    }

    private boolean isPathClear(List<String> board, int r1, int c1, int r2, int c2) {
        int sr = Integer.compare(r2, r1);
        int sc = Integer.compare(c2, c1);
        int r = r1 + sr, c = c1 + sc;
        while (r != r2 || c != c2) {
            if (!board.get(r * 8 + c).isEmpty()) return false;
            r += sr;
            c += sc;
        }
        return true;
    }

    private void verifyParticipant(GameRoom room, Long userId) {
        if (!room.getPlayer1Id().equals(userId) && !room.getPlayer2Id().equals(userId)) {
            throw new AccessDeniedException("You are not a player in this game room");
        }
    }

    private void broadcast(GameRoom room) {
        messagingTemplate.convertAndSend("/topic/game-room/" + room.getRoomId(), room);
    }
}
