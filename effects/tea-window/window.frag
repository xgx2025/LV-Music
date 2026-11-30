#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec4 crop;
uniform float seconds;
uniform vec2 layers;
in vec2 uv;
out vec4 color;
const vec2 imageSize = vec2(1672., 941.);

// All coordinates are in the photograph, including the path of the runnel.
float pathX(float y, float seed) {
  return 2.5 * sin(y * .035 + seed) + 1.3 * sin(y * .083 + seed * 2.);
}
vec3 bead(vec3 base, vec2 point, vec2 center, vec2 radius, float opacity) {
  vec2 normal = (point - center) / radius;
  float depth = dot(normal, normal);
  if (depth >= 1. || opacity <= 0.) return base;
  vec2 refracted = center - normal * vec2(21., 46.);
  vec3 glass = texture(photo, refracted / imageSize).rgb;
  glass *= .83 + .16 * normal.y;
  glass += .46 * exp(-12. * dot(normal - vec2(-.30, .48), normal - vec2(-.30, .48)));
  return mix(base, glass, opacity * (1. - smoothstep(.64, 1., depth)));
}
vec3 runnel(vec3 base, vec2 p, vec2 start, float distanceY, float period, float offset) {
  if (abs(p.x - start.x) > 13. || p.y < start.y - 10. || p.y > start.y + distanceY + 12.) return base;
  float phase = fract(seconds / period + offset);
  float travel = .35 * smoothstep(.18,.47,phase) + .65 * smoothstep(.47,.67,phase);
  float head = start.y + distanceY * travel;
  float dx = p.x - start.x - pathX(p.y, offset);
  float fade = smoothstep(0.,.08,phase) * (1. - smoothstep(.80,1.,phase));
  float tail = smoothstep(0.,5.,head-p.y) * (1. - smoothstep(8.,90.,head-p.y)) * smoothstep(start.y-1.,start.y+3.,p.y);
  base += vec3(.13,.15,.15) * exp(-dx*dx*.68) * tail * fade;
  float contact = start.y + .35 * distanceY;
  base = bead(base, p, vec2(start.x + pathX(contact,offset),contact), vec2(3.7,4.8),
              fade * (1. - smoothstep(.42,.49,phase)));
  float radius = 4.1 + 1.6 * smoothstep(.41,.52,phase);
  vec2 center = vec2(start.x + pathX(head,offset),head);
  return bead(base, p, center, vec2(radius, radius * (1.3 + .35*sin(phase*3.14))), fade);
}
float vapor(vec2 p, float t, float phase) {
  float h = (745. - p.y) / 138.;
  if (h <= 0. || h >= 1.) return 0.;
  float flow = 9. * h - t * .93 + phase;
  float x = 345. + sin(phase)*6. - 14.*h + (2. + 15.*h)*sin(flow) + 4.*h*sin(2.3*flow);
  float width = 1.8 + 6.*h;
  float d = (p.x-x) / width;
  return exp(-d*d) * smoothstep(0.,.07,h) * (1. - smoothstep(.43,1.,h))
         * (.55 + .45*sin(flow*.83)) * .31;
}
void main() {
  vec2 p = crop.xy + uv * crop.zw;
  vec3 base = texture(photo, p / imageSize).rgb;
  if (layers.x > 0.) {
    // The three staggered tracks stay entirely on exposed glass.
    base = runnel(base,p,vec2(169.,172.),174.,18.7,.18);
    base = runnel(base,p,vec2(382.,332.),186.,23.1,.59);
    base = runnel(base,p,vec2(617.,172.),231.,21.3,.84);
  }
  if (layers.y > 0. && p.x > 290. && p.x < 390.) {
    float mist = vapor(p,seconds,.4) + vapor(p,seconds*.86,2.9);
    base = mix(base,vec3(.96,.95,.88),mist);
  }
  float top = mix(.16, 1., smoothstep(.03,.20,uv.y));
  float sill = 1. - smoothstep(883.,940.,p.y);
  color = vec4(base,top*sill);
}
