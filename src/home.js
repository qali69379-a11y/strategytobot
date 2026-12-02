<script>
{
  const svg = document.getElementById('chart');
  const live = document.getElementById('live');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const N = 46, candles = [];
  let p = 4128;
  for (let i = 0; i < N; i++) {
    const drift = i < 18 ? -0.35 : (i < 26 ? 0.2 : 0.9);
    const o = p, c = o + drift + (rnd() - 0.5) * 5;
    const h = Math.max(o, c) + rnd() * 2.6, l = Math.min(o, c) - rnd() * 2.6;
    candles.push({ o, h, l, c });
    p = c;
  }
  const entryI = 30;
  const off = 4150 - candles[entryI].c;
  candles.forEach(k => { k.o += off; k.h += off; k.l += off; k.c += off; });
  const entry = 4150, sl = 4142, tp = 4166;
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    const right = W < 520 ? 58 : 72, top = 18, bot = 18;
    const lo = Math.min(sl, ...candles.map(c => c.l)) - 2, hi = Math.max(tp, ...candles.map(c => c.h)) + 2;
    const y = v => top + (hi - v) / (hi - lo) * (H - top - bot);
    const step = (W - right - 8) / N, bw = Math.max(3, step * 0.62);
    let s = '';
    for (let g = 0; g < 5; g++) { const gy = top + g * (H - top - bot) / 4; s += `<line x1="0" x2="${W - right}" y1="${gy}" y2="${gy}" stroke="rgba(255,255,255,.08)"/>`; }
    const lvl = (v, col, label, dash) => {
      const yy = y(v);
      s += `<line x1="${8 + entryI * step}" x2="${W - right}" y1="${yy}" y2="${yy}" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}"/>`;
      s += `<rect x="${W - right + 4}" y="${yy - 11}" width="${right - 8}" height="22" rx="5" fill="${col}"/>`;
      s += `<text x="${W - right / 2}" y="${yy + 4.5}" text-anchor="middle" fill="#071042">${label}</text>`;
    };
    candles.forEach((k, i) => {
      const x = 8 + i * step + step / 2, up = k.c >= k.o, col = up ? '#5df2b4' : '#ff8a96';
      const y1 = y(Math.max(k.o, k.c)), y2 = y(Math.min(k.o, k.c));
      s += `<line x1="${x}" x2="${x}" y1="${y(k.h)}" y2="${y(k.l)}" stroke="${col}" stroke-width="1.5"/>`;
      s += `<rect x="${x - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(1.5, y2 - y1)}" rx="1.5" fill="${col}"/>`;
    });
    lvl(tp, '#5df2b4', 'TP', '7 5');
    lvl(sl, '#ff8a96', 'SL', '7 5');
    lvl(entry, '#ffffff', 'Buy', '2 4');
    const ex = 8 + entryI * step + step / 2, ey = y(candles[entryI].l) + 16;
    s += `<path d="M${ex} ${ey} l-9 14 h18 z" fill="#fff"/>`;
    svg.innerHTML = s;
  };
  const chartObs = new ResizeObserver(draw);
  chartObs.observe(svg);
  if (!reduce) {
    setInterval(() => {
      const k = candles[N - 1];
      k.c = Math.min(tp - 1, Math.max(entry + 1, k.c + (rnd() - 0.45) * 1.6));
      k.h = Math.max(k.h, k.c); k.l = Math.min(k.l, k.c);
      if (live) live.textContent = k.c.toFixed(2);
      draw();
    }, 900);
  }
}
</script>
