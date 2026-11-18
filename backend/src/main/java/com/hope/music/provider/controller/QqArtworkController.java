package com.hope.music.provider.controller;

import com.hope.music.provider.service.IQqArtworkService;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** Public same-origin album images allow both display and Canvas palette extraction. */
@RestController
@RequestMapping("/api/v1/music-providers/qq/artwork")
public class QqArtworkController {
    private final IQqArtworkService artworkService;

    public QqArtworkController(IQqArtworkService artworkService) {
        this.artworkService = artworkService;
    }

    @GetMapping("/{albumMid}")
    public ResponseEntity<byte[]> artwork(@PathVariable String albumMid) {
        IQqArtworkService.Artwork artwork = artworkService.getArtwork(albumMid);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(artwork.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofHours(24)).cachePublic())
                .header("X-Content-Type-Options", "nosniff").body(artwork.body());
    }
}
