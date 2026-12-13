package com.nexora.service;

import com.nexora.dto.UserProfileDto;
import com.nexora.entity.Endorsement;
import com.nexora.entity.Skill;
import com.nexora.entity.User;
import com.nexora.entity.UserSkill;
import com.nexora.repository.EndorsementRepository;
import com.nexora.repository.SkillRepository;
import com.nexora.repository.UserRepository;
import com.nexora.repository.UserSkillRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserProfileService {

    private final UserRepository userRepository;
    private final SkillRepository skillRepository;
    private final UserSkillRepository userSkillRepository;
    private final EndorsementRepository endorsementRepository;
    private final DevScoreService devScoreService;
    private final NotificationService notificationService;

    public UserProfileDto getProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        UserProfileDto dto = new UserProfileDto();
        dto.setName(user.getName());
        dto.setBio(user.getBio());
        dto.setGithubLink(user.getGithubLink());
        dto.setPortfolioLink(user.getPortfolioLink());
        dto.setSkills(getSkillsForUser(userId));

        return dto;
    }

    public List<UserProfileDto.SkillDto> getSkillsForUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        User currentUser = getOptionalCurrentUser();

        return userSkillRepository.findByUser(user)
                .stream()
                .map(userSkill -> toSkillDto(user, userSkill, currentUser))
                .collect(Collectors.toList());
    }

    @Transactional
    public UserProfileDto.SkillDto addSkill(String rawSkillName, Integer proficiencyLevel) {
        if (rawSkillName == null || rawSkillName.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Skill name is required");
        }

        int level = proficiencyLevel != null ? proficiencyLevel : 1;
        if (level < 1 || level > 5) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Proficiency level must be between 1 and 5");
        }

        User user = getRequiredCurrentUser();
        String normalizedName = rawSkillName.trim();

        Skill skill = skillRepository.findByNameIgnoreCase(normalizedName)
                .orElseGet(() -> skillRepository.save(Skill.builder().name(normalizedName).build()));

        UserSkill userSkill = userSkillRepository.findByUserIdAndSkillId(user.getId(), skill.getId())
                .orElseGet(() -> UserSkill.builder().user(user).skill(skill).build());
        userSkill.setProficiencyLevel(level);
        UserSkill saved = userSkillRepository.save(userSkill);

        return toSkillDto(user, saved, user);
    }

    @Transactional
    public void removeSkill(Long skillId) {
        User user = getRequiredCurrentUser();
        UserSkill userSkill = userSkillRepository.findByUserIdAndSkillId(user.getId(), skillId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Skill not found on profile"));

        endorsementRepository.deleteByUserAndSkill(user, userSkill.getSkill());
        userSkillRepository.delete(userSkill);
    }

    @Transactional
    public UserProfileDto.SkillDto toggleEndorse(Long targetUserId, Long skillId) {
        User endorser = getRequiredCurrentUser();
        if (endorser.getId().equals(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot endorse your own skill");
        }

        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        UserSkill userSkill = userSkillRepository.findByUserIdAndSkillId(targetUserId, skillId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Skill not found on user profile"));

        Skill skill = userSkill.getSkill();
        var existing = endorsementRepository.findByUserAndSkillAndEndorsedBy(targetUser, skill, endorser);

        if (existing.isPresent()) {
            endorsementRepository.delete(existing.get());
        } else {
            endorsementRepository.save(Endorsement.builder()
                    .user(targetUser)
                    .skill(skill)
                    .endorsedBy(endorser)
                    .build());

            devScoreService.addPoints(targetUser, 5);
            notificationService.createNotification(
                    targetUser,
                    endorser.getName() + " endorsed your skill: " + skill.getName()
            );
        }

        return toSkillDto(targetUser, userSkill, endorser);
    }

    private UserProfileDto.SkillDto toSkillDto(User owner, UserSkill userSkill, User currentUser) {
        List<Endorsement> endorsements = endorsementRepository.findByUserAndSkill(owner, userSkill.getSkill());
        boolean endorsedByMe = currentUser != null && endorsements.stream()
                .anyMatch(e -> e.getEndorsedBy() != null && e.getEndorsedBy().getId().equals(currentUser.getId()));

        UserProfileDto.SkillDto dto = new UserProfileDto.SkillDto();
        dto.setSkillId(userSkill.getSkill().getId());
        dto.setSkillName(userSkill.getSkill().getName());
        dto.setProficiencyLevel(userSkill.getProficiencyLevel());
        dto.setEndorsements(endorsements.size());
        dto.setEndorsedByCurrentUser(endorsedByMe);
        return dto;
    }

    private User getRequiredCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    private User getOptionalCurrentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getName() == null) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }
}
