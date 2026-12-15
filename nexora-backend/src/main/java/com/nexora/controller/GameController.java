package com.nexora.controller;

import com.nexora.entity.GameScore;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.repository.GameScoreRepository;
import com.nexora.repository.UserRepository;
import com.nexora.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@RestController
@RequestMapping("/api/games")
@RequiredArgsConstructor
public class GameController {

    private static final Set<String> VALID_GAMES = Set.of(
            "snake",
            "memory-match"
    );

    private final GameScoreRepository gameScoreRepository;
    private final UserRepository userRepository;

    @GetMapping("/my-scores")
    public ResponseEntity<Map<String, Map<String, Integer>>> getMyScores() {
        User currentUser = getCurrentUser();
        Map<String, Map<String, Integer>> result = new LinkedHashMap<>();

        for (GameScore gs : gameScoreRepository.findByUser_Id(currentUser.getId())) {
            result.put(gs.getGameSlug(), Map.of(
                    "highScore", gs.getHighScore(),
                    "gamesPlayed", gs.getGamesPlayed()
            ));
        }

        return ResponseEntity.ok(result);
    }

    @PostMapping("/{gameSlug}/score")
    public ResponseEntity<Map<String, Object>> submitScore(
            @PathVariable String gameSlug,
            @RequestBody Map<String, Integer> payload
    ) {
        if (!VALID_GAMES.contains(gameSlug)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown game: " + gameSlug);
        }

        Integer rawScore = payload != null ? payload.get("score") : null;
        if (rawScore == null || rawScore < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Score must be a non-negative integer");
        }

        User currentUser = getCurrentUser();
        GameScore record = gameScoreRepository.findByUser_IdAndGameSlug(currentUser.getId(), gameSlug)
                .orElseGet(() -> GameScore.builder()
                        .user(currentUser)
                        .gameSlug(gameSlug)
                        .highScore(0)
                        .gamesPlayed(0)
                        .build());

        boolean newRecord = rawScore > record.getHighScore();
        if (newRecord) {
            record.setHighScore(rawScore);
        }
        record.setGamesPlayed(record.getGamesPlayed() + 1);
        gameScoreRepository.save(record);

        return ResponseEntity.ok(Map.of(
                "gameSlug", gameSlug,
                "highScore", record.getHighScore(),
                "gamesPlayed", record.getGamesPlayed(),
                "newRecord", newRecord
        ));
    }

    @GetMapping("/{gameSlug}/leaderboard")
    public ResponseEntity<List<Map<String, Object>>> getGameLeaderboard(@PathVariable String gameSlug) {
        if (!VALID_GAMES.contains(gameSlug)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown game: " + gameSlug);
        }

        List<GameScore> topScores = gameScoreRepository
                .findTop10ByGameSlugOrderByHighScoreDescUpdatedAtAsc(gameSlug);

        List<Map<String, Object>> leaderboard = new ArrayList<>();
        int rank = 1;
        for (GameScore gs : topScores) {
            User u = gs.getUser();
            if (u == null || !u.isActive() || u.isDeleted() || u.getRole() == Role.ADMIN) {
                continue;
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("rank", rank++);
            row.put("userId", u.getId());
            row.put("name", u.getName());
            row.put("profileImage", UserService.resolveProfileImageUrl(u));
            row.put("highScore", gs.getHighScore());
            row.put("gamesPlayed", gs.getGamesPlayed());
            leaderboard.add(row);
        }

        return ResponseEntity.ok(leaderboard);
    }

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }
}
