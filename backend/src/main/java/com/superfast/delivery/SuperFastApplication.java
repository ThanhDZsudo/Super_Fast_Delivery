package com.superfast.delivery;

import io.github.cdimascio.dotenv.Dotenv;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.nio.file.Files;
import java.nio.file.Path;

@SpringBootApplication
@EnableScheduling
public class SuperFastApplication {

    public static void main(String[] args) {
        loadDotEnvIfPresent();
        SpringApplication.run(SuperFastApplication.class, args);
    }

    private static void loadDotEnvIfPresent() {
        for (Path candidate : new Path[]{Path.of(".env"), Path.of("../.env")}) {
            if (Files.isRegularFile(candidate)) {
                Dotenv dotenv = Dotenv.configure()
                        .directory(candidate.toAbsolutePath().getParent().toString())
                        .ignoreIfMissing()
                        .load();
                dotenv.entries().forEach(entry -> {
                    if (System.getProperty(entry.getKey()) == null && System.getenv(entry.getKey()) == null) {
                        System.setProperty(entry.getKey(), entry.getValue());
                    }
                });
                break;
            }
        }
    }
}
