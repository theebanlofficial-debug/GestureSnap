package com.arpuzzle.controller;

import com.arpuzzle.model.GameResult;
import com.arpuzzle.model.GameSession;
import com.arpuzzle.service.GameService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.ModelAndView;

@Controller
public class GameController {
    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @GetMapping({"/", "/index"})
    public ModelAndView home() {
        return new ModelAndView("index");
    }

    @GetMapping("/game")
    public ModelAndView play() {
        return new ModelAndView("game");
    }

    @GetMapping("/completion")
    public ModelAndView completion() {
        return new ModelAndView("completion");
    }

    @PostMapping("/api/game/sessions")
    @ResponseBody
    public SessionResponse createSession(@Valid @RequestBody SessionRequest request) {
        GameSession session = gameService.createSession(request.difficulty());
        int size = switch (session.getDifficulty()) {
            case "easy" -> 2;
            case "medium" -> 3;
            default -> 4;
        };
        return new SessionResponse(session.getId(), session.getDifficulty(), size * size, size, session.getCreatedAt());
    }

    @PutMapping("/api/game/sessions/{sessionId}/capture")
    @ResponseBody
    public SessionResponse saveCapture(@PathVariable String sessionId,
                                       @Valid @RequestBody CaptureRequest request) {
        GameSession session = gameService.capture(sessionId, request.dataUrl());
        int size = switch (session.getDifficulty()) {
            case "easy" -> 2;
            case "medium" -> 3;
            default -> 4;
        };
        return new SessionResponse(session.getId(), session.getDifficulty(), size * size, size, session.getCreatedAt());
    }

    @GetMapping("/api/game/sessions/{sessionId}/capture")
    @ResponseBody
    public ResponseEntity<byte[]> getCapture(@PathVariable String sessionId) {
        GameSession session = gameService.getSession(sessionId);
        if (!session.isCaptured()) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(session.getImageContentType()))
                .body(gameService.getCapture(sessionId));
    }

    @PostMapping("/api/game/sessions/{sessionId}/results")
    @ResponseBody
    public GameResult submitResult(@PathVariable String sessionId,
                                   @Valid @RequestBody ResultRequest request) {
        return gameService.complete(sessionId, request.elapsedSeconds(), request.moves(), request.finalScore());
    }

    public record SessionRequest(@NotBlank String difficulty) {
    }

    public record CaptureRequest(@NotBlank String dataUrl) {
    }

    public record ResultRequest(@NotNull @Min(0) @Max(86_400) Long elapsedSeconds,
                                @NotNull @Min(1) @Max(100_000) Integer moves,
                                @NotNull @Min(0) @Max(1_000_000) Integer finalScore) {
    }

    public record SessionResponse(String sessionId, String difficulty, int pieceCount, int gridSize,
                                  java.time.Instant createdAt) {
    }
}
