package com.nexora.controller;

import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import com.nexora.service.PartyGameService;
import com.nexora.service.PartyGameService.PartyRoom;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/party")
@RequiredArgsConstructor
public class PartyGameController {

    private final PartyGameService partyGameService;
    private final UserRepository userRepository;

    @PostMapping("/invite")
    @SuppressWarnings("unchecked")
    public ResponseEntity<PartyRoom> createPartyInvite(@RequestBody Map<String, Object> body) {
        User host = getCurrentUser();
        String gameSlug = body.get("gameSlug") != null ? String.valueOf(body.get("gameSlug")) : null;
        int maxPlayers = body.get("maxPlayers") != null ? ((Number) body.get("maxPlayers")).intValue() : 4;
        List<Number> rawIds = (List<Number>) body.get("receiverIds");
        List<Long> receiverIds = rawIds != null
                ? rawIds.stream().map(Number::longValue).toList()
                : List.of();

        if (gameSlug == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "gameSlug is required");
        }

        return ResponseEntity.ok(partyGameService.createPartyInvite(host, gameSlug, maxPlayers, receiverIds));
    }

    @GetMapping("/rooms/{roomId}")
    public ResponseEntity<PartyRoom> getRoom(@PathVariable String roomId) {
        return ResponseEntity.ok(partyGameService.getRoom(roomId));
    }

    @PostMapping("/rooms/{roomId}/join")
    public ResponseEntity<PartyRoom> joinRoom(@PathVariable String roomId) {
        return ResponseEntity.ok(partyGameService.joinRoom(roomId, getCurrentUser()));
    }

    @PostMapping("/rooms/{roomId}/start")
    public ResponseEntity<PartyRoom> startRoom(@PathVariable String roomId) {
        return ResponseEntity.ok(partyGameService.startRoom(roomId, getCurrentUser().getId()));
    }

    @PostMapping("/rooms/{roomId}/move")
    public ResponseEntity<PartyRoom> makeMove(
            @PathVariable String roomId,
            @RequestBody Map<String, Object> payload
    ) {
        return ResponseEntity.ok(partyGameService.handleMove(roomId, getCurrentUser().getId(), payload));
    }

    @PostMapping("/rooms/{roomId}/rematch")
    public ResponseEntity<PartyRoom> rematch(@PathVariable String roomId) {
        return ResponseEntity.ok(partyGameService.rematch(roomId));
    }

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }
}
