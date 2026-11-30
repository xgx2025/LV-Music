import * as THREE from 'three';
import cabinUrl from './cabin.webp?inline';
import ridgeUrl from './ridge.webp?inline';
import villageUrl from './village.webp?inline';
import { landscape } from './landscape.mjs';

const width = 1672, height = 941;
const aspect = width / height;
const halfAngle = Math.tan(THREE.MathUtils.degToRad(25));

// Project the material plate onto a relief mesh from the authored camera.
// The tabletop advances toward the lens, the seat stands proud of the window.
function carriage(texture) {
  const geometry = new THREE.PlaneGeometry(1, 1, 128, 72);
  const points = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < points.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const seat = smooth(u + v * .07, .64, .72) * (1 - smooth(v, .78, .84));
    const tabletop = (1 - smooth(v - u * .22, .09, .22)) * (1 - smooth(u, .54, .57));
    const depth = 2.8 - .6 * seat - tabletop * (.4 + .7 * (1 - v)) + .25 * u;
    points.setXYZ(i, (2*u-1)*halfAngle*aspect*depth, (2*v-1)*halfAngle*depth, -depth);
  }
  geometry.computeVertexNormals();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { plate: {value: texture}, lampX: {value: -5}, intensity: {value: 0} },
    vertexShader: `
      varying vec2 tex; varying vec3 cabinPoint;
      void main() {
        tex = uv; cabinPoint = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D plate; uniform float lampX, intensity;
      varying vec2 tex; varying vec3 cabinPoint;
      void main() {
        vec4 pigment = texture2D(plate, tex);
        if (pigment.a < .5) {
          vec2 pane = vec2(tex.x, tex.y + .31*tex.x);
          vec2 ghost = (pane-vec2(.38,.989))/vec2(.030,.008);
          float reflection = exp(-pow(dot(ghost,ghost),2.));
          gl_FragColor = vec4(vec3(.99,.80,.61), reflection*.16);
          return;
        }
        float beam = cabinPoint.x + .36*cabinPoint.y + .64*cabinPoint.z - lampX;
        float sweep = exp(-beam*beam*10.) * intensity;
        float warm = smoothstep(.015,.18,pigment.r-pigment.b);
        vec3 color = pigment.rgb + vec3(.42,.22,.08)*warm*sweep;
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  return new THREE.Mesh(geometry, material);
}

function trackOffset(key = '') {
  let hash = 0;
  for (const letter of key) hash = (31 * hash + letter.charCodeAt(0)) >>> 0;
  return (hash % 17000) / 100;
}

export async function mount({surface, initial, signal}) {
  const images = await Promise.all([cabinUrl, ridgeUrl, villageUrl].map(async url => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }));
  signal.throwIfAborted();
  const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'low-power'});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, aspect, .1, 200);
  const textures = images.map(image => new THREE.CanvasTexture(image));
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  function destroy() {
    const resources = new Set(textures);
    scene.traverse(object => {
      if (object.isInstancedMesh) object.dispose();
      if (object.geometry) resources.add(object.geometry);
      if (object.material) {
        resources.add(object.material);
        if (object.material.map) resources.add(object.material.map);
      }
    });
    resources.forEach(resource => resource.dispose());
    canvas.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  try {
    textures[1].colorSpace = THREE.SRGBColorSpace;
    textures[2].colorSpace = THREE.SRGBColorSpace;
    const car = carriage(textures[0]);
    scene.add(car);
    const advance = landscape(scene, textures[1], textures[2]);
    let last, anchor = 0, anchorAt = 0, offset = 0, held = 0, lastDraw = 0;
    function draw(now) {
      const {signals, params} = last;
      const t = params.travel ? anchor + offset + (signals.playing && signals.visible ? (now-anchorAt)/1000 : 0) : held;
      advance(t);
      car.material.uniforms.lampX.value = 1.2 - (t % 12) * 2.45;
      car.material.uniforms.intensity.value = params.travel ? params.lamplight * (signals.focused ? .28 : 1) : 0;
      renderer.render(scene, camera);
      lastDraw = now;
    }
    function update(state) {
      if (!state.width || !state.height) return;
      const {signals, params} = state;
      const now = performance.now();
      const old = last?.signals;
      const layout = !last || last.width !== state.width || last.height !== state.height || old.lyricsView !== signals.lyricsView;
      const reset = !old || signals.trackKey !== old.trackKey || signals.seekRevision !== old.seekRevision;
      const transport = !old || signals.playing !== old.playing || signals.visible !== old.visible;
      const moved = signals.position !== old?.position;
      if (reset) offset = trackOffset(signals.trackKey);
      if (reset || moved || transport) {
        anchor = signals.position ?? 0;
        anchorAt = now;
      }
      if (!params.travel && (reset || last?.params.travel)) held = anchor + offset;
      if (layout) {
        const scale = Math.max(state.width/width, state.height/height);
        const w = state.width/scale, h = state.height/scale;
        const crop = state.width <= 760 ? (signals.lyricsView ? .82 : .26) : .5;
        camera.setViewOffset(width, height, (width-w)*crop, (height-h)/2, w, h);
        const density = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(1100000/(state.width*state.height)));
        renderer.setSize(Math.max(1, Math.round(state.width*density)), Math.max(1, Math.round(state.height*density)), false);
      }
      const changed = params.travel !== last?.params.travel || params.lamplight !== last?.params.lamplight || signals.focused !== old?.focused;
      last = state;
      if (layout || reset || changed || transport || (moved && !signals.playing && params.travel)) draw(now);
    }
    update(initial);
    surface.append(canvas);
    return {update, destroy, frame() {
      const now = performance.now();
      if (last?.params.travel && now-lastDraw >= 1000/30-.6) draw(now);
    }};
  } catch (error) {
    destroy();
    throw error;
  }
}
