// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/*
 * 우리 학교 대장 만들기 (v2.6)
 * 선생님이 넣은 서식 파일(엑셀·한글)에서 표 제목과 칸 이름을 읽어 대장을 만들어요.
 * 만든 대장 정보는 기록 파일의 customLedgers에, 원본 서식은 그 안에 함께(이 PC 안에만) 보관해요.
 */
(function () {
  let C = null; // 화면 쪽 도구 (init에서 받아요)
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const ACCEPT = '.xlsx,.hwp,.hwpx,.csv';
  const MAX_READ = 30 * 1048576; // 읽을 수 있는 서식 크기
  const MAX_KEEP = 5 * 1048576; // 원본으로 보관하는 크기
  const TYPES = [
    ['text', '글'], ['textarea', '긴 글'], ['date', '날짜'], ['datetime', '날짜·시각'], ['number', '숫자'],
    ['select', '고르기'], ['serial', '연번 (자동 번호)'], ['sign', '서명·도장 (인쇄 후)'],
  ];
  const TYPE_NAME = Object.fromEntries(TYPES);

  function guessType(label, serial) {
    const l = String(label).replace(/\s/g, '');
    if (serial) return 'serial';
    if (/서명|날인|\(인\)|^인$|도장/.test(l)) return 'sign';
    if (/일시|시각|시간/.test(l)) return 'datetime';
    if (/일자|날짜|년월일|연월일|기간|[^요]일$/.test(l)) return 'date';
    if (/수량|개수|대수|매수|금액|횟수|인원|^수$/.test(l)) return 'number';
    if (/내용|사유|조치|의견|특이사항/.test(l)) return 'textarea';
    return 'text';
  }

  // ------------------------------------------------------------ 저장된 정보 → 대장 정의
  function toDef(spec) {
    const fields = [];
    const columns = [];
    for (const f of spec.fields) {
      const label = f.label.replace(/\n/g, ' ');
      if (f.type === 'serial') { columns.push({ label: f.label, group: f.group || undefined, value: '{#}', width: f.width }); continue; }
      if (f.type === 'sign') { columns.push({ label: f.label, group: f.group || undefined, value: '', width: f.width }); continue; }
      const fd = { key: f.key, label: f.group ? `${f.group} ${label}` : label, type: f.type };
      if (f.type === 'select') { fd.options = f.options || []; fd.allowCustom = true; fd.remember = true; }
      if (f.type === 'text') fd.remember = true;
      if (f.type === 'date') fd.default = f.required ? 'today' : undefined;
      if (f.required) fd.required = true;
      fields.push(fd);
      columns.push({ label: f.label, group: f.group || undefined, value: `{${f.key}}`, width: f.width });
    }
    const sum = columns.reduce((n, c) => n + (Number(c.width) || 1), 0) || 1;
    columns.forEach((c) => { c.width = Math.max(3, Math.round(((Number(c.width) || 1) / sum) * 1000) / 10); });
    const keys = fields.map((f) => f.key);
    return {
      id: spec.id,
      custom: true,
      no: spec.formNo || '우리 학교 서식',
      formNo: spec.formNo ? undefined : false,
      title: spec.title,
      menu: spec.title.length > 18 ? spec.title.slice(0, 17) + '…' : spec.title,
      tag: '우리 학교',
      section: '우리 학교 대장',
      kind: 'ledger',
      orientation: spec.orientation || (columns.length >= 7 ? 'landscape' : 'portrait'),
      rowsPerPage: Number(spec.rowsPerPage) || (spec.orientation === 'portrait' ? 20 : 15),
      managerLine: !!spec.managerLine,
      summary: '선생님이 넣은 서식으로 만든 대장이에요. 칸 이름과 종류는 설정 → 대장 관리에서 고칠 수 있어요.',
      basis: [],
      src: '',
      fields,
      print: { columns },
      listColumns: keys.slice(0, 5),
      titleKey: keys[0],
      form: spec.form ? { name: spec.form.name, size: spec.form.size, addedAt: spec.form.addedAt, kept: !!spec.form.b64 } : null,
    };
  }

  // ------------------------------------------------------------ 파일 받기
  function pickFile() {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = ACCEPT; inp.style.display = 'none';
      inp.addEventListener('change', () => { resolve(inp.files && inp.files[0] ? inp.files[0] : null); inp.remove(); });
      document.body.appendChild(inp); inp.click();
    });
  }
  function toB64(buf) {
    const bytes = new Uint8Array(buf); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }

  async function readFile(file) {
    if (!file) return null;
    if (/\.xls$/i.test(file.name)) throw new Error('옛 엑셀(.xls)은 읽지 못해요. 엑셀에서 [다른 이름으로 저장] → "Excel 통합 문서(.xlsx)"로 저장해 넣어 주세요.');
    if (!/\.(xlsx|hwp|hwpx|csv)$/i.test(file.name)) throw new Error('엑셀(.xlsx)이나 한글(.hwp, .hwpx) 서식 파일을 넣어 주세요.');
    if (file.size > MAX_READ) throw new Error('파일이 너무 커요(30MB까지). 대장 서식 쪽만 따로 저장해 넣어 주세요.');
    const buf = await file.arrayBuffer();
    const r = await window.FormRead.read(file.name, buf);
    const cands = window.FormRead.candidates(r.tables);
    if (!cands.length) throw new Error('파일 안에서 칸 이름이 있는 표를 찾지 못했어요. 대장 표의 맨 윗줄(칸 이름 줄)이 보이는 서식인지 확인해 주세요.');
    return { name: file.name, size: file.size, buf, cands };
  }

  function fieldsFrom(a, oldFields) {
    const used = new Set();
    let n = 0;
    const nextKey = () => { let k; do k = 'c' + (++n); while ((oldFields || []).some((f) => f.key === k) || used.has(k)); return k; };
    return a.columns.map((col) => {
      const old = (oldFields || []).find((f) => !used.has(f.key) && f.label === col.label && (f.group || '') === (col.group || ''));
      const key = old ? old.key : nextKey();
      used.add(key);
      return { key, label: col.label, group: col.group || '', type: old ? old.type : guessType(col.label, col.serial), options: old ? old.options || [] : [], required: old ? !!old.required : false, width: col.width };
    });
  }

  // ------------------------------------------------------------ 편집 창
  function tableHTML(st) {
    const esc = C.esc;
    return `<table class="lm-cols"><thead><tr><th class="lm-ord">순서</th><th>묶음 <span class="muted">(두 줄 머리글)</span></th><th>칸 이름</th><th>종류</th><th>고르기 목록 <span class="muted">(쉼표로)</span></th><th class="lm-req">꼭 적기</th><th class="lm-w">너비</th><th></th></tr></thead><tbody>` +
      st.fields.map((f, i) => `<tr data-i="${i}">
        <td class="lm-ord"><button type="button" class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'} title="위로">▲</button><button type="button" class="btn sm ghost" data-down="${i}" ${i < st.fields.length - 1 ? '' : 'disabled'} title="아래로">▼</button></td>
        <td><input data-f="group" value="${esc(f.group)}" placeholder="없음"></td>
        <td><input data-f="label" value="${esc(f.label.replace(/\n/g, ' '))}"></td>
        <td><select data-f="type">${TYPES.map(([v, l]) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td><input data-f="options" value="${esc((f.options || []).join(', '))}" ${f.type === 'select' ? '' : 'disabled'} placeholder="${f.type === 'select' ? '예: 유, 무' : ''}"></td>
        <td class="lm-req"><input type="checkbox" data-f="required" ${f.required ? 'checked' : ''} ${f.type === 'serial' || f.type === 'sign' ? 'disabled' : ''}></td>
        <td class="lm-w"><input type="number" min="1" max="60" data-f="width" value="${esc(Math.round(f.width) || 10)}"></td>
        <td><button type="button" class="btn sm ghost" data-del="${i}" title="이 칸 빼기">빼기</button></td></tr>`).join('') +
      '</tbody></table>';
  }
  function previewHTML(st) {
    const esc = C.esc;
    const cols = st.fields.filter((f) => f.label.trim()).map((f) => ({ label: f.label, group: f.group || undefined, width: Number(f.width) || 10 }));
    if (!cols.length) return '<p class="muted">칸이 없어요.</p>';
    const sum = cols.reduce((n, c) => n + c.width, 0);
    const head = window.Fmt.headerRows(cols);
    const s = C.data().settings;
    return `<div class="lm-paper ${st.orientation}">${st.formNo ? `<div class="p-formno">&lt; ${esc(st.formNo)} &gt;</div>` : ''}<div class="p-title">${esc(st.title || '(대장 이름)')}</div>` +
      (st.managerLine ? `<div class="p-mgr">&lt; 관리자 : ${esc(s.managerRank || '')} ${esc(s.managerName || '○○○')} &gt;</div>` : '') +
      `<table class="ptable"><colgroup>${cols.map((c) => `<col style="width:${(c.width / sum) * 100}%">`).join('')}</colgroup><thead>${head.map((hr) => '<tr>' + hr.map((h) => `<th colspan="${h.colspan}" rowspan="${h.rowspan}">${esc(h.label).replace(/\n/g, '<br>')}</th>`).join('') + '</tr>').join('')}</thead>` +
      `<tbody>${[1, 2].map((n) => '<tr>' + cols.map((c, i) => `<td>${st.fields[i] && st.fields[i].type === 'serial' ? n : ''}</td>`).join('') + '</tr>').join('')}</tbody></table></div>`;
  }

  function readInputs(wrap, st) {
    $$('#lmCols tr[data-i]', wrap).forEach((tr) => {
      const f = st.fields[+tr.dataset.i];
      if (!f) return;
      for (const el of $$('[data-f]', tr)) {
        const k = el.dataset.f;
        if (k === 'required') f.required = el.checked;
        else if (k === 'options') f.options = el.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
        else if (k === 'width') f.width = Math.max(1, Number(el.value) || 1);
        else if (k === 'label') { if (f.label.replace(/\n/g, ' ') !== el.value) f.label = el.value; }
        else f[k] = el.value;
      }
    });
    st.title = ($('#lmTitle', wrap) || {}).value || '';
    st.formNo = ($('#lmFormNo', wrap) || {}).value || '';
    st.orientation = ($('#lmOri', wrap) || {}).value || st.orientation;
    st.managerLine = !!($('#lmMgr', wrap) || {}).checked;
  }

  function validate(st) {
    const named = st.fields.filter((f) => f.label.trim());
    if (!st.title.trim()) return '대장 이름을 적어 주세요.';
    if (named.filter((f) => f.type !== 'serial' && f.type !== 'sign').length < 1) return '적을 칸(글·날짜·숫자 등)이 하나는 있어야 해요.';
    if (named.length > 30) return '칸이 너무 많아요(30칸까지).';
    const dup = named.map((f) => (f.group || '') + '/' + f.label.trim()).find((x, i, a) => a.indexOf(x) !== i);
    if (dup) return `같은 이름의 칸이 두 번 있어요: ${dup.split('/')[1]}`;
    return '';
  }

  /** 편집 창을 열어요. 돌려주는 값: 저장할 spec 또는 null */
  async function editor({ spec, file, existingRows }) {
    const esc = C.esc;
    let ci = 0;
    const st = spec ? JSON.parse(JSON.stringify({ title: spec.title, formNo: spec.formNo || '', orientation: spec.orientation, managerLine: !!spec.managerLine, fields: spec.fields }))
      : { title: '', formNo: '', orientation: 'landscape', managerLine: false, fields: [] };
    const applyCand = (i) => {
      const a = file.cands[i].a;
      st.fields = fieldsFrom(a, spec && spec.fields);
      if (!spec || !st.title) st.title = a.title || file.name.replace(/\.[^.]+$/, '');
      if (!spec) { st.formNo = a.formNo || ''; st.managerLine = !!a.managerLine; }
      st.orientation = st.fields.length >= 7 ? 'landscape' : 'portrait';
    };
    if (file) applyCand(0);
    let msg = '';
    for (;;) {
      const candSel = file && file.cands.length > 1
        ? `<div class="field wide"><label>서식 안의 표 고르기 <span class="muted">(표가 ${file.cands.length}개 있어요)</span></label><select id="lmCand">${file.cands.map((c, i) => `<option value="${i}" ${i === ci ? 'selected' : ''}>표 ${c.i + 1} · ${esc(c.a.title || '(제목 없음)')} · 칸 ${c.a.columns.length}개: ${esc(c.a.columns.slice(0, 4).map((x) => x.label.replace(/\n/g, ' ')).join(', '))}${c.a.columns.length > 4 ? '…' : ''}</option>`).join('')}</select></div>` : '';
      const body = `${msg ? `<p class="lm-msg">${esc(msg)}</p>` : ''}
        ${file ? `<p class="muted">「${esc(file.name)}」에서 표를 읽었어요. 칸 이름과 종류가 맞는지 보고 고쳐 주세요. 원본 서식은 ${file.size <= MAX_KEEP ? '이 PC 기록 안에 함께 보관해서 나중에 [원본 서식 열기]로 볼 수 있어요' : '5MB가 넘어서 보관하지 않아요'}.</p>` : ''}
        ${existingRows ? `<p class="muted">이미 적은 기록이 ${existingRows}건 있어요. 칸을 빼도 적어 둔 내용은 지워지지 않고, 같은 칸을 다시 넣으면 다시 보여요.</p>` : ''}
        <div class="grid lm-top">${candSel}
          <div class="field"><label>대장 이름 <span class="req">*</span></label><input id="lmTitle" value="${esc(st.title)}" placeholder="예: 교내 PC 관리대장"></div>
          <div class="field"><label>서식 번호 <span class="muted">(없으면 비워요)</span></label><input id="lmFormNo" value="${esc(st.formNo)}" placeholder="예: 제2호 서식"></div>
          <div class="field"><label>용지 방향</label><select id="lmOri"><option value="landscape" ${st.orientation === 'landscape' ? 'selected' : ''}>가로</option><option value="portrait" ${st.orientation === 'portrait' ? 'selected' : ''}>세로</option></select></div>
          <div class="field"><label for="lmMgr">관리자 줄</label><div class="lm-chk"><input type="checkbox" id="lmMgr" ${st.managerLine ? 'checked' : ''}><span>제목 아래 "&lt; 관리자 : 직급 성명 &gt;" 넣기</span></div></div>
        </div>
        <h4 class="sub">칸 <span class="muted">(왼쪽부터 순서대로. 연번은 자동 번호, 서명 칸은 인쇄한 뒤 손으로 써요)</span></h4>
        <div id="lmCols">${tableHTML(st)}</div>
        <button type="button" class="btn sm" id="lmAdd">＋ 칸 추가</button>
        <h4 class="sub">인쇄 모양 미리보기</h4>
        <div id="lmPrev">${previewHTML(st)}</div>`;
      const p = C.modal({ title: spec ? `대장 고치기 · ${spec.title}` : '서식으로 대장 만들기', body, wide: true,
        buttons: [{ label: '취소', value: false }, { label: spec ? '고친 내용 저장' : '대장 만들기', value: 'save', primary: true }],
        read: (w) => { readInputs(w, st); return true; } });
      const wrap = $$('#modal-root .modal-wrap').pop();
      $('.modal', wrap).classList.add('lm');
      const redraw = () => { $('#lmCols', wrap).innerHTML = tableHTML(st); $('#lmPrev', wrap).innerHTML = previewHTML(st); };
      wrap.addEventListener('input', (e) => { if (e.target.closest('#lmCols') || e.target.closest('.lm-top')) { readInputs(wrap, st); $('#lmPrev', wrap).innerHTML = previewHTML(st); } });
      wrap.addEventListener('change', (e) => {
        if (e.target.id === 'lmCand') { readInputs(wrap, st); ci = +e.target.value; applyCand(ci); $('#lmTitle', wrap).value = st.title; $('#lmFormNo', wrap).value = st.formNo; $('#lmMgr', wrap).checked = st.managerLine; $('#lmOri', wrap).value = st.orientation; redraw(); return; }
        readInputs(wrap, st);
        if (e.target.dataset.f === 'type') { const f = st.fields[+e.target.closest('tr').dataset.i]; if (f.type === 'serial' || f.type === 'sign') f.required = false; redraw(); }
        else $('#lmPrev', wrap).innerHTML = previewHTML(st);
      });
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || !b.closest('.modal-body')) return;
        readInputs(wrap, st);
        if (b.id === 'lmAdd') { const used = new Set(st.fields.map((f) => f.key).concat((spec && spec.fields || []).map((f) => f.key))); let n = 1; while (used.has('c' + n)) n++; st.fields.push({ key: 'c' + n, label: '', group: '', type: 'text', options: [], required: false, width: 10 }); redraw(); const ins = $$('#lmCols input[data-f=label]', wrap); ins[ins.length - 1].focus(); return; }
        const i = b.dataset.up != null ? +b.dataset.up : b.dataset.down != null ? +b.dataset.down : b.dataset.del != null ? +b.dataset.del : -1;
        if (i < 0) return;
        if (b.dataset.del != null) st.fields.splice(i, 1);
        else { const j = b.dataset.up != null ? i - 1 : i + 1; if (j < 0 || j >= st.fields.length) return; [st.fields[i], st.fields[j]] = [st.fields[j], st.fields[i]]; }
        redraw();
      });
      const r = await p;
      if (r.value !== 'save') return null;
      st.fields = st.fields.filter((f) => f.label.trim()).map((f) => ({ ...f, label: f.label.trim(), group: (f.group || '').trim() }));
      msg = validate(st);
      if (!msg) return st;
    }
  }

  // ------------------------------------------------------------ 만들기·고치기·원본
  async function add(file) {
    try {
      if (!file) {
        const r = await C.modal({ title: '대장 추가', body: dropHTML(), buttons: [{ label: '닫기', value: false }] , wide: false });
        return r;
      }
      const f = await readFile(file);
      const st = await editor({ file: f });
      if (!st) return;
      const D = C.data();
      const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const spec = { id, title: st.title.trim(), formNo: st.formNo.trim(), orientation: st.orientation, managerLine: st.managerLine, fields: st.fields, createdAt: new Date().toISOString(),
        form: { name: f.name, size: f.size, addedAt: new Date().toISOString(), b64: f.size <= MAX_KEEP ? toB64(f.buf) : '' } };
      D.customLedgers.push(spec);
      D.ledgers[id] = [];
      await C.persist();
      C.changed();
      C.toast('대장을 만들었어요. 이제 "새로 쓰기"로 적어요.');
      C.go('ledger:' + id);
    } catch (e) {
      console.error(e);
      C.toast(e.message || String(e), true);
    }
  }

  async function edit(id) {
    const D = C.data();
    const spec = D.customLedgers.find((x) => x.id === id);
    if (!spec) return;
    const st = await editor({ spec, existingRows: (D.ledgers[id] || []).length });
    if (!st) return;
    Object.assign(spec, { title: st.title.trim(), formNo: st.formNo.trim(), orientation: st.orientation, managerLine: st.managerLine, fields: st.fields, updatedAt: new Date().toISOString() });
    await C.persist(); C.changed(); C.toast('대장을 고쳤어요.');
  }

  async function replaceForm(id) {
    const D = C.data();
    const spec = D.customLedgers.find((x) => x.id === id);
    if (!spec) return;
    try {
      const f = await readFile(await pickFile());
      if (!f) return;
      const st = await editor({ spec, file: f, existingRows: (D.ledgers[id] || []).length });
      if (!st) return;
      Object.assign(spec, { title: st.title.trim(), formNo: st.formNo.trim(), orientation: st.orientation, managerLine: st.managerLine, fields: st.fields, updatedAt: new Date().toISOString(),
        form: { name: f.name, size: f.size, addedAt: new Date().toISOString(), b64: f.size <= MAX_KEEP ? toB64(f.buf) : '' } });
      await C.persist(); C.changed(); C.toast('새 서식으로 바꿨어요.');
    } catch (e) { C.toast(e.message || String(e), true); }
  }

  async function openForm(id) {
    const spec = C.data().customLedgers.find((x) => x.id === id);
    if (!spec || !spec.form || !spec.form.b64) return C.toast('보관한 원본 서식이 없어요.', true);
    if (window.api && window.api.openForm) {
      const ok = await window.api.openForm({ name: spec.form.name, base64: spec.form.b64 });
      if (!ok) C.toast('원본 서식을 열지 못했어요. 한글이나 엑셀이 설치돼 있는지 확인해 주세요.', true);
      return;
    }
    const ext = (spec.form.name.match(/\.([a-z0-9]+)$/i) || [, 'bin'])[1];
    await window.Store.saveBinary(spec.form.name, fromB64(spec.form.b64), ext, '원본 서식');
  }
  async function saveForm(id) {
    const spec = C.data().customLedgers.find((x) => x.id === id);
    if (!spec || !spec.form || !spec.form.b64) return C.toast('보관한 원본 서식이 없어요.', true);
    const ext = (spec.form.name.match(/\.([a-z0-9]+)$/i) || [, 'bin'])[1];
    const ok = await window.Store.saveBinary(spec.form.name, fromB64(spec.form.b64), ext, '원본 서식');
    if (ok) C.toast('원본 서식을 저장했어요.');
  }

  async function remove(id) {
    const D = C.data();
    const spec = D.customLedgers.find((x) => x.id === id);
    if (!spec) return;
    const n = (D.ledgers[id] || []).length;
    if (n) {
      await C.modal({ title: '기록이 있는 대장이에요', body: `<p>「${C.esc(spec.title)}」에 기록이 <b>${n}건</b> 있어서 지우지 않아요. 안 쓰는 대장이면 <b>숨기기</b>를 눌러 메뉴에서 감춰요. 기록을 지우려면 먼저 목록에서 기록을 지우거나, 설정 → 기록 정리로 엑셀에 내보낸 뒤 지워요.</p>` });
      return;
    }
    if (!(await C.confirm('대장 지우기', `「${C.esc(spec.title)}」 대장과 보관한 원본 서식을 지울까요? 되돌릴 수 없어요.`, '지우기', true))) return;
    D.customLedgers = D.customLedgers.filter((x) => x.id !== id);
    delete D.ledgers[id];
    D.settings.hiddenLedgers = (D.settings.hiddenLedgers || []).filter((x) => x !== id);
    D.settings.ledgerOrder = (D.settings.ledgerOrder || []).filter((x) => x !== id);
    await C.persist(); C.changed(); C.toast('대장을 지웠어요.');
  }

  function dropHTML(big) {
    return `<div class="lm-drop ${big ? 'big' : ''}" data-lm-drop tabindex="0" role="button" aria-label="서식 파일 넣기">
      <b>대장 서식 파일을 여기에 끌어다 놓아요</b>
      <span>또는 <button type="button" class="btn primary sm" data-lm-pick>파일 고르기</button></span>
      <small class="muted">엑셀(.xlsx) · 한글(.hwp, .hwpx) · 표의 맨 윗줄(칸 이름 줄)을 읽어 대장을 만들어요. 파일은 이 PC 밖으로 나가지 않아요.</small></div>`;
  }

  function closeOpenModal() { const w = $$('#modal-root .modal-wrap').pop(); if (w) { const x = $('[data-v="__close"]', w); if (x) x.click(); } }

  function init(ctx) {
    C = ctx;
    // 끌어다 놓기: 어디에 놓아도 화면이 바뀌지 않게 막고, 넣는 곳에 놓으면 대장을 만들어요
    document.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      const z = e.target.closest && e.target.closest('[data-lm-drop]');
      $$('[data-lm-drop].over').forEach((x) => x !== z && x.classList.remove('over'));
      if (z) { z.classList.add('over'); e.dataTransfer.dropEffect = 'copy'; } else e.dataTransfer.dropEffect = 'none';
    });
    document.addEventListener('dragleave', (e) => { const z = e.target.closest && e.target.closest('[data-lm-drop]'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
    document.addEventListener('drop', (e) => {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      const z = e.target.closest && e.target.closest('[data-lm-drop]');
      $$('[data-lm-drop].over').forEach((x) => x.classList.remove('over'));
      if (!z) return;
      const f = e.dataTransfer.files[0];
      if (z.closest('.modal-wrap')) closeOpenModal();
      add(f);
    });
    document.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-lm-pick],[data-lm-add],[data-lm-edit],[data-lm-replace],[data-lm-open],[data-lm-save],[data-lm-del]');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.lmPick != null) { const f = await pickFile(); if (!f) return; if (b.closest('.modal-wrap')) closeOpenModal(); return add(f); }
      if (b.dataset.lmAdd != null) return add();
      if (b.dataset.lmEdit) return edit(b.dataset.lmEdit);
      if (b.dataset.lmReplace) return replaceForm(b.dataset.lmReplace);
      if (b.dataset.lmOpen) return openForm(b.dataset.lmOpen);
      if (b.dataset.lmSave) return saveForm(b.dataset.lmSave);
      if (b.dataset.lmDel) return remove(b.dataset.lmDel);
    });
    document.addEventListener('keydown', (e) => {
      const z = e.target.closest && e.target.closest('[data-lm-drop]');
      if (z && (e.key === 'Enter' || e.key === ' ') && e.target === z) { e.preventDefault(); const p = $('[data-lm-pick]', z); if (p) p.click(); }
    });
  }

  window.LedgerMaker = { init, toDef, add, edit, dropHTML, guessType, TYPE_NAME, _fieldsFrom: fieldsFrom };
})();
