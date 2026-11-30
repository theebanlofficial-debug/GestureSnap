package com.arpuzzle.model;

import java.time.Instant;
import java.util.Arrays;

public class GameSession {
    private final String id;
    private final String difficulty;
    private final Instant createdAt;
    private byte[] capturedImage;
    private String imageContentType;
    private int imageWidth;
    private int imageHeight;
    private boolean captured;
    private boolean completed;

    public GameSession(String id, String difficulty, Instant createdAt) {
        this.id = id;
        this.difficulty = difficulty;
        this.createdAt = createdAt;
    }

    public String getId() {
        return id;
    }

    public String getDifficulty() {
        return difficulty;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public byte[] getCapturedImage() {
        return capturedImage == null ? null : Arrays.copyOf(capturedImage, capturedImage.length);
    }

    public String getImageContentType() {
        return imageContentType;
    }

    public int getImageWidth() {
        return imageWidth;
    }

    public int getImageHeight() {
        return imageHeight;
    }

    public boolean isCaptured() {
        return captured;
    }

    public boolean isCompleted() {
        return completed;
    }

    public void capture(byte[] image, String contentType, int width, int height) {
        this.capturedImage = Arrays.copyOf(image, image.length);
        this.imageContentType = contentType;
        this.imageWidth = width;
        this.imageHeight = height;
        this.captured = true;
        this.completed = false;
    }

    public void complete() {
        this.completed = true;
    }
}
