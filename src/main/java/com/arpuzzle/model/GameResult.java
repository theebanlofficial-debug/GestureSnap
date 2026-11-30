package com.arpuzzle.model;

import java.time.Instant;

public class GameResult {
    private Long id;
    private final String sessionId;
    private final String difficulty;
    private final long completionTimeSeconds;
    private final int moves;
    private final int finalScore;
    private final boolean completed;
    private final Instant completedAt;

    public GameResult(Long id, String sessionId, String difficulty, long completionTimeSeconds,
                      int moves, int finalScore, boolean completed, Instant completedAt) {
        this.id = id;
        this.sessionId = sessionId;
        this.difficulty = difficulty;
        this.completionTimeSeconds = completionTimeSeconds;
        this.moves = moves;
        this.finalScore = finalScore;
        this.completed = completed;
        this.completedAt = completedAt;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getSessionId() {
        return sessionId;
    }

    public String getDifficulty() {
        return difficulty;
    }

    public long getCompletionTimeSeconds() {
        return completionTimeSeconds;
    }

    public int getMoves() {
        return moves;
    }

    public int getFinalScore() {
        return finalScore;
    }

    public boolean isCompleted() {
        return completed;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }
}
