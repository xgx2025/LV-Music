// Each view has its own framing, while the shore and the waterline share the same height.
export function lakeView({ name, width, branchX, scale, landscapeX }) {
  const scene = name + '-shore';
  const branch = name + '-branch';
  const source = name + '-water';
  const painting = '<use xlink:href="#landscape" transform="translate(' + landscapeX + ' 0) scale(.85)"/>';
  // The reflected near branch is vertically compressed and partly dissolved by small waves.
  // Refract the actual painted pixels in narrow horizontal strips. The shoreline stays fixed.
  const strips = [];
  for (let y = 320; y < 800;) {
    const depth = (y - 320) / 480;
    const height = Math.min(800 - y, Math.round(5 + depth * 14));
    const amplitude = (.4 + 3.8 * depth).toFixed(2);
    const delay = (y * .034 + Math.sin(y * .053) * .42).toFixed(2);
    strips.push(`<svg y="${y}" width="${width}" height="${height}" viewBox="0 ${y} ${width} ${height}" overflow="hidden">
      <g><animateTransform attributeName="transform" type="translate" values="-${amplitude} 0;${amplitude} 0;-${amplitude} 0" calcMode="spline" keySplines=".42 0 .58 1;.42 0 .58 1" dur="5.8s" begin="-${delay}s" repeatCount="indefinite"/>
        <use xlink:href="#${source}"/>
      </g></svg>`);
    y += height;
  }
  return `<svg class="${name}" width="100%" height="100%" viewBox="0 0 ${width} 800" preserveAspectRatio="none">
    <defs>
      <g id="${scene}">${painting}</g>
      <g id="${branch}" transform="translate(${branchX} -26) scale(${scale})"><use xlink:href="#sway"/></g>
      <g id="${source}"><use xlink:href="#${scene}"/>
        <use opacity=".40" transform="translate(0 743) scale(1 -.53)" xlink:href="#${branch}"/>
      </g>
    </defs>
    <use xlink:href="#${scene}"/>
    ${strips.join('\n')}
    <use xlink:href="#${branch}"/>
  </svg>`;
}
