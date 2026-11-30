package com.arpuzzle.service;

import com.arpuzzle.model.GameResult;
import com.arpuzzle.model.GameSession;
import com.arpuzzle.repository.GameResultRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GameServiceTest {
    private final GameService service = new GameService(new GameResultRepository());

    @Test
    void capturesRealImageAndCompletesSession() throws Exception {
        GameSession session = service.createSession("medium");
        BufferedImage image = new BufferedImage(64, 64, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ImageIO.write(image, "png", output);
        String dataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(output.toByteArray());

        service.capture(session.getId(), dataUrl);
        GameResult result = service.complete(session.getId(), 42, 12, 2650);

        assertEquals("medium", session.getDifficulty());
        assertEquals(64, session.getImageWidth());
        assertTrue(session.isCaptured());
        assertTrue(session.isCompleted());
        assertEquals(2650, result.getFinalScore());
        assertEquals(12, result.getMoves());
    }

    @Test
    void rejectsUnknownDifficultyAndMalformedCapture() {
        assertThrows(ResponseStatusException.class, () -> service.createSession("expert"));
        GameSession session = service.createSession("easy");
        assertThrows(ResponseStatusException.class, () -> service.capture(session.getId(), "not-an-image"));
    }
}
