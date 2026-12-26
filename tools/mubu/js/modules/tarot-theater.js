/* 暮卜先知 · 塔羅小劇場：首頁那兩個人和一隻貓演牌義。要用的時候才載入
   每一張牌是一個 { up, rev }：各有布景 bg、字幕 say、每一格要做的事 tick(t 秒, 演員, 道具) */
(() => {
  const O = '#fff1d6', INK = '#1b2230', SK = '#f4c9a0';
  const CAT = { base: '#f3c58c', light: '#fff8ee', dark: '#dd9a52', pink: '#f3a6a3', nose: '#ea7f82' };

  // ── 演員（跟首頁 street.js 同一套畫法，站在原點、臉朝右）──
  const eyes = `<g class="eo"><g fill="${INK}"><circle cx="5" cy="0" r="1.9"/><circle cx="12" cy="0" r="1.9"/></g><path d="M6.5 6q2.5 2 5 0" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/></g><g class="es" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"><path d="M3 .5q2 1.6 4 0M10 .5q2 1.6 4 0M7 7q2-1.6 4 0"/></g>`;
  const catHead = `<path d="M-16.5-1Q-18-10-16-19.5-9-19-5-13H7Q11-19 18-19.5 20-10 18.5-1 17 13 1 13T-16.5-1Z" fill="${CAT.base}"/><path d="M-13.5-8L-14.5-17Q-10-16-7-11.5ZM15.5-8L16.5-17Q12-16 9-11.5Z" fill="${CAT.pink}"/><path d="M-3-13H6L3.5-5H-1Z" fill="${CAT.dark}"/><path d="M-9 9.5Q-9 2 2 2.5 13 2 12 9 7 12 1 12-6 12-9 9.5Z" fill="${CAT.light}"/><path d="M.3 3h3.8l-1.9 2.2z" fill="${CAT.nose}"/><path d="M-1 7.5q1.6 1.6 3.2 0 1.6 1.6 3.2 0" fill="none" stroke="#8a5a44" stroke-width="1.2" stroke-linecap="round"/><g class="eo"><g fill="#241a18"><circle cx="-4" cy="-1" r="2.7"/><circle cx="8" cy="-1" r="2.7"/></g><g fill="#fff"><circle cx="-3.2" cy="-1.9" r=".9"/><circle cx="8.8" cy="-1.9" r=".9"/></g></g><path class="es" d="M-7-1q3 2.500 6 0M5-1q3 2.500 6 0" fill="none" stroke="#5a3a2c" stroke-width="1.7" stroke-linecap="round"/>`;
  const catOl = '<path d="M-16.5-1Q-18-10-16-19.5-9-19-5-13H7Q11-19 18-19.5 20-10 18.500-1 17 13 1 13T-16.5-1Z"/>';
  const HEAD = {
    a: { ol: '<circle r="15"/><path d="M-15 1Q-19-17 0-19 17-20 15-4Z"/>', in: `<circle r="14.5" fill="${SK}"/><path d="M-15 2Q-19-17 0-18.5 17-19 14.5-5 6-9 3-11 0-6-7-6-9-3-9 2Z" fill="#2a2320"/>${eyes}` },
    b: { ol: '<path d="M-16 14Q-21-19 1-19 18-19 15 0 13 13 3 14Z"/>', in: `<path d="M-16 14Q-21-19 1-18.5 17-19 15-2L6 13Z" fill="#6b3d26"/><path d="M-6-8Q4-6 14-9A14.5 14.5 0 11-9 10Q-10-2-6-8Z" fill="${SK}"/>${eyes}` }
  };
  const person = (k, shirt, pants, sleeve, extra) => `<g class="ch ch-${k}"><g class="fx"><g class="back"></g>
    <g fill="${O}" stroke="${O}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path class="l0" fill="none" stroke-width="13"/><path class="l1" fill="none" stroke-width="13"/><g class="tor"><path d="M-10-43Q0-48 10-43L12-19H-12Z"/><path class="ar" fill="none" stroke-width="11"/><g class="hd">${HEAD[k].ol}</g></g></g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="${pants}" stroke-width="8"><path class="l1"/><path class="l0"/></g>
    <g class="tor"><path d="M-10-43Q0-48 10-43L12-19H-12Z" fill="${shirt}"/>${extra}<g class="hd">${HEAD[k].in}</g><g class="hold"></g><path class="ar" fill="none" stroke="${sleeve}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g></g></g>`;
  const cBody = 'M-27-19Q-30-5-20-5H9Q17-7 16-22 4-29-8-28-24-28-27-19Z';
  const CAST = {
    a: person('a', '#2f7a78', '#3b4152', '#235e5c', '<path d="M-3-45L1-38 5-45Z" fill="#fff1d6"/>'),
    b: person('b', '#e0a02c', '#43618a', '#c4841c', '<path d="M-11-26H11.5L12-19H-12Z" fill="#c4841c"/>'),
    cat: `<g class="ch ch-cat"><g class="fx"><g fill="${O}" stroke="${O}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path class="tl" fill="none" stroke-width="12"/><path d="${cBody}"/><path class="l0" fill="none" stroke-width="13"/><path class="l1" fill="none" stroke-width="13"/><g class="hd">${catOl}</g></g>
      <path class="tl" fill="none" stroke="${CAT.dark}" stroke-width="7" stroke-linecap="round"/><g fill="none" stroke-linecap="round" stroke="${CAT.light}" stroke-width="8"><path class="l0"/><path class="l1"/></g><path d="${cBody}" fill="${CAT.base}"/><path d="M-26-21Q-20-28-8-28 4-29 14-23 0-19-26-21Z" fill="${CAT.dark}"/><path d="M-23-6Q-6-14 13-7L9-5H-20Z" fill="${CAT.light}"/><g class="hd">${catHead}</g></g></g>`
  };
  const ARM = {
    down: q => `M-1-39Q${-2 - q * .5}-31 ${-1 - q}-25`, up: () => 'M0-38L19-49', wave: q => `M0-38L${19 + q * .25}-${50 - q * .4}`,
    hold: () => 'M-1-39Q8-34 9-41', reach: () => 'M-1-39L14-35', knee: () => 'M-1-37Q8-32 14-27'
  };
  const n1 = v => (+v).toFixed(1);
  class Actor {
    constructor(k, el) {
      this.k = k; this.el = el; this.f = el.firstElementChild;
      const q = c => [...el.querySelectorAll(c)];
      this.p = { l0: q('.l0'), l1: q('.l1'), ar: q('.ar'), tl: q('.tl'), hd: q('.hd'), tor: q('.tor'), eo: q('.eo'), es: q('.es') };
      this.back = el.querySelector('.back'); this.held = el.querySelector('.hold');
    }
    d(k, v) { this.p[k].forEach(e => e.setAttribute('d', v)); }
    /* o：x y 位置、dir 面向、walk 走路的相位（沒走就不給）、air 騰空、arm 手勢、tilt 抬頭角度、sit 坐下、shut 閉眼、sx sy 壓扁 */
    set(o) {
      const { x, y, dir = 1, walk = null, air = 0, arm = 'down', tilt = 0, sit = 0, shut = 0, s = 1.12, sq = 0, t = 0, hide = 0 } = o;
      this.el.style.display = hide ? 'none' : ''; if (hide) return;
      const q = walk === null ? 0 : Math.sin(walk), u = walk === null ? 0 : Math.cos(walk);
      this.el.setAttribute('transform', `translate(${n1(x)} ${n1(y)})`);
      this.f.setAttribute('transform', `scale(${n1(dir) * 1} 1) scale(${(s * (1 + sq * .5)).toFixed(3)} ${(s * (1 - sq)).toFixed(3)}) translate(0 ${n1(-Math.abs(u) * (walk === null ? 0 : 1.6))})`);
      this.p.eo.forEach(e => { e.style.display = shut ? 'none' : ''; }); this.p.es.forEach(e => { e.style.display = shut ? '' : 'none'; });
      if (this.k === 'cat') {
        const a = air ? 5 : q * 4.5, b = air ? -5 : -q * 4.5, w = Math.sin(t * 5.5) * 4;
        this.p.hd.forEach(e => e.setAttribute('transform', `translate(17 ${tilt ? -29 : -26}) rotate(${-tilt})`));
        this.d('l0', `M-17-7L${n1(-17 - a)}-3M6-7L${n1(6 + a)}-3`); this.d('l1', `M-9-7L${n1(-9 - b)}-3M12-7L${n1(12 + b)}-3`);
        this.d('tl', `M-22-17Q-36-${n1(17 + w)}-${n1(33 + w * .6)}-${air ? 26 : 36}`); return;
      }
      this.p.tor.forEach(e => e.setAttribute('transform', sit ? 'translate(0 15)' : ''));
      this.p.hd.forEach(e => e.setAttribute('transform', `translate(1 -57) rotate(${-tilt})`));
      if (sit) { this.d('l0', 'M4-6L15-15 18-3'); this.d('l1', 'M-2-5L10-13 13-3'); }
      else {
        const k = air ? 6 : q * 8;
        this.d('l0', `M4-20L${n1(4 + k)}-${n1(air ? 7 : 4 + Math.max(0, u) * (walk === null ? 0 : 4))}`);
        this.d('l1', `M-4-20L${n1(-4 - k)}-${n1(air ? 4 : 4 + Math.max(0, -u) * (walk === null ? 0 : 4))}`);
      }
      this.d('ar', ARM[arm](arm === 'wave' ? Math.sin(t * 9) * 8 : q * 8));
    }
  }

  // ── 小工具 ──
  const cl = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const ez = (t, a, b) => { const p = cl(t, a, b); return p * p * (3 - 2 * p); };
  const mix = (a, b, p) => a + (b - a) * p;
  /** 拋物線：從 (x0,y0) 到 (x1,y1)，最高點再高 h */
  const arc = (p, x0, y0, x1, y1, h) => [mix(x0, x1, p), mix(y0, y1, p) - 4 * h * p * (1 - p)];
  const at = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
  const STAR = 'M0-10L2.4-2.4 10 0 2.4 2.4 0 10-2.4 2.4-10 0-2.4-2.4Z';
  const burst = (x, y, c, r = 30) => `<g class="bst" transform="translate(${x} ${y})" stroke="${c}" stroke-width="3" stroke-linecap="round">${[...Array(10)].map((_, i) => `<path d="M0-${r * .38}V-${r}" transform="rotate(${i * 36})"/>`).join('')}</g>`;
  const boom = (e, p) => { const m = e.dataset.m || (e.dataset.m = e.getAttribute('transform')); e.style.opacity = p <= 0 || p >= 1 ? 0 : p < .6 ? 1 : (1 - p) / .4; at(e, { transform: `${m} scale(${n1(.2 + .9 * Math.min(1, p * 1.8))}) ` }); };
  const bricks = (x, y, w, h, c) => { let d = ''; for (let j = 10; j < h; j += 10) d += `M${x} ${y + j}h${w}`; return `<path d="${d}" stroke="${c}" stroke-width="1"/>`; };
  const awning = (x, y, w, n, c) => { const s = w / n; let d = ''; for (let i = 0; i < n; i++) d += `<path d="M${x + i * s} ${y}h${s}v15a${s / 2} 8 0 01-${s} 0z" fill="${i % 2 ? O : c}"/>`; return d + `<path d="M${x} ${y}h${w}v5h-${w}z" fill="#0002"/>`; };
  const dusk = `<rect width="300" height="420" fill="#cf7058"/><path d="M0 70H300V420H0Z" fill="#d6835f"/><path d="M0 128H300V420H0Z" fill="#dd9869"/><path d="M0 180H300V420H0Z" fill="#e6ae78"/><g stroke="#e9a071" stroke-width="2" opacity=".55"><path d="M0 28H300M0 52H300M0 92H300M0 112H300M0 150H300"/></g><g stroke="#b4523f" stroke-width="3"><path d="M20 40h70M210 26h60M168 84h46"/></g>`;

  // ── 0 愚者 ──
  const foolBg = `${dusk}<circle cx="214" cy="150" r="46" fill="#fdeab4"/><path d="M160 176h110M170 188h94" stroke="#e6ae78" stroke-width="4"/><path d="M0 232L52 196 104 214 160 180 214 210 262 188 300 206V420H0Z" fill="#b8614f"/>
    <path d="M232 300h90v120h-90zM150 330h100v90H150z" fill="#8d4b46"/>
    <rect x="-6" y="262" width="176" height="160" fill="#6a4a52"/>${bricks(0, 262, 170, 150, '#0000001c')}<rect x="-6" y="256" width="182" height="9" fill="#b79282"/>
    <g fill="#23303f"><rect x="18" y="292" width="44" height="40"/><rect x="74" y="292" width="44" height="40"/></g><path d="M21 295h18v34H21zM41 295h18v34H41z" fill="#ffd98f"/><path d="M77 295h18v34H77zM97 295h18v34H97z" fill="#43566f"/><path d="M14 332h52v5H14zM70 332h52v5H70z" fill="#b79282"/>
    <g fill="#3f6b45"><path d="M20 332q4-12 8 0zM30 332q5-14 10 0zM44 332q4-12 8 0z"/></g>
    <g transform="translate(20 256)"><path d="M-14 0v-12M14 0v-12" stroke="#5a5f69" stroke-width="4"/><rect x="-18" y="-46" width="36" height="34" rx="4" fill="#b9c0c6"/><path d="M-18-36h36M-18-24h36" stroke="#8c959d" stroke-width="2"/><path d="M-18-46Q0-56 18-46z" fill="#dfe4e6"/></g>
    <rect x="196" y="352" width="96" height="56" fill="#ffd98f"/><path d="M196 384h96v24h-96z" fill="#7a5237"/><g fill="#c0392b"><circle cx="214" cy="379" r="6"/><circle cx="226" cy="379" r="6"/></g><circle cx="262" cy="377" r="8" fill="#e0a02c"/><path d="M190 338v72M298 338v72" stroke="#4a3a35" stroke-width="5"/>
    <rect y="406" width="300" height="6" fill="#f3c47e"/><rect y="412" width="300" height="10" fill="#6c7484"/>`;
  const foolSet = `<g class="aw">${awning(186, 334, 116, 8, '#c0392b')}</g>${burst(224, 244, '#fff1d6', 20)}${burst(284, 236, '#ffd76a', 18)}`;
  const bundle = '<path d="M-24-70L14-38" stroke="#fff1d6" stroke-width="7" stroke-linecap="round"/><path d="M-24-70L14-38" stroke="#7a5237" stroke-width="3.5" stroke-linecap="round"/><path d="M-26-72Q-42-64-37-50-26-42-17-50-13-62-26-72Z" fill="#c0392b" stroke="#fff1d6" stroke-width="2.500"/><g fill="#fff1d6"><circle cx="-30" cy="-58" r="1.800"/><circle cx="-23" cy="-54" r="1.800"/><circle cx="-25" cy="-63" r="1.800"/></g>';
  const squash = (aw, p) => at(aw, { transform: `translate(0 ${n1(334 * p)}) scale(1 ${(1 - p).toFixed(3)})` }); // p<0 往下沉
  const bubble = '<g class="bub" style="display:none"><path d="M-11-30h22v20h-7l-4 7-4-7h-7z" fill="#fff8e8" stroke="#171b24" stroke-width="2"/><path d="M0-26v8M0-14.500v.5" stroke="#171b24" stroke-width="3" stroke-linecap="round"/></g>';

  const S = {};
  S[0] = {
    up: {
      cast: ['b', 'cat', 'a'], bg: foolBg, props: foolSet + bubble, len: 8,
      say: [[0, '東西背了就出門'], [2.9, '前面沒路，他沒看見'], [4.4, '底下剛好有雨遮'], [6.2, '第一步，走就對了']],
      init(c) { c.a.back.innerHTML = bundle; },
      tick(t, c, $) {
        const J = [158, 256], L = [262, 335];
        if (t < 3.1) c.a.set({ x: mix(-34, J[0], cl(t, 0, 3.1)), y: 256, walk: t * 9, tilt: 14, arm: 'hold' });
        else if (t < 4.2) { const p = cl(t, 3.1, 4.2), [x, y] = arc(p * p * .35 + p * .65, ...J, ...L, 34); c.a.set({ x, y, air: 1, tilt: p < .5 ? 14 : 0, arm: 'hold' }); }
        else if (t < 5.5) { const p = cl(t, 4.2, 5.5); c.a.set({ x: 262, y: 335 - 4 * 78 * p * (1 - p), air: 1, arm: 'up' }); }
        else if (t < 6.2) { const p = cl(t, 5.5, 6.2); c.a.set({ x: 262, y: 335 - 4 * 22 * p * (1 - p), air: 1, arm: 'up' }); }
        else c.a.set({ x: 262, y: 335, arm: 'up', sq: .03 * Math.sin((t - 6.2) * 7) });
        if (t < 3.3) c.cat.set({ x: mix(-110, 122, cl(t, 0, 3.3)), y: 256, walk: t * 11, t });
        else if (t < 5.2) c.cat.set({ x: 122, y: 256 - (t < 4.4 ? Math.abs(Math.sin((t - 3.3) * 8)) * 9 : 0), t, tilt: t > 4.4 ? 0 : -6 });
        else if (t < 6.1) { const p = cl(t, 5.2, 6.1), [x, y] = arc(p, 122, 256, 212, 335, 40); c.cat.set({ x, y, air: 1, t }); }
        else c.cat.set({ x: 212, y: 335, t, tilt: 14 });
        c.b.set({ x: 142, y: 407, tilt: t < 3.1 ? 0 : 20, arm: t > 5.6 ? 'wave' : 'down', t });
        const hit = t > 4.2 && t < 4.5 ? Math.sin(cl(t, 4.2, 4.5) * Math.PI) : t > 5.5 && t < 5.8 ? .5 * Math.sin(cl(t, 5.5, 5.8) * Math.PI) : 0; squash($('.aw'), -.45 * hit);
        const b = $('.bub'); b.style.display = t > 3.6 && t < 4.9 ? '' : 'none'; at(b, { transform: 'translate(142 206)' });
        const F = $.all('.bst'); boom(F[0], cl(t, 6.2, 7.2)); boom(F[1], cl(t, 6.5, 7.5));
      }
    },
    rev: {
      cast: ['b', 'cat', 'a'], bg: foolBg, props: foolSet, len: 9,
      say: [[0, '東西背了，走到邊邊'], [2.6, '再想一下好了'], [5, '貓都下去了'], [7.4, '他還在想']],
      init(c) { c.a.back.innerHTML = bundle; },
      tick(t, c, $) {
        const E = 142, a = { y: 256, arm: 'hold' };
        if (t < 2.4) Object.assign(a, { x: mix(-34, E, cl(t, 0, 2.4)), walk: t * 9 });
        else if (t < 3.3) Object.assign(a, { x: E + Math.sin(t * 55) * .9, tilt: -12 });
        else if (t < 4.2) Object.assign(a, { x: mix(E, 84, cl(t, 3.3, 4.2)), walk: -t * 9 });
        else if (t < 4.6) Object.assign(a, { x: 84 });
        else if (t < 5.4) Object.assign(a, { x: mix(84, E, cl(t, 4.6, 5.4)), walk: t * 9 });
        else if (t < 6.2) Object.assign(a, { x: E + Math.sin(t * 55) * .9, tilt: -12 });
        else if (t < 7.1) Object.assign(a, { x: mix(E, 92, cl(t, 6.2, 7.1)), walk: -t * 9 });
        else Object.assign(a, { x: 92, sit: 1, tilt: 8, arm: 'knee' });
        c.a.set(a);
        if (t < 2) c.cat.set({ x: mix(-60, 58, cl(t, .4, 2)), y: 256, walk: t * 11, t });
        else if (t < 4.5) c.cat.set({ x: 58 + 60 * ez(t, 3.2, 4), y: 256, t, walk: t > 3.2 && t < 4 ? t * 12 : null });
        else if (t < 5.4) { const p = cl(t, 4.5, 5.4), [x, y] = arc(p, 118, 256, 240, 335, 46); c.cat.set({ x, y, air: 1, t }); }
        else c.cat.set({ x: 240, y: 335, dir: t > 6.2 ? -1 : 1, tilt: t > 6.2 ? 16 : 0, t });
        c.b.set({ x: 142, y: 407, tilt: 20, arm: t > 1.6 && t < 6.4 ? 'wave' : 'down', t });
        squash($('.aw'), t > 5.4 && t < 5.75 ? -.3 * Math.sin(cl(t, 5.4, 5.75) * Math.PI) : 0);
        $.all('.bst').forEach(e => { e.style.opacity = 0; });
      }
    }
  };

  // ── 10 命運之輪（夜市旁邊的摩天輪）──
  const CX = 150, CY = 186, R = 112, CAB = ['#c0392b', '#e0a02c', '#4d7038', '#3a6599', '#b05a1c', '#8a4a7a', '#2f7a78', '#d9826a'];
  const wheelBg = `<rect width="300" height="420" fill="#1c2742"/><path d="M0 210H300V420H0Z" fill="#253352"/><path d="M0 300H300V420H0Z" fill="#33405f"/>
    <g fill="#fff1d6">${[[24, 40], [70, 22], [118, 52], [196, 18], [262, 44], [284, 96], [14, 118], [238, 78], [42, 82]].map(([x, y], i) => `<circle class="tw" cx="${x}" cy="${y}" r="${1.2 + i % 3 * .5}"/>`).join('')}</g>
    <path d="M0 336L60 312 130 328 200 306 300 330V420H0Z" fill="#1a2338"/>
    <path d="M${CX} ${CY}L92 398M${CX} ${CY}L208 398" stroke="#8c98ad" stroke-width="9" stroke-linecap="round"/><path d="M112 326h76" stroke="#8c98ad" stroke-width="6"/>
    <rect y="398" width="300" height="24" fill="#3d4a62"/><rect y="398" width="300" height="4" fill="#5c6a86"/>`;
  const wheelProps = `${burst(56, 52, '#ffd76a', 34)}${burst(248, 60, '#ff8a5c', 30)}${burst(150, 28, '#8fd0a0', 26)}
    <g class="wheel" fill="none"><circle r="${R}" stroke="#e8dcc3" stroke-width="5"/><circle r="${R - 14}" stroke="#a9b2c4" stroke-width="2.500"/>${[...Array(8)].map((_, i) => `<path d="M0 0L${n1(R * Math.cos(i * Math.PI / 4))} ${n1(R * Math.sin(i * Math.PI / 4))}" stroke="#a9b2c4" stroke-width="3"/>`).join('')}${[...Array(24)].map((_, i) => `<circle class="lb" cx="${n1((R - 7) * Math.cos(i * Math.PI / 12))}" cy="${n1((R - 7) * Math.sin(i * Math.PI / 12))}" r="3"/>`).join('')}</g>
    <circle cx="${CX}" cy="${CY}" r="13" fill="#c0392b" stroke="#e8dcc3" stroke-width="4"/>`;
  const cabin = (c, i) => `<g class="cab"><path d="M0-4V6" stroke="#e8dcc3" stroke-width="3"/><path d="M-17 10Q0-4 17 10z" fill="${c}" stroke="#fff1d6" stroke-width="2"/><path d="M-15 10v12M15 10v12" stroke="#fff1d6" stroke-width="2.500"/>${i ? '<path d="M-14 11h28v11h-28z" fill="#ffd98f" opacity=".55"/>' : ''}<path d="M-18 21h36l-3 15q-15 5-30 0z" fill="${c}" stroke="#fff1d6" stroke-width="2"/></g>`;
  const ground = `<g class="stall"><rect x="8" y="356" width="62" height="42" fill="#ffd98f"/><path d="M8 378h62v20H8z" fill="#7a5237"/>${awning(4, 344, 70, 6, '#c0392b')}<circle cx="24" cy="373" r="5" fill="#c0392b"/><circle cx="36" cy="373" r="5" fill="#c0392b"/><rect x="232" y="352" width="58" height="46" fill="#ffd98f"/><path d="M232 378h58v20h-58z" fill="#43618a"/>${awning(228, 340, 66, 6, '#3a6599')}<circle cx="262" cy="371" r="7" fill="#e0a02c"/></g>`;
  const wheelTick = (ang, lit, t, $, c, opt = {}) => {
    at($('.wheel'), { transform: `translate(${CX} ${CY}) rotate(${n1(ang)})` });
    $.all('.lb').forEach((e, i) => { e.style.fill = lit ? ((i + Math.floor(t * 5)) % 3 ? '#ffd76a' : '#fff8e8') : '#56627c'; });
    const cabs = $.all('.cab');
    cabs.forEach((e, i) => { const r = (ang + i * 45) * Math.PI / 180; at(e, { transform: `translate(${n1(CX + R * Math.cos(r))} ${n1(CY + R * Math.sin(r))}) rotate(${n1(opt.sway || 0)})${i ? '' : ' scale(1.4)'}` }); });
    const r = ang * Math.PI / 180, x = CX + R * Math.cos(r), y = CY + R * Math.sin(r);
    c.a.set({ x: x - 13, y: y + 72, s: .7, arm: opt.up ? 'up' : 'down', shut: opt.sad, tilt: opt.sad ? -8 : 0, t });
    c.b.set({ x: x + 13, y: y + 72, s: .7, dir: -1, arm: 'down', shut: opt.sad, tilt: opt.sad ? -8 : 0, t });
    c.cat.set({ x: x - 1, y: y + 5, s: .6, t, tilt: opt.up ? 14 : 0, shut: opt.sad });
    $.all('.tw').forEach((e, i) => { e.style.opacity = .45 + .55 * Math.abs(Math.sin(t * 1.6 + i)); });
  };
  // 第一節車廂分前後兩半，讓他們坐在裡面
  const wheelScene = { cast: ['b', 'a', 'cat'], bg: wheelBg, props: wheelProps + CAB.slice(1).map((c, i) => cabin(c, i + 1)).join('') + ground };
  const front0 = '<g class="cf"><path d="M-22 32h44l-3 17q-19 5-38 0z" fill="#c0392b" stroke="#fff1d6" stroke-width="2"/></g>';
  const wrap = f => (t, c, $) => { f(t, c, $); const m = $('.cab0').getAttribute('transform'); at($('.cf'), { transform: m }); };
  const mk = o => ({ ...wheelScene, ...o, props: wheelProps + '<g class="cab cab0"><path d="M-20 10h40v24h-40z" fill="#ffd98f"/><path d="M-22 11Q0-5 22 11z" fill="#c0392b" stroke="#fff1d6" stroke-width="2"/><path d="M-20 11v22M20 11v22" stroke="#fff1d6" stroke-width="2.500"/></g>' + CAB.slice(1).map((c, i) => cabin(c, i + 1)).join('') + ground, front: front0, tick: wrap(o.tick) });
  S[10] = {
    up: mk({
      len: 9, say: [[0, '剛剛還在最底下'], [2.4, '轉著轉著，就上來了'], [5.6, '現在換你在最上面']],
      tick(t, c, $) {
        const a = 90 + 180 * ez(t, .7, 5.4), top = t > 5.4;
        wheelTick(a, t > .5, t, $, c, { up: top, sway: Math.sin(t * 2.2) * (top ? 2 : 4) });
        $.all('.bst').forEach((e, i) => boom(e, top ? ((t - 5.4 - i * .45) % 2.1) / 1.3 : 0));
      }
    }),
    rev: mk({
      len: 10, say: [[0, '本來在最上面'], [3.4, '剛好停在最底下'], [6.8, '等一下，它又動了']],
      tick(t, c, $) {
        const p = ez(t, .5, 3.3), jolt = t > 3.3 && t < 4.2 ? Math.sin((t - 3.3) * 22) * 7 * (1 - cl(t, 3.3, 4.2)) : 0, back = ez(t, 7, 10.5);
        const lit = t < 3.3 || (t > 6.6 && (t > 7.1 || Math.floor(t * 14) % 2)), sad = t > 3.7 && t < 6.9;
        wheelTick(-90 + 180 * p + 62 * back, lit, t, $, c, { sad, sway: jolt + Math.sin(t * 2) * (sad ? .5 : 3) });
        $('.stall').style.opacity = 1; $.all('.bst').forEach(e => { e.style.opacity = 0; });
      }
    })
  };

  // ── 17 星星（晚上的頂樓）──
  const SM = [[40, 62], [92, 34], [226, 46], [268, 92], [62, 128], [246, 146], [110, 98]];
  const starBg = `<rect width="300" height="420" fill="#1b2747"/><path d="M0 120H300V420H0Z" fill="#233257"/><path d="M0 220H300V420H0Z" fill="#2f4068"/>
    <path d="M0 292L48 262 100 280 158 248 214 276 262 256 300 270V420H0Z" fill="#1d2944"/>
    <g fill="#141d33"><path d="M0 300h54v80H0zM60 316h40v60H60zM214 306h40v74h-40zM260 292h44v90h-44z"/></g><g fill="#ffd98f"><path d="M10 312h8v10h-8zM30 312h8v10h-8zM10 332h8v10h-8zM70 326h8v9h-8zM226 318h8v10h-8zM272 306h8v10h-8zM288 326h8v10h-8z"/></g>
    <rect y="352" width="300" height="70" fill="#5b4a57"/><rect y="346" width="300" height="9" fill="#a98b7c"/>${bricks(0, 356, 300, 64, '#0000001c')}`;
  const bigStar = `<g class="big"><circle r="44" fill="#ffe9a8" opacity=".16"/><circle r="30" fill="#ffe9a8" opacity=".2"/><path d="M0-34L6-9 24-24 9-6 34 0 9 6 24 24 6 9 0 34-6 9-24 24-9 6-34 0-9-6-24-24-6-9Z" fill="#ffe08a" stroke="#fff8e8" stroke-width="2" stroke-linejoin="round"/></g>`;
  const cloud = (k, x, y, s) => `<g class="cl" data-x="${x}" data-y="${y}" data-s="${s}" transform="translate(${x} ${y}) scale(${s})"><path d="M-60 20Q-74-2-48-8-44-34-16-28 0-48 24-32 52-36 54-10 76-2 62 20Z" fill="${k}"/><path d="M-60 20Q-70 6-52 0-20 12 8 2 40 8 66 6 70 14 62 20Z" fill="#0f1830" opacity=".25"/></g>`;
  const rain = `<g class="rain" stroke="#a9c0dd" stroke-width="2" stroke-linecap="round">${[...Array(26)].map((_, i) => `<path class="dr" d="M0 0l-3 11" data-x="${(i * 47) % 300}" data-p="${(i * .37) % 1}"/>`).join('')}</g>`;
  const pot = `<g class="plant" transform="translate(228 346)"><g class="stem" fill="none" stroke="#5c8a49" stroke-width="4" stroke-linecap="round"><path class="s1"/><path class="s2"/><path class="s3"/></g><g class="fl"><g fill="#fff8e8">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="-8" rx="5" ry="8" transform="rotate(${a})"/>`).join('')}</g><circle r="5" fill="#e0a02c"/></g><path d="M-16-22h32l-4 22h-24z" fill="#b5613c"/><path d="M-19-28h38v8h-38z" fill="#cf7a50"/></g>`;
  const can = '<g transform="translate(13 -36)"><path d="M12 6L29-6M27-9l5 5" stroke="#fff1d6" stroke-width="7" stroke-linecap="round"/><path d="M-6-4h20v17H-6z" fill="#4f9aa0" stroke="#fff1d6" stroke-width="2.500"/><path d="M12 6L29-6M27-9l5 5" stroke="#4f9aa0" stroke-width="3.500" stroke-linecap="round"/><path d="M-4-4Q4-16 12-4" fill="none" stroke="#357178" stroke-width="3"/></g>';
  const water = `<g class="wt" stroke="#a9d8ee" stroke-width="2.500" stroke-linecap="round">${[...Array(7)].map((_, i) => `<path class="wd" d="M0 0v5" data-p="${i / 7}"/>`).join('')}</g>`;
  const umb = '<g class="umb"><path d="M14-36V-104" stroke="#fff1d6" stroke-width="7" stroke-linecap="round"/><path d="M14-36V-104" stroke="#1b2230" stroke-width="3" stroke-linecap="round"/><path d="M-24-84Q-16-118 14-118T52-84Q46-91 39.500-84 33-91 26.500-84 20-91 14-84 7-91 1-84-6-91-11.500-84-18-91-24-84Z" fill="#c0392b" stroke="#fff1d6" stroke-width="3" stroke-linejoin="round"/></g>';
  const smalls = SM.map(([x, y], i) => `<g class="sm" data-x="${x}" data-y="${y}"><path d="${STAR}" fill="#fff1d6" transform="scale(${1 + i % 3 * .18})"/></g>`).join('');
  const starCommon = {
    drops($, t, on) { const g = $('.rain'); g.style.opacity = on; if (on) $.all('.dr').forEach(e => { const p = (t * 1.5 + +e.dataset.p) % 1; at(e, { transform: `translate(${n1(+e.dataset.x - p * 40 + 20)} ${n1(-20 + p * 380)})` }); }); },
    plant($, g, f) { // g 0 垂著 → 1 挺起來；f 花開
      const h = mix(26, 58, g), b = mix(30, 5, g);
      at($('.s1'), { d: `M0-26Q0-${n1(26 + h)} ${n1(b)}-${n1(26 + h - (1 - g) * 14)}` }); at($('.s2'), { d: `M0-34Q-14-${n1(38 + 8 * g)}-18-${n1(30 + 20 * g)}` }); at($('.s3'), { d: `M1-44Q12-${n1(46 + 8 * g)} 17-${n1(40 + 18 * g)}` });
      at($('.fl'), { transform: `translate(${n1(b)} ${n1(-(26 + h - (1 - g) * 14))}) scale(${(.35 + .85 * f).toFixed(2)})` });
    },
    stars($, t, f) { $.all('.sm').forEach((e, i) => { const p = f(i); e.style.opacity = p * (.7 + .3 * Math.sin(t * 2.4 + i * 1.7)); at(e, { transform: `translate(${e.dataset.x} ${e.dataset.y}) scale(${n1(.3 + .7 * p + (p > 0 && p < 1 ? .5 * Math.sin(p * 3.14) : 0))})` }); }); },
    big($, t, p) { const e = $('.big'); e.style.opacity = p; at(e, { transform: `translate(160 92) scale(${(.4 + .6 * p + .03 * Math.sin(t * 2.2)).toFixed(3)}) rotate(${n1(Math.sin(t * .7) * 4)})` }); },
    clouds($, f) { $.all('.cl').forEach((e, i) => { const [dx, o] = f(i); e.style.opacity = o; at(e, { transform: `translate(${n1(+e.dataset.x + dx)} ${e.dataset.y}) scale(${e.dataset.s})` }); }); }
  };
  const cloudsBg = cloud('#4b5b7e', 70, 74, 1.15) + cloud('#55668a', 226, 60, 1.05) + cloud('#5f7196', 152, 108, 1.25);
  S[17] = {
    up: {
      cast: ['a', 'cat', 'b'], bg: starBg, props: bigStar + smalls + cloudsBg + pot, front: water + rain, len: 10,
      say: [[0, '下了好久的雨'], [2, '雨停了'], [3.8, '星星一顆一顆亮回來'], [7, '花也開了']],
      init(c) { c.b.held.innerHTML = can; },
      tick(t, c, $) {
        const away = ez(t, 1.6, 3.8);
        starCommon.drops($, t, 1 - cl(t, 1.5, 2.1)); starCommon.clouds($, i => [[-190, 200, 230][i] * away, 1 - away * .6]);
        starCommon.big($, t, ez(t, 3.2, 4.4)); starCommon.stars($, t, i => cl(t, 4 + i * .4, 4.5 + i * .4));
        starCommon.plant($, ez(t, 4.6, 7), ez(t, 6.8, 7.6));
        const w = t > 3 && t < 6.6; c.b.set({ x: 158, y: 347, arm: 'reach', tilt: t > 7.2 ? 18 : -4, t }); $('.wt').style.opacity = w ? 1 : 0;
        $.all('.wd').forEach(e => { const p = (t * 1.6 + +e.dataset.p) % 1; at(e, { transform: `translate(${n1(205 + p * 18)} ${n1(302 + p * p * 18)})` }); });
        const upNow = t > 6.4; c.a.set({ x: 38, y: 347, sit: !upNow, shut: t < 4.6, tilt: t < 4.6 ? -16 : 18, arm: upNow ? 'up' : 'knee', t });
if (t < 2.4) c.cat.set({ x: 88, y: 347, t, shut: 1 }); else if (t < 3.2) c.cat.set({ x: mix(88, 100, cl(t, 2.4, 3.2)), y: 347, dir: -1, walk: t * 9, t }); else c.cat.set({ x: 100, y: 347, dir: -1, t, tilt: t > 4.6 ? 16 : 0 });
      }
    },
    rev: {
      cast: ['a', 'cat', 'b'], bg: starBg, props: bigStar + smalls + cloudsBg + pot, front: water + rain, len: 9.5,
      say: [[0, '今天看不到星星'], [3, '花也沒什麼精神'], [6, '其實都在雲後面']],
      init(c) { c.b.held.innerHTML = umb; },
      tick(t, c, $) {
        const o = ez(t, 5.8, 7); starCommon.drops($, t, .9 - .55 * o);
        starCommon.clouds($, i => [Math.sin(t * .5 + i) * 6 + [-40, 40, 66][i] * o, 1]);
        starCommon.big($, t, .9 * o); starCommon.stars($, t, i => i === 4 || i === 5 ? o * .8 : 0); starCommon.plant($, .12 + .05 * Math.sin(t * 1.4), 0); $('.wt').style.opacity = 0;
        c.b.set({ x: 108, y: 347, arm: 'hold', tilt: t > 6 ? 16 : t > 3 ? -10 : 14, t });
        c.a.set({ x: 44, y: 347, sit: 1, shut: t < 6.2, tilt: t < 6.2 ? -16 : 14, arm: 'knee', t });
        c.cat.set({ x: 162, y: 347, dir: t > 6 ? -1 : 1, t, tilt: t > 6 ? 16 : 0, shut: t > 1 && t < 5.8 });
      }
    }
  };

  // ── 上台 ──
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  function play(box, cardId, reversed, onSay) {
    const sc = S[cardId][reversed ? 'rev' : 'up'];
    box.innerHTML = `<svg viewBox="0 0 300 420" aria-hidden="true">${sc.bg}<g class="props">${sc.props || ''}</g>${sc.cast.map(k => CAST[k]).join('')}<g class="front">${sc.front || ''}</g></svg>`;
    const svg = box.firstElementChild, memo = {}, $ = s => memo[s] || (memo[s] = svg.querySelector(s)), all = {};
    $.all = s => all[s] || (all[s] = [...svg.querySelectorAll(s)]);
    const c = {}; sc.cast.forEach(k => { c[k] = new Actor(k, svg.querySelector('.ch-' + k)); });
    if (sc.init) sc.init(c);
    let t = 0, last = 0, raf = 0, line = -1, seen = true, dead = false;
    const draw = () => { sc.tick(t, c, $); let i = -1; sc.say.forEach((s, k) => { if (t >= s[0]) i = k; }); if (i !== line) { line = i; onSay && onSay(sc.say[i][1]); } };
    const loop = now => { raf = 0; if (dead) return; if (!svg.isConnected) { stop(); return; } if (last) t += Math.min(.05, (now - last) / 1000); last = now; draw(); if (t < sc.len + 14) go(); }; // 演完再動一會兒就停，省電
    const go = () => { if (!raf && seen && !dead && !document.hidden) raf = requestAnimationFrame(loop); };
    if (calm.matches) { t = sc.len; draw(); if (onSay) onSay(sc.say.map(s => s[1]).join('，')); return { replay() {}, stop() {}, still: true }; }
    const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; last = 0; go(); }, { threshold: .15 }); io.observe(svg);
    const stop = () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', vis); };
    const vis = () => { if (!svg.isConnected) { stop(); return; } last = 0; go(); }; document.addEventListener('visibilitychange', vis);
    draw(); go();
    return {
      replay() { t = 0; last = 0; line = -1; draw(); go(); },
      stop,
      /** 測試用：直接跳到第 s 秒 */
      seek(s) { dead = true; cancelAnimationFrame(raf); t = s; draw(); }
    };
  }
  window.TarotTheater = { ids: Object.keys(S).map(Number), play };
})();
