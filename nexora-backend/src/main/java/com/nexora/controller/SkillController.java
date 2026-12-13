package com.nexora.controller;

import com.nexora.dto.UserProfileDto;
import com.nexora.service.UserProfileService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/skills")
@RequiredArgsConstructor
public class SkillController {

    private final UserProfileService userProfileService;

    @GetMapping("/user/{userId}")
    public ResponseEntity<List<UserProfileDto.SkillDto>> getUserSkills(@PathVariable Long userId) {
        return ResponseEntity.ok(userProfileService.getSkillsForUser(userId));
    }

    @PostMapping
    public ResponseEntity<UserProfileDto.SkillDto> addSkill(@RequestBody Map<String, Object> body) {
        String skillName = body.get("skillName") != null ? body.get("skillName").toString() : null;
        Integer level = body.get("proficiencyLevel") != null
                ? Integer.valueOf(body.get("proficiencyLevel").toString())
                : 1;
        return ResponseEntity.ok(userProfileService.addSkill(skillName, level));
    }

    @DeleteMapping("/{skillId}")
    public ResponseEntity<String> removeSkill(@PathVariable Long skillId) {
        userProfileService.removeSkill(skillId);
        return ResponseEntity.ok("Skill removed");
    }

    @PostMapping("/{targetUserId}/endorse/{skillId}")
    public ResponseEntity<UserProfileDto.SkillDto> toggleEndorse(
            @PathVariable Long targetUserId,
            @PathVariable Long skillId) {
        return ResponseEntity.ok(userProfileService.toggleEndorse(targetUserId, skillId));
    }
}
