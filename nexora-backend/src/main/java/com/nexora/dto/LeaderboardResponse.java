package com.nexora.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class LeaderboardResponse {

    private int rank;
    private Long id;
    private String name;
    private int devScore;
    private String badge;
    private String profileImage;

    public LeaderboardResponse(int rank, Long id, String name, int devScore, String badge) {
        this(rank, id, name, devScore, badge, null);
    }
}