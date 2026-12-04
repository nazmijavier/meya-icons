// Fillet straight-sided corners with tangent circular arcs in the icon's viewBox.
// Curves, including circular features, stay as authored. Short edges cap both
// adjacent tangents at half their length so tiny details never fold over.
export function roundArtwork(svg, radius) {
  if (!svg) return svg;
  const arity = { M:2, L:2, H:1, V:1, C:6, S:4, Q:4, T:2, A:7 };
  const fmt = n => +n.toFixed(4);
  const point = p => p.map(fmt).join(' ');
  // Recover the intersection of two straight sides joined by an authored
  // tangent fillet. Closed contours may start halfway through the fillet.
  function recoverCorners(start, edges, closed) {
    const removed = new Set(), replacements = new Map();
    const size = edges.length;
    const at = i => closed ? edges[(i+size)%size] : edges[i];
    const cross = (x,y,u,v) => x*v-y*u;
    for (let i=0; i<size; i++) {
      const line = edges[i];
      if (line.k !== 'L') continue;
      const run = [];
      let j=i+1, next=at(j);
      while (j<i+size && next && (next.k==='C' || next.k==='Q')) {
        run.push(next);
        next=at(++j);
      }
      if (!run.length || !next || next.k!=='L' || next===line) continue;
      const p=line.end, q=run.at(-1).end, prev=at(i-1)?.end || start;
      const ux=p[0]-prev[0], uy=p[1]-prev[1], vx=next.end[0]-q[0], vy=next.end[1]-q[1];
      const den=cross(ux,uy,vx,vy);
      if (Math.abs(den)<1e-6*Math.hypot(ux,uy)*Math.hypot(vx,vy) || !den) continue;
      const dx=q[0]-p[0], dy=q[1]-p[1];
      const t=cross(dx,dy,vx,vy)/den, u=cross(ux,uy,dx,dy)/den;
      if (t<=0 || u<=0) continue;
      const a=t*Math.hypot(ux,uy), b=u*Math.hypot(vx,vy);
      // Near-parallel tangents on a semicircle intersect far outside the
      // artwork. Keep those caps and large sweeping curves intact.
      if (Math.max(a,b)>6 || ux*vx+uy*vy < -0.75*Math.hypot(ux,uy)*Math.hypot(vx,vy)) continue;
      if (Math.abs(a-b)>0.06*Math.max(a,b)+0.015) continue;
      // Tangents must point along both sides. This excludes waves, caps,
      // decorative notches and most organic outlines.
      const aligns=(x,y,v,w) => x*v+y*w>0 && Math.abs(cross(x,y,v,w))<=0.035*Math.hypot(x,y)*Math.hypot(v,w);
      const first=run[0].a, last=run.at(-1).a, k=last.length-4;
      if (!aligns(first[0]-p[0],first[1]-p[1],ux,uy) ||
          !aligns(q[0]-last[k],q[1]-last[k+1],vx,vy)) continue;
      // Require a monotone turn throughout the curve, including intermediate
      // control points, so an S-shaped curve cannot become a corner.
      let px=p[0], py=p[1], tx=ux, ty=uy, monotone=true;
      for (const segment of run) for (let n=0; n<segment.a.length; n+=2) {
        const x=segment.a[n], y=segment.a[n+1], ex=x-px, ey=y-py;
        if (ex || ey) {
          if (cross(tx,ty,ex,ey)*Math.sign(den)<-0.002*Math.hypot(tx,ty)*Math.hypot(ex,ey)) monotone=false;
          tx=ex; ty=ey;
        }
        px=x; py=y;
      }
      if (!monotone) continue;
      replacements.set(line,[p[0]+t*ux,p[1]+t*uy]);
      for (const curve of run) removed.add(curve);
    }
    for (const [line,corner] of replacements) line.end=line.a=corner;
    return removed.size ? edges.filter(edge=>!removed.has(edge)) : edges;
  }
  function pathData(d) {
    const tokens = d.match(/[a-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi) || [];
    const parts = [];
    let pos = [0,0], cmd, contour, changed = false;
    for (let i = 0; i < tokens.length;) {
      if (/^[a-z]$/i.test(tokens[i])) cmd = tokens[i++];
      if (!cmd) return d;
      let k = cmd.toUpperCase();
      if (k === 'Z') {
        if (!contour) return d;
        contour.closed = true;
        pos = contour.start;
        cmd = null;
        continue;
      }
      const n = arity[k];
      if (!n || i+n > tokens.length) return d;
      const a = tokens.slice(i,i+n).map(Number);
      if (!a.every(Number.isFinite)) return d;
      i += n;
      const relative = cmd !== k;
      if (relative) {
        if (k === 'V') a[0] += pos[1];
        else {
          const first = k === 'A' ? 5 : 0;
          for (let j = first; j < n; j++) a[j] += pos[(j-first) % 2];
        }
      }
      if (k === 'H') { a.push(pos[1]); k = 'L'; }
      if (k === 'V') { a.unshift(pos[0]); k = 'L'; }
      const end = a.slice(-2);
      if (k === 'M') {
        contour = { start:end, edges:[], closed:false };
        parts.push(contour);
        cmd = relative ? 'l' : 'L';
      } else {
        if (!contour || contour.closed) return d;
        if (k !== 'L' || end[0] !== pos[0] || end[1] !== pos[1]) contour.edges.push({k,a,end});
      }
      pos = end;
    }
    const result = parts.map(({start, edges, closed}) => {
      if (!edges.length) return 'M'+point(start)+(closed?'Z':'');
      const last = edges.at(-1).end;
      if (closed && Math.hypot(last[0]-start[0],last[1]-start[1]) > 1e-5) edges.push({k:'L',a:start,end:start});
      const recovered = recoverCorners(start,edges,closed);
      if (recovered !== edges) {
        changed = true;
        edges = recovered;
        if (closed) start = edges.at(-1).end;
      }
      const corners = edges.map((edge,i) => {
        const next = edges[i+1] || (closed && edges[0]);
        if (!radius || edge.k !== 'L' || next?.k !== 'L') return null;
        const prev = i ? edges[i-1].end : start, p = edge.end, q = next.end;
        const dx=p[0]-prev[0], dy=p[1]-prev[1], ex=q[0]-p[0], ey=q[1]-p[1];
        const l=Math.hypot(dx,dy), m=Math.hypot(ex,ey), cross=dx*ey-dy*ex;
        if (Math.abs(cross) < 1e-6*l*m) return null;
        const tan=Math.tan(Math.atan2(Math.abs(cross),dx*ex+dy*ey)/2);
        const t=Math.min(radius*tan,l/2,m/2), r=fmt(t/tan);
        if (!r) return null;
        changed = true;
        return {before:[p[0]-t*dx/l,p[1]-t*dy/l],after:[p[0]+t*ex/m,p[1]+t*ey/m],r,sweep:+(cross>0)};
      });
      let out='M'+point((closed && corners.at(-1)?.after) || start);
      edges.forEach(({k,a},i) => {
        const c=corners[i];
        out += c ? 'L'+point(c.before)+'A'+c.r+' '+c.r+' 0 0 '+c.sweep+' '+point(c.after) : k+a.map(fmt).join(' ');
      });
      return out+(closed?'Z':'');
    }).join('');
    return changed ? result : d;
  }
  return svg.replace(/<path\b[^>]*>|<rect\b[^>]*>|<poly(?:gon|line)\b[^>]*>/g, tag => {
    if (tag.startsWith('<path')) return tag.replace(/ d="([^"]+)"/, (_,d) => ' d="'+pathData(d)+'"');
    if (tag.startsWith('<rect')) {
      if (!/ width="[\d.]+"/.test(tag) || !/ height="[\d.]+"/.test(tag)) return tag;
      return tag.replace(/ r[xy]="[^"]*"/g,'').replace('<rect','<rect rx="'+radius+'" ry="'+radius+'"');
    }
    const points = tag.match(/ points="([^"]+)"/)?.[1];
    if (!points) return tag;
    return tag.replace(/^<poly(?:gon|line)/,'<path').replace(/ points="[^"]+"/,' d="'+pathData('M'+points+(tag.startsWith('<polygon')?'Z':''))+'"');
  });
}
