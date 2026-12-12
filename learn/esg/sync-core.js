/* ════════════════════════════════════════════════
 *  sync-core.js — 學習紀錄跨裝置同步：資料合併規則（純函式，無 DOM / Firebase 相依）
 *
 *  雲端文件（users/{uid}/progress，JSON 字串）結構：
 *    v:2
 *    history  : [{id, ts, date, type, total, correct, pct, chStats, secStats, ...}]  新→舊，最多 HIST_CAP 筆
 *    dev      : { 裝置ID: {epoch, chStats, secStats} }   每台裝置各自累加的章節統計（只增不減，合併取最大）
 *    chStats / secStats : 由 dev 加總而得（舊版程式與管理後台讀這兩個欄位）
 *    resetAt  : 使用者「清除練習紀錄」的時間；早於此時間的紀錄與統計一律捨棄
 *    wrong    : { items:{題幹:{count,since,lastDate,...}}, del:{題幹:刪除時間} }   錯題本（since=建立時間）
 *               間隔複習欄位：st=第幾輪(0..2)、due=下次複習日（本地當天 0 點，毫秒）、rvAt=最後答錯／複習時間
 *    bm       : { items:{題幹:{date,...}},          del:{題幹:刪除時間} }   收藏
 *    resume   : { 類型:{ts, s:作答中狀態|null} }    續做進度（以最後更新者為準）
 *    prefs    : { tbYear:{v, ts} }                  題庫年度
 *    viewed   : [重點主題]                           看過的重點（聯集）
 *
 *  merge(A,B) 滿足交換律與冪等性：兩台裝置不論先後、重複幾次合併，結果都相同，紀錄不會互相覆蓋。
 * ════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  const HIST_CAP = 200;

  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const num = x => (typeof x === 'number' && isFinite(x)) ? x : (+x || 0);

  /** 穩定序列化（鍵排序），用來比較兩份資料是否相同 */
  function canon(x) {
    if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    if (isObj(x)) {
      return '{' + Object.keys(x).sort().filter(k => x[k] !== undefined)
        .map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}';
    }
    return JSON.stringify(x === undefined ? null : x);
  }
  const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

  function hash(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36);
  }
  /** 'YYYY/M/D' → UTC 毫秒（舊紀錄沒有 ts 時用來排序） */
  function parseDate(d) {
    const m = String(d || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : 0;
  }
  const sortKey = h => num(h.ts) || parseDate(h.date);
  const tsOf = s => { const t = Date.parse(s || ''); return isFinite(t) ? t : 0; };

  function addStats(dst, src) {
    if (!isObj(src)) return dst;
    Object.keys(src).forEach(k => {
      const s = src[k]; if (!isObj(s)) return;
      const d = dst[k] || (dst[k] = { correct: 0, total: 0 });
      d.correct += num(s.correct); d.total += num(s.total);
      if (s.ch !== undefined && d.ch === undefined) d.ch = s.ch;
    });
    return dst;
  }
  function maxStats(a, b) {
    a = isObj(a) ? a : {}; b = isObj(b) ? b : {};
    const out = {};
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => {
      const x = isObj(a[k]) ? a[k] : {}, y = isObj(b[k]) ? b[k] : {};
      const o = { correct: Math.max(num(x.correct), num(y.correct)), total: Math.max(num(x.total), num(y.total)) };
      const chs = [x.ch, y.ch].filter(c => c !== undefined).map(String).sort();
      if (chs.length) o.ch = chs[0];
      out[k] = o;
    });
    return out;
  }
  const hasStats = s => isObj(s) && Object.keys(s).length > 0;

  /** 舊紀錄（沒有 id）依內容給固定 id；由舊到新編號，兩台裝置的同一筆舊紀錄會得到同一個 id */
  function assignLegacyIds(hist) {
    const cnt = {};
    for (let i = hist.length - 1; i >= 0; i--) {
      const h = hist[i]; if (h.id) continue;
      const base = 'L' + hash([h.date, h.type, h.total, h.correct, h.pct].join('|'));
      cnt[base] = (cnt[base] || 0) + 1;
      h.id = base + '_' + cnt[base];
    }
  }

  function totalsFromDev(dev) {
    const ch = {}, sec = {};
    Object.keys(dev).sort().forEach(id => { addStats(ch, dev[id].chStats); addStats(sec, dev[id].secStats); });
    return { ch, sec };
  }

  /** 進度資料正規化（舊版格式自動轉換）；回傳新物件 */
  function normalizeProgress(p) {
    p = isObj(p) ? clone(p) : {};
    const out = {};
    // 保留未知欄位（例如舊版的 quizStats），避免資料遺失
    Object.keys(p).forEach(k => {
      if (!['v', 'history', 'dev', 'resetAt', 'chStats', 'secStats', 'wrong', 'bm', 'resume', 'prefs', 'viewed'].includes(k)) out[k] = p[k];
    });
    out.v = 2;
    out.history = Array.isArray(p.history) ? p.history.filter(isObj) : [];
    out.resetAt = num(p.resetAt);
    if (p.v === 2 && isObj(p.dev)) {
      out.dev = {};
      Object.keys(p.dev).forEach(id => {
        const d = p.dev[id]; if (!isObj(d)) return;
        out.dev[id] = { epoch: num(d.epoch), chStats: isObj(d.chStats) ? d.chStats : {}, secStats: isObj(d.secStats) ? d.secStats : {} };
      });
    } else {
      // 舊版：累計統計整包視為「legacy」這台虛擬裝置
      out.dev = {};
      if (hasStats(p.chStats) || hasStats(p.secStats)) {
        out.dev.legacy = { epoch: 0, chStats: isObj(p.chStats) ? p.chStats : {}, secStats: isObj(p.secStats) ? p.secStats : {} };
      }
    }
    assignLegacyIds(out.history);
    const t = totalsFromDev(out.dev);
    out.chStats = t.ch; out.secStats = t.sec;
    return out;
  }

  /** 把本機剛新增（還沒有 id）的作答紀錄記到本裝置的計數器 */
  function recordNewEntries(p, devId, now) {
    now = now || Date.now();
    const R = num(p.resetAt);
    if (!isObj(p.dev)) p.dev = {};
    let d = p.dev[devId];
    if (!isObj(d) || num(d.epoch) !== R) d = p.dev[devId] = { epoch: R, chStats: {}, secStats: {} };
    let n = 0;
    (p.history || []).forEach(h => {
      if (!isObj(h) || h.id) return;
      h.id = 'n' + now.toString(36) + Math.random().toString(36).slice(2, 8);
      h.ts = Math.max(now, R + 1);
      addStats(d.chStats, h.chStats); addStats(d.secStats, h.secStats);
      n++;
    });
    p.v = 2;
    return n;
  }

  function mergeProgress(A, B) {
    const R = Math.max(num(A.resetAt), num(B.resetAt));
    const dev = {};
    new Set([...Object.keys(A.dev || {}), ...Object.keys(B.dev || {})]).forEach(id => {
      const c = [A.dev && A.dev[id], B.dev && B.dev[id]].filter(d => isObj(d) && num(d.epoch) === R);
      if (!c.length) return;
      dev[id] = {
        epoch: R,
        chStats: c.length > 1 ? maxStats(c[0].chStats, c[1].chStats) : maxStats(c[0].chStats, {}),
        secStats: c.length > 1 ? maxStats(c[0].secStats, c[1].secStats) : maxStats(c[0].secStats, {}),
      };
    });
    const byId = {};
    [...(A.history || []), ...(B.history || [])].forEach(h => {
      if (!isObj(h) || !h.id) return;
      if (R > 0 && !(num(h.ts) > R)) return;
      const prev = byId[h.id];
      if (!prev || canon(h) > canon(prev)) byId[h.id] = h;
    });
    const history = Object.values(byId)
      .sort((x, y) => (sortKey(y) - sortKey(x)) || (x.id < y.id ? 1 : x.id > y.id ? -1 : 0))
      .slice(0, HIST_CAP).map(clone);
    const t = totalsFromDev(dev);
    // 其他未知欄位：取兩邊聯集（衝突時取序列化較大者，確保交換律）
    const extra = {};
    [A, B].forEach(X => Object.keys(X).forEach(k => {
      if (['v', 'history', 'dev', 'resetAt', 'chStats', 'secStats', 'wrong', 'bm', 'resume', 'prefs', 'viewed'].includes(k)) return;
      if (!(k in extra) || canon(X[k]) > canon(extra[k])) extra[k] = clone(X[k]);
    }));
    return Object.assign(extra, { v: 2, history, dev, resetAt: R, chStats: t.ch, secStats: t.sec });
  }

  /** 錯題本 / 收藏
   *  每個項目有「建立時間」（錯題 since；收藏 date）。刪除時間晚於建立時間的項目視為已刪除；
   *  之後重新加入會有新的建立時間而保留。同一筆（建立時間相同）的副本合併時次數取最大。 */
  function normalizeTomb(x) {
    x = isObj(x) ? x : {};
    return { items: isObj(x.items) ? clone(x.items) : {}, del: isObj(x.del) ? clone(x.del) : {} };
  }
  function mergeTomb(A, B, sinceOf, lastField, isWrong) {
    A = normalizeTomb(A); B = normalizeTomb(B);
    const del = {};
    new Set([...Object.keys(A.del), ...Object.keys(B.del)]).forEach(k => {
      del[k] = Math.max(num(A.del[k]), num(B.del[k]));
    });
    const items = {};
    new Set([...Object.keys(A.items), ...Object.keys(B.items)]).forEach(k => {
      const c = [A.items[k], B.items[k]].filter(it => isObj(it) && (!(k in del) || sinceOf(it) > del[k]));
      if (!c.length) return;
      const top = Math.max(...c.map(sinceOf));
      const same = c.filter(it => sinceOf(it) === top);
      // 錯題的間隔複習（rvAt＝最後一次答錯或複習的時間）也算「較新」：以最後動過的那份為準
      const lastOf = it => Math.max(tsOf(it[lastField]), isWrong ? num(it.rvAt) : 0);
      same.sort((x, y) => (lastOf(y) - lastOf(x)) || (canon(y) > canon(x) ? 1 : canon(y) < canon(x) ? -1 : 0));
      const pick = clone(same[0]);
      if (isWrong) pick.count = Math.max(...same.map(it => num(it.count) || 1));
      items[k] = pick;
    });
    return { items, del };
  }
  const wrongSince = it => num(it.since);
  const bmSince = it => tsOf(it.date);

  /** 以時間戳記決定新舊（ts 相同時取序列化較大者） */
  function lww(a, b) {
    if (!isObj(a)) return isObj(b) ? clone(b) : undefined;
    if (!isObj(b)) return clone(a);
    if (num(a.ts) !== num(b.ts)) return clone(num(a.ts) > num(b.ts) ? a : b);
    return clone(canon(a) >= canon(b) ? a : b);
  }
  function mergeMapLww(A, B) {
    A = isObj(A) ? A : {}; B = isObj(B) ? B : {};
    const out = {};
    new Set([...Object.keys(A), ...Object.keys(B)]).forEach(k => {
      const v = lww(A[k], B[k]); if (v !== undefined) out[k] = v;
    });
    return out;
  }

  function normalizeDoc(d) {
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = {}; } }
    d = isObj(d) ? d : {};
    const p = normalizeProgress(d);
    p.wrong = normalizeTomb(d.wrong);
    p.bm = normalizeTomb(d.bm);
    p.resume = mergeMapLww(d.resume, {});
    p.prefs = mergeMapLww(d.prefs, {});
    p.viewed = Array.isArray(d.viewed) ? [...new Set(d.viewed.filter(v => typeof v === 'string'))].sort() : [];
    return p;
  }

  /** 完整文件合併（交換律、冪等） */
  function mergeDocs(a, b) {
    const A = normalizeDoc(a), B = normalizeDoc(b);
    const out = mergeProgress(A, B);
    out.wrong = mergeTomb(A.wrong, B.wrong, wrongSince, 'lastDate', true);
    out.bm = mergeTomb(A.bm, B.bm, bmSince, 'date', false);
    out.resume = mergeMapLww(A.resume, B.resume);
    out.prefs = mergeMapLww(A.prefs, B.prefs);
    out.viewed = [...new Set([...A.viewed, ...B.viewed])].sort();
    return out;
  }

  /** local 有、remote 沒有的紀錄數（登入合併時提示用） */
  function countLocalOnly(local, remote) {
    const L = normalizeDoc(local), R = normalizeDoc(remote);
    const rid = new Set(R.history.map(h => h.id));
    let n = L.history.filter(h => !rid.has(h.id)).length;
    n += Object.keys(L.wrong.items).filter(k => !(k in R.wrong.items)).length;
    n += Object.keys(L.bm.items).filter(k => !(k in R.bm.items)).length;
    return n;
  }

  /** 首次登入合併：舊版本機紀錄若與雲端毫無交集（未登入時做的），其累計統計改用獨立 id，避免取最大值時被吃掉 */
  function prepareFirstMerge(local, remote, devId) {
    const L = normalizeDoc(local), R = normalizeDoc(remote);
    if (L.dev.legacy && R.dev.legacy && L.history.length) {
      const rid = new Set(R.history.map(h => h.id));
      if (!L.history.some(h => rid.has(h.id))) {
        L.dev['legacy-' + devId] = L.dev.legacy;
        delete L.dev.legacy;
      }
    }
    return L;
  }

  const api = { HIST_CAP, canon, normalizeProgress, normalizeDoc, recordNewEntries, mergeDocs, countLocalOnly, prepareFirstMerge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SusSync = api;
})(typeof window !== 'undefined' ? window : globalThis);
