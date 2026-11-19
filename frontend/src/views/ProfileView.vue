<script setup lang="ts">
import { provide } from "vue";
provide("original-icon-version", 6);
import AppIcon from "../components/AppIcon.vue";
import QqMusicConnection from "../components/QqMusicConnection.vue";
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { useSessionStore } from "../stores/session";
import { updateProfile, musicianStatus, readFile, getProfile, getFavorites } from "../api/account";
import { errorText } from "../api/servlet";
import { coverUrl } from "../api/legacy";
import listeningRoom from "../assets/profile-listening-room.webp";
import recordSleeve from "../assets/profile-sleeve.webp";
import cassette from "../assets/profile-cassette.webp";
const session = useSessionStore(), router = useRouter();
const dialog = ref<HTMLDialogElement>(), avatarInput = ref<HTMLInputElement>(), editorBody = ref<HTMLElement>();
const avatarReading = ref(false);
const hoveredField = ref("");
const focusedField = ref("");
const fieldHint = computed(() => hoveredField.value || focusedField.value);
function clearFieldHint() {
  hoveredField.value = "";
  focusedField.value = "";
}
function dismissFieldHint(event: KeyboardEvent) {
  if (event.key === "Escape") clearFieldHint();
}
let avatarGeneration = 0;
onBeforeUnmount(() => {
  avatarGeneration++;
  window.removeEventListener("keydown", dismissFieldHint);
});
function closed() { avatarGeneration++; avatarReading.value = false; }
function close() { if (!busy.value) dialog.value?.close(); }
function backdrop(event: MouseEvent) {
  if (event.target !== dialog.value) return;
  const rect = dialog.value.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
}
const status = ref(""), statusError = ref(""), busy = ref(false), error = ref(""), notice = ref("");
const profileError = ref("");
const favoriteCount = ref<number>();
const draft = reactive({ username: "", gender: "未知", bio: "", avatarBase64: "" });
const avatar = computed(() => coverUrl(session.user?.avatar || null));
const creatorLabels: Record<string, string> = { approved: "认证音乐人", pending: "审核中", rejected: "申请未通过" };
const creatorStatus = computed(() => creatorLabels[status.value]);
async function loadStatus() {
  statusError.value = "";
  try { status.value = (await musicianStatus()).status; }
  catch (e) { statusError.value = errorText(e); }
}
onMounted(async () => {
  window.addEventListener("keydown", dismissFieldHint);
  void loadStatus();
  void getFavorites(1).then(data => { favoriteCount.value = data.favorites.total; }).catch(() => {});
  try { session.updateUser((await getProfile()).user); }
  catch (e) { profileError.value = errorText(e); }
});
function edit() {
  Object.assign(draft, { username: session.user?.username || "", gender: session.user?.gender || "未知", bio: session.user?.bio || "", avatarBase64: "" });
  avatarGeneration++; avatarReading.value = false;
  if (avatarInput.value) avatarInput.value.value = "";
  error.value = "";
  dialog.value?.showModal();
  editorBody.value?.scrollTo(0, 0);
}
async function avatarChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const version = ++avatarGeneration;
  avatarReading.value = true; error.value = "";
  try { const result = await readFile(file, "image"); if (version === avatarGeneration) draft.avatarBase64 = result.data; }
  catch (e) { if (version === avatarGeneration) { error.value = errorText(e); (event.target as HTMLInputElement).value = ""; } }
  finally { if (version === avatarGeneration) avatarReading.value = false; }
}
async function save() {
  if (busy.value || avatarReading.value) return;
  error.value = ""; busy.value = true;
  try {
    const result = await updateProfile({ ...draft, username: draft.username.trim() });
    session.updateUser({ username: draft.username.trim(), gender: draft.gender, bio: draft.bio, ...(result.avatarUrl ? { avatar: result.avatarUrl } : {}) });
    notice.value = "资料更新成功"; dialog.value?.close();
  } catch (e) { error.value = errorText(e); }
  finally { busy.value = false; }
}
async function logout() {
  try { await session.logout(); await router.replace("/login"); }
  catch { await router.replace({ path: "/login", query: { reason: "logout-failed" } }); }
}
const date = computed(() => {
  const value = session.user?.registerTime;
  if (!value) return "未知";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("zh-CN");
});
const accountFields = computed(() => [
  { label: "邮箱", icon: "mail-solid", value: session.user?.email || "未设置" },
  { label: "用户 ID", icon: "id-card", value: session.user?.id },
  { label: "注册时间", icon: "calendar", value: date.value },
  { label: "性别", icon: "gender", value: session.user?.gender || "未设置" },
] as const);
</script>
<template>
  <section v-if="session.user" class="profile-workspace" aria-labelledby="profile-title">
    <header class="profile-summary">
      <img class="profile-cover" :src="listeningRoom" alt="" width="1728" height="616" fetchpriority="high" />
      <div class="profile-summary-content">
        <div class="profile-intro">
          <div class="account-avatar">
            <img v-if="avatar" :src="avatar" alt="用户头像" />
            <span v-else aria-hidden="true">{{ session.user.username.slice(0, 1) }}</span>
          </div>
          <div class="profile-name">
            <h1 id="profile-title">个人中心</h1>
            <h2>{{ session.user.username }}</h2>
            <span v-if="creatorStatus" class="creator-status" :data-status="status">{{ creatorStatus }}</span>
          </div>
        </div>
        <p v-if="session.user.bio?.trim()" class="profile-summary-bio">{{ session.user.bio }}</p>
        <button type="button" class="profile-edit" @click="edit">编辑资料</button>
      </div>
    </header>

    <p v-if="profileError" role="alert" class="profile-feedback form-error">{{ profileError }}</p>
    <p v-if="notice" role="status" class="profile-feedback">{{ notice }}</p>

    <div class="profile-content">
      <section class="profile-section profile-library" aria-labelledby="profile-music-title">
        <h2 id="profile-music-title">我的音乐</h2>
        <ul class="library-shelf">
          <li>
            <RouterLink to="/favorites">
              <img :src="recordSleeve" alt="" width="640" height="458" />
              <span class="shelf-label">我的收藏</span>
              <span v-if="favoriteCount != null" class="shelf-meta">{{ favoriteCount }} 首</span>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/qq-playlists">
              <img :src="cassette" alt="" width="640" height="458" />
              <span class="shelf-label">我的 QQ 歌单</span>
              <span class="shelf-meta">自建与收藏歌单</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section class="profile-section" aria-labelledby="profile-creator-title">
        <h2 id="profile-creator-title">创作者</h2>
        <ul class="profile-links">
          <li><RouterLink to="/upload"><AppIcon name="upload" aria-hidden="true" /><span>上传音乐</span></RouterLink></li>
          <li>
            <RouterLink to="/musician">
              <AppIcon name="guitar" aria-hidden="true" />
              <span>{{ status === 'approved' ? '音乐人资料' : creatorStatus ? '查看音乐人申请' : '申请成为音乐人' }}</span>
            </RouterLink>
          </li>
        </ul>
        <p v-if="statusError" class="form-error" role="alert">
          {{ statusError }} <button type="button" @click="loadStatus">重试资格查询</button>
        </p>
      </section>

      <section class="profile-section profile-account" aria-labelledby="profile-account-title">
        <h2 id="profile-account-title">账号与连接</h2>
        <QqMusicConnection compact />
        <details class="account-details" @toggle="clearFieldHint">
          <summary>
            <span>账号信息</span>
            <span class="disclosure-action" aria-hidden="true">
              <span class="when-closed">展开</span>
              <span class="when-open">收起</span>
            </span>
          </summary>
          <dl>
            <template v-for="field in accountFields" :key="field.label">
              <dt
                class="account-field-key" tabindex="0"
                @pointerenter="$event.pointerType !== 'touch' && (hoveredField = field.icon)"
                @pointerleave="hoveredField = ''"
                @focus="hoveredField = ''; focusedField = field.icon"
                @blur="focusedField = ''"
                @click="focusedField = field.icon"
              >
                <AppIcon :name="field.icon" />
                <span class="sr-only">{{ field.label }}</span>
                <span v-if="fieldHint === field.icon" class="account-field-hint" aria-hidden="true">{{ field.label }}</span>
              </dt>
              <dd>{{ field.value }}</dd>
            </template>
          </dl>
        </details>
        <button type="button" class="profile-logout" @click="logout">退出登录</button>
      </section>
    </div>

    <dialog
      ref="dialog"
      class="profile-edit-dialog"
      aria-labelledby="edit-profile-title"
      @click="backdrop"
      @close="closed"
      @cancel="busy && $event.preventDefault()"
    >
      <form class="profile-editor" @submit.prevent="save">
        <header class="profile-editor-header">
          <h2 id="edit-profile-title">编辑个人资料</h2>
          <button type="button" class="profile-editor-close" aria-label="关闭资料编辑" :disabled="busy" @click="close">
            <AppIcon name="close" />
          </button>
        </header>

        <div ref="editorBody" class="profile-editor-body">
          <div class="profile-editor-avatar">
            <div class="account-avatar account-avatar-preview">
              <img v-if="draft.avatarBase64 || avatar" :src="draft.avatarBase64 || avatar" alt="头像预览" />
              <span v-else aria-hidden="true">{{ draft.username.slice(0, 1) }}</span>
            </div>
            <div>
              <label class="profile-upload">
                更换头像
                <input ref="avatarInput" type="file" class="sr-only" aria-label="更换头像"
                  accept="image/png,image/jpeg,image/webp,image/gif" :disabled="busy" @change="avatarChange" />
              </label>
              <small aria-live="polite">{{ avatarReading ? '正在读取头像…' : 'PNG、JPG、WebP 或 GIF，最大 3 MB' }}</small>
            </div>
          </div>

          <div class="profile-editor-fields">
            <label>用户名<input v-model="draft.username" required minlength="2" maxlength="20" :disabled="busy" /></label>
            <label>性别<select v-model="draft.gender" :disabled="busy"><option>未知</option><option>男</option><option>女</option></select></label>
          </div>
          <label>
            个人简介
            <textarea v-model="draft.bio" aria-label="个人简介" maxlength="200" rows="4" :disabled="busy"></textarea>
            <small class="profile-editor-count">{{ draft.bio.length }}/200</small>
          </label>
        </div>

        <footer class="profile-editor-footer">
          <p v-if="error" role="alert" class="form-error">{{ error }}</p>
          <div class="profile-editor-actions">
            <button type="button" :disabled="busy" @click="close">取消</button>
            <button class="primary" :disabled="busy || avatarReading" type="submit">{{ busy ? '保存中…' : '保存资料' }}</button>
          </div>
        </footer>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.profile-workspace {
  --ink: #302c24;
  --muted: #686454;
  --line: #dbdacd;
  --primary: #42583d;
  --soft-surface: #eeeee6;
  --profile-paper: #f6f1e6;
  --profile-inset: clamp(18px, 3vw, 32px);
  --display-font: 'Songti SC', 'STSong', 'SimSun', Georgia, serif;
  width: min(100%, 1080px);
  margin-inline: auto;
  color: var(--ink);
}
.profile-summary {
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  min-height: clamp(270px, 25vw, 330px);
  overflow: hidden;
  border-radius: 24px;
  background: var(--profile-paper);
}
.profile-cover, .profile-summary::before {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.profile-cover { z-index: -2; object-fit: cover; object-position: 65% center; }
.profile-summary::before {
  z-index: -1;
  content: '';
  background: linear-gradient(90deg, #fbf5e9f0, #fbf5e9e8 26%, #fbf5e999 41%, transparent 59%);
}
.profile-summary-content {
  display: grid;
  justify-items: start;
  align-content: center;
  gap: 18px;
  width: 46%;
  padding: clamp(26px, 4vw, 54px);
  padding-right: 0;
}
.profile-intro { display: flex; align-items: center; gap: 15px; min-width: 0; max-width: 100%; }
.profile-name { min-width: 0; }
.profile-name h1 {
  margin: 0 0 3px;
  color: #575645;
  font-size: .8rem;
  font-weight: 500;
  letter-spacing: .12em;
}
.profile-name h2 {
  margin: 0;
  font: 600 clamp(2rem, 3.4vw, 3.15rem)/1.2 var(--display-font);
  letter-spacing: .015em;
  overflow-wrap: anywhere;
}
.account-avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 65px;
  aspect-ratio: 1;
  overflow: hidden;
  border: 3px solid #fff9e9;
  border-radius: 50%;
  color: #fff9e9;
  background: #617359;
  box-shadow: 0 2px 10px #403c2a20;
  font: 500 1.65rem/1 var(--display-font);
}
.account-avatar img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.creator-status { display: inline-block; margin-top: 5px; color: #725013; font-size: .8rem; }
.creator-status[data-status='approved'] { color: #305734; }
.creator-status[data-status='rejected'] { color: #873e33; }
.profile-summary-bio {
  margin: 0;
  color: #514a3b;
  font-size: .94rem;
  line-height: 1.85;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.profile-edit, .profile-editor-actions .primary {
  min-height: 44px;
  padding-inline: 21px;
  border: 0;
  border-radius: 999px;
  background: var(--primary);
  color: #fffdf6;
  box-shadow: none;
}
.profile-edit:hover:not(:disabled), .profile-editor-actions .primary:hover:not(:disabled) {
  background: #32472f;
  color: #fff;
}
.profile-feedback { margin: 12px 0; font-size: .875rem; }
.profile-feedback[role='status'] { color: #3a613f; }
.profile-content {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(260px, 1fr);
  align-items: start;
  gap: 18px clamp(32px, 4vw, 58px);
  margin: clamp(24px, 3vw, 38px) clamp(2px, .8vw, 10px) 0;
}
.profile-library { grid-row: span 2; }
.profile-section { min-width: 0; }
.profile-section h2 {
  margin: 0 0 12px;
  font: 600 1.18rem/1.4 var(--display-font);
  letter-spacing: .04em;
}
.profile-library h2 { font-size: 1.45rem; }
.library-shelf, .profile-links { list-style: none; margin: 0; padding: 0; }
.library-shelf {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(12px, 1.8vw, 22px);
}
.library-shelf a { display: grid; justify-items: start; border-radius: 15px; }
.library-shelf img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1.7;
  object-fit: cover;
  border-radius: 15px;
  background: #e4dac8;
}
.shelf-label { margin: 10px 2px 0; font-size: 1rem; font-weight: 600; }
.shelf-meta { margin-inline: 2px; font-size: .8rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.library-shelf a:hover .shelf-label { color: var(--primary); text-decoration: underline; text-underline-offset: .25em; }
@media (prefers-reduced-motion: no-preference) and (hover: hover) {
  .library-shelf img { transition: transform .22s ease-out, box-shadow .22s ease-out; }
  .library-shelf a:hover img { transform: translateY(-2px); box-shadow: 0 6px 16px #4d413319; }
}
.profile-links { display: flex; flex-wrap: wrap; gap: 3px 16px; }
.profile-links a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding-inline: 4px;
  border-radius: 8px;
  font-size: .875rem;
}
.profile-links a:hover { color: var(--primary); background: var(--soft-surface); }
.profile-links .app-icon { margin: 0; color: #64755a; }
.profile-account { border-top: 1px solid var(--line); padding-top: 16px; }
.profile-account :deep(.qq-connection-compact) { padding-inline: 3px; }
.profile-account :deep(.qq-connection-compact > .qq-connection-actions button) { border-radius: 999px; }
.account-details {
  margin-block: 2px 6px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #faf9f4;
}
.account-details summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;
  padding: 10px 16px;
  border-radius: inherit;
  font-size: .9rem;
  font-weight: 600;
  cursor: pointer;
}
.account-details summary::-webkit-details-marker { display: none; }
.disclosure-action { color: var(--primary); font-size: .8rem; font-weight: 500; }
.account-details .when-open, .account-details[open] .when-closed { display: none; }
.account-details[open] .when-open { display: inline; }
.account-details summary:focus-visible { outline-offset: -3px; }
@media (hover: hover) {
  .account-details summary:hover { background: var(--soft-surface); }
  .account-details summary:hover .disclosure-action { text-decoration: underline; text-underline-offset: .2em; }
}
@media (prefers-reduced-motion: no-preference) {
  @supports (interpolate-size: allow-keywords) and selector(details::details-content) {
    .account-details::details-content {
      interpolate-size: allow-keywords;
      block-size: 0;
      overflow: clip;
      transition: block-size .16s ease-out, content-visibility .16s allow-discrete;
    }
    .account-details[open]::details-content { block-size: auto; }
  }
}
.account-details dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  margin: 0 16px;
  padding: 12px 0 16px;
  border-top: 1px solid var(--line);
  font-size: .875rem;
  line-height: 1.6;
}
.account-field-key {
  position: relative;
  display: grid;
  align-self: stretch;
  place-items: center;
  width: 32px;
  min-height: 40px;
  border-radius: 6px;
  color: var(--primary);
  cursor: help;
}
.account-field-key .app-icon { margin: 0; font-size: 1rem; }
.account-field-hint {
  position: absolute;
  z-index: 1;
  inset-inline-start: 82%;
  inset-block-end: calc(100% - 4px);
  width: max-content;
  padding: 2px 8px;
  border-radius: 6px;
  background: #394b35;
  color: #fffdf6;
  font-size: .75rem;
  font-weight: 500;
  line-height: 1.4;
}
.account-field-key:first-of-type .account-field-hint {
  inset-block: calc(100% - 4px) auto;
}
@media (pointer: coarse) {
  .account-field-key { width: 44px; min-height: 44px; }
}
.account-details dd { margin: 0; padding-block: 6px; overflow-wrap: anywhere; }
.profile-logout {
  min-height: 44px;
  padding: 8px 4px;
  border: 0;
  background: transparent;
  color: #884b3f;
  font-size: .85rem;
}
.profile-logout:hover:not(:disabled) { background: #f4eae4; color: #773d31; }
.profile-workspace :focus-visible { outline-color: var(--primary); }

.profile-edit-dialog {
  --editor-height: min(680px, calc(100dvh - 28px));
  --surface: #faf8f1;
  position: fixed;
  width: min(520px, calc(100% - 28px));
  max-height: var(--editor-height);
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 20px;
  color: var(--ink);
  background: var(--surface);
  box-shadow: 0 16px 56px #36332436;
}
.profile-edit-dialog::backdrop { background: #23271c80; }
.profile-editor { display: flex; flex-direction: column; max-height: calc(var(--editor-height) - 2px); }
.profile-editor-header, .profile-editor-footer {
  flex: none;
  padding: 10px var(--profile-inset);
  background: var(--surface);
}
.profile-editor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  border-bottom: 1px solid var(--line);
}
.profile-editor-header h2 { margin: 0; font: 600 1.3rem/1.4 var(--display-font); }
.profile-editor-close {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
}
.profile-editor-close:hover:not(:disabled) { background: var(--soft-surface); }
.profile-editor-body {
  display: grid;
  gap: 16px;
  min-height: 0;
  padding: 18px var(--profile-inset);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.profile-editor-avatar { display: flex; align-items: center; gap: 14px; }
.account-avatar-preview { width: 56px; font-size: 1.25rem; }
.profile-upload {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding-inline: 9px;
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--primary);
  cursor: pointer;
}
.profile-upload:focus-within { outline: 2px solid var(--primary); outline-offset: 2px; }
.profile-editor-avatar small { display: block; margin-top: 4px; }
.profile-editor-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(84px, .45fr); gap: 12px; }
.profile-editor-fields label, .profile-editor-body > label { display: grid; gap: 6px; min-width: 0; font-size: .875rem; }
.profile-editor-body :is(input:not([type='file']), select, textarea) {
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fffdf8;
  color: inherit;
}
.profile-editor-body textarea { resize: vertical; }
.profile-editor-body small { color: var(--muted); font-size: .75rem; }
.profile-editor-count { text-align: right; font-variant-numeric: tabular-nums; }
.profile-editor-footer { border-top: 1px solid var(--line); }
.profile-editor-footer .form-error { margin: 0 0 8px; font-size: .875rem; }
.profile-editor-actions { display: flex; justify-content: flex-end; gap: 8px; }
.profile-editor-actions button { min-height: 44px; border-radius: 999px; }
@media (max-width: 760px) {
  .profile-content { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
  .profile-library { grid-column: 1 / -1; grid-row: auto; }
  .profile-account { border: 0; padding: 0; }
}
@media (max-width: 600px) {
  .profile-summary { --photo-height: clamp(128px, 36vw, 194px); min-height: 0; border-radius: 20px; }
  .profile-cover, .profile-summary::before { height: var(--photo-height); }
  .profile-cover { object-position: 78% 62%; }
  .profile-summary::before { background: linear-gradient(to top, var(--profile-paper), transparent 32%); }
  .profile-summary-content {
    width: 100%;
    padding: calc(var(--photo-height) - 14px) 20px 20px;
    gap: 12px;
  }
  .profile-content { grid-template-columns: minmax(0, 1fr); margin-inline: 2px; }
  .profile-library { grid-column: auto; }
  .profile-intro { gap: 12px; }
  .account-avatar { width: 52px; font-size: 1.35rem; }
  .profile-summary-bio { font-size: .875rem; }
  .library-shelf img { aspect-ratio: 1.4; border-radius: 12px; }
  .profile-account { padding-top: 18px; border-top: 1px solid var(--line); }
}
</style>
