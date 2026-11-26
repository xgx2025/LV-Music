#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;
uniform vec4 view; // aspect ratio, small screen, protected lyrics, light theme
uniform vec2 lens; // refraction strength, source image aspect ratio
uniform float time;
uniform sampler2D street;

float hash(vec2 point) {
  vec3 p = fract(point.xyx * vec3(0.1031, 0.11369, 0.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float noise(vec2 point) {
  vec2 cell = floor(point);
  vec2 f = fract(point);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
             mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
}

// Gravity moves beads at different speeds. A narrowing tail records the path on the glass.
// xy is the optical displacement, z is the wet edge that catches the lamp.
vec3 rivulets(vec2 point, vec2 grid, float speed, float salt) {
  vec2 p = point * grid;
  float column = floor(p.x);
  float seed = hash(vec2(column, salt));
  p.y -= time * speed * mix(0.62, 1.50, seed) + seed * 7.0;
  float row = floor(p.y);
  float identity = hash(vec2(column + salt, row));
  vec2 cell = fract(p);
  float head = cell.y - mix(0.48, 0.74, identity);
  float center = cell.x - mix(0.26, 0.74, seed) + sin(cell.y * 8.0 + seed * 6.28) * 0.054;
  float size = mix(0.70, 1.21, identity);
  vec2 drop = vec2(center * 10.0, head * 10.0) / size;
  float radius = length(drop);
  float bead = 1.0 - smoothstep(0.15, 1.0, radius);
  float tailWidth = mix(0.010, 0.053, smoothstep(-0.46, -0.02, head)) * size;
  float tail = (1.0 - smoothstep(tailWidth * 0.25, tailWidth, abs(center)))
    * smoothstep(-0.47, -0.15, head) * (1.0 - smoothstep(-0.011, 0.063, head));
  float rim = smoothstep(0.51, 0.74, radius) * (1.0 - smoothstep(0.79, 1.04, radius));
  float litEdge = rim * smoothstep(-0.3, 0.64, -drop.x - drop.y * 0.52);
  float wet = smoothstep(0.11, 0.28, identity);
  return vec3(drop * bead + vec2(center * 5.2, 0.009) * tail, litEdge * 0.78 + tail * 0.18) * wet;
}

void main() {
  vec2 fit = min(vec2(view.x / lens.y, lens.y / view.x), 1.0);
  // Keep the shop in a portrait crop, with less of the lamp directly behind the lyrics.
  vec2 anchor = vec2(mix(0.02, mix(0.10, 0.16, view.z), view.y), 0.42);
  vec2 photoUV = uv * fit + (1.0 - fit) * anchor;
  vec2 glassUV = vec2(uv.x * view.x, uv.y);

  float protectedSide = smoothstep(0.40, 0.92, uv.x);
  float portraitCenter = 1.0 - smoothstep(0.36, 0.75, length((uv - vec2(0.43, 0.51)) * vec2(1.32, 1.0)));
  float protectedArea = mix(protectedSide, portraitCenter * mix(0.20, 1.0, view.z), view.y);
  float foreground = (1.0 - protectedArea * mix(0.80, 0.99, view.z)) * (1.0 - view.z * 0.32);

  vec3 water = rivulets(glassUV, vec2(10.0, 3.1), 0.22, 4.0);
  vec3 fine = rivulets(glassUV + vec2(0.031, 0.16), vec2(23.0, 5.6), 0.14, 16.0);
  vec2 bend = (water.xy + fine.xy * 0.52) * vec2(0.042, 0.029) * lens.x * foreground;
  vec3 scene = texture(street, photoUV + bend).rgb;

  vec2 lampDistance = (photoUV - vec2(0.160, 0.472)) * vec2(1.85, 1.0);
  float nearLamp = exp(-7.0 * length(lampDistance));
  float lightDrift = 0.92 + 0.08 * sin(time * 0.56);
  float mist = noise(photoUV * vec2(4.5, 7.2) + vec2(-time * 0.042, time * 0.022));
  mist *= 0.62 + 0.38 * noise(photoUV * vec2(10.0, 18.0) + vec2(-time * 0.057, 0.0));
  float distanceFog = smoothstep(0.21, 0.56, photoUV.x) * (1.0 - smoothstep(0.62, 0.94, photoUV.y));
  scene = scene * vec3(0.88, 0.97, 1.12) + distanceFog * mist * vec3(0.045, 0.094, 0.112);
  scene += vec3(0.41, 0.169, 0.048) * nearLamp * lightDrift * (0.49 + mist * 0.57);

  // Broken ribbons on the wet street reflect the window and the cool light farther down the road.
  float streetMask = smoothstep(0.66, 0.91, photoUV.y) * smoothstep(0.09, 0.23, photoUV.x);
  float bands = noise(vec2(photoUV.x * 25.0, photoUV.y * 113.0 - time * 0.30));
  float wavering = photoUV.x + sin(photoUV.y * 94.0 - time * 1.1) * 0.008 + (bands - 0.5) * 0.055;
  float amber = exp(-abs(wavering - 0.239) * 16.5);
  float teal = exp(-abs(wavering - 0.436) * 25.0);
  vec3 reflected = vec3(0.213, 0.084, 0.020) * amber * lightDrift + vec3(0.020, 0.084, 0.085) * teal;
  scene += reflected * streetMask * pow(bands, 2.1) * 1.5;

  float glassLight = (water.z + fine.z * 0.54) * foreground * lens.x;
  scene += mix(vec3(0.22, 0.40, 0.46), vec3(0.90, 0.52, 0.21), min(1.0, nearLamp * 2.1))
    * glassLight * (0.32 + nearLamp * 0.65);
  float vignette = 1.0 - 0.28 * smoothstep(0.26, 0.74, length(uv - vec2(0.40, 0.46)));
  scene = clamp(scene * vignette + (hash(gl_FragCoord.xy) - 0.5) * 0.018, 0.0, 1.0);

  float opacity = mix(0.97, 0.22, protectedArea);
  opacity *= 1.0 - smoothstep(0.77, 1.03, uv.y) * 0.28;
  // Room theme shows through the picture near text, especially in the light theme.
  float lightOpacity = mix(0.79, 0.015, smoothstep(0.04, 0.97, protectedArea));
  if (view.y > 0.5) {
    float sleeveCaption = 1.0 - smoothstep(0.11, 0.42, length((uv - vec2(0.48, 0.65)) * vec2(1.0, 3.2)));
    opacity *= 1.0 - (1.0 - view.z) * sleeveCaption * 0.57;
    lightOpacity *= 1.0 - smoothstep(0.47, 0.89, uv.y) * 0.61;
    lightOpacity *= mix(0.40, 1.0, smoothstep(0.03, 0.19, uv.y));
    // A wider veil reaches the left-aligned lyric column while leaving the top of the window visible.
    lightOpacity *= 1.0 - view.z * 0.68 * smoothstep(0.09, 0.22, uv.y);
  }
  scene = mix(scene, mix(scene, vec3(0.78, 0.70, 0.56), 0.16), view.w);
  color = vec4(scene, mix(opacity * (1.0 - view.z * protectedArea * 0.47), lightOpacity, view.w));
}
