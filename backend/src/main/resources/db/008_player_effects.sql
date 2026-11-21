CREATE TABLE IF NOT EXISTS player_effect_release (
    work_id VARCHAR(64) NOT NULL,
    work_version VARCHAR(24) NOT NULL,
    kind VARCHAR(12) NOT NULL,
    label VARCHAR(128) NOT NULL,
    description VARCHAR(512) NOT NULL,
    schema_version INT NOT NULL,
    host_api_major INT NOT NULL,
    manifest_path VARCHAR(255) NOT NULL,
    preview_path VARCHAR(255),
    mount_slot VARCHAR(16),
    published BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (work_id, work_version)
);
