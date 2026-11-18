package com.hope.music.common;

/** Compatibility response envelope for legacy Servlet clients. */
public record LegacyResult(boolean success, Object message) { }
