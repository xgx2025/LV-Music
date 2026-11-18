package com.hope.music.provider.service.impl;

import com.hope.music.provider.service.IQqArtworkService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/** Makes public album images readable by the site's Canvas without creating an arbitrary URL proxy. */
@Service
public class QqArtworkServiceImpl implements IQqArtworkService {
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private static final long CACHE_NANOS = Duration.ofHours(24).toNanos();
    private final ConnectionFactory connections;
    private final Map<String, CachedArtwork> cache = new LinkedHashMap<>(16, .75f, true);

    public QqArtworkServiceImpl() {
        this(uri -> (HttpURLConnection) uri.toURL().openConnection());
    }

    QqArtworkServiceImpl(ConnectionFactory connections) {
        this.connections = connections;
    }

    @Override
    public Artwork getArtwork(String albumMid) {
        if (albumMid == null || !albumMid.matches("[A-Za-z0-9]{1,100}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "专辑标识无效");
        }
        synchronized (cache) {
            CachedArtwork cached = cache.get(albumMid);
            if (cached != null && System.nanoTime() - cached.createdAt() < CACHE_NANOS) {
                return cached.artwork();
            }
        }
        URI uri = URI.create("https://y.gtimg.cn/music/photo_new/T002R300x300M000" + albumMid + ".jpg");
        HttpURLConnection connection = null;
        try {
            connection = connections.open(uri);
            connection.setConnectTimeout(3000);
            connection.setReadTimeout(5000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("Accept", "image/jpeg,image/png,image/webp");
            connection.setRequestProperty("Referer", "https://y.qq.com/");
            int status = connection.getResponseCode();
            if (status == 404) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "专辑封面不存在");
            if (status != 200 || connection.getContentLengthLong() > MAX_BYTES) throw unavailable();
            String contentType = connection.getContentType();
            if (contentType == null) throw unavailable();
            contentType = contentType.split(";", 2)[0].strip().toLowerCase(java.util.Locale.ROOT);
            byte[] body;
            try (InputStream input = connection.getInputStream()) {
                body = input.readNBytes(MAX_BYTES + 1);
            }
            if (body.length > MAX_BYTES || !matchesImage(body, contentType)) throw unavailable();
            Artwork artwork = new Artwork(body, contentType);
            synchronized (cache) {
                cache.put(albumMid, new CachedArtwork(artwork, System.nanoTime()));
                while (cache.size() > 32) cache.remove(cache.keySet().iterator().next());
            }
            return artwork;
        } catch (IOException exception) {
            throw unavailable();
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static boolean matchesImage(byte[] body, String type) {
        return switch (type) {
            case "image/jpeg" -> body.length >= 3 && (body[0] & 255) == 255 && (body[1] & 255) == 216 && (body[2] & 255) == 255;
            case "image/png" -> body.length >= 8 && body[0] == (byte) 137 && body[1] == 80 && body[2] == 78 && body[3] == 71 && body[4] == 13 && body[5] == 10 && body[6] == 26 && body[7] == 10;
            case "image/webp" -> body.length >= 12 && body[0] == 'R' && body[1] == 'I' && body[2] == 'F' && body[3] == 'F' && body[8] == 'W' && body[9] == 'E' && body[10] == 'B' && body[11] == 'P';
            default -> false;
        };
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "专辑封面暂不可用");
    }

    @FunctionalInterface
    interface ConnectionFactory {
        HttpURLConnection open(URI uri) throws IOException;
    }

    private record CachedArtwork(Artwork artwork, long createdAt) { }
}
