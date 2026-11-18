package com.hope.music.provider.service.impl;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayInputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/** Checks the fixed image origin, bounded responses, redirects and success-only cache. */
class QqArtworkServiceTest {
    private static final byte[] JPEG = {(byte) 255, (byte) 216, (byte) 255, 0};

    private HttpURLConnection image(int status, String type, byte[] body) throws Exception {
        HttpURLConnection connection = mock(HttpURLConnection.class);
        when(connection.getResponseCode()).thenReturn(status);
        when(connection.getContentType()).thenReturn(type);
        when(connection.getContentLengthLong()).thenReturn((long) body.length);
        when(connection.getInputStream()).thenReturn(new ByteArrayInputStream(body));
        return connection;
    }

    @Test
    void retrievesFixedPublicImageAndCachesWithoutForwardingCredentials() throws Exception {
        HttpURLConnection connection = image(200, "image/jpeg", JPEG);
        AtomicReference<URI> requested = new AtomicReference<>();
        QqArtworkServiceImpl service = new QqArtworkServiceImpl(uri -> { requested.set(uri); return connection; });
        assertThat(service.getArtwork("Album123").body()).containsExactly(JPEG);
        assertThat(service.getArtwork("Album123").contentType()).isEqualTo("image/jpeg");
        assertThat(requested.get().toString()).isEqualTo("https://y.gtimg.cn/music/photo_new/T002R300x300M000Album123.jpg");
        verify(connection).getResponseCode();
        verify(connection).setInstanceFollowRedirects(false);
        verify(connection).setConnectTimeout(3000);
        verify(connection).setReadTimeout(5000);
        verify(connection, never()).setRequestProperty(eq("Cookie"), anyString());
        verify(connection, never()).setRequestProperty(eq("Authorization"), anyString());
        verify(connection).disconnect();
    }

    @Test
    void rejectsArbitraryUrlsAndPathTraversalBeforeOpeningConnection() {
        QqArtworkServiceImpl service = new QqArtworkServiceImpl(uri -> { throw new AssertionError("must not connect"); });
        for (String invalid : new String[]{"https://example.test/a", "../secret", "abc?x=1", "a".repeat(101)}) {
            assertThatThrownBy(() -> service.getArtwork(invalid)).isInstanceOf(ResponseStatusException.class);
        }
    }

    @Test
    void refusesRedirects() throws Exception {
        HttpURLConnection connection = image(302, "image/jpeg", JPEG);
        assertThatThrownBy(() -> new QqArtworkServiceImpl(uri -> connection).getArtwork("Album123"))
                .isInstanceOf(ResponseStatusException.class);
        verify(connection, never()).getInputStream();
    }

    @Test
    void refusesOversizedBodiesEvenWhenLengthIsUnknown() throws Exception {
        HttpURLConnection connection = image(200, "image/jpeg", new byte[2 * 1024 * 1024 + 1]);
        when(connection.getContentLengthLong()).thenReturn(-1L);
        assertThatThrownBy(() -> new QqArtworkServiceImpl(uri -> connection).getArtwork("Album123"))
                .isInstanceOf(ResponseStatusException.class);
        verify(connection).disconnect();
    }

    @Test
    void refusesHtmlAndMismatchedImageSignatures() throws Exception {
        for (String type : new String[]{"text/html", "image/jpeg", "image/svg+xml"}) {
            HttpURLConnection connection = image(200, type, "<html>error</html>".getBytes(java.nio.charset.StandardCharsets.UTF_8));
            assertThatThrownBy(() -> new QqArtworkServiceImpl(uri -> connection).getArtwork("Album123"))
                    .isInstanceOf(ResponseStatusException.class);
        }
    }

    @Test
    void doesNotCacheFailuresSoRetryCanRecover() throws Exception {
        HttpURLConnection failed = image(503, "text/plain", new byte[0]);
        HttpURLConnection success = image(200, "image/jpeg", JPEG);
        java.util.concurrent.atomic.AtomicInteger count = new java.util.concurrent.atomic.AtomicInteger();
        QqArtworkServiceImpl service = new QqArtworkServiceImpl(uri -> count.getAndIncrement() == 0 ? failed : success);
        assertThatThrownBy(() -> service.getArtwork("Album123")).isInstanceOf(ResponseStatusException.class);
        assertThat(service.getArtwork("Album123").body()).containsExactly(JPEG);
        assertThat(count.get()).isEqualTo(2);
    }
}
