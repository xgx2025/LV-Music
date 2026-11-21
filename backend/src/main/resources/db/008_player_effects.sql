CREATE TABLE IF NOT EXISTS player_effect_release (
    work_id VARCHAR(64) NOT NULL COMMENT '作品的稳定标识，同一作品的各版本共用',
    work_version VARCHAR(24) NOT NULL COMMENT '作品发布版本号，如 1.0.0',
    kind VARCHAR(12) NOT NULL COMMENT '作品类型：scene 为场景，effect 为效果',
    label VARCHAR(128) NOT NULL COMMENT '播放氛围设置中展示的作品名称',
    description VARCHAR(512) NOT NULL COMMENT '目录中展示的作品简介',
    schema_version INT NOT NULL COMMENT '该版本清单采用的格式版本号',
    host_api_major INT NOT NULL COMMENT '加载该版本所需的播放器宿主接口主版本号',
    manifest_path VARCHAR(255) NOT NULL COMMENT '该版本 manifest.json 的站内静态资源路径',
    preview_path VARCHAR(255) COMMENT '该版本预览图的站内静态资源路径，无预览图时为空',
    mount_slot VARCHAR(16) COMMENT '效果挂载位置：background、ambient、cover 或 lyric-edge；场景为空',
    published BOOLEAN NOT NULL DEFAULT FALSE COMMENT '该版本的上架状态：1 表示在发布目录中可见，0 表示隐藏',
    PRIMARY KEY (work_id, work_version)
) COMMENT '播放氛围作品发布目录，每行对应一个场景或效果的一个版本';
