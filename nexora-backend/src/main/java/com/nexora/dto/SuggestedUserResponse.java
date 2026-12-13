package com.nexora.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class SuggestedUserResponse {

    private Long id;
    private String name;
    private Integer devScore;
    private String badge;
    private String profileImage;
    private String bio;
    private boolean following;

    public SuggestedUserResponse(Long id, String name, Integer devScore, String badge) {
        this(id, name, devScore, badge, null, null, false);
    }
}