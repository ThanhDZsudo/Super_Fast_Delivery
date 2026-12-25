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
        configureDefaultH2FilePath();
        SpringApplication.run(SuperFastApplication.class, args);
    }

    private static void configureDefaultH2FilePath() {
        if (System.getProperty("SFD_H2_URL") == null && System.getenv("SFD_H2_URL") == null) {
            String rel = Files.isDirectory(Path.of("backend"))
                    ? "./backend/.h2data/superfast_dev"
                    : "./.h2data/superfast_dev";
            System.setProperty(
                    "SFD_H2_URL",
                    "jdbc:h2:file:" + rel + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;AUTO_SERVER=TRUE"
            );
        }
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
