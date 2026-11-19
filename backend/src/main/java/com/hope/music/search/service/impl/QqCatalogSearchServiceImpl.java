package com.hope.music.search.service.impl;

import com.hope.music.provider.domain.vo.QqLibraryVO.Song;
import com.hope.music.provider.service.QqMusicClient;
import com.hope.music.provider.service.QqSongMapper;
import com.hope.music.search.domain.vo.CatalogPageVO;
import com.hope.music.search.domain.vo.SearchVO.SingerVO;
import com.hope.music.search.service.IQqCatalogSearchService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** Adapts the pinned QQ service's anonymous search and singer tracks. */
@Service
public class QqCatalogSearchServiceImpl implements IQqCatalogSearchService {
    private static final Duration SEARCH_TIMEOUT = Duration.ofSeconds(3);
    private final QqMusicClient client;

    public QqCatalogSearchServiceImpl(QqMusicClient client) {
        this.client = client;
    }

    @Override
    public CatalogPageVO<?> search(String keyword, String type, int page, int limit) {
        if (keyword.length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "QQ 音乐搜索最多支持 60 个字符");
        }
        var result = client.get("/search", Map.of("keyword", keyword, "type", type,
                "page", String.valueOf(page), "limit", String.valueOf(limit)), null, SEARCH_TIMEOUT);
        return type.equals("singer")
                ? page(result, "items", QqCatalogSearchServiceImpl::singer, SingerVO::id)
                : page(result, "items", QqSongMapper::toSong, Song::providerSongId);
    }

    @Override
    public CatalogPageVO<Song> singerSongs(String mid, int page, int limit) {
        JsonNode result;
        try {
            result = client.get("/singer/songs", Map.of("mid", mid,
                    "offset", String.valueOf(((long) page - 1) * limit), "limit", String.valueOf(limit)),
                    null, SEARCH_TIMEOUT);
        } catch (ResponseStatusException exception) {
            if (exception.getStatusCode().value() == 422) return new CatalogPageVO<>(List.of(), null, false, List.of());
            throw exception;
        }
        return page(result, "songs", QqSongMapper::toSong, Song::providerSongId);
    }

    private static SingerVO singer(JsonNode entry) {
        String mid = QqSongMapper.first(entry, "singerMID", "mid", "singerMid");
        if (!mid.matches("[A-Za-z0-9]{1,100}")) return null;
        String name = QqSongMapper.first(entry, "singerName", "name", "title");
        String avatar = QqSongMapper.first(entry, "singerPic", "pic", "avatar");
        return new SingerVO(mid, name.isBlank() ? "未知歌手" : name, imageUrl(avatar, mid));
    }

    private static String imageUrl(String raw, String mid) {
        try {
            URI url = URI.create(raw.startsWith("//") ? "https:" + raw : raw);
            if ("https".equalsIgnoreCase(url.getScheme()) && url.getHost() != null && url.getUserInfo() == null) {
                return url.toString();
            }
        } catch (IllegalArgumentException ignored) { }
        return "https://y.gtimg.cn/music/photo_new/T001R150x150M000" + mid + ".jpg";
    }

    private static <T> CatalogPageVO<T> page(JsonNode response, String key,
                                             Function<JsonNode, T> read, Function<T, String> id) {
        JsonNode entries = response.path(key);
        JsonNode more = response.path("more");
        if (!entries.isArray() || !more.isBoolean()) throw invalid();
        var items = new LinkedHashMap<String, T>();
        for (JsonNode entry : entries) {
            T item = read.apply(entry);
            if (item != null) items.putIfAbsent(id.apply(item), item);
        }
        if (!entries.isEmpty() && items.isEmpty()) throw invalid();
        JsonNode total = response.path("total");
        Long count = total.isIntegralNumber() && total.canConvertToLong() && total.asLong() >= 0 ? total.asLong() : null;
        return new CatalogPageVO<>(List.copyOf(items.values()), count, more.asBoolean(), List.of());
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "QQ 音乐暂时无法返回搜索结果");
    }
}
