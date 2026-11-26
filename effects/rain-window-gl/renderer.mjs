const vertexSource = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('无法创建雨夜着色器');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const detail = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(`雨夜着色器编译失败${detail ? `：${detail}` : ''}`);
}

// The host owns the animation clock and static fallback. This module only draws its surface.
export async function mount({ surface, initial, signal }) {
  const photo = new Image();
  photo.src = streetImage;
  await photo.decode();
  signal.throwIfAborted();

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const gl = canvas.getContext('webgl2', {
    alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false,
  });
  if (!gl) throw new Error('当前设备无法启动 WebGL 2');

  const program = gl.createProgram();
  const texture = gl.createTexture();
  const releaseContext = gl.getExtension('WEBGL_lose_context');
  let destroyed = false;
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    canvas.remove();
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    if (!gl.isContextLost()) releaseContext?.loseContext();
  }

  try {
    if (!program || !texture) throw new Error('无法分配雨夜画面资源');
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    gl.attachShader(program, vertex);
    gl.deleteShader(vertex);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, fragment);
    gl.deleteShader(fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('雨夜着色器链接失败');
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('雨夜纹理加载失败');

    const layoutUniform = gl.getUniformLocation(program, 'view');
    const lensUniform = gl.getUniformLocation(program, 'lens');
    const timeUniform = gl.getUniformLocation(program, 'time');
    let phase = initial.signals.position ?? 0;
    let track = initial.signals.trackKey;
    let seek = initial.signals.seekRevision;
    let elapsed = 0;
    let visual = '';
    function draw() {
      gl.uniform1f(timeUniform, phase);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function update({ width, height, params, signals }) {
      if (!width || !height) return;
      const aspect = width / height;
      const portrait = width <= 760;
      const focus = Boolean(signals.focused || portrait && signals.lyricsView);
      const light = signals.theme === 'light';
      const refraction = Number(params.refraction);
      const changedTrackOrSeek = track !== signals.trackKey || seek !== signals.seekRevision;
      if (changedTrackOrSeek) {
        phase = signals.position ?? 0;
        elapsed = 0;
        track = signals.trackKey;
        seek = signals.seekRevision;
      }
      // Bound fill rate on both dense phones and large monitors.
      const scale = Math.min(window.devicePixelRatio || 1, 1.2, Math.sqrt(900000 / (width * height)));
      const pixelsX = Math.max(1, Math.floor(width * scale));
      const pixelsY = Math.max(1, Math.floor(height * scale));
      const nextVisual = `${pixelsX}/${pixelsY}/${aspect}/${portrait}/${focus}/${light}/${refraction}`;
      if (visual === nextVisual && !changedTrackOrSeek) return;
      if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
        canvas.width = pixelsX;
        canvas.height = pixelsY;
        gl.viewport(0, 0, pixelsX, pixelsY);
      }
      visual = nextVisual;
      gl.uniform4f(layoutUniform, aspect, Number(portrait), Number(focus), Number(light));
      gl.uniform2f(lensUniform, refraction, photo.naturalWidth / photo.naturalHeight);
      draw();
    }

    update(initial);
    surface.append(canvas);
    return {
      update,
      frame(delta) {
        elapsed += delta;
        if (elapsed < 1000 / 30 - 0.25) return;
        phase += elapsed / 1000;
        elapsed = 0;
        draw();
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
