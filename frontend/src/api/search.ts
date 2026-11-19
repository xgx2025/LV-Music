import { apiRequest } from "./http";
import type { SearchResult, Singer, Song } from "../types";

export type SearchSource = "local" | "qq";
export type SearchType = "song" | "singer";

interface CatalogPage<T> {
  items: T[];
  total: number | null;
  more: boolean;
  relatedSingers: Singer[];
}

export interface CatalogResult {
  songs: Song[];
  singers: Singer[];
  relatedSingers: Singer[];
  total: number | null;
  more: boolean;
}

function withLegacyAvatar(singer: Singer): Singer {
  // The legacy singer table stores image filenames in place of paths.
  if (singer.avatar && /^[\w.-]+\.(?:png|jpe?g|webp|gif)$/.test(singer.avatar)) {
    return { ...singer, avatar: `static/images/singerAvatars/${singer.avatar}` };
  }
  return singer;
}

export async function search(keyword: string, page = 1, signal?: AbortSignal) {
  const result = await apiRequest<SearchResult>(
    `/api/v1/search?${new URLSearchParams({ keyword, page: String(page), pageSize: "20" })}`,
    signal,
  );
  return { ...result, singers: result.singers.map(withLegacyAvatar) };
}

export async function catalogSearch(keyword: string, type: SearchType, source: SearchSource,
                                    page: number, limit: number, signal: AbortSignal): Promise<CatalogResult> {
  const params = new URLSearchParams({ keyword, type, source, page: String(page), limit: String(limit) });
  const url = `/api/v1/catalog/search?${params}`;
  if (type === "singer") {
    const { items, total, more } = await apiRequest<CatalogPage<Singer>>(url, signal);
    return { songs: [], singers: source === "local" ? items.map(withLegacyAvatar) : items, relatedSingers: [], total, more };
  }
  const { items, total, more, relatedSingers } = await apiRequest<CatalogPage<Song>>(url, signal);
  return { songs: items, singers: [], relatedSingers: relatedSingers.map(withLegacyAvatar), total, more };
}

export async function qqSingerSongs(mid: string, page: number, limit: number, signal: AbortSignal): Promise<CatalogResult> {
  const { items, total, more } = await apiRequest<CatalogPage<Song>>(
    `/api/v1/catalog/qq/singers/${encodeURIComponent(mid)}/songs?${new URLSearchParams({ page: String(page), limit: String(limit) })}`,
    signal,
  );
  return { songs: items, singers: [], relatedSingers: [], total, more };
}
