/* 정보업무 프로그램 화면 · © 2026 양쌤스튜디오 (https://yangssaem.com/) */
(function () {
  const { LEDGERS, DELETE_TABLE } = window.APP_DEF;
  let DEFS = Object.fromEntries(LEDGERS.map((d) => [d.id, d]));
  const { esc, fmtDate, pad } = window.Fmt;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  let DATA = null;
  let RELEASE_TOOLS = false; // 배포 담당자 도구는 --release-tools 로 켤 때만
  const CLOUD = !!(window.Store && window.Store.isCloud); // 구글 공유판으로 열었을 때
  const cloud = () => (DATA && DATA.cloud) || { access: {}, share: {} };
  /** 새로 설치한 PC는 대장 없이 시작해서 선생님이 서식으로 직접 만들어요(v2.6). 예전부터 쓰던 PC는 지침 대장 그대로예요. */
  const customMode = () => !CLOUD && DATA && DATA.settings.ledgerMode === 'custom';
  const customDefs = () => (CLOUD || !window.LedgerMaker ? [] : (DATA.customLedgers || []).map((x) => window.LedgerMaker.toDef(x)));
  /** 이 PC에 있는 모든 대장(숨긴 것 포함), 정한 순서대로 */
  function allLedgers() {
    const list = (customMode() ? [] : LEDGERS).concat(customDefs());
    const order = (DATA && DATA.settings.ledgerOrder) || [];
    const pos = (d) => { const i = order.indexOf(d.id); return i < 0 ? 1000 + list.indexOf(d) : i; };
    return list.slice().sort((a, b) => pos(a) - pos(b));
  }
  function rebuildDefs() { DEFS = Object.fromEntries(LEDGERS.concat(customDefs()).map((d) => [d.id, d])); }
  const isHidden = (id) => ((DATA && DATA.settings.hiddenLedgers) || []).includes(id);
  /** 화면에 보일 대장: 공유판에서는 내가 편집 권한을 받은 대장만, PC에서는 숨기지 않은 대장 */
  const visibleLedgers = () => (CLOUD ? LEDGERS.filter((d) => cloud().access[d.id]) : allLedgers().filter((d) => !isHidden(d.id)));
  let VIEW = { name: 'home' };
  const listState = {}; // 대장별 검색어·필터

  // ---------------------------------------------------------------- 공통 도구
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  function today(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function nowDT(d = new Date()) { return `${today(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  const rowsOf = (id) => DATA.ledgers[id] || (DATA.ledgers[id] = []);
  const isActive = (r) => !r.disposeDate;
  const activeRows = (id) => rowsOf(id).filter(isActive);
  async function persist() {
    try { await window.Store.save(DATA); } catch (e) { toast('저장하지 못했어요: ' + e.message, true); }
  }
  function toast(msg, bad) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.className = ''), 2600);
  }

  function registryLabel(defId, r) {
    if (defId === 'media') return `${r.mgmtNo || '(번호 없음)'} · ${r.mediaType || ''} · ${r.handler || ''}`;
    return `${r.serial || '(S/N 없음)'} · ${r.mediaType || ''}${r.source ? ' · ' + r.source : ''}`;
  }
  function findRegistry(ref) {
    if (!ref) return null;
    const [id, rid] = String(ref).split(':');
    const r = rowsOf(id).find((x) => x.id === rid);
    return r ? { defId: id, row: r } : null;
  }

  function options(f) {
    if (f.options === 'setting:depts') return DATA.settings.depts || [];
    return f.options || [];
  }

  function itemsOf(def) {
    return def.kind === 'document' ? rowsOf(def.id).flatMap((d) => d.items || []) : rowsOf(def.id);
  }
  function isItemField(def, key) { return def.kind === 'document' && def.fields.some((f) => f.key === key); }

  function remembered(def, key) {
    const src = isItemField(def, key) ? itemsOf(def) : rowsOf(def.id);
    const count = new Map();
    for (const r of src) {
      const v = (r[key] || '').toString().trim();
      if (v) count.set(v, (count.get(v) || 0) + 1);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map((x) => x[0]);
  }
  function lastValue(def, key) {
    const src = (isItemField(def, key) ? itemsOf(def) : rowsOf(def.id)).slice();
    const parents = rowsOf(def.id).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!isItemField(def, key)) {
      const hit = parents.find((r) => r[key]);
      return hit ? hit[key] : '';
    }
    for (const p of parents) { const it = (p.items || []).slice().reverse().find((i) => i[key]); if (it) return it[key]; }
    return src.length ? '' : '';
  }
  function resolveDefault(def, f) {
    const d = f.default;
    if (d == null) return '';
    if (d === 'today') return today();
    if (d === 'now') return nowDT();
    if (d === 'last') return lastValue(def, f.key);
    if (typeof d === 'string' && d.startsWith('setting:')) return DATA.settings[d.slice(8)] || lastValue(def, f.key) || '';
    if (typeof d === 'string' && d.startsWith('count:')) return activeRows(d.slice(6)).length;
    return d;
  }

  function nextMgmtNo(dept, exceptId) {
    if (!dept) return '';
    const re = new RegExp('^' + dept.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-일반-(\\d+)$');
    let max = 0;
    for (const r of rowsOf('media')) {
      if (r.id === exceptId) continue;
      const m = (r.mgmtNo || '').match(re);
      if (m) max = Math.max(max, +m[1]);
    }
    return `${dept}-일반-${pad(max + 1)}`;
  }

  // ---------------------------------------------------------------- 기간(학기·분기·월)
  function currentPeriod(date = new Date(), forceCycle) {
    const cycle = forceCycle || DATA.settings.cycle || 'semester';
    const y = date.getFullYear(), m = date.getMonth() + 1;
    const last = (yy, mm) => new Date(yy, mm, 0).getDate();
    if (cycle === 'month') return { label: `${m}월`, start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-${last(y, m)}` };
    if (cycle === 'quarter') {
      const q = Math.floor((m - 1) / 3), sm = q * 3 + 1, em = sm + 2;
      return { label: `${q + 1}분기`, start: `${y}-${pad(sm)}-01`, end: `${y}-${pad(em)}-${last(y, em)}` };
    }
    if (m >= 3 && m <= 8) return { label: `${y}학년도 1학기`, start: `${y}-03-01`, end: `${y}-08-31` };
    const sy = m >= 9 ? y : y - 1;
    return { label: `${sy}학년도 2학기`, start: `${sy}-09-01`, end: `${sy + 1}-02-${last(sy + 1, 2)}` };
  }
  const CYCLE_NAME = { semester: '학기', quarter: '분기', month: '달' };

  function inspectionStatus() {
    const p = currentPeriod();
    const inPeriod = rowsOf('inspect').filter((r) => r.date >= p.start && r.date <= p.end).sort((a, b) => b.date.localeCompare(a.date));
    const checked = new Set(inPeriod.flatMap((r) => r.checked || []));
    const all = [
      ...activeRows('media').map((r) => ({ key: 'media:' + r.id, defId: 'media', row: r })),
      ...activeRows('sep').map((r) => ({ key: 'sep:' + r.id, defId: 'sep', row: r })),
    ];
    return { period: p, records: inPeriod, unchecked: all.filter((x) => !checked.has(x.key)), total: all.length };
  }

  function daysSince(dt) {
    if (!dt) return 0;
    return Math.floor((Date.now() - new Date(dt).getTime()) / 86400000);
  }

  // ---------------------------------------------------------------- 모달
  function modal({ title, body, buttons, wide, read }) {
    return new Promise((resolve) => {
      const root = $('#modal-root');
      const wrap = document.createElement('div');
      wrap.className = 'modal-wrap';
      wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-v="__close" aria-label="닫기">✕</button></div>
        <div class="modal-body">${body}</div>
        <div class="modal-foot">${(buttons || [{ label: '확인', value: true, primary: true }]).map((b) =>
          `<button class="btn ${b.primary ? 'primary' : ''} ${b.danger ? 'danger' : ''}" data-v="${esc(String(b.value))}">${esc(b.label)}</button>`).join('')}</div>
      </div>`;
      root.appendChild(wrap);
      const done = (v) => {
        const checks = {};
        $$('input[type=checkbox][name]', wrap).forEach((c) => (checks[c.name] = c.checked));
        const values = read ? read(wrap) : null;
        wrap.remove();
        document.removeEventListener('keydown', onKey);
        resolve({ value: v, checks, values });
      };
      const onKey = (e) => { if (e.key === 'Escape') done(false); };
      document.addEventListener('keydown', onKey);
      // 바깥을 눌러 닫기는 누르기 시작한 곳도 바깥일 때만 (서명을 그리다 밖으로 나가도 닫히지 않게)
      let downOut = false;
      wrap.addEventListener('pointerdown', (e) => { downOut = e.target === wrap; });
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]');
        if (b && !b.closest('.modal-body')) {
          const v = b.dataset.v;
          done(v === '__close' || v === 'false' ? false : v === 'true' ? true : v);
        } else if (e.target === wrap && downOut) done(false);
      });
      const primary = $('.btn.primary', wrap);
      if (primary) primary.focus();
    });
  }
  async function confirmBox(title, msg, okLabel = '확인', danger) {
    const r = await modal({ title, body: `<p>${msg}</p>`, buttons: [{ label: '취소', value: false }, { label: okLabel, value: true, primary: !danger, danger }] });
    return r.value === true;
  }

  // ---------------------------------------------------------------- 메뉴
  function renderNav() {
    const sections = [];
    for (const d of visibleLedgers()) {
      let s = sections.find((x) => x.name === d.section);
      if (!s) sections.push((s = { name: d.section, items: [] }));
      s.items.push(d);
    }
    const cur = VIEW.name === 'ledger' || VIEW.name === 'form' ? VIEW.id : VIEW.name;
    let html = `<a href="#" data-go="home" class="${cur === 'home' ? 'on' : ''}">홈</a>`;
    for (const s of sections) {
      html += `<div class="nav-sec">${esc(s.name)}</div>`;
      for (const d of s.items) {
        const n = d.kind === 'document' ? rowsOf(d.id).length : d.registry ? activeRows(d.id).length : rowsOf(d.id).length;
        let badge = '';
        if (d.carry) { const out = rowsOf(d.id).filter((r) => r.outTime && !r.inTime).length; if (out) badge = `<span class="badge warn">${out} 반출 중</span>`; }
        else if (d.inspection) { const st = inspectionStatus(); if (!st.records.length && st.total) badge = '<span class="badge warn">점검 전</span>'; }
        else if (d.spycam) { const sp = currentPeriod(new Date(), 'semester'); if (!rowsOf(d.id).some((r) => r.date >= sp.start && r.date <= sp.end && (r.type || '').startsWith('자체'))) badge = '<span class="badge warn">점검 전</span>'; }
        html += `<a href="#" data-go="ledger:${d.id}" class="${cur === d.id ? 'on' : ''}"><span class="lab">${esc(d.menu)}<small>${esc(d.no)}</small></span>${badge || `<span class="cnt">${n}</span>`}</a>`;
      }
    }
    if (!CLOUD) html += `${customMode() && !visibleLedgers().length ? '' : '<div class="nav-sec"></div>'}<a href="#" data-lm-add class="nav-add">＋ 대장 추가</a>`;
    if (!CLOUD || cloud().isOwner) html += `<div class="nav-sec"></div><a href="#" data-go="settings" class="${cur === 'settings' ? 'on' : ''}">${CLOUD ? '설정 · 공유 권한' : '설정 · 백업'}</a>`;
    $('#nav').innerHTML = html;
    $('#schoolName').textContent = DATA.settings.schoolName || '학교명을 설정에서 적어 주세요';
    const sub = $('.top-sub'); if (sub) sub.textContent = customMode() ? '학교 업무 대장' : '저장매체 보안관리 대장';
  }

  function go(target) {
    if (target === 'home') VIEW = { name: 'home' };
    else if (target === 'settings') VIEW = { name: 'settings' };
    else if (target.startsWith('ledger:')) VIEW = { name: 'ledger', id: target.slice(7) };
    render();
  }

  function render() {
    renderNav();
    const main = $('#main');
    main.scrollTop = 0;
    if (CLOUD && (VIEW.name === 'ledger' || VIEW.name === 'form') && !cloud().access[VIEW.id]) VIEW = { name: 'home' };
    if (CLOUD && VIEW.name === 'settings' && !cloud().isOwner) VIEW = { name: 'home' };
    if ((VIEW.name === 'ledger' || VIEW.name === 'form') && !DEFS[VIEW.id]) VIEW = { name: 'home' };
    if (VIEW.name === 'home') main.innerHTML = CLOUD ? cloudHomeHTML() : customMode() ? customHomeHTML() : homeHTML();
    else if (VIEW.name === 'settings') return renderSettings(main);
    else if (VIEW.name === 'ledger') main.innerHTML = ledgerHTML(DEFS[VIEW.id]);
    else if (VIEW.name === 'form') return renderForm(main, DEFS[VIEW.id], VIEW.rowId, VIEW.preset);
  }

  // ---------------------------------------------------------------- 구글 공유판: 홈
  function openCloud(ledgerId) {
    const u = (DATA.settings.webUrl || '').trim();
    if (!/^https:\/\/script\.google\.com\//.test(u)) { toast('설정에서 공유판 주소(https://script.google.com/...)를 먼저 적어 주세요.', true); VIEW = { name: 'settings' }; return render(); }
    const url = ledgerId ? `${u}${u.includes('?') ? '&' : '?'}ledger=${ledgerId}` : u;
    if (window.api && window.api.openExternal) window.api.openExternal(url); else window.open(url, '_blank', 'noopener');
  }
  function cloudHomeHTML() {
    const c = cloud();
    const list = visibleLedgers();
    let html = `<div class="page-head"><div><h2>${c.isOwner ? '공유 대장' : '내가 고칠 수 있는 대장'}</h2><p class="muted">${esc(c.me || '')} 계정으로 들어왔어요 · 기록은 구글 시트에 저장돼요</p></div></div>`;
    if (c.start && !c.access[c.start]) {
      html += `<div class="banner warn"><span><b>이 대장을 열 권한이 없어요.</b> 링크를 보낸 관리자에게 이 구글 계정(${esc(c.me || '')})으로 수정 권한을 받아야 해요. 권한을 받았는데도 이 화면이 나오면 다른 구글 계정으로 로그인했는지 확인해 주세요.</span></div>`;
    }
    if (c.handover && c.handover.to === c.me && !c.isOwner) {
      html += `<div class="banner handover"><span><b>${esc(c.handover.from)}</b> 님이 이 계정(${esc(c.me)})에게 <b>정보업무 공유판 관리자</b>를 넘기려고 해요. 받으면 대장별 권한 주기·회수를 이 계정으로 해요.</span> <button class="btn sm primary" data-handover-accept>인계 받기</button></div>`;
    }
    if (!c.ownerSet) html += '<div class="banner warn"><span>관리자 설정이 아직 안 됐어요. 스크립트 편집기에서 <b>setup</b>을 한 번 실행해 주세요.</span></div>';
    if (!list.length) {
      html += `<div class="empty"><p>${c.isOwner ? '아직 공유 대장이 없어요. <b>설정 · 공유 권한</b>에서 공유할 대장을 만들어요.' : '지금 고칠 수 있는 대장이 없어요. 권한이 회수됐거나 아직 받지 않았어요.'}</p>${c.isOwner ? '<button class="btn primary" data-go="settings">공유 권한 설정</button>' : ''}</div>`;
      return html;
    }
    html += '<div class="cards">' + list.map((d) => `<section class="card"><div class="card-top"><h3>${esc(d.menu)}</h3><span class="pill">${rowsOf(d.id).length}건</span></div>
      <p class="muted">${esc(d.no)} · ${esc(d.title)}</p><div class="card-act"><button class="btn primary" data-new="${d.id}">새로 쓰기</button><button class="btn" data-go="ledger:${d.id}">목록 보기</button></div></section>`).join('') + '</div>';
    return html;
  }

  // ---------------------------------------------------------------- 구글 공유판: 권한 주기·회수 (관리자만)
  function shareLink(id) { const u = cloud().webUrl || DATA.settings.webUrl || ''; return u ? `${u}${u.includes('?') ? '&' : '?'}ledger=${id}` : ''; }
  function shareSectionHTML() {
    const c = cloud();
    let h = `<section class="formcard narrow" id="shareSec"><h4 class="sub">대장별 수정 권한 (카톡 링크)</h4>
      <p>대장마다 <b>구글 시트 하나</b>에 저장돼요. 아래에서 선생님의 <b>구글 계정 주소</b>로 권한을 주고, 복사한 링크를 카톡으로 보내요. 그 계정으로 로그인한 사람만 그 대장을 열고 고칠 수 있고, 링크가 다른 사람에게 넘어가도 열리지 않아요. 일이 끝나면 <b>회수</b>를 눌러요.</p>`;
    if (!c.webUrl) h += `<div class="field"><label>공유판 주소 (웹 앱 URL)</label><input id="webUrl" value="${esc(DATA.settings.webUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec"><div class="help">주소를 자동으로 못 찾을 때만 적어요. 배포할 때 나온 "웹 앱 URL"이에요.</div></div>`;
    h += '<table class="btable share"><thead><tr><th>대장</th><th>권한 받은 사람</th><th>링크·권한 주기</th></tr></thead><tbody>';
    for (const d of LEDGERS) {
      const sh = c.share[d.id];
      h += `<tr><td><b>${esc(d.menu)}</b><br><span class="muted">${esc(d.no)}</span></td>`;
      if (d.id === 'infosys') { h += '<td colspan="2" class="muted">정보시스템 현황은 비공개로 관리해요(서식 작성방법). 공유하지 않고 PC 프로그램에서만 써요.</td></tr>'; continue; }
      if (!sh) { h += `<td class="muted">공유 안 함</td><td><button class="btn sm" data-share-create="${d.id}">공유 대장으로 만들기</button></td></tr>`; continue; }
      if (sh.error) { h += `<td colspan="2" class="late">시트를 열 수 없어요: ${esc(sh.error)}</td></tr>`; continue; }
      const eds = sh.editors || [];
      h += `<td>${eds.length ? eds.map((e) => `<div class="ed"><span>${esc(e)}</span> <button class="btn sm ghost" data-revoke="${d.id}|${esc(e)}">회수</button></div>`).join('') : '<span class="muted">아직 없어요</span>'}</td>`;
      h += `<td><div class="inrow"><input type="email" placeholder="선생님 구글 주소" data-grant-email="${d.id}"><button class="btn sm primary" data-grant="${d.id}">권한 주기</button></div>
        <div class="inrow"><input readonly value="${esc(shareLink(d.id))}" data-linkbox="${d.id}"><button class="btn sm" data-copylink="${d.id}">링크 복사</button></div>
        <a class="muted" href="${esc(sh.url || '#')}" target="_blank" rel="noopener">구글 시트 열기</a></td></tr>`;
    }
    h += '</tbody></table>';
    h += `<h4 class="sub" style="margin-top:16px">PC 프로그램 기록 옮기기</h4><p>PC 프로그램에서 만든 <b>백업 파일(.json)</b>을 고르면, 공유 대장으로 만든 대장의 기록만 구글 시트로 옮겨요. 이미 있는 기록은 겹치지 않아요.</p>
      <div class="btnrow"><button class="btn" id="importPc">백업 파일에서 옮기기</button><button class="btn ghost" id="reloadCloud">새로 고침</button></div></section>`;
    h += handoverSectionHTML();
    return h;
  }
  function handoverSectionHTML() {
    const c = cloud();
    const hv = c.handover;
    let h = `<section class="formcard narrow" id="handoverSec"><h4 class="sub">담당자 인계 (관리자 구글 계정 바꾸기)</h4>
      <p>지금 관리자: <b>${esc(c.owner || c.me || '')}</b></p>
      <p>담당 기간이 끝나면 다음 담당자의 <b>구글 계정 주소</b>로 관리자를 넘겨요. 새 담당자가 공유판에 들어와 "인계 받기"를 눌러야 바뀌어요.</p>`;
    if (hv) {
      h += `<div class="banner handover"><span><b>${esc(hv.to)}</b> 님에게 인계 중이에요 (${esc(fmtDate((hv.at || '').slice(0, 10)))} 시작). 새 담당자에게 공유판 주소를 보내 "인계 받기"를 누르게 해 주세요.</span></div>
        <div class="inrow"><input readonly value="${esc(c.webUrl || DATA.settings.webUrl || '')}" id="hoLink"><button class="btn sm" id="hoCopy">공유판 주소 복사</button><button class="btn sm ghost" id="hoCancel">인계 취소</button></div>`;
    } else {
      h += `<ol class="mini"><li>아래에 새 담당자 구글 주소를 적고 <b>인계 시작</b>을 눌러요. 새 담당자가 모든 공유 대장의 편집자가 돼요.</li>
        <li>공유판 주소를 새 담당자에게 보내요.</li>
        <li>새 담당자가 홈의 <b>인계 받기</b>를 누르면 관리자가 바뀌어요. 이때 대장 시트를 <b>새 담당자 구글 드라이브로 옮길지</b> 골라요(권장). 권한을 받았던 선생님들은 그대로 유지돼요.</li>
        <li>인계가 끝나면 이 계정은 더 이상 권한을 주거나 회수할 수 없어요. PC 프로그램 기록은 <b>백업 파일</b>로 새 담당자 PC에 옮겨요.</li></ol>
        <div class="inrow"><input type="email" id="hoEmail" placeholder="새 담당자 구글 주소"><button class="btn sm primary" id="hoStart">인계 시작</button></div>`;
    }
    if ((c.history || []).length) h += `<p class="muted" style="margin-top:10px">인계 기록: ${c.history.map((x) => `${esc(fmtDate((x.at || '').slice(0, 10)))} ${esc(x.from)} → ${esc(x.to)}${x.moved ? ' (시트 옮김)' : ''}`).join(' · ')}</p>`;
    h += `<p class="muted">공유판 스크립트 자체는 처음 설치한 사람 계정에 있어요. 담당자가 바뀌면 script.google.com에서 이 프로젝트를 새 담당자와 <b>공유(편집자)</b>하거나, 새 담당자가 설치 안내대로 자기 계정에 새로 설치한 뒤 백업 파일로 기록을 옮겨요.</p></section>`;
    return h;
  }
  async function acceptHandover() {
    const c = cloud();
    const r = await modal({ title: '공유판 관리자 인계 받기', body: `<p><b>${esc(c.handover.from)}</b> 님에게서 관리자를 넘겨받아요. 받은 뒤에는 이 계정(${esc(c.me)})으로 대장별 권한을 주고 회수해요.</p>
      <label class="chk"><input type="checkbox" name="move" checked> 대장 시트를 <b>내 구글 드라이브로 옮기기</b>(권장) — 사본을 내 드라이브에 만들어 그 사본을 써요. 이전 담당자 계정이 없어져도 기록이 안전해요.</label>`,
      buttons: [{ label: '취소', value: false }, { label: '인계 받기', value: true, primary: true }] });
    if (r.value !== true) return;
    toast('인계받는 중이에요. 잠시만 기다려 주세요.');
    await cloudRun('관리자가 되었어요. 설정 · 공유 권한에서 대장별 권한을 확인해 주세요.', () => window.Store.call('acceptHandover', !!r.checks.move));
  }
  async function cloudRun(label, fn) {
    try { const st = await fn(); if (st && st.access) { const keepSettings = DATA.settings; DATA = await window.Store.load(); DATA.settings = Object.assign(DATA.settings, keepSettings); } toast(label); }
    catch (e) { toast('하지 못했어요: ' + (e.message || e), true); }
    render();
  }
  function copyText(text, box) {
    const done = () => toast('링크를 복사했어요. 카톡에 붙여 넣어 보내요.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { if (box) { box.select(); document.execCommand('copy'); done(); } });
    else if (box) { box.select(); document.execCommand('copy'); done(); }
  }
  async function shareClick(t) {
    const c = cloud();
    if (t.dataset.shareCreate) {
      const d = DEFS[t.dataset.shareCreate];
      if (!(await confirmBox('공유 대장으로 만들까요?', `<b>${esc(d.title)}</b>을(를) 구글 시트 하나로 만들어 관리자(이 계정)의 구글 드라이브에 저장해요. 그다음 권한을 준 사람만 이 대장을 고칠 수 있어요.`, '만들기'))) return;
      const { keys, labels } = window.Store.columnsOf(d);
      return cloudRun('공유 대장을 만들었어요.', () => window.Store.call('createLedger', d.id, d.title, keys, labels, []));
    }
    if (t.dataset.grant) {
      const id = t.dataset.grant;
      const email = ($(`[data-grant-email="${id}"]`).value || '').trim();
      if (!email) return toast('구글 계정 주소를 적어 주세요.', true);
      await cloudRun(`${email}에게 수정 권한을 줬어요. 링크를 복사해서 보내요.`, () => window.Store.call('grant', id, email));
      return;
    }
    if (t.dataset.revoke) {
      const [id, email] = t.dataset.revoke.split('|');
      if (!(await confirmBox('권한을 회수할까요?', `<b>${esc(email)}</b>은(는) 이제 <b>${esc(DEFS[id].menu)}</b>을(를) 열거나 고칠 수 없어요. 이미 적은 기록은 그대로 남아요.`, '회수', true))) return;
      return cloudRun('권한을 회수했어요.', () => window.Store.call('revoke', id, email));
    }
    if (t.dataset.copylink) {
      const link = shareLink(t.dataset.copylink);
      if (!link) return toast('공유판 주소를 먼저 적어 주세요.', true);
      return copyText(link, $(`[data-linkbox="${t.dataset.copylink}"]`));
    }
    void c;
  }
  async function importFromPc() {
    const txt = await window.Store.openText();
    if (!txt) return;
    let d;
    try { d = JSON.parse(txt); } catch (e) { return toast('백업 파일을 읽지 못했어요.', true); }
    if (!d || d.app !== 'infowork' || !d.ledgers) return toast('정보업무 프로그램 백업 파일이 아니에요.', true);
    const shared = Object.keys(cloud().access);
    let n = 0;
    const lines = [];
    for (const id of shared) {
      const have = new Set(rowsOf(id).map((r) => r.id));
      const add = (d.ledgers[id] || []).filter((r) => r && r.id && !have.has(r.id));
      if (add.length) { rowsOf(id).push(...add); n += add.length; lines.push(`${DEFS[id].menu} ${add.length}건`); }
    }
    if (!n) return toast('옮길 새 기록이 없어요. (공유 대장으로 만든 대장만 옮겨요)');
    if (!(await confirmBox('기록을 옮길까요?', `${lines.map(esc).join(', ')}을(를) 구글 시트로 옮겨요.`, '옮기기'))) { DATA = await window.Store.load(); return render(); }
    await persist();
    toast(`${n}건을 옮겼어요.`);
    render();
  }

  // ---------------------------------------------------------------- 홈
  // ---------------------------------------------------------------- 업데이트 (PC 프로그램만)
  let UPD = null; // 마지막 확인 결과
  let UPD_BUSY = '';
  function updateBoxHTML() {
    if (UPD_BUSY) return `<p><b>${esc(UPD_BUSY)}</b></p><div class="upd-bar"><span id="updBar" style="width:0%"></span></div>`;
    let h = '';
    if (!UPD) h = '<p class="muted">아직 확인하지 않았어요.</p>';
    else if (!UPD.ok) h = `<p class="muted">${esc(UPD.error)}</p>`;
    else if (UPD.hasUpdate) h = `<p>새 버전 <b>v${esc(UPD.latest)}</b>이 있어요.</p>${UPD.notes ? `<pre class="upd-notes">${esc(UPD.notes)}</pre>` : ''}`;
    else h = `<p>지금이 최신 버전이에요.${UPD.note ? ' ' + esc(UPD.note) : ''}</p>`;
    return h + `<div class="btnrow">${UPD && UPD.hasUpdate ? '<button class="btn primary" data-upd-do>지금 업데이트</button>' : ''}<button class="btn ${UPD && UPD.hasUpdate ? '' : 'primary'} upd-check" data-upd-check>↻ 업데이트 확인</button></div>`;
  }
  function updateBannerHTML() {
    if (!UPD || !UPD.hasUpdate || CLOUD) return '';
    return `<div class="banner update"><span>새 버전 <b>v${esc(UPD.latest)}</b>이 나왔어요. 기록은 그대로 두고 프로그램만 바꿔요.</span> <button class="btn sm primary" data-upd-do>업데이트</button></div>`;
  }
  function refreshUpdBox() { const b = $('#updBox'); if (b) b.innerHTML = updateBoxHTML(); }
  async function checkUpdate(quiet) {
    if (!window.api || !window.api.checkUpdate) return;
    UPD = await window.api.checkUpdate();
    if (!quiet) toast(UPD.ok ? (UPD.hasUpdate ? `새 버전 v${UPD.latest}이 있어요.` : '지금이 최신 버전이에요.') : UPD.error, !UPD.ok);
    if (VIEW.name === 'home' && UPD.hasUpdate) render(); else refreshUpdBox();
  }
  async function doUpdate() {
    if (!UPD || !UPD.hasUpdate || UPD_BUSY) return;
    const mb = UPD.size >= 1048576 ? ` (약 ${Math.round(UPD.size / 1048576)}MB)` : '';
    const ok = await confirmBox(`v${UPD.latest}로 업데이트할까요?`, `<p>새 설치 파일${esc(mb)}을 받아, 확인용 값이 맞는지 검사한 뒤 설치해요.</p>
      <ul class="mini"><li>설치 직전에 기록을 자동으로 한 번 더 백업해요.</li><li>프로그램이 잠깐 닫히고 설치 창이 떠요. 끝나면 <b>지금 실행하기</b>로 다시 열어요.</li><li>기록·설정·바탕화면 아이콘은 그대로예요.</li>${UPD.portable ? '<li>지금은 <b>바로 실행판</b>이에요. 업데이트하면 설치판으로 바뀌고, 같은 기록을 이어서 써요.</li>' : ''}</ul>
      <p class="muted">Windows가 "PC 보호" 창을 띄우면 <b>추가 정보 → 실행</b>을 눌러요.</p>`, '업데이트');
    if (!ok) return;
    await persist();
    UPD_BUSY = '새 버전을 받는 중이에요…';
    if (VIEW.name !== 'settings') { VIEW = { name: 'settings' }; render(); setTimeout(() => { const el = $('#updateSec'); if (el) el.scrollIntoView({ block: 'center' }); }, 50); } else refreshUpdBox();
    window.api.onUpdateProgress((p) => { const bar = $('#updBar'); if (bar) bar.style.width = p.pct + '%'; });
    try {
      await window.api.downloadUpdate();
      UPD_BUSY = '설치를 시작해요. 프로그램이 잠깐 닫혀요.'; refreshUpdBox();
      await window.api.installUpdate();
    } catch (e) {
      UPD_BUSY = ''; refreshUpdBox();
      toast('업데이트하지 못했어요: ' + (e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
    }
  }

  function homeHTML() {
    const s = DATA.settings;
    const st = inspectionStatus();
    const out = rowsOf('carry').filter((r) => r.outTime && !r.inTime).sort((a, b) => a.outTime.localeCompare(b.outTime));
    const over = Number(s.overdueDays) || 7;
    const recent = allLedgers().flatMap((d) => rowsOf(d.id).map((r) => ({ d, r }))).sort((a, b) => String(b.r.updatedAt).localeCompare(String(a.r.updatedAt))).slice(0, 6);
    let html = '<div class="page-head"><div><h2>오늘 챙길 일</h2><p class="muted">' + esc(fmtDate(today())) + ' · 점검 주기: ' + CYCLE_NAME[s.cycle || 'semester'] + '마다</p></div></div>';
    html += updateBannerHTML();

    const sizeMB = window.Store.sizeOf(DATA) / 1048576;
    if (sizeMB >= (Number(s.warnMB) || 10)) {
      html += `<div class="banner warn"><span>기록이 <b>${sizeMB.toFixed(1)}MB</b>로 많아졌어요 (알림 기준 ${esc(s.warnMB)}MB). <b>기록 정리</b>로 지난 기록을 대장별 엑셀 파일로 내보내고 지워 주세요.</span> <button class="btn sm" data-archive>기록 정리</button></div>`;
    }
    if (!s.managerName || !s.schoolName) {
      html += `<div class="banner"><span>처음이면 <b>설정</b>에서 학교명, 관리자(직급·성명), 분임사이버보안담당관 이름을 먼저 적어 주세요. 인쇄할 때 서식에 들어가요.</span> <button class="btn sm" data-go="settings">설정 열기</button></div>`;
    }

    html += '<div class="cards">';
    // 점검 카드
    const done = st.records.length > 0;
    html += `<section class="card ${st.total && st.unchecked.length ? 'attn' : 'ok'}">
      <div class="card-top"><h3>정기 점검 · ${esc(st.period.label)}</h3><span class="pill ${done ? 'ok' : 'warn'}">${done ? '점검함 ' + esc(fmtDate(st.records[0].date)) : '아직 안 함'}</span></div>
      <p class="muted">${esc(fmtDate(st.period.start))} ~ ${esc(fmtDate(st.period.end))} · 근거: 제7조② (3쪽)</p>`;
    if (!st.total) html += '<p>등록된 매체가 없어요. 먼저 매체를 등록해요.</p>';
    else if (!st.unchecked.length) html += `<p>등록된 매체 ${st.total}개를 이번 기간에 모두 확인했어요.</p>`;
    else {
      html += `<p><b>이번 ${CYCLE_NAME[s.cycle || 'semester']}에 점검 안 한 매체 ${st.unchecked.length}개</b> (전체 ${st.total}개)</p><ul class="mini">`;
      html += st.unchecked.slice(0, 8).map((x) => `<li><span class="tag">${x.defId === 'media' ? '휴대용' : '분리'}</span>${esc(registryLabel(x.defId, x.row))}</li>`).join('');
      if (st.unchecked.length > 8) html += `<li class="muted">외 ${st.unchecked.length - 8}개</li>`;
      html += '</ul>';
    }
    html += `<div class="card-act"><button class="btn primary" data-new="inspect">지금 점검하기</button></div></section>`;

    // 반출 카드
    html += `<section class="card ${out.some((r) => daysSince(r.outTime) >= over) ? 'attn' : ''}">
      <div class="card-top"><h3>반출하고 아직 안 돌아온 것</h3><span class="pill ${out.length ? 'warn' : 'ok'}">${out.length}건</span></div>
      <p class="muted">근거: 제7조③ (3쪽) · ${over}일 넘으면 빨갛게 보여요</p>`;
    if (!out.length) html += '<p>반출 중인 매체·장비가 없어요.</p>';
    else html += '<ul class="mini">' + out.map((r) => {
      const d = daysSince(r.outTime);
      return `<li class="${d >= over ? 'late' : ''}"><span>${esc(r.equipName || '')} ${esc(r.mgmtNo || '')} · ${esc(r.handler || '')} · ${esc(fmtDate(r.outTime))} (${d}일째)</span><button class="btn sm" data-return="${r.id}">반입 처리</button></li>`;
    }).join('') + '</ul>';
    html += `<div class="card-act"><button class="btn" data-new="carry">반출 기록하기</button></div></section>`;

    // 현황 카드
    const media = rowsOf('media'), sep = rowsOf('sep');
    html += `<section class="card">
      <div class="card-top"><h3>등록 현황</h3></div>
      <div class="stats">
        <div><b>${activeRows('media').length}</b><span>휴대용 사용 중</span></div>
        <div><b>${activeRows('sep').length}</b><span>분리 매체 보관 중</span></div>
        <div><b>${media.length - activeRows('media').length + sep.length - activeRows('sep').length}</b><span>불용·재사용 처리</span></div>
        <div><b>${activeRows('infosys').length}</b><span>정보시스템(IP) 장비</span></div>
      </div>
      <div class="card-act"><button class="btn" data-new="media">휴대용 매체 등록</button><button class="btn" data-new="sep">분리 저장매체 등록</button></div>
    </section>`;

    // 불법촬영카메라 점검 카드 (학기별 1회 정기 점검 권장, 운영 계획 Ⅳ-3)
    const sp = currentPeriod(new Date(), 'semester');
    const spRows = rowsOf('spycam').filter((r) => r.date >= sp.start && r.date <= sp.end).sort((a, b) => b.date.localeCompare(a.date));
    const spSelf = spRows.filter((r) => (r.type || '').startsWith('자체'));
    const spFound = spRows.filter((r) => r.action && r.action !== '해당 없음');
    html += `<section class="card ${spSelf.length && !spFound.length ? 'ok' : 'attn'}">
      <div class="card-top"><h3>불법촬영카메라 점검 · ${esc(sp.label)}</h3><span class="pill ${spSelf.length ? 'ok' : 'warn'}">${spSelf.length ? '자체 점검 ' + spSelf.length + '회' : '아직 안 함'}</span></div>
      <p class="muted">정기 점검 학기마다 1번(불시) 권장 · 화장실·샤워실·탈의실 필수 · 근거: 운영 계획 Ⅳ-3 (4~5쪽)</p>`;
    html += spRows.length ? `<p>이번 학기 점검 ${spRows.length}회 · 마지막 ${esc(fmtDate(spRows[0].date))} ${esc(spRows[0].type || '')}</p>` : '<p>이번 학기에 적은 점검 기록이 없어요.</p>';
    if (spFound.length) html += `<ul class="mini"><li class="late">발견·조치 기록 ${spFound.length}건이 있어요. 교육청·경찰서 신고를 마쳤는지 확인해요.</li></ul>`;
    if (new Date().getMonth() === 11) html += '<p><b>12월</b>: 올해 점검 결과를 자료집계시스템으로 내요 (Ⅳ-4, 6쪽).</p>';
    html += `<div class="card-act"><button class="btn primary" data-new="spycam">점검 기록하기</button></div></section>`;

    // 직접 만든 대장 (예전부터 쓰던 PC에서도 서식으로 대장을 더할 수 있어요)
    html += myLedgersCardHTML(customDefs().filter((d) => !isHidden(d.id)), '우리 학교 대장');

    // 최근 기록
    html += '<section class="card"><div class="card-top"><h3>최근 기록</h3></div>';
    if (!recent.length) html += '<p class="muted">아직 기록이 없어요.</p>';
    else html += '<ul class="mini">' + recent.map(({ d, r }) => `<li><a href="#" data-edit="${d.id}:${r.id}"><span class="tag">${esc(d.tag || d.no.replace(' 서식', ''))}</span>${esc(rowTitle(d, r))}</a><span class="muted">${esc(fmtDate((r.updatedAt || '').slice(0, 10)))}</span></li>`).join('') + '</ul>';
    html += '</section></div>';

    html += `<details class="how"><summary>이 프로그램은 이렇게 써요</summary><ol>
      <li>USB·외장하드를 새로 쓰기 시작하면 <b>휴대용 매체 등록</b>(제1호)에 적어요. 관리번호가 자동으로 붙어요.</li>
      <li>PC를 고치거나 바꾸면서 떼어 낸 하드·SSD는 <b>분리 저장매체 등록</b>(제3호)에 적어요.</li>
      <li>${CYCLE_NAME[s.cycle || 'semester']}마다 <b>정기 점검</b>(제4호)을 해요. 수량은 자동으로 세어 주고, 실제로 본 매체에 체크만 하면 돼요.</li>
      <li>학교 밖으로 가져갈 때는 <b>반출·입</b>(제5호)에 적고, 돌아오면 "반입 처리"를 눌러요.</li>
      <li>버리거나 지워서 다시 쓸 때는 <b>확인서</b>(제7호·제8호)를 써요. 저장하면 등록 대장에 일자·방법이 자동으로 적혀요.</li>
      <li>PC·프린터·서버를 들이거나 IP를 바꾸면 <b>정보시스템(IP) 관리</b>에 적어요. 같은 IP가 있으면 알려 줘요.</li>
      <li>불법촬영카메라를 점검하면 <b>불법촬영카메라 점검</b>에 적어요. 학기마다 1번 정기 점검을 권해요.</li>
      <li>대장마다 <b>인쇄·내보내기</b>를 누르면 종이 서식과 같은 모양으로 인쇄하거나 PDF·엑셀로 저장할 수 있어요.</li>
      <li>가끔 <b>설정 · 백업</b>에서 백업 파일을 만들어 두세요. PC를 바꿀 때 그 파일 하나로 옮겨요.</li></ol></details>`;
    return html;
  }

  // ---------------------------------------------------------------- 홈 (새로 설치: 직접 만든 대장)
  function myLedgersCardHTML(list, head) {
    let h = `<section class="card my-ledgers"><div class="card-top"><h3>${esc(head)}</h3><button class="btn sm" data-lm-add>＋ 대장 추가</button></div>`;
    if (!list.length) h += '<p class="muted">학교에서 쓰는 대장 서식(엑셀·한글)을 넣으면 대장이 생겨요.</p>';
    else h += '<ul class="mini">' + list.map((d) => {
      const rows = rowsOf(d.id);
      const last = rows.map((r) => String(r.updatedAt || '')).sort().pop();
      return `<li><a href="#" data-go="ledger:${d.id}"><b>${esc(d.title)}</b></a><span class="muted">${rows.length}건${last ? ' · 마지막 ' + esc(fmtDate(last.slice(0, 10))) : ''}</span><button class="btn sm primary" data-new="${d.id}">새로 쓰기</button></li>`;
    }).join('') + '</ul>';
    return h + '</section>';
  }
  function customHomeHTML() {
    const s = DATA.settings;
    const list = visibleLedgers();
    let html = `<div class="page-head"><div><h2>${list.length ? '내 대장' : '대장 만들기'}</h2><p class="muted">${esc(fmtDate(today()))}</p></div></div>`;
    html += updateBannerHTML();
    const sizeMB = window.Store.sizeOf(DATA) / 1048576;
    if (sizeMB >= (Number(s.warnMB) || 10)) html += `<div class="banner warn"><span>기록이 <b>${sizeMB.toFixed(1)}MB</b>로 많아졌어요 (알림 기준 ${esc(s.warnMB)}MB). <b>기록 정리</b>로 지난 기록을 대장별 엑셀 파일로 내보내고 지워 주세요.</span> <button class="btn sm" data-archive>기록 정리</button></div>`;
    if (!list.length) {
      const hiddenN = allLedgers().length;
      html += `<div class="start-box"><h3>학교에서 쓰는 대장 서식을 넣어 주세요</h3>
        <p>학교마다 관리하는 대장과 서식이 달라서, 이 프로그램은 <b>빈 상태</b>로 시작해요. 쓰고 있는 대장 서식 파일을 넣으면 표의 <b>제목</b>과 <b>칸 이름</b>을 읽어 대장을 만들어 줘요.</p>
        ${window.LedgerMaker ? window.LedgerMaker.dropHTML(true) : ''}
        <ol class="mini steps"><li>서식 파일을 넣어요 (엑셀 .xlsx, 한글 .hwp·.hwpx).</li><li>읽어 온 칸 이름과 종류(글·날짜·숫자·고르기·서명)를 확인하고 고쳐요.</li><li>[대장 만들기]를 누르면 왼쪽 메뉴에 대장이 생겨요. [새로 쓰기]로 서식 모양 그대로 적고, 인쇄·PDF·엑셀로 뽑아요.</li></ol>
        ${hiddenN ? `<p class="muted">숨긴 대장이 ${hiddenN}개 있어요. <a href="#" data-go="settings">설정 → 대장 관리</a>에서 다시 보이게 할 수 있어요.</p>` : ''}</div>`;
      return html;
    }
    if (!s.schoolName) html += `<div class="banner"><span>처음이면 <b>설정</b>에서 학교명과 관리자(직급·성명)를 적어 주세요. 인쇄할 때 서식에 들어가요.</span> <button class="btn sm" data-go="settings">설정 열기</button></div>`;
    html += '<div class="cards">' + myLedgersCardHTML(list, '내 대장');
    const recent = list.flatMap((d) => rowsOf(d.id).map((r) => ({ d, r }))).sort((a, b) => String(b.r.updatedAt).localeCompare(String(a.r.updatedAt))).slice(0, 8);
    html += '<section class="card"><div class="card-top"><h3>최근 기록</h3></div>';
    html += recent.length ? '<ul class="mini">' + recent.map(({ d, r }) => `<li><a href="#" data-edit="${d.id}:${r.id}"><span class="tag">${esc(d.menu)}</span>${esc(rowTitle(d, r))}</a><span class="muted">${esc(fmtDate((r.updatedAt || '').slice(0, 10)))}</span></li>`).join('') + '</ul>' : '<p class="muted">아직 기록이 없어요.</p>';
    html += '</section>';
    html += `<section class="card"><div class="card-top"><h3>대장 더 넣기</h3></div>${window.LedgerMaker ? window.LedgerMaker.dropHTML(false) : ''}</section></div>`;
    html += `<details class="how"><summary>이 프로그램은 이렇게 써요</summary><ol>
      <li>왼쪽 아래 <b>＋ 대장 추가</b>나 홈의 넣는 곳에 학교 대장 서식(엑셀·한글)을 넣어요. 칸 이름을 읽어 대장을 만들어요.</li>
      <li>대장을 누르고 <b>새로 쓰기</b>를 누르면 서식과 같은 표가 나와요. 파란 줄에 적고 저장해요.</li>
      <li><b>인쇄 · PDF · 엑셀</b>로 서식 모양 그대로 뽑아 서명하거나 보관해요.</li>
      <li>예전에 엑셀로 적던 기록은 대장 화면의 <b>옛 기록 불러오기</b>로 한 번에 옮겨요.</li>
      <li>칸을 고치거나 대장을 숨기려면 <b>설정 → 대장 관리</b>에서 해요. 넣은 원본 서식도 거기서 다시 열 수 있어요.</li>
      <li>가끔 <b>설정 · 백업</b>에서 백업 파일을 만들어 두세요. 직접 만든 대장과 원본 서식도 백업 파일에 같이 들어가요.</li></ol></details>`;
    return html;
  }

  function rowTitle(def, r) {
    if (def.kind === 'document') return `${fmtDate(r.confirmDate)} 확인서 (${(r.items || []).length}점)`;
    if (def.id === 'media') return `${r.mgmtNo || ''} ${r.mediaType || ''}`;
    if (def.id === 'sep') return `${r.serial || ''} ${r.mediaType || ''}`;
    if (def.id === 'inspect') return `${fmtDate(r.date)} 점검 (이상 ${r.abnormal || '-'})`;
    if (def.id === 'carry') return `${r.equipName || ''} ${r.mgmtNo || ''} ${r.reason || ''}`;
    if (def.id === 'infosys') return `${r.mgmtNo || r.kind || ''} ${r.mgmtNo ? r.kind || '' : ''} ${r.ip || ''}`.replace(/\s+/g, ' ').trim();
    if (def.id === 'spycam') return `${fmtDate(r.date)} ${r.type || ''} (${r.action || '-'})`;
    if (def.custom) return def.fields.slice(0, 3).map((f) => window.Fmt.display(def, f.key, r[f.key])).filter(Boolean).join(' · ') || '(빈 기록)';
    return String(r[def.titleKey] || '');
  }

  // ---------------------------------------------------------------- 대장 목록
  function basisHTML(def) {
    if (def.custom) {
      const f = def.form;
      return `<div class="basis"><p>${esc(def.summary)}</p><p>칸: ${def.print.columns.map((c) => esc((c.group ? c.group + ' ' : '') + c.label.replace(/\n/g, ' '))).join(' · ')}</p>
        <p>${f ? `원본 서식: <b>${esc(f.name)}</b>${f.kept ? '' : ' <span class="muted">(5MB가 넘어 보관하지 않았어요)</span>'}` : '원본 서식 없음'}</p>
        <div class="btnrow">${f && f.kept ? `<button class="btn sm" data-lm-open="${def.id}">원본 서식 열기</button>` : ''}<button class="btn sm" data-lm-edit="${def.id}">칸 고치기</button><button class="btn sm ghost" data-lm-replace="${def.id}">서식 바꾸기</button></div></div>`;
    }
    let h = `<div class="basis"><p>${esc(def.summary)}</p><table class="btable"><thead><tr><th>근거</th><th>쪽</th><th>쉽게 말하면</th></tr></thead><tbody>`;
    h += def.basis.map((b) => `<tr><td class="nowrap">${esc(b[0])}</td><td class="nowrap">${esc(b[1])}</td><td>${esc(b[2])}</td></tr>`).join('');
    h += '</tbody></table>';
    if (def.deleteTable) h += deleteTableHTML(def.deleteTable);
    h += `<p class="src">출처: ${esc(window.Fmt.srcOf(def))}. ${esc(def.srcNote || '쪽 번호는 지침 전문 목차 기준이에요.')}</p></div>`;
    return h;
  }
  function deleteTableHTML(t) {
    return `<div class="deltable"><h4>${esc(t.title)}</h4><table class="btable"><thead><tr>${t.head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${
      t.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td class="${c === '물리적 파괴' ? 'red' : ''}">${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')
    }</tbody></table><p class="muted">${esc(t.note)}</p></div>`;
  }

  function ledgerFilters(def) {
    if (def.registry) return [['active', '사용 중'], ['ended', '사용 끝'], ['all', '전체']];
    if (def.carry) return [['out', '반출 중'], ['all', '전체']];
    return [['all', '전체']];
  }

  function filteredRows(def) {
    const st = listState[def.id] || (listState[def.id] = { q: '', filter: ledgerFilters(def)[def.carry ? 1 : 0][0] });
    let rows = rowsOf(def.id).slice();
    if (st.filter === 'active') rows = rows.filter(isActive);
    if (st.filter === 'ended') rows = rows.filter((r) => !isActive(r));
    if (st.filter === 'out') rows = rows.filter((r) => r.outTime && !r.inTime);
    if (st.q) {
      const q = st.q.toLowerCase();
      rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
    }
    const k = window.Fmt.sortKey(def);
    rows.sort((a, b) => String(b[k] || '').localeCompare(String(a[k] || '')) || String(b.createdAt).localeCompare(String(a.createdAt)));
    return rows;
  }

  function cellValue(def, r, key) {
    if (key === '_items') {
      const it = r.items || [];
      const a = it.filter((x) => x.kind === '불용처리').length, b = it.filter((x) => x.kind === '재사용').length;
      return `${it.map((x) => x.mgmtNo || x.serial).filter(Boolean).join(', ')}${it.length ? ` (불용 ${a} · 재사용 ${b})` : ''}`;
    }
    return window.Fmt.display(def, key, r[key]);
  }

  function ledgerHTML(def) {
    const st = listState[def.id] || (filteredRows(def), listState[def.id]);
    const rows = filteredRows(def);
    const fm = window.Fmt.fieldMap(def);
    const label = (k) => (k === '_items' ? '매체' : (fm[k] && fm[k].label) || k);
    let h = `<div class="page-head"><div><div class="formno">${esc(def.no)}</div><h2>${esc(def.title)}</h2></div>
      <div class="head-act">${def.kind === 'ledger' ? `<button class="btn" data-import="${def.id}" title="예전 대장(엑셀)에서 기록을 불러와요">옛 기록 불러오기</button>` : ''}<button class="btn" data-preview="${def.id}">인쇄 · PDF · 엑셀</button><button class="btn primary" data-new="${def.id}">새로 쓰기</button></div></div>`;
    if (!CLOUD && (DATA.settings.cloudLedgers || []).includes(def.id)) h += `<div class="banner"><span>이 대장은 <b>구글 공유판</b>에서 함께 관리해요. 다른 선생님이 적은 기록은 공유판에 있어요.</span> <button class="btn sm" data-opencloud="${def.id}">공유판에서 열기</button></div>`;
    h += `<details class="guide" ${rowsOf(def.id).length ? '' : 'open'}><summary>${def.custom ? '이 대장 정보 · 원본 서식 · 칸 고치기' : '작성법과 근거 (조문·쪽)'}</summary>${basisHTML(def)}</details>`;
    h += `<div class="toolbar"><div class="seg">${ledgerFilters(def).map(([v, l]) => `<button class="${st.filter === v ? 'on' : ''}" data-filter="${v}">${l}</button>`).join('')}</div>
      <input type="search" id="q" placeholder="검색 (관리번호, 이름, 사유…)" value="${esc(st.q)}"><span class="muted">${rows.length}건</span></div>`;
    if (!rows.length) {
      h += `<div class="empty"><p>${rowsOf(def.id).length ? '조건에 맞는 기록이 없어요.' : '아직 기록이 없어요.'}</p><button class="btn primary" data-new="${def.id}">첫 기록 쓰기</button></div>`;
      return h;
    }
    h += '<div class="tablewrap"><table class="list"><thead><tr>';
    if (def.registry) h += '<th>상태</th>';
    const ES = def.esign && !CLOUD && window.ESign;
    h += def.listColumns.map((k) => `<th>${esc(label(k))}</th>`).join('') + (ES ? '<th>서명</th>' : '') + '<th class="act"></th></tr></thead><tbody>';
    for (const r of rows) {
      h += `<tr data-row="${r.id}">`;
      if (def.registry) h += `<td>${isActive(r) ? '<span class="pill ok">사용 중</span>' : '<span class="pill">사용 끝</span>'}</td>`;
      h += def.listColumns.map((k) => `<td>${esc(cellValue(def, r, k))}</td>`).join('');
      if (ES) h += `<td class="signcell">${window.ESign.listCell(def, r)}</td>`;
      h += '<td class="act">';
      if (def.carry && r.outTime && !r.inTime) h += `<button class="btn sm primary" data-return="${r.id}">반입 처리</button>`;
      if (def.kind === 'document') h += `<button class="btn sm" data-print-doc="${r.id}">인쇄</button>`;
      h += `<button class="btn sm" data-edit="${def.id}:${r.id}">수정</button><button class="btn sm ghost" data-del="${r.id}">삭제</button></td></tr>`;
    }
    h += '</tbody></table></div>';
    return h;
  }

  // ---------------------------------------------------------------- 입력 폼
  function fieldHTML(def, f, value, scope, compact) {
    const id = `f_${scope}_${f.key}_${Math.random().toString(36).slice(2, 7)}`;
    const req = f.required ? '<span class="req">*</span>' : '';
    const v = value == null ? '' : value;
    let input = '';
    let dl = '';
    const remember = f.remember ? remembered(def, f.key) : [];
    if (f.type === 'textarea') input = `<textarea id="${id}" data-key="${f.key}" rows="2">${esc(v)}</textarea>`;
    else if (f.type === 'date') input = `<div class="inrow"><input id="${id}" type="date" data-key="${f.key}" value="${esc(v)}"><button type="button" class="btn sm ghost" data-today="${id}">오늘</button></div>`;
    else if (f.type === 'datetime') input = `<div class="inrow"><input id="${id}" type="datetime-local" data-key="${f.key}" value="${esc(v)}"><button type="button" class="btn sm ghost" data-now="${id}">지금</button>${v ? '' : ''}</div>`;
    else if (f.type === 'number') input = `<input id="${id}" type="number" min="0" data-key="${f.key}" value="${esc(v)}">`;
    else if (f.type === 'select' && !f.allowCustom) {
      input = `<select id="${id}" data-key="${f.key}">${f.required ? '' : '<option value=""></option>'}${options(f).map((o) => `<option ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else if (f.type === 'select' || f.remember) {
      const list = [...new Set([...(f.type === 'select' ? options(f) : []), ...remember])];
      input = `<input id="${id}" data-key="${f.key}" value="${esc(v)}" list="${id}_dl" autocomplete="off" ${f.type === 'select' ? 'class="combo" placeholder="목록에서 고르거나 직접 입력"' : ''}>`;
      dl = `<datalist id="${id}_dl">${list.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>`;
    } else if (f.type === 'mediaRef') {
      const opts = f.registries.flatMap((rid) => rowsOf(rid).filter((r) => !f.activeOnly || isActive(r) || `${rid}:${r.id}` === v)
        .map((r) => `<option value="${rid}:${r.id}" ${`${rid}:${r.id}` === v ? 'selected' : ''}>${f.registries.length > 1 ? (rid === 'media' ? '[휴대용] ' : '[분리] ') : ''}${esc(registryLabel(rid, r))}${isActive(r) ? '' : ' (사용 끝)'}</option>`));
      input = `<select id="${id}" data-key="${f.key}" data-fill='${esc(JSON.stringify(f.fill || {}))}'><option value="">— 직접 입력 —</option>${opts.join('')}</select>`;
    } else if (f.type === 'mediaCheck') {
      const sel = new Set(Array.isArray(v) ? v : []);
      const all = [...activeRows('media').map((r) => ['media', r]), ...activeRows('sep').map((r) => ['sep', r])];
      input = all.length
        ? `<div class="checks" data-key="${f.key}" data-type="mediaCheck"><div class="checks-act"><button type="button" class="btn sm" data-checkall>모두 체크</button><button type="button" class="btn sm ghost" data-checknone>모두 해제</button><span class="muted" data-checkcount></span></div>` +
          all.map(([rid, r]) => `<label class="chk"><input type="checkbox" value="${rid}:${r.id}" ${sel.has(`${rid}:${r.id}`) ? 'checked' : ''}><span class="tag">${rid === 'media' ? '휴대용' : '분리'}</span>${esc(registryLabel(rid, r))}${r.note || r.place ? `<span class="muted"> · ${esc(r.place || r.note)}</span>` : ''}</label>`).join('') + '</div>'
        : '<div class="muted">등록된 매체가 없어요.</div>';
    } else input = `<input id="${id}" data-key="${f.key}" value="${esc(v)}" autocomplete="off">`;
    if (compact) {
      const ph = `placeholder="${esc(f.label)}${f.required ? ' *' : ''}"`;
      input = input.replace(/placeholder="[^"]*"/, '').replace(/<(input|textarea)(?![^>]*type="(?:date|datetime-local|checkbox)")/, `<$1 ${ph}`);
      return `<div class="field cell" data-field="${f.key}" title="${esc(f.label)}${f.help ? ' — ' + esc(f.help) : ''}">${input}${dl}</div>`;
    }
    return `<div class="field ${f.type === 'textarea' || f.type === 'mediaCheck' ? 'wide' : ''}" data-field="${f.key}"><label for="${id}">${esc(f.label)}${req}</label>${input}${dl}${f.help ? `<div class="help">${esc(f.help)}</div>` : ''}</div>`;
  }

  function itemCardHTML(def, item, n) {
    return `<div class="item"><div class="item-head"><b>${n}</b><button type="button" class="btn sm ghost" data-item-del>빼기</button></div><div class="grid">${def.fields.map((f) => fieldHTML(def, f, item ? item[f.key] : resolveDefault(def, f), 'it')).join('')}</div></div>`;
  }


  // ---------------------------------------------------------------- 서식 모양 입력 (종이 대장처럼 표 안에 바로 적기)
  const tplKeys = (tpl) => [...String(tpl).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  function usedKeys(def) { return new Set(def.print.columns.flatMap((c) => tplKeys(c.value))); }

  function cellHTML(def, col, vals, scope, fm, extraByCol, num) {
    if (col.value === '{#}') return `<td class="pc-no">${num}</td>`;
    const keys = tplKeys(col.value);
    if (!keys.length) return '<td class="pc-sign"><span class="muted">출력 후 서명</span></td>';
    const extra = (extraByCol[col.label] || []).map((f) => fieldHTML(def, f, vals(f), scope, true)).join('');
    return `<td>${extra}${keys.map((k) => (fm[k] ? fieldHTML(def, fm[k], vals(fm[k]), scope, true) : '')).join('')}</td>`;
  }

  // 표에 없는 입력 칸(매체 고르기 등)은 그 칸이 채워 주는 열에 함께 넣어요
  function placeExtras(def, fields) {
    const used = usedKeys(def), byCol = {}, rest = [];
    for (const f of fields) {
      if (used.has(f.key)) continue;
      const targets = f.fill ? Object.keys(f.fill) : [];
      const col = def.print.columns.find((c) => tplKeys(c.value).some((k) => targets.includes(k)));
      if (col && def.kind === 'document') (byCol[col.label] = byCol[col.label] || []).push(f);
      else rest.push(f);
    }
    return { byCol, rest };
  }

  // 입력 화면(서식 모양)에서만 칸 순서를 바꿔 보여 줘요. 인쇄·엑셀은 def.print.columns(공식 서식 순서) 그대로예요.
  function inputCols(def) {
    const order = def.print.inputOrder;
    if (!order) return def.print.columns;
    const byLabel = new Map(def.print.columns.map((c) => [c.label, c]));
    const picked = order.map((l) => byLabel.get(l)).filter(Boolean);
    return picked.length === def.print.columns.length ? picked : def.print.columns;
  }

  function paperHead(def) {
    const head = window.Fmt.headerRows(inputCols(def));
    return '<thead>' + head.map((hr) => '<tr>' + hr.map((h) => `<th colspan="${h.colspan}" rowspan="${h.rowspan}">${esc(h.label).replace(/\n/g, '<br>')}</th>`).join('') + '</tr>').join('') + '</thead>';
  }
  function colgroup(def, extraCol) {
    return '<colgroup>' + inputCols(def).map((c) => `<col style="width:${c.width}%">`).join('') + (extraCol ? '<col style="width:48px">' : '') + '</colgroup>';
  }

  function paperItemRow(def, item, n) {
    const fm = window.Fmt.fieldMap(def);
    const { byCol } = placeExtras(def, def.fields);
    const vals = (f) => (item ? item[f.key] : resolveDefault(def, f));
    return `<tr class="item">${inputCols(def).map((c) => cellHTML(def, c, vals, 'it', fm, byCol, `<span class="item-no">${n}</span>`)).join('')}<td class="pc-act"><button type="button" class="btn sm ghost" data-item-del title="이 줄 빼기">빼기</button></td></tr>`;
  }

  function paperFormHTML(def, row, val, preset) {
    const s = DATA.settings;
    let h = `<div class="paper-wrap"><div class="paper ${def.orientation}">${def.formNo === false ? '' : `<div class="p-formno">&lt; ${esc(def.no)} &gt;</div>`}<h1 class="p-title">${esc(window.Fmt.titleOf(def, s))}</h1>`;
    if (def.kind === 'document') {
      h += `<div class="p-req" id="pReq"></div>`;
      h += `<table class="ptable">${colgroup(def, true)}${paperHead(def).replace('</tr></thead>', '<th></th></tr></thead>')}<tbody id="items">`;
      const items = preset && preset.items ? preset.items : row ? row.items || [] : [null];
      h += items.map((it, i) => paperItemRow(def, it, i + 1)).join('');
      h += `</tbody></table><button type="button" class="btn sm" data-item-add style="margin-top:8px">＋ 한 줄 더</button>`;
      const f = window.Fmt.fieldMap(def);
      const fld = (k) => fieldHTML(def, f[k], val(f[k]), 'doc', true);
      h += `<div class="p-sign docfields">
        <div class="ps-row"><span class="ps-k">확인일자 :</span>${fld('confirmDate')}</div>
        <div class="ps-row"><span class="ps-k">요 청 자 :</span><span>소속ㆍ직책</span>${fld('reqPos')}<span>성명</span>${fld('reqName')}<span>(인)</span></div>
        <div class="ps-row"><span class="ps-k">확 인 자 :</span><span>분임사이버보안담당관 성명</span>${fld('confName')}<span>(인)</span></div></div>`;
    } else {
      const fm = window.Fmt.fieldMap(def);
      const { rest } = placeExtras(def, def.fields);
      const top = rest.filter((f) => f.type !== 'mediaCheck'), bottom = rest.filter((f) => f.type === 'mediaCheck');
      if (def.managerLine) h += `<div class="p-mgr">&lt; 관리자 : ${esc(s.managerRank || '')} ${esc(s.managerName || '○○○')} &gt;</div>`;
      else if (def.subTitle || def.headLine) {
        const hl = window.Fmt.headLines(def, s);
        h += `<div class="p-mgr hl"><span>${esc(hl.left)}</span><span>${esc(hl.right)}${def.headLine && !hl.right.replace(/^[^:]*:\s*/, '') ? '<span class="muted">(설정에서 담당자를 적어요)</span>' : ''}</span></div>`;
      }
      if (top.length) h += `<div class="p-extra">${top.map((f) => fieldHTML(def, f, val(f), 'row')).join('')}</div>`;
      const others = window.Fmt.sortRows(def, rowsOf(def.id).filter((r) => !row || r.id !== row.id));
      const shown = others.slice(-4);
      const startNo = others.length - shown.length;
      h += `<table class="ptable">${colgroup(def)}${paperHead(def)}<tbody>`;
      if (startNo > 0) h += `<tr class="p-more"><td colspan="${inputCols(def).length}">… 앞의 기록 ${startNo}줄은 목록에서 볼 수 있어요</td></tr>`;
      shown.forEach((r, i) => {
        h += '<tr class="p-old">' + inputCols(def).map((c) => `<td>${esc(window.Fmt.fill(def, c.value, r, startNo + i + 1)).replace(/\n/g, '<br>')}</td>`).join('') + '</tr>';
      });
      h += `<tr class="p-edit">${inputCols(def).map((c) => cellHTML(def, c, val, 'row', fm, {}, others.length + 1)).join('')}</tr>`;
      h += `<tr class="p-blank">${inputCols(def).map(() => '<td></td>').join('')}</tr></tbody></table>`;
      h += `<p class="p-hint muted">파란 줄에 적으면 돼요. 저장하면 이 줄이 대장에 들어가요.</p>`;
      if (bottom.length) h += `<div class="p-extra wide">${bottom.map((f) => fieldHTML(def, f, val(f), 'row')).join('')}</div>`;
    }
    h += '</div></div>';
    return h;
  }

  function updateReq(def, form) {
    const box = $('#pReq', form);
    if (!box) return;
    const items = $$('.item', form).map((el) => collect(el)).filter((it) => it.mgmtNo || it.serial || it.mediaType);
    box.textContent = `아래와 같이 ${def.itemNoun}(${window.Fmt.countText(items, '불용처리')}) 불용처리 및 ${def.itemNoun}(${window.Fmt.countText(items, '재사용')}) 재사용에 대해 확인을 요청함`;
  }

  function renderForm(main, def, rowId, preset) {
    const row = rowId ? rowsOf(def.id).find((r) => r.id === rowId) : null;
    const val = (f) => (preset && preset[f.key] != null ? preset[f.key] : row ? row[f.key] : resolveDefault(def, f));
    const paper = (DATA.settings.inputMode || 'paper') === 'paper';
    let h = `<div class="page-head"><div><button class="btn ghost sm" data-go="ledger:${def.id}">← ${esc(def.menu)} 목록</button><div class="formno">${esc(def.no)}</div><h2>${row ? '수정하기' : '새로 쓰기'} · ${esc(def.title)}</h2></div>
      <div class="seg" title="입력 화면 모양"><button type="button" class="${paper ? 'on' : ''}" data-mode="paper">서식 모양</button><button type="button" class="${paper ? '' : 'on'}" data-mode="cards">칸별 입력</button></div></div>`;
    if (paper) {
      h += '<div class="formlayout paper-mode"><form id="form" class="formcard paper-card" autocomplete="off" novalidate>';
      h += '<div class="fieldhelp" id="fieldHelp">칸을 누르면 여기에 작성법이 나와요.</div>';
      h += paperFormHTML(def, row, val, preset);
    } else {
    h += '<div class="formlayout"><form id="form" class="formcard" autocomplete="off" novalidate>';
    if (def.kind === 'document') {
      h += '<h4 class="sub">확인서 정보</h4><div class="grid">' + def.docFields.map((f) => fieldHTML(def, f, val(f), 'doc')).join('') + '</div>';
      h += `<h4 class="sub">매체 목록 <span class="muted">(한 확인서에 여러 개 넣을 수 있어요)</span></h4><div id="items">`;
      const items = row ? row.items || [] : preset && preset.items ? preset.items : [null];
      h += items.map((it, i) => itemCardHTML(def, it, i + 1)).join('');
      h += '</div><button type="button" class="btn" data-item-add>매체 추가</button>';
    } else {
      h += '<div class="grid">' + def.fields.map((f) => fieldHTML(def, f, val(f), 'row')).join('') + '</div>';
    }
    }
    h += `<div class="formfoot"><span class="muted">* 표시는 꼭 적어요 · Ctrl+S로 저장</span><div><button type="button" class="btn" data-go="ledger:${def.id}">취소</button><button type="submit" class="btn primary">저장</button></div></div></form>`;
    h += paper ? `<details class="guide paper-guide"><summary>${def.custom ? '이 대장 정보 · 원본 서식' : '작성법과 근거 (조문·쪽)'}</summary>${basisHTML(def)}</details></div>`
      : `<aside class="helpcard"><h4>작성법과 근거</h4>${basisHTML(def)}</aside></div>`;
    main.innerHTML = h;

    const form = $('#form');
    // 서식 모양: 칸을 누르면 그 칸의 작성법을 위에 보여 줘요
    const fhelp = $('#fieldHelp', form);
    if (fhelp) {
      const fm = window.Fmt.fieldMap(def);
      form.addEventListener('focusin', (e) => {
        const w = e.target.closest('[data-field]');
        const f = w && fm[w.dataset.field];
        if (f) fhelp.innerHTML = `<b>${esc(f.label)}${f.required ? ' (꼭 적어요)' : ''}</b>${f.help ? ' · ' + esc(f.help) : ''}`;
      });
    }
    if (def.kind === 'document' && paper) {
      updateReq(def, form);
      form.addEventListener('input', () => updateReq(def, form));
      form.addEventListener('change', () => setTimeout(() => updateReq(def, form), 0));
    }
    $$('[data-mode]', main).forEach((b) => b.addEventListener('click', async () => {
      const keep = def.kind === 'document'
        ? { ...collect($('.docfields', form) || $$('.grid', form)[0]), items: $$('.item', form).map((el) => collect(el)) }
        : collect(form);
      DATA.settings.inputMode = b.dataset.mode;
      await persist();
      renderForm(main, def, rowId, keep);
    }));
    // 관리번호 자동
    const dept = $('[data-key=dept]', form), no = $('[data-key=mgmtNo]', form);
    if (def.id === 'media' && dept && no) {
      let auto = !row;
      if (auto && dept.value) no.value = nextMgmtNo(dept.value);
      no.addEventListener('input', () => (auto = false));
      const upd = () => { if (auto || !no.value) { no.value = nextMgmtNo(dept.value.trim(), row && row.id); auto = true; } };
      dept.addEventListener('change', upd);
      dept.addEventListener('input', upd);
    }
    // 점검: 체크 수에 따라 이상 유무 안내
    const checks = $('[data-type=mediaCheck]', form);
    if (checks) {
      const upd = () => {
        const boxes = $$('input[type=checkbox]', checks), n = boxes.filter((b) => b.checked).length;
        const c = $('[data-checkcount]', checks);
        c.textContent = `${n} / ${boxes.length}개 확인`;
        c.className = n === boxes.length ? 'ok-text' : 'muted';
      };
      checks.addEventListener('change', upd);
      upd();
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); saveForm(def, row); });
    form.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveForm(def, row); } });
    const first = $('input:not([type=checkbox]),select,textarea', form);
    if (first && !row) first.focus();
  }

  function collect(container) {
    const o = {};
    $$('[data-key]', container).forEach((el) => {
      if (el.dataset.type === 'mediaCheck') o[el.dataset.key] = $$('input:checked', el).map((c) => c.value);
      else if (el.type === 'number') o[el.dataset.key] = el.value === '' ? '' : Number(el.value);
      else o[el.dataset.key] = (el.value || '').trim();
    });
    return o;
  }

  function validate(fields, values, container) {
    const miss = fields.filter((f) => f.required && (values[f.key] === '' || values[f.key] == null));
    miss.forEach((f) => { const el = $(`[data-field="${f.key}"]`, container); if (el) el.classList.add('bad'); });
    return miss;
  }

  // ---------------------------------------------------------------- 정보시스템: IP 확인 (매뉴얼 10쪽 사설 IP 주소 체계)
  const NET_BY_C = ['업무망', '업무망', '교육망', '교육망', '교육망', '교육망', '네트워크장비', '무선망', '기타(시설관리)', ''];
  function parseIP(ip) {
    const t = String(ip || '').trim().replace(/\s*[.,]\s*/g, '.');
    const m = t.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return null;
    const o = m.slice(1).map(Number);
    if (o.some((x) => x > 255)) return null;
    return { text: o.join('.'), o, net: o[0] === 10 ? NET_BY_C[o[1] % 10] : '' };
  }
  async function checkInfosys(v, existing) {
    if (!v.ip) return true;
    const p = parseIP(v.ip);
    if (!p) {
      return (await modal({ title: 'IP 모양이 달라요', body: `<p><b>${esc(v.ip)}</b>은(는) IP 모양(숫자 네 개를 점으로 이은 것, 예: 10.190.3.51)이 아니에요. 그래도 저장할까요?</p>`,
        buttons: [{ label: '돌아가서 고치기', value: false }, { label: '그래도 저장', value: true }] })).value === true;
    }
    v.ip = p.text;
    if (!v.net && p.net) v.net = p.net;
    const warn = [];
    if (p.o[0] !== 10) warn.push('경남교육청 사설 IP는 <b>10.</b>으로 시작해요 (매뉴얼 10쪽).');
    else if (p.o[3] < 11 || p.o[3] > 253) warn.push('마지막 숫자(ZZZ)는 학교가 <b>11~253</b>에서 줘요. 1~10은 네트워크용으로 비워 둬요 (매뉴얼 10쪽).');
    const dup = rowsOf('infosys').filter((r) => isActive(r) && r.ip === p.text && (!existing || r.id !== existing.id));
    if (dup.length) warn.push(`같은 IP를 쓰는 장비가 이미 있어요: ${dup.map((r) => `<b>${esc(rowTitle(DEFS.infosys, r))}</b>`).join(', ')}. IP가 겹치면 둘 다 인터넷이 끊길 수 있어요.`);
    if (!warn.length) return true;
    return (await modal({ title: 'IP를 한 번 더 봐 주세요', body: warn.map((w) => `<p>${w}</p>`).join(''),
      buttons: [{ label: '돌아가서 고치기', value: false }, { label: '그래도 저장', value: true, primary: true }] })).value === true;
  }

  async function saveForm(def, existing) {
    const form = $('#form');
    const signedBefore = existing && def.esign && window.ESign && window.ESign.status(def, existing).state === 'ok' ? JSON.stringify(existing) : null;
    $$('.field.bad', form).forEach((x) => x.classList.remove('bad'));
    const now = new Date().toISOString();
    let row;
    if (def.kind === 'document') {
      const docVals = {};
      const docEls = $('.docfields', form) || $$('.grid', form)[0];
      Object.assign(docVals, collect(docEls));
      const items = $$('.item', form).map((it) => collect(it)).filter((it) => Object.entries(it).some(([k, v]) => k !== 'kind' && k !== 'method' && v));
      let miss = validate(def.docFields, docVals, docEls);
      $$('.item', form).forEach((el) => {
        const v = collect(el);
        if (Object.entries(v).some(([k, x]) => k !== 'kind' && k !== 'method' && x)) miss = miss.concat(validate(def.fields, v, el));
      });
      if (!items.length) return toast('매체를 하나 이상 적어 주세요.', true);
      if (miss.length) return toast(`빠진 칸이 있어요: ${[...new Set(miss.map((f) => f.label))].join(', ')}`, true);
      row = existing ? Object.assign(existing, docVals, { items, updatedAt: now }) : { id: uid(), ...docVals, items, createdAt: now, updatedAt: now };
    } else {
      const v = collect(form);
      const miss = validate(def.fields, v, form);
      if (miss.length) return toast(`빠진 칸이 있어요: ${miss.map((f) => f.label).join(', ')}`, true);
      if (def.id === 'media') {
        const dup = rowsOf('media').find((r) => r.mgmtNo === v.mgmtNo && (!existing || r.id !== existing.id));
        if (dup && !(await confirmBox('관리번호가 겹쳐요', `<b>${esc(v.mgmtNo)}</b>은(는) 이미 등록돼 있어요. 그래도 저장할까요?`, '그래도 저장'))) return;
      }
      if (def.id === 'infosys' && !(await checkInfosys(v, existing))) return;
      if (def.spycam && v.action && v.action !== '해당 없음' && !(existing && existing.action === v.action)) {
        await modal({ title: '불법촬영카메라를 발견했을 때', body: `<p>아래 순서대로 바로 조치해요 (운영 계획 Ⅳ-4, 7쪽).</p><ol class="mini">
          <li><b>성 사안</b>으로 보고, 현장을 그대로 둬요(증거물 손대지 않기).</li>
          <li>즉시 <b>교육청(본청·교육지원청)</b>과 <b>경찰서</b>에 신고해요.</li>
          <li>경찰이 증거물을 가져갈 때까지 그곳 <b>출입을 막고</b>, 보안을 지켜요.</li>
          <li>피해 불안에 대응할 프로그램 등 대처 방안을 마련해요.</li></ol>`, buttons: [{ label: '알겠어요, 저장', value: true, primary: true }] });
      }
      if (def.inspection && v.checked) {
        const total = activeRows('media').length + activeRows('sep').length;
        if (v.checked.length < total && v.abnormal === '무') {
          const r = await modal({ title: '확인 안 한 매체가 있어요', body: `<p>${total}개 중 ${v.checked.length}개만 체크했어요. 확인 못 한 매체가 없어졌다면 이상 유무를 <b>유</b>로 하고 비고에 적어야 해요 (제9조, 5쪽: 분실은 즉시 보고).</p>`,
            buttons: [{ label: '돌아가서 고치기', value: false }, { label: '이대로 저장', value: true, primary: true }] });
          if (r.value !== true) return;
        }
      }
      row = existing ? Object.assign(existing, v, { updatedAt: now }) : { id: uid(), ...v, createdAt: now, updatedAt: now };
    }
    if (signedBefore && window.ESign.status(def, row).state !== 'ok') {
      const ok = await confirmBox('서명한 기록이에요', '이 기록은 이미 서명했어요. 내용을 바꾸면 <b>"서명 후 바뀜"</b>으로 표시되고 다시 서명받아야 해요. 그래도 저장할까요?', '그래도 저장');
      if (!ok) { const back = JSON.parse(signedBefore); Object.keys(existing).forEach((k) => delete existing[k]); Object.assign(existing, back); return; }
    }
    if (!existing) rowsOf(def.id).push(row);
    await persist();
    if (def.kind === 'document' && def.applyTo) await applyDisposal(def, row);
    toast('저장했어요.');
    VIEW = { name: 'ledger', id: def.id };
    render();
  }

  // 확인서 → 등록 대장에 불용처리 일자·방법 기록 (제14조①)
  async function applyDisposal(def, doc) {
    const reg = DEFS[def.applyTo];
    const targets = [];
    for (const it of doc.items || []) {
      let hit = findRegistry(it.ref);
      if (!hit) {
        const r = rowsOf(reg.id).find((x) => (reg.id === 'media' ? x.mgmtNo && x.mgmtNo === it.mgmtNo : x.serial && x.serial === it.serial));
        if (r) hit = { defId: reg.id, row: r };
      }
      if (!hit || hit.defId !== reg.id) continue;
      const method = it.kind === '재사용' ? `재사용(${it.method})` : it.method;
      if (hit.row.disposeDate === doc.confirmDate && hit.row.disposeMethod === method) continue;
      targets.push({ row: hit.row, method, item: it });
    }
    const reuse = reg.id === 'media' ? (doc.items || []).filter((it) => it.kind === '재사용' && it.newNo && !rowsOf('media').some((r) => r.mgmtNo === it.newNo)) : [];
    if (!targets.length && !reuse.length) return;
    let body = '';
    if (targets.length) body += `<label class="chk"><input type="checkbox" name="apply" checked> ${esc(reg.no)} ${esc(reg.title)}의 ${targets.length}개 매체에 불용처리·재사용 일자(${esc(fmtDate(doc.confirmDate))})와 방법을 적어요.</label><ul class="mini">${targets.map((t) => `<li>${esc(registryLabel(reg.id, t.row))} → ${esc(t.method)}</li>`).join('')}</ul>`;
    if (reuse.length) body += `<label class="chk"><input type="checkbox" name="reuse" checked> 재사용 매체를 새 관리번호(${reuse.map((x) => esc(x.newNo)).join(', ')})로 제1호 대장에 등록해요. 취급자는 나중에 채워 주세요.</label>`;
    body += '<p class="muted">근거: 제14조① 불용처리하면 관리대장에 기록해요 (6쪽).</p>';
    const r = await modal({ title: '등록 대장에도 적을까요?', body, buttons: [{ label: '아니요', value: false }, { label: '적기', value: true, primary: true }] });
    if (r.value !== true) return;
    const now = new Date().toISOString();
    if (r.checks.apply) for (const t of targets) Object.assign(t.row, { disposeDate: doc.confirmDate, disposeMethod: t.method, updatedAt: now });
    if (r.checks.reuse) for (const it of reuse) {
      rowsOf('media').push({ id: uid(), dept: it.newNo.split('-')[0], mgmtNo: it.newNo, serial: it.serial || '', mediaType: it.mediaType || '', handler: '', regDate: doc.confirmDate,
        disposeDate: '', disposeMethod: '', note: `재사용(이전 번호 ${it.mgmtNo})`, createdAt: now, updatedAt: now });
    }
    await persist();
  }

  // ---------------------------------------------------------------- 인쇄 미리보기
  function rangeOptions(def) {
    const y = new Date().getFullYear();
    const p = currentPeriod();
    const o = [['all', '전체'], ['period', `이번 ${CYCLE_NAME[DATA.settings.cycle || 'semester']} (${p.label})`], ['y' + y, `${y}년`], ['y' + (y - 1), `${y - 1}년`]];
    if (def.registry) o.splice(1, 0, ['active', '사용 중인 것만']);
    return o;
  }
  function rangeRows(def, range) {
    let rows = rowsOf(def.id).slice();
    const k = window.Fmt.sortKey(def);
    if (range === 'active') rows = rows.filter(isActive);
    else if (range === 'period') { const p = currentPeriod(); rows = rows.filter((r) => (r[k] || '').slice(0, 10) >= p.start && (r[k] || '').slice(0, 10) <= p.end); }
    else if (range && range[0] === 'y') rows = rows.filter((r) => (r[k] || '').startsWith(range.slice(1)));
    return rows;
  }

  async function openPreview(def, docs) {
    const isDoc = def.kind === 'document';
    let range = 'all';
    const getList = () => (docs || rangeRows(def, range));
    const name = () => `${def.title.replace(/[ㆍ·()\s]/g, '_')}_${today()}`.replace(/_+/g, '_');
    const root = $('#modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal preview" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>인쇄 미리보기 · ${esc(def.no)}</h3>
        <div class="pv-act">${isDoc ? '' : `<select id="pvRange">${rangeOptions(def).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>`}
        <button class="btn" data-pv="print">인쇄</button><button class="btn" data-pv="pdf">PDF로 저장</button><button class="btn" data-pv="xlsx">엑셀로 저장</button><button class="icon-btn" data-pv="close" aria-label="닫기">✕</button></div></div>
      <iframe id="pvFrame" title="인쇄 미리보기"></iframe>
      <div class="pv-note muted">${window.Store.isDesktop ? '' : '브라우저 버전에서는 인쇄 창에서 "PDF로 저장"을 골라 PDF를 만들어요. '}빈 줄은 종이에 손으로 적을 수 있게 남겨 둬요.</div></div>`;
    root.appendChild(wrap);
    const frame = $('#pvFrame', wrap);
    const refresh = () => { frame.srcdoc = window.Printer.buildHTML(def, getList(), DATA.settings); };
    refresh();
    const sel = $('#pvRange', wrap);
    if (sel) sel.addEventListener('change', () => { range = sel.value; refresh(); });
    const opts = () => ({ landscape: def.orientation === 'landscape', name: name() });
    wrap.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pv]');
      if (!b && e.target === wrap) return wrap.remove();
      if (!b) return;
      const act = b.dataset.pv;
      if (act === 'close') return wrap.remove();
      const html = window.Printer.buildHTML(def, getList(), DATA.settings);
      try {
        if (act === 'print') await window.Store.print(html, opts());
        if (act === 'pdf') { const ok = await window.Store.pdf(html, opts()); if (ok && window.Store.isDesktop) toast('PDF로 저장했어요.'); }
        if (act === 'xlsx') {
          const buf = await window.XlsxExport.build(def, getList(), DATA.settings);
          const ok = await window.Store.saveBinary(name() + '.xlsx', buf, 'xlsx', '엑셀 파일');
          if (ok) toast('엑셀 파일로 저장했어요.');
        }
      } catch (err) { console.error(err); toast('실패했어요: ' + err.message, true); }
    });
  }

  // ---------------------------------------------------------------- 옛 기록 불러오기 (엑셀)
  // 예전 대장(엑셀)이나 빈 양식에 옮겨 적은 파일을 골라, 칸 이름이 맞는 열을 이 대장 기록으로 넣어요.
  const IMPORT_TYPES = ['text', 'select', 'date', 'datetime', 'number', 'textarea'];
  function importFields(def) { return def.fields.filter((f) => IMPORT_TYPES.includes(f.type || 'text')); }
  const normH = (s) => String(s == null ? '' : s).replace(/\([^)]*\)|（[^）]*）/g, '').replace(/[\s·ㆍ\-_/.:]/g, '').toLowerCase();
  function cellText(v) {
    if (v == null) return '';
    if (v instanceof Date) return v;
    if (typeof v === 'object') {
      if (v.richText) return v.richText.map((t) => t.text).join('');
      if (v.text != null) return String(v.text);
      if (v.result != null) return cellText(v.result);
      return '';
    }
    return String(v).trim();
  }
  const p2 = (n) => String(n).padStart(2, '0');
  function toDate(v, withTime) {
    if (!v) return '';
    if (v instanceof Date) {
      const d = new Date(v.getTime() + v.getTimezoneOffset() * 60000); // 엑셀 날짜는 UTC로 읽혀요
      const s = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      return withTime ? `${s}T${p2(d.getHours())}:${p2(d.getMinutes())}` : s;
    }
    const m = String(v).match(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/) || String(v).match(/^(\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})/);
    if (!m) return String(v);
    const y = m[1].length === 2 ? '20' + m[1] : m[1];
    const s = `${y}-${p2(m[2])}-${p2(m[3])}`;
    if (!withTime) return s;
    const t = String(v).slice(m.index + m[0].length).match(/(\d{1,2})\s*[:시]\s*(\d{1,2})?/);
    return t ? `${s}T${p2(t[1])}:${p2(t[2] || 0)}` : `${s}T00:00`;
  }
  function matchField(fields, header) {
    // 괄호 밖 글자와 괄호 안 글자를 둘 다 견줘요. 예: "등록일자(매체 등록 일자)"
    const raw = String(header == null ? '' : header);
    const hs = [normH(raw), ...(raw.match(/\(([^)]*)\)/g) || []).map((x) => normH(x.slice(1, -1)))].filter((h) => h.length >= 2);
    let best = null, bestScore = 0;
    for (const f of fields) {
      for (const cand of [f.label, f.key]) {
        const c = normH(cand);
        if (c.length < 2) continue;
        for (const h of hs) {
          let sc = 0;
          if (h === c) sc = 100 + c.length;
          else if (h.startsWith(c) || c.startsWith(h)) sc = 50 + Math.min(c.length, h.length);
          else if (Math.min(c.length, h.length) >= 3 && (h.includes(c) || c.includes(h))) sc = 20 + Math.min(c.length, h.length);
          if (sc > bestScore) { best = f; bestScore = sc; }
        }
      }
    }
    return best;
  }
  async function importTemplate(def) {
    const wb = new window.ExcelJS.Workbook();
    const ws = wb.addWorksheet('옮겨 적기');
    const fs = importFields(def);
    ws.addRow([`${def.title} · 옛 기록 옮겨 적기 (2번째 줄 칸 이름은 그대로 두고, 3번째 줄부터 한 줄에 기록 하나씩 적어요. 날짜는 2023. 9. 27. 처럼 적어요)`]);
    ws.mergeCells(1, 1, 1, fs.length);
    ws.getRow(1).font = { size: 10, color: { argb: 'FF6B7188' } };
    const hr = ws.addRow(fs.map((f) => f.label + (f.required ? ' *' : '')));
    hr.font = { bold: true }; hr.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF6' } }; c.border = { bottom: { style: 'thin' } }; });
    fs.forEach((f, i) => { ws.getColumn(i + 1).width = Math.max(12, f.label.length * 2 + 2); ws.getColumn(i + 1).numFmt = '@'; });
    const buf = await wb.xlsx.writeBuffer();
    const ok = await window.Store.saveBinary(`${def.title}_옛기록_옮겨적기양식.xlsx`, buf, 'xlsx', '엑셀 파일');
    if (ok) toast('빈 양식을 저장했어요. 옛 기록을 옮겨 적은 뒤 [파일 고르기]로 불러와요.');
  }
  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
      inp.addEventListener('change', () => { resolve(inp.files && inp.files[0] ? inp.files[0] : null); inp.remove(); });
      document.body.appendChild(inp); inp.click();
    });
  }
  async function parseImport(def, file) {
    const fs = importFields(def);
    let grid = [];
    if (/\.csv$/i.test(file.name)) {
      let text = new TextDecoder('utf-8').decode(await file.arrayBuffer());
      if (text.includes('�')) text = new TextDecoder('euc-kr').decode(await file.arrayBuffer());
      grid = text.replace(/^﻿/, '').split(/\r?\n/).map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, -1).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
    } else {
      const wb = new window.ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets.find((w) => w.actualRowCount > 0) || wb.worksheets[0];
      if (!ws) throw new Error('시트가 비어 있어요.');
      ws.eachRow({ includeEmpty: true }, (row, n) => { const a = []; row.eachCell({ includeEmpty: true }, (c, i) => { a[i - 1] = cellText(c.value); }); grid[n - 1] = a; });
      grid = Array.from(grid, (r) => r || []);
    }
    // 칸 이름 줄 찾기: 위쪽 15줄 중 이 대장 칸과 가장 많이 맞는 줄
    let head = -1, map = [];
    for (let i = 0; i < Math.min(15, grid.length); i++) {
      const m = (grid[i] || []).map((h) => (h instanceof Date ? null : matchField(fs, h)));
      const n = new Set(m.filter(Boolean).map((f) => f.key)).size;
      if (n >= 2 && n > new Set(map.filter(Boolean).map((f) => f.key)).size) { head = i; map = m; }
    }
    if (head < 0) throw new Error('칸 이름 줄을 찾지 못했어요. [빈 양식 받기]로 받은 양식에 옮겨 적어 주세요.');
    const used = new Set();
    map = map.map((f) => (f && !used.has(f.key) ? (used.add(f.key), f) : null)); // 같은 칸이 두 번 나오면 앞의 것만
    const rows = [];
    for (let i = head + 1; i < grid.length; i++) {
      const r = grid[i] || [];
      const v = {};
      map.forEach((f, ci) => {
        if (!f) return;
        let x = r[ci];
        if (x == null || x === '') return;
        if (f.type === 'date') x = toDate(x, false);
        else if (f.type === 'datetime') x = toDate(x, true);
        else if (f.type === 'number') { const n = Number(String(x).replace(/[^\d.\-]/g, '')); x = Number.isFinite(n) ? n : 0; }
        else x = x instanceof Date ? toDate(x, false) : String(x).trim();
        if (x !== '') v[f.key] = x;
      });
      if (!Object.keys(v).length) continue;
      if (/^(합계|계|소계)$/.test(String(r[0] || '').trim())) continue;
      rows.push(v);
    }
    return { rows, matched: map.filter(Boolean), missing: fs.filter((f) => !used.has(f.key)) };
  }
  async function importLedger(id) {
    const def = DEFS[id];
    const r0 = await modal({ title: `${def.title} · 옛 기록 불러오기`, body: `<p>예전 대장(엑셀)이나 빈 양식에 옮겨 적은 파일을 골라요. <b>칸 이름이 같은 열</b>을 찾아 이 대장의 기록으로 넣어요.</p>
      <ul class="mini"><li>처음이면 <b>빈 양식 받기</b>로 이 대장 칸 이름이 적힌 엑셀을 받아, 옛 기록을 옮겨 적어요.</li>
      <li>엑셀(.xlsx)이나 CSV(.csv)를 고를 수 있어요. 한글(.hwp) 대장은 표를 엑셀에 붙여 넣은 뒤 저장해 골라요.</li>
      <li>넣기 전에 몇 건이 어떤 칸으로 들어가는지 먼저 보여 줘요. 지금 있는 기록은 바뀌지 않아요.</li></ul>`,
      buttons: [{ label: '빈 양식 받기', value: 'tpl' }, { label: '파일 고르기', value: 'pick', primary: true }] });
    if (r0.value === 'tpl') return importTemplate(def);
    if (r0.value !== 'pick') return;
    let file = null;
    if (window.api && window.api.openBinary) {
      const r = await window.api.openBinary({ filters: [{ name: '엑셀·CSV', extensions: ['xlsx', 'csv'] }] });
      if (r) { const bin = atob(r.base64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); file = { name: r.name, arrayBuffer: async () => u8.buffer }; }
    } else file = await pickFile('.xlsx,.csv');
    if (!file) return;
    let res;
    try { res = await parseImport(def, file); } catch (e) { return toast('읽지 못했어요: ' + (e.message || e), true); }
    if (!res.rows.length) return toast('불러올 기록이 없어요. 칸 이름 줄 아래에 기록이 있는지 확인해 주세요.', true);
    if (res.rows.length > 5000) return toast(`한 번에 5,000건까지 불러올 수 있어요(지금 ${res.rows.length}건). 파일을 나눠 주세요.`, true);
    const have = new Set(rowsOf(id).map((r) => JSON.stringify(res.matched.map((f) => r[f.key] == null ? '' : String(r[f.key])))));
    const fresh = res.rows.filter((v) => !have.has(JSON.stringify(res.matched.map((f) => v[f.key] == null ? '' : String(v[f.key])))));
    const dup = res.rows.length - fresh.length;
    if (!fresh.length) return toast(`${res.rows.length}건 모두 이미 들어가 있어요. 새로 넣을 기록이 없어요.`);
    const show = res.matched.slice(0, 6);
    const prev = fresh.slice(0, 5).map((v) => `<tr>${show.map((f) => `<td>${esc(window.Fmt.display(def, f.key, v[f.key]) || '')}</td>`).join('')}</tr>`).join('');
    const reqMiss = importFields(def).filter((f) => f.required && fresh.some((v) => v[f.key] == null || v[f.key] === ''));
    const r1 = await modal({ title: `${fresh.length}건을 넣을까요?`, wide: true, body: `<p><b>${esc(file.name)}</b>에서 ${res.rows.length}건을 찾았어요.${dup ? ` 이미 있는 기록과 똑같은 ${dup}건은 빼요.` : ''}</p>
      <p>맞춘 칸: ${res.matched.map((f) => esc(f.label)).join(', ')}</p>
      ${res.missing.length ? `<p class="muted">파일에 없는 칸(비워 둬요): ${res.missing.map((f) => esc(f.label)).join(', ')}</p>` : ''}
      ${reqMiss.length ? `<p class="muted">꼭 적어야 하는 칸이 빈 기록이 있어요(${reqMiss.map((f) => esc(f.label)).join(', ')}). 넣은 뒤 목록에서 열어 채워 주세요.</p>` : ''}
      ${prev ? `<div class="imp-prev"><table><thead><tr>${show.map((f) => `<th>${esc(f.label)}</th>`).join('')}</tr></thead><tbody>${prev}</tbody></table>${fresh.length > 5 ? `<p class="muted">… 외 ${fresh.length - 5}건</p>` : ''}</div>` : ''}`,
      buttons: [{ label: '취소', value: false }, { label: `${fresh.length}건 넣기`, value: true, primary: true }] });
    if (r1.value !== true || !fresh.length) return;
    if (window.api && window.api.backupNow) { try { await window.api.backupNow('import-before'); } catch (e) { return toast('불러오기 전 백업에 실패해서 멈췄어요.', true); } }
    const now = new Date().toISOString();
    for (const v of fresh) rowsOf(id).push({ id: uid(), ...v, note: v.note != null ? v.note : '', createdAt: now, updatedAt: now });
    await persist();
    toast(`${fresh.length}건을 넣었어요.`);
    render(); renderNav();
  }

  // ---------------------------------------------------------------- 기록 정리
  // 지워도 되는 기록: 기준일 이전이면서 "끝난" 기록만 골라요.
  function archivable(def, cutoff) {
    const day = (v) => String(v || '').slice(0, 10);
    return rowsOf(def.id).filter((r) => {
      if (def.registry) return !isActive(r) && day(r.disposeDate) <= cutoff; // 사용 끝난 매체만
      if (def.carry) return r.inTime && day(r.inTime) <= cutoff; // 반입까지 끝난 것만
      const k = window.Fmt.sortKey(def);
      return day(r[k]) && day(r[k]) <= cutoff;
    });
  }
  // 보존기간: 기록을 만든 해의 다음 해 1월 1일부터 셈 → (가장 늦은 기록 연도 + 보존연수)년 12월 31일까지
  function keepUntil(def, rows) {
    const keys = (def.fields || []).concat(def.docFields || []).filter((f) => f.type === 'date' || f.type === 'datetime').map((f) => f.key);
    let y = 0;
    for (const r of rows) for (const k of keys) { const m = String(r[k] || '').match(/^(\d{4})-/); if (m) y = Math.max(y, +m[1]); }
    if (!y) y = new Date().getFullYear();
    return `${y + (Number(DATA.settings.retentionYears) || 5)}-12-31`;
  }
  function cutoffOptions() {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const sy = m >= 3 ? y : y - 1; // 지금 학년도 시작 연도
    const feb = (yy) => `${yy}-02-${new Date(yy, 2, 0).getDate()}`;
    const ago = new Date(now); ago.setFullYear(y - 1);
    return [
      ['school', `지난 학년도까지 (${fmtDate(feb(sy))} 이전)`, feb(sy)],
      ['year', `1년보다 오래된 기록 (${fmtDate(today(ago))} 이전)`, today(ago)],
      ['all', `오늘까지 끝난 기록 모두 (${fmtDate(today())} 이전)`, today()],
      ['custom', '날짜 직접 고르기', ''],
    ];
  }
  function archiveHistoryHTML() {
    const a = (DATA.archives || []).slice().reverse();
    if (!a.length) return '<p class="muted">아직 정리한 내역이 없어요.</p>';
    return `<h4 class="sub" style="margin-top:14px">정리한 내역</h4><table class="btable"><thead><tr><th>정리한 날</th><th>기준일</th><th>내보낸 기록</th><th>보관 만료</th><th>저장한 곳</th></tr></thead><tbody>${
      a.map((x) => `<tr><td class="nowrap">${esc(fmtDate(x.date.slice(0, 10)))}</td><td class="nowrap">${esc(fmtDate(x.cutoff))} 이전</td><td>${
        esc(Object.entries(x.counts).map(([id, n]) => `${DEFS[id] ? DEFS[id].no.replace(' 서식', '') : id} ${n}건`).join(', '))}</td><td class="nowrap">${
        x.keepUntil ? Object.entries(x.keepUntil).map(([id, d]) => `${DEFS[id] ? DEFS[id].no.replace(' 서식', '') : id} ${esc(fmtDate(d))}까지`).join('<br>') : '-'}</td><td>${esc(x.dir)}<br><span class="muted">${esc((x.files || []).join(', '))}</span></td></tr>`).join('')
    }</tbody></table>`;
  }

  async function openArchive() {
    const opts = cutoffOptions();
    let cutoff = opts[0][2];
    const table = () => {
      const rows = allLedgers().map((d) => [d, archivable(d, cutoff).length, rowsOf(d.id).length]);
      const n = rows.reduce((a, r) => a + r[1], 0);
      return `<table class="btable"><thead><tr><th>대장</th><th>내보내고 지울 기록</th><th>남는 기록</th></tr></thead><tbody>${
        rows.map(([d, a, t]) => `<tr><td>${esc(d.no)} ${esc(d.menu)}</td><td><b>${a}</b>건</td><td>${t - a}건</td></tr>`).join('')
      }</tbody></table><p data-total="${n}">모두 <b>${n}건</b>을 정리해요.</p>`;
    };
    const body = `<div class="field"><label>어디까지 정리할까요?</label><select id="arCut">${opts.map(([v, l, c]) => `<option value="${v}" data-c="${c}">${esc(l)}</option>`).join('')}</select></div>
      <div class="field" id="arCustom" style="display:none"><label>기준일 (이 날까지의 기록)</label><input type="date" id="arDate" value="${today()}"></div>
      <div id="arTable">${table()}</div>
      <ul class="mini muted">
        <li>지금 쓰고 있는 매체(제1·3호)와 아직 반입 안 된 반출 기록(제5호)은 지우지 않아요.</li>
        <li>엑셀 파일과 정리한 내역에 보관 만료일(보존기간 ${esc(DATA.settings.retentionYears || 5)}년)을 적어 둬요. 그때까지 파일을 지우지 마세요.</li>
        <li>대장마다 엑셀 파일 하나씩(종이 서식 모양) 만들고, 안전을 위해 지우기 전 전체 백업 파일(.json)도 같은 곳에 저장해요.</li>
        <li>파일이 모두 저장된 것을 확인한 뒤에만 지워요. 지운 기록은 그 백업 파일로만 되살릴 수 있어요.</li>
        ${window.Store.isDesktop ? '' : '<li><b>브라우저판</b>은 파일이 내려받기 폴더로 저장돼요. 다 받아졌는지 확인한 다음 지워요.</li>'}
      </ul>
      <label class="chk"><input type="checkbox" name="agree"> 내보낸 기록은 프로그램에서 지워지는 것을 알고 있어요.</label>`;
    const root = $('#modal-root');
    const p = modal({ title: '기록 정리 (엑셀로 내보낸 뒤 지우기)', body, wide: true, buttons: [{ label: '취소', value: false }, { label: '내보내고 지우기', value: true, primary: true }],
      read: (w) => ({ cutoff, total: Number($('[data-total]', w).dataset.total) }) });
    const w = root.lastElementChild;
    const sel = $('#arCut', w), cus = $('#arCustom', w), dt = $('#arDate', w);
    const upd = () => {
      cus.style.display = sel.value === 'custom' ? '' : 'none';
      cutoff = sel.value === 'custom' ? dt.value || today() : sel.selectedOptions[0].dataset.c;
      $('#arTable', w).innerHTML = table();
    };
    sel.addEventListener('change', upd);
    dt.addEventListener('change', upd);
    const r = await p;
    if (r.value !== true) return;
    if (!r.checks.agree) return toast('"지워지는 것을 알고 있어요"에 체크해 주세요.', true);
    if (!r.values.total) return toast('정리할 기록이 없어요.');
    await runArchive(r.values.cutoff);
  }

  async function runArchive(cutoff) {
    const dir = await window.Store.pickDir();
    if (!dir) return;
    const stamp = today().replace(/-/g, '');
    const files = [], counts = {}, targets = {}, keep = {};
    const yrs = Number(DATA.settings.retentionYears) || 5;
    try {
      // 1) 지우기 전 전체 백업
      files.push(await window.Store.writeToDir(dir, `정보업무_정리전백업_${stamp}.json`, JSON.stringify(DATA, null, 1)));
      // 2) 대장별 엑셀
      for (const d of allLedgers()) {
        const rows = archivable(d, cutoff);
        if (!rows.length) continue;
        keep[d.id] = keepUntil(d, rows);
        const buf = await window.XlsxExport.build(d, rows, DATA.settings, `보존기간 ${yrs}년 · 이 파일은 ${fmtDate(keep[d.id])}까지 보관해요 (기록을 만든 해의 다음 해 1월 1일부터 셈). 정리한 날: ${fmtDate(today())}`);
        const name = `${d.no.replace(/\s/g, '')}_${d.title.replace(/[ㆍ·()\s]/g, '')}_${cutoff.replace(/-/g, '')}까지_정리.xlsx`;
        files.push(await window.Store.writeToDir(dir, name, buf));
        counts[d.id] = rows.length;
        targets[d.id] = new Set(rows.map((x) => x.id));
      }
    } catch (e) {
      console.error(e);
      return toast('파일을 저장하지 못해서 아무것도 지우지 않았어요: ' + e.message, true);
    }
    if (!window.Store.isDesktop) {
      const ok = await confirmBox('파일이 다 받아졌나요?', `내려받기 폴더에 파일 ${files.length}개(엑셀 ${files.length - 1}개, 백업 1개)가 있는지 확인해 주세요. 확인되면 내보낸 기록을 지워요.`, '확인했어요, 지우기', true);
      if (!ok) return toast('지우지 않았어요. 기록은 그대로예요.');
    }
    // 3) 저장이 끝난 뒤에만 지워요
    for (const [id, set] of Object.entries(targets)) DATA.ledgers[id] = rowsOf(id).filter((x) => !set.has(x.id));
    const shortName = (f) => String(f).split(/[\\/]/).pop();
    DATA.archives.push({ date: new Date().toISOString(), cutoff, counts, keepUntil: keep, retentionYears: yrs, dir: String(dir), files: files.map(shortName) });
    await persist();
    const n = Object.values(counts).reduce((a, b) => a + b, 0);
    toast(`${n}건을 엑셀로 내보내고 정리했어요.`);
    if (window.Store.isDesktop) window.Store.openDir(dir);
    render();
  }

  // ---------------------------------------------------------------- 설정
  // ---------------------------------------------------------------- 설정: 대장 관리 (순서·숨기기·직접 만든 대장 고치기)
  function ledgerManageHTML() {
    const list = allLedgers();
    let h = `<section class="formcard narrow" id="ledgerSec"><h4 class="sub">대장 관리</h4>
      <p>메뉴에 보일 대장과 순서를 정해요. 학교에서 쓰는 대장 서식(엑셀·한글)을 넣어 새 대장을 만들 수도 있어요. 숨겨도 기록은 지워지지 않아요.</p>`;
    if (!list.length) h += '<p class="muted">아직 대장이 없어요.</p>';
    else {
      h += '<table class="btable ledgers"><thead><tr><th>순서</th><th>대장</th><th>기록</th><th>메뉴에 보이기</th><th></th></tr></thead><tbody>';
      list.forEach((d, i) => {
        const n = rowsOf(d.id).length;
        h += `<tr><td class="nowrap"><button class="btn sm ghost" data-lo-move="${d.id}|-1" ${i ? '' : 'disabled'} title="위로">▲</button><button class="btn sm ghost" data-lo-move="${d.id}|1" ${i < list.length - 1 ? '' : 'disabled'} title="아래로">▼</button></td>
          <td><b>${esc(d.title)}</b><br><span class="muted">${esc(d.custom ? (d.form ? '원본: ' + d.form.name : '직접 만든 대장') : d.no)}</span></td><td>${n}건</td>
          <td><label class="chk"><input type="checkbox" data-lo-show="${d.id}" ${isHidden(d.id) ? '' : 'checked'}> 보이기</label></td>
          <td class="nowrap">${d.custom ? `<button class="btn sm" data-lm-edit="${d.id}">칸 고치기</button>${d.form && d.form.kept ? `<button class="btn sm" data-lm-open="${d.id}">원본 열기</button><button class="btn sm ghost" data-lm-save="${d.id}">원본 저장</button>` : ''}<button class="btn sm ghost" data-lm-replace="${d.id}">서식 바꾸기</button><button class="btn sm ghost" data-lm-del="${d.id}">지우기</button>` : ''}</td></tr>`;
      });
      h += '</tbody></table>';
    }
    h += `<div class="btnrow"><button class="btn primary" data-lm-add>＋ 서식으로 대장 추가</button></div>
      <details class="more"><summary>자세히</summary><dl class="qa">
        <dt>어떤 서식을 넣을 수 있어요?</dt><dd>엑셀(.xlsx)과 한글(.hwp, .hwpx)이에요. 파일 안에서 <b>칸 이름 줄이 있는 표</b>를 찾아 대장을 만들어요. 표가 여러 개면 고를 수 있어요.</dd>
        <dt>원본 서식은 어디에 있어요?</dt><dd>이 PC의 기록 파일 안에 함께 보관해요(5MB까지). 백업 파일에도 들어가서, PC를 바꿔도 같이 옮겨져요. 밖으로 보내지 않아요.</dd>
        <dt>칸을 고치면 적어 둔 기록은요?</dt><dd>그대로 남아요. 칸을 빼면 화면·인쇄에서만 안 보이고, 같은 칸을 다시 넣으면 다시 보여요.</dd>
        <dt>직접 만든 대장도 공유판·전자서명이 돼요?</dt><dd>아직은 안 돼요. 이 PC에서 적고, 인쇄해서 손으로 서명해요.</dd>
      </dl></details></section>`;
    return h;
  }
  async function moveLedger(id, dir) {
    const ids = allLedgers().map((d) => d.id);
    const i = ids.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    DATA.settings.ledgerOrder = ids;
    await persist(); render();
  }

  async function renderSettings(main) {
    const s = DATA.settings;
    const where = await window.Store.where();
    const total = allLedgers().reduce((n, d) => n + rowsOf(d.id).length, 0);
    main.innerHTML = `<div class="page-head"><div><h2>${CLOUD ? '설정 · 공유 권한' : '설정 · 백업'}</h2><p class="muted">여기 적은 내용은 인쇄할 때 서식에 들어가요.</p></div></div>
    <form id="sform" class="formcard narrow" autocomplete="off">
      <div class="grid">
        <div class="field"><label>학교명</label><input name="schoolName" value="${esc(s.schoolName)}" placeholder="예: ○○중학교"></div>
        <div class="field"><label>관리자 직급</label><input name="managerRank" value="${esc(s.managerRank)}" placeholder="예: 교사"><div class="help">서식 위의 "&lt; 관리자 : 직급 성명 &gt;"에 들어가요.${customMode() ? ' 대장을 만들 때 "관리자 줄"을 켠 대장에만 들어가요.' : ' 관리자는 저장매체 관리 책임을 맡은 부서의 장이에요 (제3조4, 1쪽).'}</div></div>
        <div class="field"><label>관리자 성명</label><input name="managerName" value="${esc(s.managerName)}">${customMode() ? '' : '<div class="help">점검자 이름 기본값으로도 써요.</div>'}</div>
        <div class="${customMode() ? 'hide-custom' : 'field'}" style="${customMode() ? 'display:none' : ''}"><div class="grid" style="margin:0">
        <div class="field"><label>분임사이버보안담당관 성명</label><input name="subOfficerName" value="${esc(s.subOfficerName)}"><div class="help">확인서(제7·8호)의 확인자예요.</div></div>
        <div class="field"><label>불법촬영카메라 점검 담당자</label><input name="spycamManager" value="${esc(s.spycamManager || '')}"><div class="help">불법촬영카메라 점검 대장 위 "담당자:" 칸에 들어가요.</div></div>
        <div class="field wide"><label>부서 목록 (쉼표로 구분)</label><input name="depts" value="${esc((s.depts || []).join(', '))}"><div class="help">관리번호 "부서명-일반-연번"에 쓰여요 (제8조②5, 4쪽).</div></div>
        <div class="field"><label>정기 점검 주기</label><select name="cycle">${[['semester', '학기마다 (1학기 3~8월, 2학기 9~2월)'], ['quarter', '분기마다'], ['month', '매달']].map(([v, l]) => `<option value="${v}" ${s.cycle === v ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="help">지침은 "정기적으로"라고만 정해요 (제7조②, 3쪽). 학교 계획에 맞춰 골라요.</div></div>
        <div class="field"><label>반출 경고 기준 (일)</label><input name="overdueDays" type="number" min="1" value="${esc(s.overdueDays || 7)}"><div class="help">반출한 지 이 날수가 넘으면 홈에서 빨갛게 보여요.</div></div>
        </div></div>
      </div>
      <div class="formfoot"><span></span><button class="btn primary" type="submit">설정 저장</button></div>
    </form>
    ${CLOUD ? '' : ledgerManageHTML()}
    <section class="formcard narrow">
      <h4 class="sub">백업 · 복원</h4>
      <p>모든 대장(${total}건)과 설정을 <b>파일 하나</b>(.json)로 저장해요. PC를 바꾸거나 다시 설치할 때 이 파일로 되살려요. 백업 파일은 학교 PC나 등록된 USB에만 보관해요.</p>
      <div class="btnrow"><button class="btn primary" id="bk">백업 파일 만들기</button><button class="btn" id="rs">백업에서 복원</button>${window.Store.isDesktop ? '<button class="btn ghost" id="od">데이터 폴더 열기</button>' : ''}</div>
      <p class="muted">저장 위치: ${esc(where)}${window.Store.isDesktop ? '<br>저장할 때마다 같은 폴더의 backups에 날짜별 자동 백업(최근 30일)도 남겨요.' : ''}</p>
      <p class="warn-note">🔓 기록 파일과 백업 파일은 <b>비밀번호 없이</b> 저장돼요. 이 PC에 로그인할 수 있는 사람은 열어 볼 수 있어요. PC 계정은 혼자 쓰고, 백업 파일을 USB로 옮길 때는 학교에 등록된 USB만 써요.</p>
    </section>
    <section class="formcard narrow" id="archiveSec">
      <h4 class="sub">기록 정리 (엑셀로 내보낸 뒤 지우기)</h4>
      <p>지난 기록을 <b>대장별 엑셀 파일</b>로 내보내고, 내보낸 기록은 프로그램에서 지워요. 지금 쓰고 있는 매체, 아직 반입 안 된 반출 기록은 지우지 않아요.</p>
      <p>지금 기록 크기: <b>${(window.Store.sizeOf(DATA) / 1048576).toFixed(2)}MB</b> (${total}건) · 이 크기를 넘으면 홈에서 알려 줘요:
        <input id="warnMB" type="number" min="1" step="1" value="${esc(s.warnMB || 10)}" style="width:80px"> MB</p>
      <p>보존기간: <input id="retYears" type="number" min="1" step="1" value="${esc(s.retentionYears || 5)}" style="width:80px"> 년 <span class="muted">(K-에듀파인 과제카드 기준. 내보낸 엑셀과 서명한 종이 대장은 이 기간 동안 보관해요. 정리한 내역과 엑셀 파일에 보관 만료일을 적어 둬요.)</span></p>
      <div class="btnrow"><button class="btn primary" data-archive>기록 정리하기</button></div>
      ${archiveHistoryHTML()}
    </section>
    ${CLOUD ? '' : `<section class="formcard narrow" id="cloudLinkSec">
      <h4 class="sub">구글 공유판: 다른 선생님에게 대장 맡기기</h4>
      <p>대장 하나를 다른 선생님이 대신 적게 하고 싶을 때 써요.</p>
      <ul class="easy"><li>내가 <b>허락한 선생님만</b> 카톡 링크로 들어와 그 대장을 적어요.</li>
        <li>링크가 다른 사람에게 가도, 허락받지 않은 사람은 <b>못 들어와요</b>.</li>
        <li>일이 끝나면 허락을 <b>다시 거둘 수</b> 있어요.</li></ul>
      <div class="field"><label>공유판 주소 <span class="muted">(처음 한 번만 붙여 넣어요)</span></label><input id="cloudUrl" value="${esc(s.webUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec"></div>
      <p class="muted">함께 쓰는 대장에 체크해요.</p>
      ${customMode() ? '<p class="muted">직접 만든 대장은 아직 공유판에 넣을 수 없어요. 지침 대장(예전부터 쓰던 PC)만 공유할 수 있어요.</p>' : ''}
      <div class="checks">${(customMode() ? [] : LEDGERS).filter((d) => d.id !== 'infosys' && !isHidden(d.id)).map((d) => `<label class="chk"><input type="checkbox" data-cloudled="${d.id}" ${(s.cloudLedgers || []).includes(d.id) ? 'checked' : ''}> ${esc(d.menu)} <span class="muted">${esc(d.no)}</span></label>`).join('')}</div>
      <div class="btnrow"><button class="btn" id="openCloud">공유판 열기</button></div>
      <details class="more"><summary>자세히</summary>
        <dl class="qa">
          <dt>공유판이 뭐예요?</dt><dd>구글에 만들어 두는 작은 웹사이트예요. 함께 쓰는 대장의 기록은 내 구글 드라이브의 <b>구글 시트</b>(구글 엑셀)에 저장돼요.</dd>
          <dt>이 PC 기록은 어떻게 돼요?</dt><dd>그대로 이 PC에 남아요. 공유판 기록과 따로 저장돼요.</dd>
          <dt>공유판 주소는 어디서 나와요?</dt><dd>공유판을 처음 만들 때(script.google.com → 배포) 나오는 <b>…/exec</b>로 끝나는 주소예요. 만드는 법은 「공유판 설치 안내」에 있어요.</dd>
          <dt>체크하면 뭐가 달라져요?</dt><dd>그 대장 화면 위에 <b>공유판에서 열기</b> 버튼이 생겨요.</dd>
          <dt>허락은 어디서 줘요?</dt><dd>공유판의 <b>설정 · 공유 권한</b>에서 선생님의 구글 주소를 적고 <b>권한 주기</b>, 끝나면 <b>회수</b>를 눌러요.</dd>
          <dt>이 PC 기록을 공유판으로 옮기려면?</dt><dd>이 화면의 <b>백업 파일 만들기</b>로 파일을 만든 뒤, 공유판의 <b>백업 파일에서 옮기기</b>에서 그 파일을 골라요.</dd>
          <dt>담당자가 바뀌면요?</dt><dd>공유판 <b>설정 → 담당자 인계</b>에서 새 담당자 구글 주소로 넘겨요. 이 PC 기록은 백업 파일로 넘겨요.</dd>
          <dt>정보시스템(IP) 대장이 목록에 없어요.</dt><dd>IP 현황은 비공개로 관리해야 해서 공유하지 않아요.</dd>
        </dl>
      </details>
    </section>`}
    ${CLOUD || !window.ESign ? '' : window.ESign.settingsHTML()}
    ${CLOUD ? '' : `<section class="formcard narrow" id="updateSec">
      <h4 class="sub">새 버전으로 바꾸기 (업데이트)</h4>
      <p>지금 버전: <b id="appVer">${window.api ? '…' : '브라우저판'}</b></p>
      ${window.api && window.api.checkUpdate ? `<div id="updBox">${updateBoxHTML()}</div>
      <label class="chk"><input type="checkbox" id="autoUpd" ${DATA.settings.autoUpdateCheck === false ? '' : 'checked'}> 프로그램을 켤 때 새 버전이 있는지 확인하기</label>
      <p class="muted">업데이트해도 <b>적어 둔 기록은 그대로</b> 남아요.</p>
      <details class="more"><summary>자세히</summary><dl class="qa">
        <dt>무엇을 주고받아요?</dt><dd>깃허브(github.com)에서 새 버전 번호와 설치 파일만 받아요. 기록·설정은 아무것도 보내지 않아요.</dd>
        <dt>기록은 왜 안전해요?</dt><dd>기록은 프로그램 폴더가 아니라 %APPDATA%\\정보업무 프로그램\\기록에 따로 있어요. 설치 직전에 한 번 더 백업해 둬요(기록\\backups 폴더).</dd>
        <dt>"PC 보호" 창이 떠요.</dt><dd>개인이 만든 무료 프로그램이라 나와요. <b>추가 정보 → 실행</b>을 눌러요.</dd>
        <dt>가짜 업데이트는 어떻게 막아요?</dt><dd>새 버전마다 배포 담당자의 <b>서명</b>이 붙어 있어요. 프로그램이 서명을 확인하고, 맞지 않으면 설치하지 않아요.</dd>
      </dl></details>
      ${window.api.signRelease && RELEASE_TOOLS ? `<details class="more"><summary>배포 담당자 도구</summary><div class="qa">
        <p>새 버전을 내는 사람만 써요. 다른 선생님은 쓸 일이 없어요.</p>
        <ol class="mini"><li><b>서명 열쇠 만들기</b>는 처음 한 번만 해요. 열쇠 파일(.pem) 내용과 암호를 깃허브 저장소의 <b>비밀 금고</b>(Settings → Secrets)에 넣고, 공개 열쇠는 개발자에게 보내요.</li>
          <li>그다음부터는 새 버전을 올리면 깃허브가 비밀 금고의 열쇠로 <b>자동으로 서명</b>해요.</li>
          <li><b>릴리스 서명하기</b>는 자동 서명이 안 될 때만 손으로 서명하는 예비 버튼이에요.</li></ol>
        <div class="btnrow"><button class="btn sm" id="signGen">서명 열쇠 만들기</button><button class="btn sm" id="signDo">릴리스 서명하기</button></div></div></details>` : ''}` : `<p class="muted">브라우저판은 새 html 파일로 바꿔 열면 돼요. 기록은 이 브라우저에 남아 있어요.</p>`}
    </section>`}
    <section class="formcard narrow">
      <h4 class="sub">이 프로그램은</h4>
      <p class="muted">${esc(window.APP_DEF.SRC)}의 서식(제1·3·4·5·7·8호), 정보시스템(IP 포함) 관리대장 서식, 「2026년 불법촬영카메라 점검 체계 운영 계획」(경남교육청) 참고3 점검 대장의 칸 구성을 따랐어요. 기록은 이 PC 안에만 저장하고 인터넷으로 보내지 않아요. (업데이트 확인 때만 깃허브에서 새 버전 정보를 받아요.)</p>
      <p class="copy">© 2026 양쌤스튜디오 · <a href="https://yangssaem.com/" data-brand>yangssaem.com</a><br>이 프로그램은 양쌤스튜디오가 만들었어요. 고치거나 다시 나눌 때도 만든 곳 표시는 지워 주지 마세요.</p>
    </section>`;
    $('#sform').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      Object.assign(DATA.settings, {
        schoolName: f.get('schoolName').trim(), managerRank: f.get('managerRank').trim(), managerName: f.get('managerName').trim(),
        subOfficerName: f.get('subOfficerName').trim(), depts: f.get('depts').split(/[,，]/).map((x) => x.trim()).filter(Boolean),
        spycamManager: (f.get('spycamManager') || '').trim(),
        cycle: f.get('cycle'), overdueDays: Number(f.get('overdueDays')) || 7,
      });
      await persist();
      renderNav();
      toast('설정을 저장했어요.');
    });
    $$('[data-lo-move]', main).forEach((b) => b.addEventListener('click', () => { const [id, d] = b.dataset.loMove.split('|'); moveLedger(id, +d); }));
    $$('[data-lo-show]', main).forEach((c) => c.addEventListener('change', async () => {
      const id = c.dataset.loShow, h = new Set(DATA.settings.hiddenLedgers || []);
      if (c.checked) h.delete(id); else h.add(id);
      DATA.settings.hiddenLedgers = [...h];
      await persist(); renderNav();
      toast(c.checked ? '메뉴에 다시 보여요.' : '메뉴에서 숨겼어요. 기록은 그대로예요.');
    }));
    $('#bk').addEventListener('click', async () => {
      const ok = await window.Store.saveText(`정보업무_백업_${today()}.json`, JSON.stringify(DATA, null, 1));
      if (ok) toast('백업 파일을 만들었어요.');
    });
    $('#rs').addEventListener('click', async () => {
      const txt = await window.Store.openText();
      if (!txt) return;
      let d;
      try { d = JSON.parse(txt); } catch (e) { return toast('백업 파일을 읽지 못했어요.', true); }
      if (!d || d.app !== 'infowork' || !d.ledgers) return toast('정보업무 프로그램 백업 파일이 아니에요.', true);
      const n = Object.values(d.ledgers).reduce((a, b) => a + (b ? b.length : 0), 0);
      if (!(await confirmBox('백업에서 복원할까요?', `백업 파일(${esc(fmtDate((d.savedAt || '').slice(0, 10)) || '날짜 모름')}, ${n}건)로 <b>지금 기록을 모두 바꿔요</b>. 지금 기록이 필요하면 먼저 백업 파일을 만들어 두세요.`, '복원', true))) return;
      DATA = window.Store.normalize(d);
      rebuildDefs();
      await persist();
      toast('복원했어요.');
      render();
    });
    if ($('#od')) $('#od').addEventListener('click', () => window.Store.openDataFolder());
    $('#retYears').addEventListener('change', async (e) => {
      DATA.settings.retentionYears = Math.max(1, Number(e.target.value) || 5);
      await persist();
      toast(`보존기간을 ${DATA.settings.retentionYears}년으로 바꿨어요.`);
    });
    $('#warnMB').addEventListener('change', async (e) => {
      DATA.settings.warnMB = Math.max(1, Number(e.target.value) || 10);
      await persist();
      toast(`알림 기준을 ${DATA.settings.warnMB}MB로 바꿨어요.`);
    });
    if (CLOUD) {
      $('#archiveSec') && $('#archiveSec').remove();
      main.insertAdjacentHTML('beforeend', shareSectionHTML());
      if ($('#webUrl')) $('#webUrl').addEventListener('change', async (e) => { DATA.settings.webUrl = e.target.value.trim(); await persist(); render(); });
      $('#importPc').addEventListener('click', importFromPc);
      if ($('#hoStart')) $('#hoStart').addEventListener('click', async () => {
        const email = ($('#hoEmail').value || '').trim();
        if (!email) return toast('새 담당자 구글 주소를 적어 주세요.', true);
        if (!(await confirmBox('담당자 인계를 시작할까요?', `<b>${esc(email)}</b> 님이 모든 공유 대장의 편집자가 되고, 공유판에서 "인계 받기"를 누르면 관리자가 바뀌어요. 받기 전에는 언제든 취소할 수 있어요.`, '인계 시작'))) return;
        await cloudRun('인계를 시작했어요. 새 담당자에게 공유판 주소를 보내 주세요.', () => window.Store.call('startHandover', email));
      });
      if ($('#hoCancel')) $('#hoCancel').addEventListener('click', async () => {
        if (!(await confirmBox('인계를 취소할까요?', '인계 때문에 새 담당자에게 준 시트 편집 권한도 다시 거둬요.', '인계 취소', true))) return;
        await cloudRun('인계를 취소했어요.', () => window.Store.call('cancelHandover'));
      });
      if ($('#hoCopy')) $('#hoCopy').addEventListener('click', () => copyText($('#hoLink').value, $('#hoLink')));
      $('#reloadCloud').addEventListener('click', async () => { DATA = await window.Store.load(); render(); toast('새로 불러왔어요.'); });
      return;
    }
    if (window.api && window.api.version && $('#appVer')) window.api.version().then((v) => { $('#appVer').textContent = 'v' + v; });
    const askPass = async (title, twice) => {
      const r = await modal({ title, body: `<div class="field"><label>열쇠 암호 (8자 이상)</label><input type="password" name="p1" autocomplete="new-password"></div>${twice ? '<div class="field"><label>한 번 더</label><input type="password" name="p2" autocomplete="new-password"></div>' : ''}<p class="muted">암호를 잊으면 열쇠를 쓸 수 없어요. 종이에 적어 안전한 곳에 둬요.</p>`,
        buttons: [{ label: '취소', value: false }, { label: '확인', value: true, primary: true }], read: (w) => ({ p1: $('[name=p1]', w).value, p2: twice ? $('[name=p2]', w).value : null }) });
      if (r.value !== true) return null;
      if (twice && r.values.p1 !== r.values.p2) { toast('두 암호가 달라요.', true); return null; }
      return r.values.p1;
    };
    if ($('#signGen')) $('#signGen').addEventListener('click', async () => {
      const p = await askPass('서명 열쇠 만들기', true); if (!p) return;
      try { const r = await window.api.signGenKey(p); if (r) { await modal({ title: '서명 열쇠를 만들었어요', wide: true, body: `<p>열쇠 파일: <b>${esc(r.file)}</b></p><ol class="mini"><li>열쇠 파일(.pem)을 메모장으로 열어 전부 복사해서 깃허브 저장소 <b>Settings → Secrets and variables → Actions</b>에 <b>INFOWORK_SIGN_KEY</b>로 넣어요.</li><li>방금 정한 암호는 <b>INFOWORK_SIGN_PASS</b>로 넣어요.</li><li>열쇠 파일은 내 구글 드라이브에 백업하고, 이 PC에서는 지워요.</li><li>아래 <b>공개 열쇠</b>는 개발자에게 보내 주세요. 남이 봐도 괜찮아요.</li></ol><p>열쇠 파일과 암호는 비밀 금고 말고 다른 곳(채팅·메일)에는 보내지 마세요.</p><pre class="upd-notes">${esc(r.publicKey)}</pre>` }); } }
      catch (e) { toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
    });
    if ($('#signDo')) $('#signDo').addEventListener('click', async () => {
      const p = await askPass('릴리스 서명하기', false); if (!p) return;
      try { const r = await window.api.signRelease(p); if (r) toast('서명했어요: ' + r.file.split(/[\\/]/).pop() + ' 파일을 릴리스에 올려 주세요.'); }
      catch (e) { toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
    });
    if ($('#autoUpd')) $('#autoUpd').addEventListener('change', async (e) => { DATA.settings.autoUpdateCheck = e.target.checked; await persist(); toast(e.target.checked ? '켤 때 새 버전을 확인해요.' : '켤 때 확인하지 않아요. 필요할 때 [업데이트 확인]을 눌러요.'); });
    $('#cloudUrl').addEventListener('change', async (e) => { DATA.settings.webUrl = e.target.value.trim(); await persist(); toast('공유판 주소를 저장했어요.'); });
    $$('[data-cloudled]').forEach((el) => el.addEventListener('change', async () => {
      DATA.settings.cloudLedgers = $$('[data-cloudled]').filter((x) => x.checked).map((x) => x.dataset.cloudled);
      await persist();
    }));
    $('#openCloud').addEventListener('click', () => openCloud(''));
  }

  // ---------------------------------------------------------------- 이벤트
  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-upd-do]')) { e.preventDefault(); return doUpdate(); }
    const imp = e.target.closest('[data-import]'); if (imp) { e.preventDefault(); return importLedger(imp.dataset.import); }
    if (e.target.closest('[data-upd-check]')) { e.preventDefault(); return checkUpdate(false); }
    if (e.target.closest('[data-handover-accept]')) { e.preventDefault(); return acceptHandover(); }
    if (window.ESign && window.ESign.onClick(e)) return;
    const oc = e.target.closest('[data-opencloud]');
    if (oc) { e.preventDefault(); return openCloud(oc.dataset.opencloud); }
    const sc = e.target.closest('[data-share-create],[data-grant],[data-revoke],[data-copylink]');
    if (sc && !sc.closest('.modal-wrap')) { e.preventDefault(); return shareClick(sc); }
    const t = e.target.closest('[data-go],[data-new],[data-edit],[data-del],[data-return],[data-preview],[data-print-doc],[data-filter],[data-today],[data-now],[data-item-add],[data-item-del],[data-checkall],[data-checknone],[data-archive]');
    if (!t || t.closest('.modal-wrap')) return;
    if (t.tagName === 'A') e.preventDefault();
    const d = t.dataset;
    if (d.go) return go(d.go);
    if (d.new) { VIEW = { name: 'form', id: d.new }; return render(); }
    if (d.edit) { const [id, rid] = d.edit.split(':'); VIEW = { name: 'form', id, rowId: rid }; return render(); }
    if (d.filter) { listState[VIEW.id].filter = d.filter; return render(); }
    if (d.today) { $('#' + d.today).value = today(); return; }
    if (d.now) { $('#' + d.now).value = nowDT(); return; }
    if (d.itemAdd !== undefined) {
      const def = DEFS[VIEW.id], box = $('#items');
      box.insertAdjacentHTML('beforeend', box.tagName === 'TBODY' ? paperItemRow(def, null, $$('.item', box).length + 1) : itemCardHTML(def, null, $$('.item', box).length + 1));
      updateReq(def, $('#form'));
      return;
    }
    if (d.itemDel !== undefined) {
      const box = $('#items');
      if ($$('.item', box).length <= 1) return toast('매체는 하나 이상 있어야 해요.');
      t.closest('.item').remove();
      $$('.item-head b, .item-no', box).forEach((b, i) => (b.textContent = i + 1));
      updateReq(DEFS[VIEW.id], $('#form'));
      return;
    }
    if (d.checkall !== undefined || d.checknone !== undefined) {
      const box = t.closest('.checks');
      $$('input[type=checkbox]', box).forEach((c) => (c.checked = d.checkall !== undefined));
      box.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (d.archive !== undefined) return openArchive();
    if (d.preview) return openPreview(DEFS[d.preview]);
    if (d.printDoc) { const def = DEFS[VIEW.id]; return openPreview(def, [rowsOf(def.id).find((r) => r.id === d.printDoc)]); }
    if (d.del) {
      const def = DEFS[VIEW.id];
      const r = rowsOf(def.id).find((x) => x.id === d.del);
      if (!r) return;
      if (!(await confirmBox('삭제할까요?', `<b>${esc(rowTitle(def, r))}</b> 기록을 지워요. 되돌릴 수 없어요.${def.id === 'media' || def.id === 'sep' ? '<br>버리거나 다시 쓰는 매체라면 지우지 말고 확인서를 써서 "사용 끝"으로 남기는 게 맞아요 (제14조①).' : def.id === 'infosys' ? '<br>장비를 버렸다면 지우지 말고 "사용 끝 일자"를 적어 기록으로 남기는 게 좋아요.' : ''}`, '삭제', true))) return;
      DATA.ledgers[def.id] = rowsOf(def.id).filter((x) => x.id !== d.del);
      await persist();
      toast('삭제했어요.');
      return render();
    }
    if (d.return) {
      const r = rowsOf('carry').find((x) => x.id === d.return);
      if (!r) return;
      const res = await modal({
        title: '반입 처리',
        body: `<p><b>${esc(r.equipName || '')} ${esc(r.mgmtNo || '')}</b> (${esc(r.handler || '')})이 돌아왔나요?</p>
          <div class="field"><label>반입 일시</label><input type="datetime-local" id="rtTime" value="${nowDT()}"></div>
          <div class="field"><label>확인자</label><input id="rtConf" value="${esc(r.confirmer || DATA.settings.managerName || '')}"></div>
          <label class="chk"><input type="checkbox" name="scan" checked> 최신 백신으로 검사했어요 (질의응답 1, 20쪽)</label>`,
        buttons: [{ label: '취소', value: false }, { label: '반입 처리', value: true, primary: true }],
        read: (w) => ({ time: $('#rtTime', w).value, conf: $('#rtConf', w).value.trim() }),
      });
      if (res.value !== true) return;
      r.inTime = res.values.time || nowDT();
      if (res.values.conf) r.confirmer = res.values.conf;
      r.updatedAt = new Date().toISOString();
      await persist();
      toast('반입 처리했어요.');
      return render();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'q' && VIEW.name === 'ledger') {
      listState[VIEW.id].q = e.target.value;
      const pos = e.target.selectionStart;
      $('#main').innerHTML = ledgerHTML(DEFS[VIEW.id]);
      const q = $('#q');
      q.focus();
      q.setSelectionRange(pos, pos);
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.fill && el.value) {
      const hit = findRegistry(el.value);
      if (!hit) return;
      const map = JSON.parse(el.dataset.fill);
      const scope = el.closest('.item') || el.closest('form');
      for (const [to, from] of Object.entries(map)) {
        const t = $(`[data-key="${to}"]`, scope);
        if (t) t.value = hit.row[from] || '';
      }
    }
  });

  // ---------------------------------------------------------------- 활용 안내창
  async function openGuide(first) {
    if (!window.Guide || $('.guide-wrap')) return;
    const r = await window.Guide.open({ cloud: CLOUD, isOwner: !CLOUD || cloud().isOwner, custom: customMode(), first });
    if (first && r.hide) { try { localStorage.setItem('infowork-guide-hidden', '1'); } catch (e) { /* 저장 못 해도 괜찮아요 */ } }
  }

  // ---------------------------------------------------------------- 시작
  (async function start() {
    try { DATA = await window.Store.load(); }
    catch (e) {
      $('#main').innerHTML = `<div class="empty"><p>기록을 불러오지 못했어요: ${esc(e.message || e)}</p><p class="muted">인터넷 연결과 구글 로그인을 확인하고 새로 고침해 주세요.</p></div>`;
      return;
    }
    if (CLOUD) {
      const c = cloud();
      $('.local-badge').textContent = `구글 시트 · ${c.me || ''}`;
      $('.local-badge').title = '공유 대장의 기록은 구글 시트에 저장돼요. 편집 권한을 받은 사람만 열 수 있어요.';
      if (c.start && c.access[c.start]) VIEW = { name: 'ledger', id: c.start };
    }
    if (!CLOUD && window.api && window.api.releaseTools) { try { RELEASE_TOOLS = await window.api.releaseTools(); } catch (e) { RELEASE_TOOLS = false; } }
    if (window.ESign && !CLOUD) window.ESign.init({ data: () => DATA, modal, esc, persist, toast, render });
    if (window.LedgerMaker && !CLOUD) window.LedgerMaker.init({ data: () => DATA, modal, esc, persist, toast, go, confirm: confirmBox, changed: () => { rebuildDefs(); render(); } });
    rebuildDefs();
    render();
    $('#guideBtn').addEventListener('click', () => openGuide(false));
    // 만든 곳(양쌤스튜디오) 링크는 기본 브라우저로 열어요
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href^="https://yangssaem.com/"]');
      if (!a) return;
      e.preventDefault();
      if (window.api && window.api.openExternal) window.api.openExternal(a.href); else window.open(a.href, '_blank', 'noopener');
    });
    let hidden = false;
    try { hidden = localStorage.getItem('infowork-guide-hidden') === '1'; } catch (e) { hidden = false; }
    if (!hidden) openGuide(true);
    if (!CLOUD && window.api && window.api.checkUpdate && DATA.settings.autoUpdateCheck !== false) setTimeout(() => checkUpdate(true).catch(() => {}), 1500);
    window.__app = { get data() { return DATA; }, go, render };
  })();
})();
