const vertexSource = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('无法创建湖面着色器');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const detail = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(`湖面着色器编译失败${detail ? `：${detail}` : ''}`);
}

// The host owns the animation clock and static fallback. This module only draws its surface.
export async function mount({ surface, initial, signal }) {
  const photo = new Image();
  photo.src = shoreImage;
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
    if (!program || !texture) throw new Error('无法分配湖面画面资源');
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    gl.attachShader(program, vertex);
    gl.deleteShader(vertex);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, fragment);
    gl.deleteShader(fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('湖面着色器链接失败');
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('湖面纹理加载失败');

    const cropUniform = gl.getUniformLocation(program, 'crop');
    const motionUniform = gl.getUniformLocation(program, 'motion');
    const timeUniform = gl.getUniformLocation(program, 'time');
    let position = 0, anchorTime = 0, elapsed = 0;
    let previous;
    let animate = false;
    function draw() {
      gl.uniform1f(timeUniform, position + (animate ? (performance.now() - anchorTime) / 1000 : 0));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function update({ width, height, params, signals }) {
      if (!width || !height) return;
      const running = Boolean(signals.playing && signals.visible && params.motion && !signals.focused);
      const enabled = Boolean(params.motion && !signals.focused);
      const layoutChanged = !previous || width !== previous.width || height !== previous.height;
      const reset = !previous || signals.trackKey !== previous.track || signals.seekRevision !== previous.seek ||
        enabled !== previous.enabled || running !== animate;
      if (layoutChanged) {
        const ratio = width / height;
        const portrait = ratio <= .8;
        const frameWidth = portrait ? 570 : photo.naturalWidth;
        const scale = Math.max(width / frameWidth, height / photo.naturalHeight);
        const w = width / scale, h = height / scale;
        gl.uniform4f(cropUniform, (portrait ? 80 : (frameWidth - w) / 2) / photo.naturalWidth,
          (1 - h / photo.naturalHeight) / 2, w / photo.naturalWidth, h / photo.naturalHeight);
        const density = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(1000000 / (width * height)));
        canvas.width = Math.max(1, Math.round(width * density));
        canvas.height = Math.max(1, Math.round(height * density));
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      const moved = position !== (signals.position ?? 0);
      if (reset || moved) {
        position = signals.position ?? 0;
        anchorTime = performance.now();
      }
      if (reset) {
        elapsed = 0;
        gl.uniform1f(motionUniform, Number(enabled));
      }
      animate = running;
      previous = { width, height, enabled, track: signals.trackKey, seek: signals.seekRevision };
      if (layoutChanged || reset || (!running && moved)) draw();
    }
    update(initial);
    surface.append(canvas);
    return {
      update,
      frame(delta) {
        if (!animate) return;
        elapsed += delta;
        if (elapsed < 1000 / 30 - .25) return;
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
