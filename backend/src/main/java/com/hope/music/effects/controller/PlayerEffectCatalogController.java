package com.hope.music.effects.controller;

import com.hope.music.common.Result;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Publishes one complete read-only snapshot from a single database statement. */
@RestController
public class PlayerEffectCatalogController {
    private final JdbcClient database;

    public PlayerEffectCatalogController(JdbcClient database) {
        this.database = database;
    }

    public record Release(String id, String version, String kind, String label, String description,
                          int schemaVersion, int hostApiMajor, String manifest, String preview, String slot) {}
    public record Snapshot(boolean complete, List<Release> releases) {}

    @GetMapping("/api/v1/player-effects")
    public ResponseEntity<Result<Snapshot>> catalog() {
        List<Release> releases = database.sql("""
                SELECT work_id AS id, work_version AS version, kind, label, description,
                       schema_version, host_api_major, manifest_path AS manifest, preview_path AS preview,
                       mount_slot AS slot
                FROM player_effect_release
                WHERE published = TRUE
                ORDER BY work_id, work_version
                """).query(Release.class).list();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(new Snapshot(true, releases)));
    }
}
