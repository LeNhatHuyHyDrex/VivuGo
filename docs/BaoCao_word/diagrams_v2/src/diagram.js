// Engine vẽ sơ đồ đơn giản: node HTML định vị tuyệt đối + cạnh SVG.
// Mỗi file *.html gọi draw(spec). Đơn vị px; khổ chuẩn 960px để in A4 ~ 16 cm.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const FONT = 'Arial, Helvetica, sans-serif';

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  const STYLES = {
    box: { fill: '#E8F0FE', stroke: '#1F4E79', radius: 8 },
    round: { fill: '#E8F0FE', stroke: '#1F4E79', radius: 26 },
    ellipse: { fill: '#FFFFFF', stroke: '#1F4E79' },
    diamond: { fill: '#FFF8E1', stroke: '#B58900' },
    group: { fill: 'transparent', stroke: '#555555', radius: 10 },
    db: { fill: '#E8F5E9', stroke: '#2E7D32' },
    note: { fill: '#FFFDE7', stroke: '#B59F00', radius: 2 },
    start: { fill: '#222', stroke: '#222' },
    end: { fill: '#222', stroke: '#222' },
  };

  window.draw = function (spec) {
    const W = spec.width || 960, H = spec.height || 600;
    const root = document.getElementById('c');
    root.style.cssText = `position:relative;width:${W}px;height:${H}px;background:#fff;font-family:${FONT};`;
    const svgBack = el('svg', { width: W, height: H, style: 'position:absolute;left:0;top:0' }, root);
    const layer = document.createElement('div');
    layer.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
    root.appendChild(layer);
    const svg = el('svg', { width: W, height: H, style: 'position:absolute;left:0;top:0;overflow:visible' }, root);
    const defs = el('defs', {}, svg);
    const mk = (id, d, fill, w = 14, h = 10) => {
      const m = el('marker', { id, markerWidth: w, markerHeight: h, refX: w - 1, refY: h / 2, orient: 'auto', markerUnits: 'userSpaceOnUse' }, defs);
      el('path', { d, fill, stroke: '#333', 'stroke-width': 1.5 }, m);
    };
    mk('filled', 'M0,0 L14,5 L0,10 z', '#333');
    mk('open', 'M0,0 L14,5 L0,10', 'none');
    mk('hollow', 'M0,0 L14,5 L0,10 z', '#fff');

    const shapes = {};
    for (const n of spec.nodes) {
      const st = Object.assign({}, STYLES[n.shape || 'box'] || STYLES.box, n.style || {});
      const fs = n.fs || spec.fs || 21;
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;left:${n.x}px;top:${n.y}px;width:${n.w}px;` +
        (n.h ? `height:${n.h}px;` : '') + `box-sizing:border-box;font-size:${fs}px;line-height:1.22;color:#111;`;
      const shape = n.shape || 'box';
      if (shape === 'table' || shape === 'class') {
        const head = n.headFill || (shape === 'table' ? '#1F4E79' : '#DCE8F7');
        const headColor = shape === 'table' ? '#fff' : '#0D2A4A';
        d.style.border = `2px solid ${n.stroke || '#1F4E79'}`;
        d.style.background = '#fff';
        d.style.borderRadius = '4px';
        let html = `<div style="background:${head};color:${headColor};font-weight:bold;text-align:center;padding:6px 4px;border-bottom:2px solid ${n.stroke || '#1F4E79'}">${n.text}</div>`;
        const rows = n.rows || [];
        html += '<div style="padding:4px 8px">' + rows.map((r) => {
          if (r === '---') return `<div style="border-top:1.5px solid #1F4E79;margin:4px -8px"></div>`;
          const m = /^(PK FK|PK|FK)\s+(.*)$/.exec(r);
          if (m) {
            const c = m[1] === 'FK' ? '#B23B00' : '#0B5394';
            return `<div style="white-space:nowrap"><b style="color:${c};display:inline-block;min-width:${m[1] === 'PK FK' ? 70 : 34}px">${m[1]}</b> ${m[2]}</div>`;
          }
          return `<div style="white-space:nowrap">${r}</div>`;
        }).join('') + '</div>';
        d.innerHTML = html;
      } else if (shape === 'actor') {
        d.style.textAlign = 'center';
        d.innerHTML = `<svg width="60" height="86" viewBox="0 0 60 86" style="display:block;margin:0 auto">
          <circle cx="30" cy="14" r="12" fill="#fff" stroke="#111" stroke-width="2.5"/>
          <line x1="30" y1="26" x2="30" y2="56" stroke="#111" stroke-width="2.5"/>
          <line x1="6" y1="38" x2="54" y2="38" stroke="#111" stroke-width="2.5"/>
          <line x1="30" y1="56" x2="10" y2="84" stroke="#111" stroke-width="2.5"/>
          <line x1="30" y1="56" x2="50" y2="84" stroke="#111" stroke-width="2.5"/></svg>
          <div style="font-weight:bold;margin-top:4px">${n.text}</div>`;
      } else if (shape === 'start' || shape === 'end') {
        d.style.height = (n.h || 34) + 'px';
        d.innerHTML = '';
        const cx = n.x + n.w / 2, cy = n.y + (n.h || 34) / 2, r = (n.h || 34) / 2;
        if (shape === 'end') el('circle', { cx, cy, r, fill: '#fff', stroke: '#222', 'stroke-width': 2.5 }, svgBack);
        el('circle', { cx, cy, r: shape === 'end' ? r - 6 : r, fill: '#222' }, svgBack);
      } else {
        d.style.display = 'flex';
        d.style.alignItems = n.valign === 'top' ? 'flex-start' : 'center';
        d.style.justifyContent = n.align === 'left' ? 'flex-start' : 'center';
        d.style.textAlign = n.align || 'center';
        d.style.padding = n.pad !== undefined ? n.pad + 'px' : '6px 12px';
        if (n.bold) d.style.fontWeight = 'bold';
        d.innerHTML = `<div>${n.text || ''}</div>`;
        const h = n.h;
        if (shape === 'ellipse') {
          el('ellipse', { cx: n.x + n.w / 2, cy: n.y + h / 2, rx: n.w / 2, ry: h / 2, fill: st.fill, stroke: st.stroke, 'stroke-width': 2.2 }, svgBack);
        } else if (shape === 'diamond') {
          const cx = n.x + n.w / 2, cy = n.y + h / 2;
          el('polygon', { points: `${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + h} ${n.x},${cy}`, fill: st.fill, stroke: st.stroke, 'stroke-width': 2.2 }, svgBack);
        } else if (shape === 'db') {
          const e = 16;
          el('path', { d: `M${n.x},${n.y + e} A${n.w / 2},${e} 0 0 1 ${n.x + n.w},${n.y + e} L${n.x + n.w},${n.y + h - e} A${n.w / 2},${e} 0 0 1 ${n.x},${n.y + h - e} Z`, fill: st.fill, stroke: st.stroke, 'stroke-width': 2.2 }, svgBack);
          el('path', { d: `M${n.x},${n.y + e} A${n.w / 2},${e} 0 0 0 ${n.x + n.w},${n.y + e}`, fill: 'none', stroke: st.stroke, 'stroke-width': 2.2 }, svgBack);
        } else if (shape === 'group') {
          el('rect', { x: n.x, y: n.y, width: n.w, height: h, rx: st.radius, fill: st.fill, stroke: st.stroke, 'stroke-width': 2, 'stroke-dasharray': n.dash ? '8 6' : '' }, svgBack);
          d.style.alignItems = 'flex-start';
          d.style.justifyContent = n.align === 'center' ? 'center' : 'flex-start';
          d.style.padding = '8px 14px';
          d.style.fontWeight = 'bold';
        } else {
          el('rect', { x: n.x, y: n.y, width: n.w, height: h, rx: st.radius, fill: st.fill, stroke: st.stroke, 'stroke-width': 2.2, 'stroke-dasharray': n.dash ? '8 6' : '' }, svgBack);
        }
      }
      layer.appendChild(d);
      shapes[n.id] = { n, d, shape };
    }

    // Đo kích thước thật (bảng/lớp có chiều cao tự động).
    const rect = (id) => {
      const s = shapes[id];
      if (!s) throw new Error('Không có node ' + id);
      const n = s.n;
      let h = n.h;
      if (!h || s.shape === 'table' || s.shape === 'class' || s.shape === 'actor') h = s.d.offsetHeight;
      if (s.shape === 'actor') return { x: n.x + n.w / 2 - 34, y: n.y, w: 68, h: 90, shape: 'actor' };
      return { x: n.x, y: n.y, w: n.w, h, shape: s.shape };
    };
    const center = (r) => [r.x + r.w / 2, r.y + r.h / 2];
    const clip = (r, tx, ty) => { // giao điểm tia từ tâm tới (tx,ty) với biên
      const [cx, cy] = center(r);
      const dx = tx - cx, dy = ty - cy;
      if (dx === 0 && dy === 0) return [cx, cy];
      if (r.shape === 'actor') return [cx + Math.sign(dx || 1) * 30, r.y + 40];
      let t;
      if (r.shape === 'ellipse') t = 1 / Math.sqrt((dx * dx) / ((r.w / 2) ** 2) + (dy * dy) / ((r.h / 2) ** 2));
      else if (r.shape === 'diamond') t = 1 / (Math.abs(dx) / (r.w / 2) + Math.abs(dy) / (r.h / 2));
      else t = Math.min(dx !== 0 ? (r.w / 2) / Math.abs(dx) : Infinity, dy !== 0 ? (r.h / 2) / Math.abs(dy) : Infinity);
      return [cx + dx * t, cy + dy * t];
    };
    const side = (r, s, off = 0) => {
      const [cx, cy] = center(r);
      if (s === 'top') return [cx + off, r.y];
      if (s === 'bottom') return [cx + off, r.y + r.h];
      if (s === 'left') return [r.x, cy + off];
      return [r.x + r.w, cy + off];
    };

    for (const e of spec.edges || []) {
      const a = rect(e.from), b = rect(e.to);
      let pts;
      if (e.points) {
        const first = e.points[0], last = e.points[e.points.length - 1];
        const p0 = e.fromSide ? side(a, e.fromSide, e.fromOff || 0) : clip(a, first[0], first[1]);
        const p1 = e.toSide ? side(b, e.toSide, e.toOff || 0) : clip(b, last[0], last[1]);
        pts = [p0, ...e.points, p1];
      } else if (e.fromSide && e.toSide) {
        const p0 = side(a, e.fromSide, e.fromOff || 0), p1 = side(b, e.toSide, e.toOff || 0);
        const vert0 = e.fromSide === 'top' || e.fromSide === 'bottom';
        const vert1 = e.toSide === 'top' || e.toSide === 'bottom';
        if (vert0 && vert1) {
          if (Math.abs(p0[0] - p1[0]) < 1) pts = [p0, p1];
          else { const my = e.midY !== undefined ? e.midY : (p0[1] + p1[1]) / 2; pts = [p0, [p0[0], my], [p1[0], my], p1]; }
        } else if (!vert0 && !vert1) {
          if (Math.abs(p0[1] - p1[1]) < 1) pts = [p0, p1];
          else { const mx = e.midX !== undefined ? e.midX : (p0[0] + p1[0]) / 2; pts = [p0, [mx, p0[1]], [mx, p1[1]], p1]; }
        } else if (vert0) pts = [p0, [p0[0], p1[1]], p1];
        else pts = [p0, [p1[0], p0[1]], p1];
      } else if (e.toSide && !e.fromSide) {
        const p1 = side(b, e.toSide, e.toOff || 0);
        pts = [clip(a, p1[0], p1[1]), p1];
      } else if (e.fromSide && !e.toSide) {
        const p0 = side(a, e.fromSide, e.fromOff || 0);
        pts = [p0, clip(b, p0[0], p0[1])];
      } else {
        const [ax, ay] = center(a), [bx, by] = center(b);
        pts = [clip(a, bx, by), clip(b, ax, ay)];
      }
      if (e.start) pts[0] = e.start;
      if (e.end) pts[pts.length - 1] = e.end;
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      const arrow = e.arrow === undefined ? 'filled' : e.arrow;
      el('path', {
        d, fill: 'none', stroke: e.color || '#333', 'stroke-width': e.width || 2,
        'stroke-dasharray': e.dash ? '9 6' : '',
        'marker-end': arrow === 'none' ? '' : `url(#${arrow})`,
        'marker-start': e.both ? 'url(#filledStart)' : '',
      }, svg);
      const fs = e.fs || spec.efs || 19;
      const label = (text, x, y, opts = {}) => {
        const g = el('g', {}, svg);
        const lines = String(text).split('\n');
        const t = el('text', { x, y, 'font-size': fs, 'font-family': FONT, 'text-anchor': 'middle', fill: '#111', 'font-style': opts.italic ? 'italic' : 'normal' }, g);
        lines.forEach((ln, i) => {
          const ts = el('tspan', { x, dy: i === 0 ? (-(lines.length - 1) * fs * 0.6 + fs * 0.35) : fs * 1.2 }, t);
          ts.textContent = ln;
        });
        const bb = t.getBBox();
        const bg = el('rect', { x: bb.x - 4, y: bb.y - 2, width: bb.width + 8, height: bb.height + 4, fill: '#fff', opacity: opts.bg === false ? 0 : 0.95 }, g);
        g.insertBefore(bg, t);
      };
      if (e.label) {
        // nhãn tại trung điểm theo chiều dài đường
        let total = 0; const seg = [];
        for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(L); total += L; }
        let target = total * (e.labelPos !== undefined ? e.labelPos : 0.5), x = pts[0][0], y = pts[0][1];
        for (let i = 0; i < seg.length; i++) {
          if (target <= seg[i]) { const f = target / seg[i]; x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f; y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f; break; }
          target -= seg[i];
        }
        label(e.label, x + (e.lx || 0), y + (e.ly || 0), { italic: e.italic });
      }
      const endLabel = (txt, p, q, dx, dy) => { if (!txt) return; const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; label(txt, p[0] + (q[0] - p[0]) / L * 18 + dx, p[1] + (q[1] - p[1]) / L * 18 + dy, { bg: true }); };
      endLabel(e.m1, pts[0], pts[1], e.m1x || 12, e.m1y || 0);
      endLabel(e.m2, pts[pts.length - 1], pts[pts.length - 2], e.m2x || 12, e.m2y || 0);
    }
    if (spec.legend) {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;left:${spec.legend.x}px;top:${spec.legend.y}px;width:${spec.legend.w}px;font-size:${spec.legend.fs || 18}px;color:#333;line-height:1.3`;
      d.innerHTML = spec.legend.html;
      layer.appendChild(d);
    }
  };
})();
