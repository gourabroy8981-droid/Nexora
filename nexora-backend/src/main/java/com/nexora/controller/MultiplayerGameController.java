package com.nexora.controller;

import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import com.nexora.service.MultiplayerGameService;
import com.nexora.service.MultiplayerGameService.GameRoom;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/multiplayer")
@RequiredArgsConstructor
public class MultiplayerGameController {

    private final MultiplayerGameService multiplayerGameService;
    private final UserRepository userRepository;

    @PostMapping("/invite")
    public ResponseEntity<GameRoom> sendInvite(@RequestBody Map<String, Object> body) {
        User sender = getCurrentUser();
        Long receiverId = body.get("receiverId") != null
                ? ((Number) body.get("receiverId")).longValue()
                : null;
        String gameSlug = body.get("gameSlug") != null ? String.valueOf(body.get("gameSlug")) : null;
        if (receiverId == null || gameSlug == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "receiverId and gameSlug are required");
        }
        return ResponseEntity.ok(multiplayerGameService.createInvite(sender, receiverId, gameSlug));
    }

    @GetMapping("/rooms/{roomId}")
    public ResponseEntity<GameRoom> getRoom(@PathVariable String roomId) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(multiplayerGameService.getRoom(roomId, currentUser.getId()));
    }

    @PostMapping("/rooms/{roomId}/join")
    public ResponseEntity<GameRoom> joinRoom(@PathVariable String roomId) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(multiplayerGameService.joinRoom(roomId, currentUser.getId()));
    }

    @PostMapping("/rooms/{roomId}/move")
    public ResponseEntity<GameRoom> makeMove(
            @PathVariable String roomId,
            @RequestBody Map<String, Object> payload
    ) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(multiplayerGameService.handleMove(roomId, currentUser.getId(), payload));
    }

    @PostMapping("/rooms/{roomId}/rematch")
    public ResponseEntity<GameRoom> rematch(@PathVariable String roomId) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(multiplayerGameService.rematch(roomId, currentUser.getId()));
    }

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }
}
