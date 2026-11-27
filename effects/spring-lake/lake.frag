#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D shore;
uniform vec4 crop; // origin and visible extent in source-image UVs
uniform float time;
uniform float motion;

void main() {
  vec2 p = crop.xy + uv * crop.zw;
  // Water starts below the roots at the left, and just below the mountains elsewhere.
  float bank = mix(.660, .552, smoothstep(.107, .151, p.x));
  float water = smoothstep(bank, bank + .008, p.y);
  float depth = clamp((p.y - .55) / .45, 0., 1.);
  // The fine tips catch a travelling breeze before the heavier branch follows.
  float wind = sin(time * .73 - 2.1 * p.x) + .32 * sin(time * 1.69 - .8 - 3.6 * p.x);
  float crown = (1. - smoothstep(.29, .42, p.y)) * (1. - smoothstep(.43, .54, p.x));
  vec2 sampleAt = p;
  sampleAt.y += motion * crown * smoothstep(0., .42, p.x) * .005 * wind;
  vec3 rgb = texture(shore, sampleAt).rgb;
  float blossom = smoothstep(.055, .19, rgb.r - rgb.g) * smoothstep(.48, .82, rgb.r);
  rgb += motion * crown * blossom * (.025 + .021 * wind) * vec3(1., .64, .40);
  if (water > .0 && motion > .0) {
    // Project the wave field onto the lake plane: crests bunch up towards the far bank.
    float perspective = 1. / (.29 + depth);
    vec2 plane = vec2((p.x - .52) * perspective, perspective);
    float swell = dot(plane, vec2(4.3, 20.)) + 1.64 * time;
    float gust = .5 + .5 * sin(dot(plane, vec2(5.6, 2.8)) - .68 * time + .46 * sin(.31 * time));
    float crossWave = dot(plane, vec2(-11., 32.)) + 2.12 * time + (.55 + .45 * gust) * sin(swell);
    float capillary = dot(plane, vec2(31., 77.)) - 2.86 * time + 1.25 * sin(crossWave);
    float fine = dot(plane, vec2(-53., 118.)) + time * 3.2;
    float roll = sin(swell) + .42 * sin(crossWave);
    vec2 slope = vec2(.40 * cos(swell) - .53 * cos(crossWave) + .24 * cos(capillary),
                       .75 * cos(swell) + .46 * cos(crossWave) + .24 * cos(capillary) + .12 * cos(fine));
    float amplitude = mix(.12, 1., depth) * water;
    vec2 bend = vec2(.014 * slope.x, .010 * roll + .005 * slope.y) * amplitude;
    vec3 refracted = texture(shore, p + bend).rgb;
    // The reflected sky breaks into moving facets. Only sloping water facing the sunset glints gold.
    vec2 mirror = vec2(p.x, max(.03, 1.10 - p.y)) + .035 * slope * amplitude;
    vec3 sky = texture(shore, mirror).rgb;
    float facing = smoothstep(-.95, .85, slope.y);
    vec3 surface = mix(refracted, sky, .035 + .17 * facing);
    surface *= .89 + .18 * facing;
    float sunDistance = (p.x - .834 - bend.x) / (.035 + .16 * depth);
    float sunPath = exp(-sunDistance * sunDistance);
    // A narrow gold core on a lit facet fades into peach, then cool reflected sky.
    // Fade subpixel detail at the far bank to avoid sparkling noise on small screens.
    float detail = 1. - smoothstep(.45, 2.4, fwidth(fine));
    float facet = cos(capillary) * .65 + cos(fine) * .35;
    float crest = smoothstep(.56, 1.28, slope.y);
    float gleam = crest * smoothstep(.13, .85, facet) * detail * (.50 + .50 * gust);
    vec3 light = .065 * crest * vec3(.64, .94, 1.);
    light += sunPath * (.26 * crest * vec3(1., .65, .43) + .85 * gleam * vec3(1., .91, .73));
    surface += light * (1. - .70 * surface);

    // Soft moving caustics remain in the shallow turquoise foreground.
    float shallows = smoothstep(.44, .96, depth) * (1. - sunPath)
      * smoothstep(.03, .30, refracted.g - refracted.r);
    float filaments = abs(sin(crossWave * .67 + .93 * sin(swell)) + .45 * sin(capillary * .45));
    float caustic = 1. - smoothstep(.035, .19, filaments);
    surface += vec3(.065, .11, .09) * caustic * shallows * (.38 + .62 * gust);
    rgb = mix(rgb, surface, water * motion);
  }
  float edge = mix(.34, 1., smoothstep(0., .11, uv.y)) * mix(1., .54, smoothstep(.84, 1., uv.y));
  float caption = mix(.30, 1., smoothstep(0., 1., length((uv - vec2(.30,.69)) / vec2(.17,.10))));
  color = vec4(rgb, min(edge, caption));
}
