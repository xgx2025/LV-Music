package com.hope.music.provider.service;

import com.hope.music.provider.domain.vo.QqLibraryVO.Singer;
import com.hope.music.provider.domain.vo.QqLibraryVO.Song;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;

/** Maps QQ catalogue and library tracks to the shared playback identity. */
public final class QqSongMapper {
    private QqSongMapper() { }

    public static Song toSong(JsonNode raw) {
        String mid = first(raw, "mid", "songmid");
        if (!mid.matches("[A-Za-z0-9]{1,100}")) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "QQ 音乐返回的数据暂时无法读取，请稍后重试");
        }
        String media = first(raw.path("file"), "media_mid", "mediaMid");
        if (media.isEmpty()) media = first(raw, "mediaMid", "media_mid");
        if (!media.matches("[A-Za-z0-9]{0,100}")) media = "";
        String title = first(raw, "title", "name", "songname");
        String albumMid = first(raw.path("album"), "mid", "albummid");
        if (albumMid.isEmpty()) albumMid = first(raw, "albummid");
        String albumName = first(raw.path("album"), "title", "name");
        if (albumName.isEmpty()) albumName = first(raw, "albumname");
        int seconds = Math.max(0, raw.path("interval").asInt(0));
        String duration = "%d:%02d".formatted(seconds / 60, seconds % 60);
        var singers = new ArrayList<Singer>();
        JsonNode source = raw.path("singer").isArray() ? raw.path("singer") : raw.path("singers");
        for (JsonNode singer : source) {
            String name = first(singer, "name", "title", "singername");
            if (!name.isBlank()) singers.add(new Singer(first(singer, "mid", "id", "singermid"), name, null));
        }
        String cover = albumMid.matches("[A-Za-z0-9]{1,100}") ? "https://y.gtimg.cn/music/photo_new/T002R300x300M000" + albumMid + ".jpg" : null;
        return new Song("qq:" + mid, "qq", mid, media, title.isBlank() ? "未知歌曲" : title, duration,
                albumMid, albumName, cover, null, 0, false, List.copyOf(singers));
    }
    public static String first(JsonNode raw, String... fields) {
        for (String field : fields) { String value = text(raw, field); if (!value.isBlank()) return value; }
        return "";
    }
    static String text(JsonNode raw, String field) {
        JsonNode value = raw.path(field);
        return value.isString() || value.isNumber() ? value.asString("") : "";
    }
}
