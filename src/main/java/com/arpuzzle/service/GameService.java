package com.arpuzzle.service;

import com.arpuzzle.model.GameResult;
import com.arpuzzle.model.GameSession;
import com.arpuzzle.repository.GameResultRepository;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class GameService {
    private static final Set<String> DIFFICULTIES = Set.of("easy", "medium", "hard");
    private static final int MAX_IMAGE_BYTES = 8 * 1024 * 1024;
    private static final Pattern DATA_IMAGE = Pattern.compile(
            "^data:(image/(?:jpeg|png));base64,([A-Za-z0-9+/=\\r\\n]+)$", Pattern.DOTALL);
    private final Map<String, GameSession> sessions = new ConcurrentHashMap<>();
    private final GameResultRepository resultRepository;

    public GameService(GameResultRepository resultRepository) {
        this.resultRepository = resultRepository;
    }

    public GameSession createSession(String difficulty) {
        String normalized = normalizeDifficulty(difficulty);
        GameSession session = new GameSession(UUID.randomUUID().toString(), normalized, Instant.now());
        sessions.put(session.getId(), session);
        return session;
    }

    public GameSession getSession(String sessionId) {
        GameSession session = sessions.get(sessionId);
        if (session == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Game session not found or expired.");
        }
        return session;
    }

    public GameSession capture(String sessionId, String dataUrl) {
        GameSession session = getSession(sessionId);
        if (session.isCompleted()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This game session is already completed.");
        }
        if (dataUrl == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A webcam capture is required.");
        }

        Matcher matcher = DATA_IMAGE.matcher(dataUrl);
        if (!matcher.matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Capture must be a base64 JPEG or PNG image.");
        }

        byte[] image;
        try {
            image = Base64.getDecoder().decode(matcher.group(2));
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The image data is not valid base64.", exception);
        }
        if (image.length == 0 || image.length > MAX_IMAGE_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Captured image exceeds the 8 MB limit.");
        }

        try {
            BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(image));
            if (decoded == null || decoded.getWidth() < 64 || decoded.getHeight() < 64
                    || decoded.getWidth() > 4096 || decoded.getHeight() > 4096) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Capture dimensions must be between 64 and 4096 pixels.");
            }
            session.capture(image, matcher.group(1), decoded.getWidth(), decoded.getHeight());
            return session;
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The captured image could not be decoded.", exception);
        }
    }

    public GameResult complete(String sessionId, long elapsedSeconds, int moves, int finalScore) {
        GameSession session = getSession(sessionId);
        if (!session.isCaptured()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Capture an image before completing the puzzle.");
        }
        if (session.isCompleted()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This result has already been submitted.");
        }
        if (elapsedSeconds < 0 || elapsedSeconds > 86_400 || moves < 1 || moves > 100_000
                || finalScore < 0 || finalScore > 1_000_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The game result contains invalid values.");
        }

        GameResult result = new GameResult(null, session.getId(), session.getDifficulty(), elapsedSeconds,
                moves, finalScore, true, Instant.now());
        resultRepository.save(result);
        session.complete();
        return result;
    }

    public byte[] getCapture(String sessionId) {
        return getSession(sessionId).getCapturedImage();
    }

    private String normalizeDifficulty(String difficulty) {
        String normalized = difficulty == null ? "" : difficulty.trim().toLowerCase(Locale.ROOT);
        if (!DIFFICULTIES.contains(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Difficulty must be easy, medium, or hard.");
        }
        return normalized;
    }

    @Scheduled(fixedRate = 900_000)
    public void removeExpiredSessions() {
        Instant cutoff = Instant.now().minusSeconds(7_200);
        sessions.entrySet().removeIf(entry -> entry.getValue().getCreatedAt().isBefore(cutoff));
    }
}
