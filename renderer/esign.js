// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/* 관리대장 전자서명 (v2.5)
 * - 서명할 사람은 관리자가 등록하고, 등록할 때 "전자서명으로 하기로 한 약정"에 동의를 받아요(전자서명법 제3조②).
 * - 서명할 때: 내용 확인 체크 → 마우스·터치로 서명 그리기(매번 새로) → 개인 PIN.
 * - 서명 순간의 행 내용 지문(SHA-256)을 남겨서, 나중에 내용이 바뀌면 "서명 후 바뀜"으로 보여요.
 * - 서명 이력(signLog)은 지우는 기능이 없어요. 쌓이기만 해요.
 */
(function () {
  // ------------------------------------------------------------ SHA-256 (동기, 화면·인쇄에서 바로 쓰려고 직접 구현)
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(str) {
    const bytes = new TextEncoder().encode(String(str));
    const len = bytes.length, bitLen = len * 8;
    const n = ((len + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(n);
    m.set(bytes); m[len] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(n - 8, Math.floor(bitLen / 0x100000000)); dv.setUint32(n - 4, bitLen >>> 0);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64);
    const rot = (x, r) => (x >>> r) | (x << (32 - r));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rot(W[i - 15], 7) ^ rot(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rot(W[i - 2], 17) ^ rot(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
  }

  // ------------------------------------------------------------ 행 내용 지문
  const SKIP = new Set(['signs', 'updatedAt', 'createdAt']);
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => !SKIP.has(k)).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v == null ? '' : String(v));
  }
  /** 서식에 나오는 칸만 모아 지문을 만들어요(저장 시각 같은 건 빼요). */
  function contentOf(def, row) {
    const keys = (def.kind === 'document' ? def.docFields : def.fields).map((f) => f.key);
    const o = { id: row.id };
    for (const k of keys) o[k] = row[k] == null ? '' : row[k];
    if (def.kind === 'document') o.items = (row.items || []).map((it) => { const x = {}; for (const f of def.fields) x[f.key] = it[f.key] == null ? '' : it[f.key]; return x; });
    return o;
  }
  const contentHash = (def, row) => sha256(canon(contentOf(def, row)));
  const sealOf = (s) => sha256([s.contentHash, s.signerId, s.name, s.at, sha256(s.img || '')].join('|'));

  /** 'none' 서명 전 · 'ok' 유효 · 'changed' 서명 뒤 내용이 바뀜 · 'broken' 서명 기록이 손상됨 */
  function status(def, row) {
    const slot = def.esign && def.esign.slot;
    const s = slot && row && row.signs && row.signs[slot];
    if (!s) return { state: 'none' };
    if (sealOf(s) !== s.seal) return { state: 'broken', sign: s };
    if (contentHash(def, row) !== s.contentHash) return { state: 'changed', sign: s };
    return { state: 'ok', sign: s };
  }
  const fp = (s) => (s && s.seal ? s.seal.slice(0, 8) : '');
  function fmtAt(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function escH(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  const imgOk = (src) => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(String(src || ''));

  /** 인쇄용 서명 칸 HTML (이미지 + 서명 일시 + 지문 앞 8자리) */
  function printCell(def, row, text) {
    const st = status(def, row);
    const name = text ? `<div>${escH(text)}</div>` : '';
    if (st.state === 'ok' && imgOk(st.sign.img)) {
      return `<div class="sg">${name}<img src="${st.sign.img}" alt="서명"><small>${escH(fmtAt(st.sign.at))} · ${fp(st.sign)}</small></div>`;
    }
    if (st.state === 'changed' || st.state === 'broken') return `<div class="sg">${name}<small class="bad">서명 후 수정됨<br>(다시 서명 필요)</small></div>`;
    return text ? escH(text).replace(/\n/g, '<br>') : '';
  }
  /** 엑셀용 글자 */
  function xlsxText(def, row, text) {
    const st = status(def, row);
    if (st.state === 'ok') return `${text ? text + '\n' : ''}전자서명 ${fmtAt(st.sign.at)}\n지문 ${fp(st.sign)}`;
    if (st.state !== 'none') return `${text ? text + '\n' : ''}서명 후 수정됨(다시 서명 필요)`;
    return text || '';
  }

  // ------------------------------------------------------------ PIN (PBKDF2-SHA256)
  async function pinHash(pin, salt) {
    const enc = new TextEncoder();
    if (window.crypto && crypto.subtle) {
      const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, key, 256);
      return { algo: 'pbkdf2-150k', hash: Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('') };
    }
    let h = salt + pin; for (let i = 0; i < 5000; i++) h = sha256(h);
    return { algo: 'sha256-5k', hash: h };
  }
  function newSalt() { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); }
  const fails = {}; // 틀린 횟수(프로그램을 켜 둔 동안만)
  async function checkPin(signer, pin) {
    const f = fails[signer.id] || { n: 0, until: 0 };
    if (Date.now() < f.until) throw new Error(`PIN을 여러 번 틀려서 ${Math.ceil((f.until - Date.now()) / 60000)}분 동안 쉬어요.`);
    const h = await pinHash(String(pin || ''), signer.pin.salt);
    if (h.hash === signer.pin.hash) { delete fails[signer.id]; return true; }
    f.n++; if (f.n >= 5) { f.until = Date.now() + 5 * 60000; f.n = 0; }
    fails[signer.id] = f;
    return false;
  }
  const validPin = (p) => /^\d{6}$/.test(String(p || ''));

  const AGREEMENT_VER = '2026-12';
  const AGREEMENT = `이 학교의 정보업무 관리대장(정기 점검, 반출·입, 불용처리·재사용 확인서, 정보시스템 관리대장)의 확인·서명은 이 프로그램의 전자서명으로 하기로 해요.
전자서명은 ① 서명할 내용을 확인하고 ② "확인했어요"에 체크한 뒤 ③ 직접 서명을 그리고 ④ 본인만 아는 PIN을 넣는 방식이에요.
이렇게 한 서명은 종이에 직접 서명하거나 도장을 찍은 것과 같은 효력을 갖는 데 동의해요(전자서명법 제3조②: 당사자 간 약정으로 고른 전자서명).
PIN은 다른 사람에게 알려 주지 않고, 다른 사람의 이름으로 서명하지 않아요.`;

  // ------------------------------------------------------------ 화면
  let C = null; // { data(), modal, esc, persist, toast, render, fmtDate }
  const D = () => C.data();
  const signers = () => (D().signers || (D().signers = []));
  const log = (e) => (D().signLog || (D().signLog = [])).push(Object.assign({ at: new Date().toISOString() }, e));
  const activeSigners = () => signers().filter((s) => !s.disabled);
  const admins = () => activeSigners().filter((s) => s.isAdmin);

  function lastWrap() { const l = document.querySelectorAll('#modal-root .modal-wrap'); return l[l.length - 1]; }
  /** 모달의 주 버튼을 누르면 check()를 먼저 해서 통과할 때만 닫아요. */
  function guard(check) {
    const wrap = lastWrap();
    const btn = wrap && wrap.querySelector('.modal-foot .btn.primary');
    if (!btn) return;
    let pass = false, busy = false;
    btn.addEventListener('click', async (e) => {
      if (pass) return;
      e.stopPropagation(); e.preventDefault();
      if (busy) return; busy = true; btn.disabled = true;
      try {
        const msg = await check(wrap);
        if (msg) { C.toast(msg, true); return; }
        pass = true; btn.disabled = false; btn.click();
      } catch (er) { C.toast(String(er.message || er), true); }
      finally { busy = false; if (!pass) btn.disabled = false; }
    }, true);
  }

  function padHTML() {
    return `<div class="sigpad"><canvas width="560" height="200" aria-label="서명 그리는 곳"></canvas><div class="sigpad-bar"><span class="muted">이 칸에 마우스나 손가락으로 서명해요.</span><button type="button" class="btn sm ghost" data-sigclear>지우기</button></div></div>`;
  }
  function bindPad(wrap) {
    const cv = wrap.querySelector('.sigpad canvas');
    const ctx = cv.getContext('2d');
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b2a6b';
    let down = false, last = null, len = 0;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', (e) => { down = true; last = pt(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
    cv.addEventListener('pointermove', (e) => {
      if (!down) return; const p = pt(e);
      ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
      len += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p;
    });
    const up = () => { down = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    wrap.querySelector('[data-sigclear]').addEventListener('click', () => { ctx.clearRect(0, 0, cv.width, cv.height); len = 0; });
    return { drawn: () => len > 60, png: () => cv.toDataURL('image/png') };
  }

  /** 관리자 PIN 확인 모달 (통과하면 관리자 서명자 객체, 관리자가 없으면 null, 취소하면 false) */
  async function adminGate(title) {
    const list = admins();
    if (!list.length) return null;
    let who = false;
    const p = C.modal({ title, body: `<p>관리자 확인이 필요해요.</p>
      <div class="field"><label>관리자</label><select id="esAdm">${list.map((s) => `<option value="${s.id}">${C.esc(s.rank || '')} ${C.esc(s.name)}</option>`).join('')}</select></div>
      <div class="field"><label>관리자 PIN (숫자 6자리)</label><input id="esAdmPin" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>`,
    buttons: [{ label: '취소', value: false }, { label: '확인', value: true, primary: true }] });
    guard(async (w) => {
      const s = signers().find((x) => x.id === w.querySelector('#esAdm').value);
      if (!(await checkPin(s, w.querySelector('#esAdmPin').value))) return 'PIN이 맞지 않아요.';
      who = s; return '';
    });
    const r = await p;
    return r.value === true ? who : false;
  }

  async function register() {
    const by = await adminGate('서명할 사람 등록');
    if (by === false) return;
    let made = null;
    const p = C.modal({ title: '서명할 사람 등록', wide: true, body: `
      <p class="muted">서명할 선생님이 <b>직접</b> 이 PC 앞에서 약정을 읽고 PIN을 정해요.</p>
      <div class="grid2"><div class="field"><label>성명 <span class="req">*</span></label><input id="esName" autocomplete="off"></div>
      <div class="field"><label>직위·역할</label><input id="esRank" placeholder="예: 정보부장, 분임사이버보안담당관" autocomplete="off"></div></div>
      <div class="agree"><b>전자서명 약정</b><p>${C.esc(AGREEMENT).replace(/\n/g, '<br>')}</p></div>
      <label class="chk"><input type="checkbox" id="esAgree"> 위 약정을 읽었고 동의해요.</label>
      <div class="grid2"><div class="field"><label>PIN 정하기 (숫자 6자리)</label><input id="esPin1" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div>
      <div class="field"><label>PIN 한 번 더</label><input id="esPin2" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div></div>
      ${admins().length ? '' : '<p class="muted">처음 등록하는 사람이 <b>관리자</b>가 돼요. 관리자는 다른 사람을 등록하고 PIN을 초기화할 수 있어요.</p>'}`,
    buttons: [{ label: '취소', value: false }, { label: '등록', value: true, primary: true }] });
    guard(async (w) => {
      const name = w.querySelector('#esName').value.trim();
      const rank = w.querySelector('#esRank').value.trim();
      const p1 = w.querySelector('#esPin1').value, p2 = w.querySelector('#esPin2').value;
      if (!name) return '성명을 적어 주세요.';
      if (activeSigners().some((s) => s.name === name && s.rank === rank)) return '같은 이름·직위로 이미 등록돼 있어요.';
      if (!w.querySelector('#esAgree').checked) return '약정에 동의해야 등록할 수 있어요.';
      if (!validPin(p1)) return 'PIN은 숫자 6자리로 정해 주세요.';
      if (/^(\d)\1{5}$/.test(p1) || '0123456789'.includes(p1) || '9876543210'.includes(p1)) return '같은 숫자나 연속 숫자는 쓸 수 없어요.';
      if (p1 !== p2) return '두 PIN이 달라요.';
      const salt = newSalt();
      const now = new Date().toISOString();
      made = { id: 's_' + newSalt().slice(0, 12), name, rank, isAdmin: !admins().length, pin: Object.assign({ salt }, await pinHash(p1, salt)), agreement: { ver: AGREEMENT_VER, at: now, textHash: sha256(AGREEMENT) }, createdAt: now, by: by ? by.name : null };
      return '';
    });
    const r = await p;
    if (r.value !== true || !made) return;
    signers().push(made);
    log({ type: 'register', signerId: made.id, name: made.name, rank: made.rank, by: made.by, agreement: AGREEMENT_VER, admin: made.isAdmin });
    await C.persist();
    C.toast(`${made.name} 선생님을 등록했어요.`);
    C.render();
  }

  async function resetPin(id) {
    const s = signers().find((x) => x.id === id);
    if (!s) return;
    const by = await adminGate(`${s.name} 선생님 PIN 초기화`);
    if (by === false) return;
    let pinSet = null;
    const p = C.modal({ title: `${s.name} 선생님 새 PIN`, body: `<p>${C.esc(s.name)} 선생님이 직접 새 PIN을 넣어요. 예전 서명은 그대로 남아요.</p>
      <div class="grid2"><div class="field"><label>새 PIN (숫자 6자리)</label><input id="esPin1" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div>
      <div class="field"><label>한 번 더</label><input id="esPin2" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div></div>`,
    buttons: [{ label: '취소', value: false }, { label: '바꾸기', value: true, primary: true }] });
    guard(async (w) => {
      const p1 = w.querySelector('#esPin1').value, p2 = w.querySelector('#esPin2').value;
      if (!validPin(p1)) return 'PIN은 숫자 6자리로 정해 주세요.';
      if (/^(\d)\1{5}$/.test(p1) || '0123456789'.includes(p1) || '9876543210'.includes(p1)) return '같은 숫자나 연속 숫자는 쓸 수 없어요.';
      if (p1 !== p2) return '두 PIN이 달라요.';
      const salt = newSalt(); pinSet = Object.assign({ salt }, await pinHash(p1, salt)); return '';
    });
    const r = await p;
    if (r.value !== true || !pinSet) return;
    s.pin = pinSet;
    log({ type: 'pin-reset', signerId: s.id, name: s.name, by: by ? by.name : null });
    await C.persist();
    C.toast('PIN을 바꿨어요.');
    C.render();
  }

  /** 관리자 PIN을 잊어 관리자가 아무도 없을 때: 다른 등록자를 관리자로 지정 (이력에 남겨요) */
  async function toggleAdmin(id) {
    const s = signers().find((x) => x.id === id);
    if (!s) return;
    const by = await adminGate(s.isAdmin ? '관리자에서 빼기' : '관리자로 지정');
    if (by === false) return;
    if (s.isAdmin && admins().length <= 1) return C.toast('관리자는 한 명 이상 있어야 해요.', true);
    s.isAdmin = !s.isAdmin;
    log({ type: s.isAdmin ? 'admin-on' : 'admin-off', signerId: s.id, name: s.name, by: by ? by.name : null });
    await C.persist(); C.render();
  }

  async function disable(id) {
    const s = signers().find((x) => x.id === id);
    if (!s) return;
    if (s.isAdmin && admins().length <= 1) return C.toast('마지막 관리자는 뺄 수 없어요. 다른 사람을 먼저 관리자로 지정해요.', true);
    const by = await adminGate(`${s.name} 선생님 서명 끝내기`);
    if (by === false) return;
    s.disabled = new Date().toISOString(); s.isAdmin = false;
    log({ type: 'disable', signerId: s.id, name: s.name, by: by ? by.name : null });
    await C.persist(); C.toast('이제 이 선생님은 서명할 수 없어요. 예전 서명은 그대로 남아요.'); C.render();
  }

  function summaryHTML(def, row) {
    const keys = (def.kind === 'document' ? def.docFields : def.fields).filter((f) => !['mediaRef', 'mediaCheck'].includes(f.type));
    let h = '<table class="sumtab">' + keys.map((f) => `<tr><th>${C.esc(f.label)}</th><td>${C.esc(window.Fmt.display(def, f.key, row[f.key]))}</td></tr>`).join('');
    if (def.kind === 'document') h += `<tr><th>매체</th><td>${(row.items || []).map((it) => C.esc(`${it.kind || ''} · ${it.mgmtNo || it.serial || ''} · ${it.mediaType || ''} · ${it.method || ''}`)).join('<br>')}</td></tr>`;
    if (Array.isArray(row.checked)) h += `<tr><th>확인한 매체</th><td>${row.checked.length}개</td></tr>`;
    return h + '</table>';
  }

  async function sign(def, row) {
    if (!def.esign) return;
    const list = activeSigners();
    if (!list.length) {
      await C.modal({ title: '서명할 사람이 없어요', body: '<p><b>설정 · 백업 → 전자서명</b>에서 서명할 선생님을 먼저 등록해 주세요.</p>' });
      return;
    }
    const es = def.esign;
    const want = es.nameKey ? String(row[es.nameKey] || '').trim() : '';
    const pre = list.find((s) => s.name === want) || list[0];
    let pad = null, result = null;
    const p = C.modal({ title: `${es.label}`, wide: true, body: `
      <p>아래 내용을 확인하고 서명해요.</p>${summaryHTML(def, row)}
      <div class="field"><label>서명하는 사람</label><select id="esWho">${list.map((s) => `<option value="${s.id}" ${s === pre ? 'selected' : ''}>${C.esc(s.rank ? s.rank + ' ' : '')}${C.esc(s.name)}</option>`).join('')}</select>
      ${es.nameKey ? `<div class="help">고른 사람 이름이 "${C.esc((window.Fmt.fieldMap(def)[es.nameKey] || {}).label || '')}" 칸에 들어가요.</div>` : ''}</div>
      <label class="chk"><input type="checkbox" id="esOk"> 위 내용을 확인했어요.</label>
      ${padHTML()}
      <div class="field"><label>PIN (숫자 6자리)</label><input id="esPin" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>
      <p class="muted">서명하면 서명 그림, 일시, 내용 지문이 함께 남아요. 나중에 이 기록을 고치면 "서명 후 바뀜"으로 표시되고 다시 서명받아야 해요.</p>`,
    buttons: [{ label: '취소', value: false }, { label: '서명하기', value: true, primary: true }] });
    pad = bindPad(lastWrap());
    guard(async (w) => {
      if (!w.querySelector('#esOk').checked) return '"위 내용을 확인했어요"에 체크해 주세요.';
      if (!pad.drawn()) return '서명을 그려 주세요.';
      const s = signers().find((x) => x.id === w.querySelector('#esWho').value);
      if (!s || s.disabled) return '서명할 사람을 골라 주세요.';
      if (!validPin(w.querySelector('#esPin').value)) return 'PIN 6자리를 넣어 주세요.';
      if (!(await checkPin(s, w.querySelector('#esPin').value))) return 'PIN이 맞지 않아요. 5번 틀리면 5분 동안 쉬어요.';
      result = { s, img: pad.png() };
      return '';
    });
    const r = await p;
    if (r.value !== true || !result) return;
    const { s, img } = result;
    if (es.nameKey) row[es.nameKey] = s.name;
    const rec = { signerId: s.id, name: s.name, rank: s.rank || '', at: new Date().toISOString(), img, contentHash: contentHash(def, row) };
    rec.seal = sealOf(rec);
    const prev = row.signs && row.signs[es.slot];
    row.signs = Object.assign({}, row.signs, { [es.slot]: rec });
    log({ type: prev ? 'resign' : 'sign', ledger: def.id, rowId: row.id, slot: es.slot, signerId: s.id, name: s.name, contentHash: rec.contentHash, seal: rec.seal });
    await C.persist();
    C.toast(`서명했어요 · 지문 ${fp(rec)}`);
    C.render();
  }

  // 설정 화면 칸
  function settingsHTML() {
    const list = signers();
    const rows = list.map((s) => `<tr class="${s.disabled ? 'off' : ''}"><td>${C.esc(s.name)}${s.isAdmin ? ' <span class="pill ok">관리자</span>' : ''}${s.disabled ? ' <span class="pill">끝</span>' : ''}</td><td>${C.esc(s.rank || '')}</td><td>${C.esc(fmtAt(s.agreement && s.agreement.at))}</td>
      <td class="act">${s.disabled ? '' : `<button class="btn sm" data-es-reset="${s.id}">PIN 초기화</button><button class="btn sm ghost" data-es-admin="${s.id}">${s.isAdmin ? '관리자 빼기' : '관리자로'}</button><button class="btn sm ghost" data-es-off="${s.id}">서명 끝내기</button>`}</td></tr>`).join('');
    return `<section class="formcard narrow" id="esignSec">
      <h4 class="sub">전자서명</h4>
      <p>정기 점검, 반출·입, 불용처리·재사용 확인서, 정보시스템 관리대장의 서명 칸을 <b>프로그램 안에서</b> 서명해요. 서명할 선생님을 먼저 등록해요.</p>
      ${list.length ? `<div class="tablewrap"><table class="list"><thead><tr><th>성명</th><th>직위·역할</th><th>약정 동의</th><th class="act"></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">아직 등록한 사람이 없어요.</p>'}
      <div class="btnrow"><button class="btn primary" data-es-add>서명할 사람 등록</button><button class="btn" data-es-log>서명 이력 보기</button><button class="btn ghost" data-es-terms>약정 내용 보기</button></div>
      <details class="more"><summary>자세히</summary><dl class="qa">
        <dt>법적으로 효력이 있어요?</dt><dd>전자서명법 제3조②은 "당사자 간 약정으로 전자서명 방식을 고른 경우" 서명·기명날인의 효력을 인정해요. 등록할 때 받는 <b>약정 동의</b>가 그 근거예요.</dd>
        <dt>어떻게 본인임을 확인해요?</dt><dd>본인만 아는 PIN을 넣고, 서명을 매번 직접 그려요. PIN은 풀 수 없는 형태로만 저장해요.</dd>
        <dt>서명한 뒤에 내용을 고치면요?</dt><dd>서명할 때의 내용 지문과 달라지면 목록과 인쇄물에 <b>"서명 후 바뀜"</b>이 떠요. 다시 서명받으면 돼요.</dd>
        <dt>PIN을 잊었어요.</dt><dd>관리자가 <b>PIN 초기화</b>를 누르고, 그 선생님이 새 PIN을 정해요. 예전 서명은 그대로 남고, 누가 초기화했는지 이력에 남아요.</dd>
        <dt>한계가 있어요?</dt><dd>서명 일시는 이 PC 시계를 따라요. 지문은 실수로 고친 것을 알려 주지만, 기록 파일을 일부러 뜯어고치는 것까지 막지는 못해요. 공인인증서 수준의 본인 확인도 아니어서, 감사 대비가 필요한 학기말 결과는 K-에듀파인 결재를 함께 쓰는 걸 권해요. 구글 공유판에서는 서명하지 않아요.</dd>
      </dl></details>
    </section>`;
  }

  async function showLog() {
    const L = (D().signLog || []).slice(-300).reverse();
    const T = { register: '등록', sign: '서명', resign: '다시 서명', 'pin-reset': 'PIN 초기화', 'admin-on': '관리자 지정', 'admin-off': '관리자 해제', disable: '서명 끝내기' };
    const name = (id) => { const d = window.APP_DEF.LEDGERS.find((x) => x.id === id); return d ? d.menu : (id || ''); };
    await C.modal({ title: '서명 이력', wide: true, body: L.length ? `<p class="muted">이력은 지울 수 없어요. 최근 ${L.length}건이에요.</p><div class="tablewrap"><table class="list"><thead><tr><th>일시</th><th>일</th><th>대상</th><th>사람</th><th>지문</th></tr></thead><tbody>${
      L.map((e) => `<tr><td>${C.esc(fmtAt(e.at))}</td><td>${C.esc(T[e.type] || e.type)}</td><td>${C.esc(e.ledger ? name(e.ledger) : (e.by ? '처리: ' + e.by : ''))}</td><td>${C.esc(e.name || '')}</td><td>${C.esc(e.seal ? e.seal.slice(0, 8) : '')}</td></tr>`).join('')}</tbody></table></div>` : '<p>아직 이력이 없어요.</p>' });
  }

  function onClick(e) {
    const t = e.target.closest('[data-es-add],[data-es-log],[data-es-terms],[data-es-reset],[data-es-admin],[data-es-off],[data-sign]');
    if (!t || t.closest('.modal-wrap')) return false;
    e.preventDefault();
    const d = t.dataset;
    if (d.esAdd !== undefined) register();
    else if (d.esLog !== undefined) showLog();
    else if (d.esTerms !== undefined) C.modal({ title: '전자서명 약정', body: `<p>${C.esc(AGREEMENT).replace(/\n/g, '<br>')}</p><p class="muted">약정 판: ${AGREEMENT_VER}</p>` });
    else if (d.esReset) resetPin(d.esReset);
    else if (d.esAdmin) toggleAdmin(d.esAdmin);
    else if (d.esOff) disable(d.esOff);
    else if (d.sign) { const [lid, rid] = d.sign.split(':'); const def = window.APP_DEF.LEDGERS.find((x) => x.id === lid); const row = (D().ledgers[lid] || []).find((x) => x.id === rid); if (def && row) sign(def, row); }
    return true;
  }

  /** 대장 목록의 서명 칸 */
  function listCell(def, row) {
    const st = status(def, row);
    const key = `${def.id}:${row.id}`;
    if (st.state === 'ok') return `<span class="pill ok" title="${C.esc(fmtAt(st.sign.at))} · 지문 ${fp(st.sign)}">✓ ${C.esc(st.sign.name)}</span>`;
    if (st.state === 'changed' || st.state === 'broken') return `<span class="pill bad" title="서명한 뒤 내용이 바뀌었어요">서명 후 바뀜</span> <button class="btn sm" data-sign="${key}">다시 서명</button>`;
    return `<button class="btn sm" data-sign="${key}">서명</button>`;
  }

  window.ESign = {
    sha256, contentHash, status, printCell, xlsxText, fp, fmtAt, listCell, settingsHTML, onClick, sign, imgOk,
    init(ctx) { C = ctx; },
    AGREEMENT, AGREEMENT_VER,
  };
})();
