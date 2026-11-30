const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1. - corner.y);
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

export async function mount({ surface, initial, signal }) {
  const photo = new Image();
  photo.src = photoURL;
  await photo.decode();
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;height:100%;display:block';
  const gl = canvas.getContext('webgl2', {alpha:true, premultipliedAlpha:false, depth:false, antialias:false});
  if (!gl) throw new Error('当前设备无法绘制雨窗折射');
  const release = gl.getExtension('WEBGL_lose_context');
  const program = gl.createProgram();
  const texture = gl.createTexture();
  function destroy() {
    canvas.remove();
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    if (!gl.isContextLost()) release?.loseContext();
  }
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('未能载入雨窗底图');
    const crop = gl.getUniformLocation(program, 'crop');
    const seconds = gl.getUniformLocation(program, 'seconds');
    const layers = gl.getUniformLocation(program, 'layers');
    let state, time = 0, elapsed = 0;
    function draw() {
      gl.uniform1f(seconds, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function update(next) {
      const { width, height, signals, params } = next;
      if (!width || !height) return;
      const resized = width !== state?.width || height !== state?.height;
      const sync = !state || ['playing','visible','position','seekRevision','trackKey'].some(
        key => signals[key] !== state.signals[key]);
      const changed = !state || params.rain !== state.params.rain || params.steam !== state.params.steam ||
        signals.focused !== state.signals.focused;
      state = next;
      if (sync) time = signals.position ?? 0;
      if (resized) {
        const portrait = width / height <= .8;
        // Leave space below the sill for the host's fixed playback controls.
        const framedHeight = 1050;
        const scale = Math.max(width / (portrait ? 840 : photo.width), height / framedHeight);
        gl.uniform4f(crop, portrait ? 120 : 0, framedHeight - height / scale, width / scale, height / scale);
        const density = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1400000 / (width * height)));
        canvas.width = Math.max(1, Math.round(width * density));
        canvas.height = Math.max(1, Math.round(height * density));
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      if (changed) gl.uniform2f(layers, Number(params.rain && !signals.focused), Number(params.steam && !signals.focused));
      if (resized || changed || sync) draw();
    }
    update(initial);
    surface.append(canvas);
    return { update, destroy, frame(deltaMs) {
      if (!state?.signals.playing || !state.signals.visible || state.signals.focused ||
          !(state.params.rain || state.params.steam)) return;
      time += deltaMs / 1000;
      elapsed += deltaMs;
      if (elapsed < 1000 / 30) return;
      elapsed %= 1000 / 30;
      draw();
    }};
  } catch (error) {
    destroy();
    throw error;
  }
}
