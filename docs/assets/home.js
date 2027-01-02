/* Home page: the night that passes as you scroll, the two-stops trade, and the small gold calculator. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };

  /* ---- the night ---- */
  const sky = $('top');
  if (sky) {
    const stage = sky.querySelector('.stage'), open = $('open'), night = $('night'), clock = $('clock'), steps = night ? [...night.children] : [];
    const mins = t => { const m = /(\d+):(\d+) (AM|PM)/.exec(t); return ((+m[1] % 12) + (m[3] === 'PM' ? 12 : 24)) * 60 + +m[2]; };
    const times = steps.map(s => mins(s.dataset.t));
    const show = m => { m = Math.round(m) % 1440; const h = Math.floor(m / 60); return ((h + 11) % 12 + 1) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
    let last = -1;
    const paint = () => {
      const r = sky.getBoundingClientRect(), run = r.height - innerHeight, p = run > 40 ? clamp(-r.top / run) : 0;
      if (Math.abs(p - last) < .0005) return; last = p;
      const k = clamp((p - .09) / .91), n = steps.length, at = k * n;              // at: 0..n through the steps
      stage.style.setProperty('--p', p.toFixed(4));
      stage.style.setProperty('--dawn', ease((k - .70) / .15).toFixed(3));
      open.style.opacity = 1 - ease(p / .07); open.style.visibility = p > .075 ? 'hidden' : '';
      $('nudge').style.opacity = 1 - ease(p / .04);
      if (n && p > .05) {
        const i = Math.min(n - 1, Math.floor(at)), f = at - i;
        steps.forEach((s, j) => { const on = j === i; const v = on ? (ease(f / .16) * (i === n - 1 ? 1 : 1 - ease((f - .84) / .16))) : 0; s.style.opacity = v; s.style.visibility = v > .01 ? '' : 'hidden'; s.style.transform = 'translateY(' + ((1 - v) * (f < .5 ? 18 : -18)).toFixed(1) + 'px)'; });
        const a = times[Math.max(0, i - 1)] - (i ? 0 : 50), b = times[i];
        clock.textContent = show(a + (b - a) * ease(f / .34)); clock.style.opacity = ease((p - .06) / .05);
      } else { steps.forEach(s => { s.style.opacity = 0; s.style.visibility = 'hidden'; }); clock.style.opacity = 0; }
    };
    if (!still && steps.length && sky.classList.contains('sky')) {
      root.classList.add('story');
      let q = 0; const ask = () => { if (!q) q = requestAnimationFrame(() => { q = 0; paint(); }); };
      addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); paint();
    }
    /* the eyes: blink now and then, and look at the pointer */
    const looks = ['d', 'm'].map(k => $('look-' + k)).filter(Boolean);
    const face = v => looks.forEach(l => { l.dataset.v = v; });
    if (!still && looks.length) {
      let rest = '', seen = true;
      new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(sky);
      const blink = () => { if (seen && !document.hidden) { face('blink'); setTimeout(() => face(rest), 130); } setTimeout(blink, 2600 + Math.random() * 3600); };
      setTimeout(blink, 1800);
      addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const v = e.clientX < innerWidth * .5 ? 'left' : ''; if (v !== rest) { rest = v; face(v); } }, { passive: true });
      const front = sky.querySelector('.front');
      front && front.addEventListener('click', () => { face('happy'); rest = 'happy'; setTimeout(() => { rest = ''; face(''); }, 1500); });
    }
  }

  /* ---- one bad trade ---- */
  const svg = $('d-svg');
  if (svg) {
    const key = [[0, 0], [.05, 34], [.11, 92], [.15, 70], [.23, -150], [.29, -118], [.34, -182], [.37, -240], [.44, -430], [.48, -455], [.55, -790], [.61, -742], [.68, -815], [.75, -1120], [.79, -1060], [.85, -560], [.895, -90], [.915, -60], [.96, -880], [.985, -1200], [1, -1236]];
    const N = 260, pts = []; let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    let noise = 0;
    for (let i = 0; i <= N; i++) { const x = i / N; let j = 1; while (j < key.length - 1 && key[j][0] < x) j++; const [a, va] = key[j - 1], [b, vb] = key[j]; noise = noise * .7 + (rnd() - .5) * 26; pts.push(va + (vb - va) * ease((x - a) / (b - a)) + (x > .02 && x < .975 ? noise : 0)); }
    const cross = lv => { let i = pts.findIndex(v => v <= lv); return i < 0 ? N : i; };
    const bi = cross(-200), yi = cross(-1200);
    const stopAt = x => -200 - 300 * ease((x - (bi / N - .05)) / .03) - 350 * ease((x - .485) / .03) - 350 * ease((x - .665) / .03);
    const Y = v => 26 + (150 - v) / 1450 * 330, X = x => x * 1000;
    const usd = v => (v < -.5 ? '\u2212' : v > .5 ? '+' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
    const r = $('d-r');
    const mood = x => x * N >= yi ? 'Stopped out. Six times the plan.' : x > .86 ? '\u201cIt\u2019s coming back! I knew it!\u201d' : x > .66 ? '\u201cOne last move. It has to turn.\u201d' : x > .48 ? '\u201cJust a little more room.\u201d' : x > bi / N - .05 ? '\u201cI\u2019ll move it. A little.\u201d' : x > .17 ? '\u201cThat\u2019s normal.\u201d' : '\u201cEasy money.\u201d';
    const draw = () => {
      const x = r.value / 1000, i = Math.round(x * N), you = Math.max(pts[i], -1200), done = i >= yi, out = i >= bi;
      const sx = 1000 / (svg.clientWidth || 1000), sy = 380 / (svg.clientHeight || 380), qx = 8 * sx, qy = 8 * sy;
      const line = (a, b) => { let d = ''; for (let k = a; k <= b; k++) d += (k === a ? 'M' : 'L') + X(k / N).toFixed(1) + ' ' + Y(Math.max(pts[k], -1240)).toFixed(1); return d; };
      let st = ''; for (let k = 0; k <= Math.min(i, yi); k++) st += (k ? 'L' : 'M') + X(k / N).toFixed(1) + ' ' + Y(stopAt(k / N)).toFixed(1);
      const seen = Math.min(i, yi), cx = X(seen / N), cy = Y(Math.max(pts[seen], -1200));
      svg.innerHTML = `<line class="e" x1="0" x2="1000" y1="${Y(0)}" y2="${Y(0)}"/><line class="b" x1="0" x2="1000" y1="${Y(-200)}" y2="${Y(-200)}"/><path class="s" d="${st}"/>` +
        `<path class="f" d="${line(seen, N)}"/><path class="p" d="${line(0, seen)}"/>` + (out ? `<path class="x" d="M${X(bi / N) - qx} ${Y(-200) - qy}l${2 * qx} ${2 * qy}m0 ${-2 * qy}l${-2 * qx} ${2 * qy}"/>` : '') + `<path class="c o" d="M${cx} ${cy}h.01"/><path class="c" d="M${cx} ${cy}h.01"/>`;
      $('d-you').textContent = usd(done ? -1200 : you); $('d-bot').textContent = usd(out ? -200 : you);
      $('d-you').className = you < 0 ? 'neg' : 'pos'; $('d-bot').className = (out ? -200 : you) < 0 ? 'neg' : 'pos';
      $('d-yq').textContent = mood(x); $('d-bq').textContent = out ? 'Stopped at the plan. Waiting for the next rule.' : 'Stop stays at \u2212$200.';
      r.style.setProperty('--v', x * 100 + '%');
      r.setAttribute('aria-valuetext', 'You ' + $('d-you').textContent + ', the bot ' + $('d-bot').textContent);
    };
    r.addEventListener('input', draw); addEventListener('resize', draw); draw();
  }

  /* ---- gold lots ---- */
  const form = $('calc');
  if (form) {
    const B = [100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000];
    const kb = $('k-b'), kr = $('k-r'), ks = $('k-s'); kb.max = B.length - 1; kb.value = 7;
    const money = n => '$' + n.toLocaleString('en-US');
    const go = () => {
      const bal = B[+kb.value], risk = kr.value / 4, stop = +ks.value, usd = bal * risk / 100, raw = usd / (stop * 100), lots = Math.floor(raw * 100 + 1e-9) / 100;
      $('o-b').textContent = money(bal); $('o-r').textContent = risk + '%'; $('o-s').textContent = money(stop);
      $('o-l').textContent = lots.toFixed(2);
      $('o-n').textContent = lots < .01 ? 'Too small for this stop: even 0.01 lots would risk ' + money(stop) + '. Use a closer stop or skip the trade.' : 'If the stop is hit you lose about ' + money(Math.round(lots * stop * 100)) + '.';
      $('o-n').classList.toggle('warnline', lots < .01);
      for (const k of [kb, kr, ks]) k.style.setProperty('--v', (k.value - k.min) / (k.max - k.min) * 100 + '%');
    };
    form.addEventListener('input', go); form.addEventListener('submit', e => e.preventDefault()); go();
  }
})();
