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
const session = useSessionStore(), router = useRouter();
const dialog = ref<HTMLDialogElement>(), avatarInput = ref<HTMLInputElement>();
const avatarReading = ref(false);
let avatarGeneration = 0;
onBeforeUnmount(() => avatarGeneration++);
function closed() { avatarGeneration++; avatarReading.value = false; }
function close() { if (!busy.value) dialog.value?.close(); }
function backdrop(event: MouseEvent) {
  if (event.target !== dialog.value) return;
  const rect = dialog.value.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
}
const status = ref(""), statusError = ref(""), busy = ref(false), error = ref(""), notice = ref("");
const favoriteCount = ref<number>();
const draft = reactive({ username: "", gender: "未知", bio: "", avatarBase64: "" });
const avatar = computed(() => coverUrl(session.user?.avatar || null));
async function loadStatus() {
  statusError.value = "";
  try { status.value = (await musicianStatus()).status; }
  catch (e) { statusError.value = errorText(e); }
}
onMounted(async () => {
  void loadStatus();
  void getFavorites(1).then(data => { favoriteCount.value = data.favorites.total; }).catch(() => {});
  try { session.updateUser((await getProfile()).user); }
  catch (e) { error.value = errorText(e); }
});
function edit() {
  Object.assign(draft, { username: session.user?.username || "", gender: session.user?.gender || "未知", bio: session.user?.bio || "", avatarBase64: "" });
  avatarGeneration++; avatarReading.value = false;
  if (avatarInput.value) avatarInput.value.value = "";
  error.value = ""; dialog.value?.showModal();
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
</script>
<template>
  <section v-if="session.user" class="profile-page glass-profile">
    <div class="profile-card">
      <div class="profile-status"><span class="pill"><AppIcon :name="status === 'approved' ? 'check-circle' : status === 'pending' ? 'clock' : 'music'" />{{ status === 'approved' ? '认证音乐人' : status === 'pending' ? '审核中' : status === 'rejected' ? '申请未通过' : status === 'normal' ? '普通用户' : '资格待确认' }}</span></div>
      <div class="profile-heading"><span class="eyebrow">YOUR LISTENING SPACE</span><h1>个人中心</h1><p>关于你，也关于你的音乐。</p></div>
      <p v-if="error && !dialog?.open" role="alert" class="form-error">{{ error }}</p>
      <div class="profile-identity"><div class="profile-avatar"><img v-if="avatar" :src="avatar" alt="用户头像" /><span v-else>{{ session.user.username.slice(0, 1) }}</span></div><div><h3>{{ session.user.username }}</h3><p><AppIcon name="mail-solid" />{{ session.user.email }}</p><div class="profile-badges"><span><AppIcon name="calendar" />注册时间: {{ date }}</span><RouterLink to="/favorites"><AppIcon name="music" />收藏歌曲: {{ favoriteCount ?? "—" }}</RouterLink><span><AppIcon name="gender" />{{ session.user.gender || '未设置' }}</span></div></div></div>
      <div class="profile-bio"><h4><AppIcon name="comment-outline" />个人简介</h4><p>{{ session.user.bio || '该用户尚未填写个人简介' }}</p></div>
      <dl class="profile-details"><dt><AppIcon name="id-card" />用户ID</dt><dd>{{ session.user.id }}</dd><dt><AppIcon name="mail-solid" />邮箱</dt><dd>{{ session.user.email }}</dd><dt><AppIcon name="user-circle" />用户名</dt><dd>{{ session.user.username }}</dd><dt><AppIcon name="gender" />性别</dt><dd>{{ session.user.gender || '未设置' }}</dd></dl>
      <p v-if="statusError" class="form-error" role="alert">{{ statusError }} <button @click="loadStatus">重试资格查询</button></p>
      <p v-if="notice" role="status">{{ notice }}</p>
      <div class="profile-actions"><button class="danger-button" @click="logout"><AppIcon name="logout" />退出登录</button><RouterLink class="secondary-button" to="/musician"><AppIcon name="guitar" />{{ status === 'approved' ? '音乐人资料' : '申请成为音乐人' }}</RouterLink><button class="primary" @click="edit"><AppIcon name="edit" />编辑资料</button></div>
      <div class="profile-shortcuts"><RouterLink to="/favorites"><AppIcon name="heart" />我的收藏</RouterLink><RouterLink to="/qq-playlists"><AppIcon name="music" />我的 QQ 歌单</RouterLink><RouterLink to="/upload"><AppIcon name="upload" />上传音乐</RouterLink></div>
      <QqMusicConnection />
    </div>
    <dialog ref="dialog" class="profile-dialog" aria-labelledby="edit-profile-title" @click="backdrop" @close="closed" @cancel="busy && $event.preventDefault()">
      <button class="dialog-close" type="button" aria-label="关闭资料编辑" :disabled="busy" @click="close"><AppIcon name="close" /></button>
      <form class="form-stack" @submit.prevent="save"><div class="dialog-heading"><h2 id="edit-profile-title">编辑个人资料</h2><p>更新你的个人信息</p></div>
        <div class="profile-avatar-editor"><div class="profile-avatar"><img v-if="draft.avatarBase64 || avatar" :src="draft.avatarBase64 || avatar!" alt="头像预览" /><span v-else>{{ draft.username.slice(0, 1) }}</span></div><label class="avatar-upload-control"><AppIcon name="camera" />更换头像<input ref="avatarInput" type="file" class="sr-only" aria-label="头像" accept="image/png,image/jpeg,image/webp,image/gif" :disabled="busy" @change="avatarChange" /></label><small>{{ avatarReading ? '正在读取头像…' : '支持PNG、JPG、WebP或GIF，最大3MB' }}</small></div>
        <label>用户名<input v-model="draft.username" required minlength="2" maxlength="20" :disabled="busy" /></label>
        <label>性别<select v-model="draft.gender" :disabled="busy"><option>未知</option><option>男</option><option>女</option></select></label>
        <label>个人简介<textarea aria-label="个人简介" v-model="draft.bio" maxlength="200" rows="4" :disabled="busy"></textarea><small>{{ draft.bio.length }}/200</small></label>
        <p v-if="error" role="alert" class="form-error">{{ error }}</p>
        <div class="button-group"><button type="button" :disabled="busy" @click="close">取消</button><button class="primary" :disabled="busy || avatarReading" type="submit"><AppIcon :name="busy ? 'spinner' : 'save'" />{{ busy ? '保存中…' : '保存资料' }}</button></div>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.glass-profile { --primary: #c1dcff; --muted: #d5e5ee; --line: #ffffff26; }
.glass-profile .profile-card {
  position: relative; color: #f6f9ff; border: 1px solid #ffffff45;
  background: linear-gradient(135deg, #ffffff23, #ffffff12);
  backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
  box-shadow: 0 24px 70px #102b4a24, inset 0 1px 0 #ffffff26;
  border-radius: 24px;
}
.glass-profile .profile-status .pill { color: #ffdce7; background: #f496b126; border: 1px solid #ffc4d331; }
.glass-profile .profile-heading { text-align: center; margin-bottom: 36px; }
.glass-profile .profile-heading .eyebrow { color: #b8e7e4; letter-spacing: .18em; }
.glass-profile .profile-heading h1 { margin-block: 9px; font-size: 32px; }
.glass-profile .profile-heading p { color: #d6e5f1; }
.glass-profile .profile-avatar { background: linear-gradient(145deg, #b9d7ff3d, #96ead62e); border: 4px solid #d8edff40; box-shadow: 0 0 0 5px #c6e3ff0a, 0 8px 26px #183b5f20; color: #f0f9ff; }
.glass-profile .profile-identity p { color: #d5e6f4; }
.glass-profile .profile-badges { gap: 8px; }
.glass-profile .profile-badges span, .glass-profile .profile-badges a { padding: 5px 10px; border: 1px solid #a9ccff30; background: #649af42b; color: #e1edff; }
.glass-profile .profile-badges a { border-color: #9aebd834; background: #5ce1b426; color: #c7fff0; }
.glass-profile .profile-badges span:last-child { border-color: #debeff35; background: #c398ee26; color: #f0e2ff; }
.glass-profile .profile-badges a:hover { background: #5ce1b43f; }
.glass-profile .profile-bio { background: #ffffff0d; border: 1px solid #ffffff24; border-radius: 15px; box-shadow: inset 0 1px 0 #ffffff0a; }
.glass-profile .profile-bio h4 { color: #bfe5e4; }
.glass-profile .profile-bio h4 .app-icon { color: #99dfd1; }
.glass-profile .profile-bio p { color: #f2f7ff; }
.glass-profile .profile-details { border-color: #ffffff24; }
.glass-profile .profile-details dt { color: #c5dae9; }
.glass-profile .profile-details dt .app-icon { color: #aed0ed; }
.glass-profile .profile-actions { border-color: #ffffff24; }
.glass-profile .profile-actions .primary { background: #476be5; border-color: #95b5ff5c; color: #fff; box-shadow: 0 5px 16px #18357224, inset 0 1px 0 #ffffff1a; }
.glass-profile .profile-actions .primary:hover { background: #557cf4; border-color: #b4cbff; }
.glass-profile .profile-actions .secondary-button { color: #fff1d6; background: #d8943326; border-color: #f4ce8d66; }
.glass-profile .profile-actions .secondary-button:hover { color: #fff7e9; background: #e4a74d40; border-color: #f6d6a1; }
.glass-profile .danger-button { color: #ffdae2; background: #eb97ab0d; border-color: #edb7c24d; }
.glass-profile .danger-button:hover:not(:disabled) { color: #fff0f3; background: #ef91aa26; border-color: #f2bdca; }
.glass-profile .profile-shortcuts { color: #e0ecf8; gap: 12px; }
.glass-profile .profile-shortcuts a { display: inline-flex; align-items: center; min-height: 40px; padding: 8px 12px; border-radius: 10px; }
.glass-profile .profile-shortcuts a:nth-child(1) .app-icon { color: #ffb8cb; }
.glass-profile .profile-shortcuts a:nth-child(2) .app-icon { color: #a7eee0; }
.glass-profile .profile-shortcuts a:nth-child(3) .app-icon { color: #f6d397; }
.glass-profile .profile-shortcuts a:hover { background: #ffffff12; color: #fff; }
.glass-profile > .profile-card > .form-error { color: #ffd0da; }
.glass-profile .profile-card > [role='status'] { color: #c1f7e8; }
.glass-profile :deep(.qq-connection) { background: #ffffff0e; border: 1px solid #ffffff30; color: #f0f8ff; box-shadow: inset 0 1px 0 #ffffff10; }
.glass-profile :deep(.qq-eyebrow) { color: #a4edda; }
.glass-profile :deep(.qq-connection-state.connected) { color: #bffff0; background: #64dbb926; border: 1px solid #a1f1d838; }
.glass-profile :deep(.qq-connection-actions > .primary) { color: #e2fff8; border-color: #a4e6d44d; background: #45bca82b; box-shadow: none; }
.glass-profile :deep(.qq-connection-actions > .primary:hover) { background: #65d7bb40; border-color: #aceedc; }
.glass-profile :deep(.qq-connection-actions > .danger-button) { color: #ffdae2; background: #ffffff08; border-color: #edb7c24d; }
.glass-profile :deep(.qq-connection-actions > .danger-button:hover:not(:disabled)) { background: #ef91aa26; border-color: #f2bdca; }
.glass-profile :deep(.qq-connection > .form-error) { color: #ffd0da; }
/* A denser translucent layer keeps the editor legible over the page. */
.glass-profile .profile-dialog { color: #f2f7ff; background: linear-gradient(145deg, #34547deb, #286d70f5); border: 1px solid #ffffff4d; backdrop-filter: blur(30px); box-shadow: 0 24px 90px #102b4a55, inset 0 1px 0 #ffffff20; }
.glass-profile .profile-dialog::backdrop { background: #10283e80; backdrop-filter: blur(7px); }
.glass-profile .dialog-close, .glass-profile .dialog-heading p, .glass-profile .profile-avatar-editor > small { color: #cfe4ef; }
.glass-profile .dialog-close:hover { background: #ffffff12; color: #fff; }
.glass-profile .form-stack label { color: #dbeaf5; }
.glass-profile .form-stack :is(input, select, textarea) { color: #f5f9ff; background: #102d461f; border-color: #b8dded4d; }
.glass-profile .form-stack :is(input, select, textarea):focus { border-color: #9bc8ff; box-shadow: 0 0 0 3px #9bc8ff1a; }
.glass-profile .profile-dialog option { color: #f5f9ff; background: #2c556e; }
.glass-profile .form-stack label.avatar-upload-control { color: #bcddff; }
.glass-profile .profile-dialog .form-error { color: #ffd0da; }
.glass-profile .profile-dialog .button-group > button { color: #e8f4ff; background: #ffffff0d; border-color: #ffffff40; }
.glass-profile .profile-dialog .button-group > button:hover:not(:disabled) { background: #ffffff20; }
.glass-profile .profile-dialog .button-group > .primary { color: #fff; background: #476be5; border-color: #95b5ff5c; }
.glass-profile .profile-dialog .button-group > .primary:hover:not(:disabled) { background: #557cf4; }
.glass-profile :focus-visible { outline-color: #c0e9ff; }
@media(max-width: 760px) {
  .glass-profile .profile-card { padding: 26px 22px; border-radius: 20px; }
  .glass-profile .profile-heading { text-align: left; }
  .glass-profile .profile-heading h1 { font-size: 28px; }
  .glass-profile .profile-status { margin-bottom: 16px; }
  .glass-profile .profile-actions > * { min-height: 44px; }
  .glass-profile .profile-shortcuts { justify-content: start; gap: 4px; }
  .glass-profile .profile-shortcuts a { padding-inline: 8px; }
}
@media(prefers-reduced-transparency: reduce) {
  .glass-profile .profile-card { background: #3a647d; }
  .glass-profile .profile-dialog { background: #315e76; }
}
</style>
