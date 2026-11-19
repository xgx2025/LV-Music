<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { RequestError } from "../api/http";
import { qqMusic, type QqConnection } from "../api/qqMusic";
import { catalogSearch, qqSingerSongs, type CatalogResult, type SearchSource } from "../api/search";
import CoverArt from "../components/CoverArt.vue";
import QqMusicConnection from "../components/QqMusicConnection.vue";
import SongList from "../components/SongList.vue";
import { useFavoritesStore } from "../stores/favorites";
import { useSessionStore } from "../stores/session";
import { songKey, type Singer, type Song } from "../types";
import MusicHomeView from "./MusicHomeView.vue";

type SourceFilter = "all" | SearchSource;
interface SourceState {
  result?: CatalogResult;
  loading: boolean;
  error: string;
  retryable: boolean;
}

const route = useRoute(), router = useRouter();
const session = useSessionStore(), favorites = useFavoritesStore();
const tabs = [{ key: "songs", label: "歌曲" }, { key: "artists", label: "歌手" }] as const;
const filters = [
  { key: "all", label: "全部来源" },
  { key: "local", label: "本站" },
  { key: "qq", label: "QQ 音乐" },
] as const;
const labels: Record<SearchSource, string> = { local: "本站", qq: "QQ 音乐" };
const groups = reactive<Record<SearchSource, SourceState>>({
  local: { loading: false, error: "", retryable: true },
  qq: { loading: false, error: "", retryable: true },
});
const requests: Partial<Record<SearchSource, AbortController>> = {};
const connection = ref<QqConnection>();
const qqConnected = ref(false);
const connector = ref<InstanceType<typeof QqMusicConnection>>();
const pendingSong = shallowRef<Song>();

const keyword = computed(() => typeof route.query.q === "string" ? route.query.q.trim().slice(0, 200) : "");
const category = computed(() => route.query.category === "artists" ? "artists" : "songs");
const artistMid = computed(() => typeof route.query.artist === "string" && /^[A-Za-z0-9]{1,100}$/.test(route.query.artist) ? route.query.artist : "");
const artistName = computed(() => typeof route.query.artistName === "string" && route.query.artistName.trim()
  ? route.query.artistName.trim().slice(0, 200) : "QQ 音乐歌手");
const hasSearch = computed(() => Boolean(keyword.value || route.query.category || artistMid.value));
const type = computed(() => category.value === "artists" && !artistMid.value ? "singer" : "song");
const sourceFilter = computed<SourceFilter>(() => {
  if (!keyword.value || route.query.source === "local") return "local";
  if (route.query.source === "qq") return "qq";
  return route.query.page && !route.query.source ? "local" : "all";
});
const sources = computed<SearchSource[]>(() => {
  if (!hasSearch.value) return [];
  if (artistMid.value) return ["qq"];
  return sourceFilter.value === "all" ? ["local", "qq"] : [sourceFilter.value];
});
const preview = computed(() => sources.value.length > 1);
const limit = computed(() => preview.value ? (type.value === "singer" ? 4 : 5) : 20);
const maxPage = 2147483647;
const page = computed(() => preview.value ? 1 : Math.min(maxPage,
  Math.max(1, Math.floor(Number(route.query[artistMid.value ? "artistPage" : "page"])) || 1)));
const resultUnit = computed(() => type.value === "singer" ? "位歌手" : "首歌曲");
const allEmpty = computed(() => sources.value.length > 0 && sources.value.every(source => {
  const result = groups[source].result;
  return result && !result.songs.length && !result.singers.length && !result.more;
}));
const relatedSingers = computed(() => groups.local.result?.relatedSingers || []);
const results = ref<HTMLElement>();

async function load(source: SearchSource) {
  requests[source]?.abort();
  const request = requests[source] = new AbortController();
  const timeout = source === "qq" ? AbortSignal.timeout(4500) : undefined;
  const signal = timeout ? AbortSignal.any([request.signal, timeout]) : request.signal;
  const group = groups[source];
  group.loading = true;
  group.result = undefined;
  group.error = "";
  group.retryable = true;
  try {
    const data = source === "qq" && artistMid.value
      ? await qqSingerSongs(artistMid.value, page.value, limit.value, signal)
      : await catalogSearch(keyword.value, type.value, source, page.value, limit.value, signal);
    if (!request.signal.aborted) group.result = data;
  } catch (error) {
    if (request.signal.aborted) return;
    group.error = timeout?.aborted ? "QQ 音乐搜索超时，请重试" : error instanceof Error ? error.message : "搜索暂时不可用";
    group.retryable = !(error instanceof RequestError && error.status === 400);
  } finally {
    if (requests[source] === request) group.loading = false;
  }
}

for (const source of ["local", "qq"] as const) {
  watch([() => sources.value.includes(source), keyword, type, page, limit, artistMid], ([enabled]) => {
    if (enabled) void load(source);
    else {
      requests[source]?.abort();
      Object.assign(groups[source], { result: undefined, loading: false, error: "" });
    }
  }, { immediate: true });
}
watch(() => groups.local.result?.songs, songs => {
  if (songs?.length) void favorites.load(songs.map(song => song.songId)).catch(() => {});
});
watch([() => sources.value.includes("qq"), () => session.revision], ([enabled], _, cleanup) => {
  qqConnected.value = false;
  connection.value = undefined;
  if (!enabled || !session.authenticated) return;
  const request = new AbortController();
  cleanup(() => request.abort());
  void qqMusic.status(AbortSignal.any([request.signal, AbortSignal.timeout(4000)])).then(value => {
    if (request.signal.aborted || qqConnected.value) return;
    connection.value = value;
    qqConnected.value = value.connected;
  }).catch(() => {});
}, { immediate: true });
watch(() => route.fullPath, () => { pendingSong.value = undefined; });
watch(() => session.revision, () => { pendingSong.value = undefined; });

onBeforeUnmount(() => Object.values(requests).forEach(request => request.abort()));

function sourceQuery(source: SourceFilter) {
  return { q: keyword.value || undefined, category: category.value, source: source === "all" ? undefined : source };
}
function selectCategory(key: typeof tabs[number]["key"]) {
  if (key !== category.value) void router.push({ query: { ...sourceQuery(sourceFilter.value), category: key } });
}
function tabKey(event: KeyboardEvent, key: typeof tabs[number]["key"]) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === "Home" ? "songs" : event.key === "End" ? "artists" : key === "songs" ? "artists" : "songs";
  selectCategory(next);
  document.getElementById(`tab-${next}`)?.focus();
}
function changePage(delta: number) {
  const key = artistMid.value ? "artistPage" : "page";
  void router.push({ query: { ...route.query, [key]: String(page.value + delta) } });
}
function artistLink(source: SearchSource, singer: Singer) {
  return source === "qq"
    ? { query: { ...route.query, category: "artists", artist: singer.id, artistName: singer.name || undefined } }
    : { query: { q: singer.name, source: "local" } };
}
const artistBack = computed(() => ({ query: {
  ...route.query, artist: undefined, artistName: undefined, artistPage: undefined,
} }));

async function connectFor(song: Song) {
  pendingSong.value = song;
  if (!connection.value) {
    const current = await qqMusic.status(AbortSignal.timeout(4000)).catch(() => undefined);
    if (pendingSong.value !== song) return;
    connection.value = current;
    if (current?.connected) {
      await connected();
      return;
    }
  }
  await nextTick();
  if (pendingSong.value === song) await connector.value?.openDialog();
}

async function connected() {
  const song = pendingSong.value;
  qqConnected.value = true;
  pendingSong.value = undefined;
  await nextTick();
  if (song) results.value?.querySelector<HTMLButtonElement>(
    `[data-song-key="${CSS.escape(songKey(song))}"] .row-play`,
  )?.focus({ preventScroll: true });
}
</script>

<template>
  <MusicHomeView v-if="!hasSearch" />
  <section v-else id="search" class="search-section">
    <header class="section-heading search-heading">
      <div>
        <RouterLink v-if="artistMid" :to="artistBack" class="artist-back">返回搜索结果</RouterLink>
        <h2>{{ artistMid ? artistName : keyword ? "搜索结果" : "已发布音乐" }}</h2>
      </div>
    </header>

    <div v-if="!artistMid" class="search-controls">
      <div class="search-tabs" role="tablist" aria-label="搜索分类">
        <button
          v-for="tab in tabs"
          :id="`tab-${tab.key}`"
          :key="tab.key"
          role="tab"
          :aria-selected="category === tab.key"
          :tabindex="category === tab.key ? 0 : -1"
          aria-controls="search-results"
          @keydown="tabKey($event, tab.key)"
          @click="selectCategory(tab.key)"
        >{{ tab.label }}</button>
      </div>
      <nav v-if="keyword" class="search-sources" aria-label="筛选搜索来源">
        <RouterLink
          v-for="filter in filters"
          :key="filter.key"
          :to="{ query: sourceQuery(filter.key) }"
          v-slot="{ href, navigate }"
          custom
        >
          <a :href="href" :aria-current="sourceFilter === filter.key ? 'true' : undefined" @click="navigate">{{ filter.label }}</a>
        </RouterLink>
      </nav>
    </div>

    <p v-if="keyword && !artistMid" class="search-query">“{{ keyword }}” 的搜索结果</p>

    <div
      id="search-results"
      ref="results"
      :role="artistMid ? undefined : 'tabpanel'"
      :aria-labelledby="artistMid ? undefined : `tab-${category}`"
    >
      <div v-if="allEmpty && page === 1" class="empty-state" role="status">
        <h3>{{ artistMid ? "暂无可显示的曲目" : type === "song" ? "暂时没有找到歌曲" : "暂无相关歌手" }}</h3>
        <p v-if="!artistMid">换一个歌名或歌手名试试看。</p>
      </div>
      <section
        v-for="source in sources"
        v-show="!allEmpty || page > 1"
        :key="source"
        class="search-source-group"
        :aria-labelledby="`search-source-${source}`"
        :data-source="source"
      >
        <header class="source-heading">
          <h3 :id="`search-source-${source}`">{{ labels[source] }}<template v-if="artistMid"> · 曲目</template></h3>
          <span v-if="groups[source].result?.total != null" class="source-count">{{ groups[source].result?.total }} {{ resultUnit }}</span>
        </header>

        <p v-if="groups[source].loading" class="source-status" role="status">正在搜索{{ labels[source] }}…</p>
        <div v-else-if="groups[source].error" class="source-status source-error" role="alert">
          <span>{{ groups[source].error }}</span>
          <button v-if="groups[source].retryable" type="button" @click="load(source)">重试{{ labels[source] }}</button>
        </div>
        <template v-else-if="groups[source].result">
          <SongList
            v-if="groups[source].result?.songs.length"
            :songs="groups[source].result!.songs"
            :qq-playback-available="qqConnected"
            :row-offset="(page - 1) * limit"
            show-local-queue
            show-table-header
            offer-qq-connection
            @connect="connectFor"
          />
          <div v-else-if="groups[source].result?.singers.length" class="artist-results">
            <article v-for="singer in groups[source].result?.singers" :key="singer.id" class="discovery-card artist-card">
              <CoverArt :path="singer.avatar" :name="singer.name" />
              <h3>{{ singer.name || "未知歌手" }}</h3>
              <RouterLink :to="artistLink(source, singer)">查看歌曲</RouterLink>
            </article>
          </div>
          <p v-else class="source-status" role="status">这一页暂无{{ type === "song" ? "匹配歌曲" : "匹配歌手" }}。</p>

          <RouterLink v-if="preview && groups[source].result?.more" class="source-more" :to="{ query: sourceQuery(source) }">
            查看更多{{ labels[source] }}{{ type === "song" ? "歌曲" : "歌手" }}
          </RouterLink>
          <div v-if="!preview && (page > 1 || groups[source].result?.more)" class="pagination">
            <button type="button" :disabled="page <= 1" @click="changePage(-1)">上一页</button>
            <span>第 {{ page }} 页</span>
            <button type="button" :disabled="!groups[source].result?.more || page >= maxPage" @click="changePage(1)">下一页</button>
          </div>
        </template>
      </section>
      <QqMusicConnection v-if="pendingSong" ref="connector" dialog-only @changed="connected" />

      <section v-if="type === 'song' && relatedSingers.length" class="singer-section">
        <h3>相关歌手</h3>
        <div class="singer-list">
          <div v-for="singer in relatedSingers" :key="singer.id">
            <CoverArt :path="singer.avatar" :name="singer.name" />
            <RouterLink :to="artistLink('local', singer)">{{ singer.name || "未知歌手" }}</RouterLink>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.search-heading { margin-bottom: 18px; }
.artist-back { display: inline-block; margin-bottom: 12px; color: var(--primary); font-size: .9rem; }
.search-controls { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; border-bottom: 1px solid var(--line); }
.search-controls .search-tabs { margin: 0; border: 0; overflow: visible; }
.search-sources {
  order: 0;
  width: auto;
  gap: 2px;
  padding: 0;
  overflow: visible;
}
.search-sources a {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 11px;
  border-radius: 6px;
  color: var(--muted);
  font-size: .825rem;
}
.search-sources a:hover { background: var(--soft-surface); color: inherit; }
.search-sources a[aria-current='true'] { background: #e5eeea; color: #24574c; font-weight: 600; }
.search-query { color: var(--muted); margin: 17px 0 24px; font-size: .9rem; overflow-wrap: anywhere; }
.search-source-group + .search-source-group { margin-top: 30px; }
.source-heading { display: flex; align-items: baseline; gap: 12px; margin: 0 0 10px; }
.source-heading h3 { margin: 0; font-size: 1.1rem; }
.source-count { color: var(--muted); font-size: .82rem; font-variant-numeric: tabular-nums; }
.source-status { min-height: 48px; margin: 0; padding: 12px 0; color: var(--muted); font-size: .9rem; }
.source-error { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.source-error button, .source-more { padding: 7px 12px; border: 1px solid var(--line); border-radius: 8px; color: var(--primary); font-size: .86rem; }
.source-more { display: inline-block; margin-top: 12px; }
.source-more:hover { background: var(--soft-surface); }
.search-source-group :deep(.row-connect) { width: auto; min-height: 34px; padding: 4px 8px; border: 1px solid var(--line); border-radius: 7px; white-space: nowrap; color: var(--primary); font-size: .75rem; }
.artist-results { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.artist-card h3 { overflow-wrap: anywhere; }
@media (max-width: 650px) {
  .search-controls { gap: 8px; padding-bottom: 9px; }
  .search-sources a { padding-inline: 8px; }
  .artist-results { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
