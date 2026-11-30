package com.arpuzzle.repository;

import com.arpuzzle.model.GameResult;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Repository
public class GameResultRepository {
    private final Map<Long, GameResult> results = new ConcurrentHashMap<>();
    private final AtomicLong sequence = new AtomicLong();

    public GameResult save(GameResult result) {
        if (result.getId() == null) {
            result.setId(sequence.incrementAndGet());
        }
        results.put(result.getId(), result);
        return result;
    }

    public long count() {
        return results.size();
    }
}
