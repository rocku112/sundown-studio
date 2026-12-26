/* 暮卜先知 · 求籤（日落靈籤六十首） */
(() => {
  const NUM_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  function numCN(n) {
    if (n <= 10) return NUM_CN[n - 1];
    if (n < 20) return '十' + NUM_CN[n - 11];
    if (n % 10 === 0) return NUM_CN[Math.floor(n / 10) - 1] + '十';
    return NUM_CN[Math.floor(n / 10) - 1] + '十' + NUM_CN[n % 10 - 1];
  }

  function show(container, q, question, castNote) {
    const html = `<div class="panel result">
      <div style="text-align:center">
        <div class="muted">${question ? `所問：${App.esc(question)}` : '誠心所求'}</div>
        <div style="font-size:22px;letter-spacing:.2em;color:var(--gold-bright);margin:8px 0">第${numCN(q.id)}籤</div>
        <span class="fortune-level ${App.fortuneClass(q.level)}">${q.level}</span>
        ${castNote ? `<div class="muted" style="margin-top:8px">${castNote}</div>` : ''}
      </div>
      <hr class="divider">
      <div class="poem">${q.poem.join('<br>')}</div>
      <hr class="divider">
      <div style="text-align:center">
        <h4>解曰</h4>
        <p style="letter-spacing:.1em">${q.jieyue.join('　')}</p>
        <p class="muted" style="margin-top:6px">籤意：${q.story}</p>
      </div>
      <hr class="divider">
      <h4>總解</h4><p>${q.aspects.overall}</p>
      ${q.timing ? `<p class="muted" style="margin-top:6px">⏳ 應期：${q.timing}</p>` : ''}
      ${App.aspectGrid([['功名事業', q.aspects.career], ['姻緣感情', q.aspects.love], ['求財', q.aspects.wealth], ['健康', q.aspects.health]])}
    </div>`;
    const div = document.createElement('div');
    div.innerHTML = html;
    container.appendChild(div);
    AI.attach(div.querySelector('.panel'), () =>
      `請為以下求得的籤詩做深度解籤。
所問之事：${question || '（未說明，做整體運勢解讀）'}
第${numCN(q.id)}籤（${q.level}）
籤詩：${q.poem.join('，')}
解曰：${q.jieyue.join('、')}
籤意典故：${q.story}
應期：${q.timing || '未特別標註'}
請逐句解析籤詩意象，結合所問之事給出具體指引；若為下籤請同時給出趨吉避凶的化解方向。`);
  }

  // ── 擲筊：兩片各自平面或凸面朝上，一平一凸聖筊、兩平笑筊、兩凸陰筊（內政部全國宗教資訊網、行天宮的說法）──
  const JIAO = { sheng: '聖筊', xiao: '笑筊', yin: '陰筊' };
  function cast() {
    const a = Math.random() < 0.5, b = Math.random() < 0.5; // true＝平面朝上
    return { a, b, kind: a !== b ? 'sheng' : a ? 'xiao' : 'yin' };
  }
  const SHAPE = 'M5 10Q3 5 9 7 60 36 111 7 117 5 115 10 108 63 60 63 12 63 5 10Z';
  const piece = flat => `<svg viewBox="0 0 120 68" aria-hidden="true"><path d="${SHAPE}" fill="${flat ? '#c4452f' : '#9c2a1b'}" stroke="#5f170e" stroke-width="3" stroke-linejoin="round"/>${flat
    ? '<path d="M14 17Q60 42 106 17 97 55 60 55 23 55 14 17Z" fill="#e9a27f"/><path d="M30 31Q60 44 90 31M36 41Q60 50 84 41" fill="none" stroke="#c4452f" stroke-width="1.800" stroke-linecap="round" opacity=".6"/>'
    : '<path d="M18 25Q60 47 102 25" fill="none" stroke="#e8836a" stroke-width="7" stroke-linecap="round"/><path d="M34 52Q60 59 86 52" fill="none" stroke="#5f170e" stroke-width="5" stroke-linecap="round" opacity=".45"/>'}</svg>`;

  // 求籤的方式。one：行天宮，擲到聖筊就是這支；three：龍山寺，連三個才算；none：不擲筊
  const MODES = [['one', '一個聖筊'], ['three', '連三個聖筊'], ['none', '直接看籤']];
  const LS_MODE = 'mubu.qian.mode';
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

  App.register({
    id: 'qian',
    icon: Icons.svg('qian'),
    title: '求籤',
    desc: '先擲筊問能不能求，再抽籤、擲筊確認是不是這一支。六十籤，趕時間也可以直接看。',
    render(el) {
      let mode; try { mode = localStorage.getItem(LS_MODE); } catch (e) { /* 沒開儲存就算了 */ }
      if (!MODES.some(m => m[0] === mode)) mode = 'one';
      el.innerHTML = `
        <div class="panel" style="text-align:center">
          <h3>誠心默念所求之事</h3>
          <div class="field" style="margin:0 auto 14px;max-width:420px">
            <input class="qq-q" placeholder="心中所問（可留空）" aria-label="心中所問" style="width:100%;text-align:center">
          </div>
          <div class="qq-modes" role="group" aria-label="求籤的方式">${MODES.map(m => `<button data-m="${m[0]}" aria-pressed="${m[0] === mode}">${m[1]}</button>`).join('')}</div>
          <div class="qq-stage">
            <div id="qq-tube" style="color:var(--gold-mid)">${Icons.svg('qian', { size: 72 })}</div>
            <div class="qq-jiao" hidden><span class="pc">${piece(true)}<b>平</b></span><span class="pc">${piece(false)}<b>凸</b></span></div>
          </div>
          <div class="qq-num"></div>
          <p class="qq-msg" aria-live="polite"></p>
          <div class="qq-dots" hidden></div>
          <button class="btn" id="qq-draw" style="margin-top:10px"></button>
          <div><button class="qq-skip">不擲了，直接看籤</button></div>
        </div>
        <div id="qq-result"></div>
        <p class="muted" style="margin-top:14px">一平一凸是聖筊，兩個平面是笑筊，兩個凸面是陰筊。行天宮擲到聖筊就算這支籤，龍山寺要連三個聖筊。</p>`;
      const $ = s => el.querySelector(s);
      const tube = $('#qq-tube'), btn = $('#qq-draw'), jiao = $('.qq-jiao'), msg = $('.qq-msg'), num = $('.qq-num'), dots = $('.qq-dots'), skip = $('.qq-skip'), resEl = $('#qq-result');
      // step：ask 問能不能求 → draw 抽籤 → sure 擲筊確認 → done
      let step, q, hit, tries, busy = false;
      const need = () => (mode === 'three' ? 3 : 1);
      const later = (ms, f) => setTimeout(() => { if (el.isConnected) f(); }, ms);

      function paint(text) {
        const label = { ask: '擲筊，問能不能求籤', draw: '抽籤', sure: '擲筊，問是不是這支', done: '再求一支' }[step];
        btn.innerHTML = `${Icons.svg('qian')} ${label}`;
        msg.textContent = text;
        num.textContent = q ? `第${numCN(q.id)}籤` : '';
        skip.hidden = mode === 'none' || step === 'done';
        dots.hidden = !(mode === 'three' && step === 'sure');
        dots.innerHTML = [0, 1, 2].map(i => `<i class="${i < hit ? 'on' : ''}"></i>`).join('');
        dots.setAttribute('aria-label', `已經 ${hit} 個聖筊`);
      }
      function reset() {
        q = null; hit = 0; tries = 0; step = mode === 'none' ? 'draw' : 'ask';
        jiao.hidden = true; tube.hidden = false;
        paint(mode === 'none' ? '' : '先擲一次，聖筊才開始抽。');
      }
      function finish(note) {
        step = 'done'; paint('');
        resEl.innerHTML = '';
        show(resEl, q, $('.qq-q').value.trim(), note);
        resEl.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
      }
      function toss(then) {
        const c = cast();
        tube.hidden = true; jiao.hidden = false; jiao.className = 'qq-jiao fly'; msg.textContent = ''; busy = btn.disabled = skip.disabled = true;
        const faces = v => [...jiao.children].forEach((e, i) => { e.innerHTML = piece(v[i]) + `<b>${v[i] ? '平' : '凸'}</b>`; });
        const spin = calm() ? 0 : setInterval(() => faces([Math.random() < .5, Math.random() < .5]), 110);
        later(calm() ? 0 : 880, () => { clearInterval(spin); faces([c.a, c.b]); jiao.className = 'qq-jiao down'; busy = btn.disabled = skip.disabled = false; then(c.kind); btn.focus({ preventScroll: true }); });
        if (spin) setTimeout(() => clearInterval(spin), 1500); // 中途離開這頁也要停
      }
      function shake(then) {
        jiao.hidden = true; tube.hidden = false; busy = btn.disabled = skip.disabled = true; msg.textContent = '';
        let t = 0;
        const go = setInterval(() => {
          if (!calm()) tube.style.transform = `rotate(${(Math.random() - 0.5) * 30}deg) translateX(${(Math.random() - 0.5) * 10}px)`;
          if (++t > 12 || calm() || !el.isConnected) {
            clearInterval(go); tube.style.transform = ''; busy = btn.disabled = skip.disabled = false;
            if (!el.isConnected) return;
            q = QIAN_DATA[Math.floor(Math.random() * QIAN_DATA.length)]; hit = 0; tries++;
            then(); btn.focus({ preventScroll: true });
          }
        }, 90);
      }
      const act = {
        ask: () => toss(k => {
          if (k === 'sheng') { step = 'draw'; paint('聖筊，可以抽籤。'); }
          else if (k === 'xiao') paint('笑筊，還沒決定。把事情再說清楚一點，重擲。');
          else paint('陰筊，這次不給籤。過一陣子再問，或換個問法再擲。');
        }),
        draw: () => shake(() => { if (mode === 'none') return finish(''); step = 'sure'; paint('擲筊問看看是不是這一支。'); }),
        sure: () => toss(k => {
          if (k !== 'sheng') { const no = numCN(q.id); step = 'draw'; hit = 0; q = null; return paint(`${JIAO[k]}，不是第${no}籤。放回去重抽。`); }
          hit++;
          if (hit < need()) return paint(`聖筊，再擲 ${need() - hit} 次。`);
          finish(`${need() === 3 ? '連三個聖筊' : '擲到聖筊'}，就是這一支${tries > 1 ? `（抽了 ${tries} 次）` : ''}`);
        }),
        done: () => { resEl.innerHTML = ''; reset(); if (mode === 'none') act.draw(); }
      };
      btn.addEventListener('click', () => { if (!busy) { if (step === 'draw' || step === 'ask') resEl.innerHTML = ''; act[step](); } });
      skip.addEventListener('click', () => { if (busy) return; if (q) finish('沒有擲筊確認'); else shake(() => finish('沒有擲筊確認')); });
      el.querySelectorAll('.qq-modes button').forEach(b => b.addEventListener('click', () => {
        if (busy) return;
        mode = b.dataset.m; try { localStorage.setItem(LS_MODE, mode); } catch (e) { /* 沒開儲存就算了 */ }
        el.querySelectorAll('.qq-modes button').forEach(x => x.setAttribute('aria-pressed', x === b));
        resEl.innerHTML = ''; reset();
      }));
      reset();
    }
  });
})();
