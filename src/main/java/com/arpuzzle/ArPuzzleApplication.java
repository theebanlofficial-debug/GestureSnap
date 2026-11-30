package com.arpuzzle;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class ArPuzzleApplication {
    public static void main(String[] args) {
        SpringApplication.run(ArPuzzleApplication.class, args);
    }
}
