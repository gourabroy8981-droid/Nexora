package com.nexora.repository;

import com.nexora.entity.GameScore;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GameScoreRepository extends JpaRepository<GameScore, Long> {

    Optional<GameScore> findByUser_IdAndGameSlug(Long userId, String gameSlug);

    List<GameScore> findByUser_Id(Long userId);

    List<GameScore> findTop10ByGameSlugOrderByHighScoreDescUpdatedAtAsc(String gameSlug);
}
