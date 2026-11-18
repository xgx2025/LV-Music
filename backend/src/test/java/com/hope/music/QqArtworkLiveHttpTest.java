package com.hope.music;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/** Optional live CDN check exercises the real public controller and image service without a music login. */
@EnabledIfSystemProperty(named = "artwork.live", matches = "true")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT, properties = {
        "server.port=18082",
        "spring.datasource.url=jdbc:h2:mem:qq_artwork;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.sql.init.mode=never" })
class QqArtworkLiveHttpTest {
    @LocalServerPort int port;

    @Test
    void servesRealQqImageThroughSameOriginPublicEndpoint() throws Exception {
        try (HttpClient http = HttpClient.newHttpClient()) {
            HttpResponse<byte[]> response = http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port
                    + "/api/v1/music-providers/qq/artwork/003DFRzD192KKD")).timeout(Duration.ofSeconds(15)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
            assertThat(response.statusCode()).isEqualTo(200);
            String type = response.headers().firstValue("Content-Type").orElse("");
            assertThat(type).isIn("image/jpeg", "image/png", "image/webp");
            assertThat(response.headers().firstValue("Cache-Control").orElse("")).contains("public");
            assertThat(response.headers().firstValue("X-Content-Type-Options").orElse("")).isEqualTo("nosniff");
            assertThat(response.body().length).isGreaterThan(1000);
            if (type.equals("image/jpeg")) {
                assertThat(response.body()[0]).isEqualTo((byte) 255);
                assertThat(response.body()[1]).isEqualTo((byte) 216);
            } else if (type.equals("image/webp")) {
                assertThat(new String(response.body(), 0, 4, java.nio.charset.StandardCharsets.US_ASCII)).isEqualTo("RIFF");
            }
        }
    }
}
