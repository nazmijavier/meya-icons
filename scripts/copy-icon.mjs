// Outlined contours keep the same 1.5 px weight in CSS, SVG exports and React.
export function copyArtwork(radius, duotone) {
  const half = 0.75;
  const outer = radius ? radius + half : 0;
  const inner = Math.max(0, radius - half);
  function sheet(lo, hi, r) {
    return `M${lo+r} ${lo}H${hi-r}A${r} ${r} 0 0 1 ${hi} ${lo+r}V${hi-r}A${r} ${r} 0 0 1 ${hi-r} ${hi}H${lo+r}A${r} ${r} 0 0 1 ${lo} ${hi-r}V${lo+r}A${r} ${r} 0 0 1 ${lo+r} ${lo}Z`;
  }
  const back = `M15.5 2.5a.75.75 0 0 1 0 1.5H${4+inner}A${inner} ${inner} 0 0 0 4 ${4+inner}V15.5a.75.75 0 0 1-1.5 0V${2.5+outer}A${outer} ${outer} 0 0 1 ${2.5+outer} 2.5Z`;
  const rim = sheet(7.5, 21.5, outer) + sheet(9, 20, inner);
  const tint = duotone ? `<path d="${sheet(8.25,20.75,radius)}" fill="currentColor" fill-opacity="0.3"/>` : "";
  return tint + `<path d="${back}${rim}" fill="currentColor" fill-rule="evenodd"/>`;
}
