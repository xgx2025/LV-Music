package com.hope.music.provider.service;

/** Fetches public QQ album artwork from a fixed image host, without user credentials. */
public interface IQqArtworkService {
    Artwork getArtwork(String albumMid);

    /** Validated, bounded image bytes and their actual media type. */
    record Artwork(byte[] body, String contentType) { }
}
