// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/* 종이 서식 모양으로 인쇄용 HTML을 만들어요. 엑셀 내보내기도 여기 값을 같이 써요. */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function pad(n) { return String(n).padStart(2, '0'); }

  function fmtDate(v) {
    if (!v) return '';
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return String(v);
    let s = `${m[1]}. ${+m[2]}. ${+m[3]}.`;
    if (m[4]) s += ` ${m[4]}:${m[5]}`;
    return s;
  }

  function fieldMap(def) {
    const map = {};
    for (const f of (def.fields || []).concat(def.docFields || [])) map[f.key] = f;
    return map;
  }

  function display(def, key, v) {
    const f = fieldMap(def)[key];
    if (v == null) return '';
    if (f && (f.type === 'date' || f.type === 'datetime')) return fmtDate(v);
    return String(v);
  }

  /** '{mgmtNo}\n({serial})' 같은 틀에 값을 넣어요. 빈 괄호·빈 줄은 지워요. */
  function fill(def, tpl, row, num) {
    let s = tpl.replace(/\{(#|\w+)\}/g, (_, k) => (k === '#' ? String(num) : display(def, k, row[k])));
    s = s.replace(/\(\s*\)/g, '');
    return s.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
  }

  /** 대장마다 다른 제목·머리줄·출처를 한곳에서 만들어요. */
  function srcOf(def) { return def.src != null ? def.src : `${window.APP_DEF.SRC} ${def.no}`; }
  function subst(t, s) {
    s = s || {};
    return String(t).replace(/\{school\}/g, s.schoolName || 'OOOO학교').replace(/\{setting:(\w+)\}/g, (_, k) => s[k] || '');
  }
  function titleOf(def, s) { return def.printTitle ? subst(def.printTitle, s) : def.title; }
  function headLines(def, s) {
    s = s || {};
    if (def.managerLine) return { left: '', right: `< 관리자 : ${s.managerRank || ''} ${s.managerName || ''} >` };
    return { left: def.subTitle ? subst(def.subTitle, s) : '', right: def.headLine ? subst(def.headLine, s) : '' };
  }

  function sortKey(def) {
    if (def.sortBy) return def.sortBy;
    const f = (def.kind === 'document' ? def.docFields : def.fields).find((x) => x.type === 'date' || x.type === 'datetime');
    return f ? f.key : 'createdAt';
  }

  function sortRows(def, rows) {
    const k = sortKey(def);
    return rows.slice().sort((a, b) => String(a[k] || '').localeCompare(String(b[k] || '')) || String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  /** 두 줄 머리글 구성: [{label, colspan, rowspan}] 두 줄 */
  function headerRows(cols) {
    const hasGroup = cols.some((c) => c.group);
    if (!hasGroup) return [cols.map((c) => ({ label: c.label, colspan: 1, rowspan: 1 }))];
    const r1 = [], r2 = [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.group) { r1.push({ label: c.label, colspan: 1, rowspan: 2 }); continue; }
      let j = i;
      while (j + 1 < cols.length && cols[j + 1].group === c.group) j++;
      r1.push({ label: c.group, colspan: j - i + 1, rowspan: 1 });
      for (let k = i; k <= j; k++) r2.push({ label: cols[k].label, colspan: 1, rowspan: 1 });
      i = j;
    }
    return [r1, r2];
  }

  function nl(s) { return esc(s).replace(/\n/g, '<br>'); }

  const BASE_CSS = `
    *{box-sizing:border-box}
    body{margin:0;font-family:"Malgun Gothic","맑은 고딕","Noto Sans KR","Apple SD Gothic Neo",sans-serif;color:#000;background:#fff}
    .page{padding:0;page-break-after:always;break-after:page}
    .page:last-child{page-break-after:auto;break-after:auto}
    .formno{font-size:10pt;margin-bottom:4mm}
    h1{font-size:17pt;text-align:center;margin:0 0 5mm;font-weight:700;letter-spacing:.5px}
    .mgr{text-align:right;font-size:10.5pt;margin-bottom:2mm}
    .mgr.hl{display:flex;justify-content:space-between;gap:6mm}
    .pnote{font-size:9.5pt;margin-top:2mm}
    table{width:100%;border-collapse:collapse;table-layout:fixed}
    th,td{border:1px solid #000;font-size:9.5pt;text-align:center;vertical-align:middle;padding:1mm 1.2mm;word-break:keep-all;overflow-wrap:anywhere}
    th{background:#eee;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    table.outer{border:2px solid #000}
    .foot{font-size:8pt;color:#333;margin-top:2mm}
    .req{font-size:11pt;margin:2mm 0 4mm;line-height:1.6}
    .sign{margin-top:10mm;font-size:11.5pt;line-height:2.3}
    .sign .row{display:flex;gap:4mm}
    .sign .k{width:26mm;letter-spacing:2px}
    .sign .v{flex:1}
    .sg{line-height:1.15}.sg img{display:block;height:8mm;max-width:100%;margin:0 auto;object-fit:contain}.sg small,.sgi small{display:block;font-size:6pt;color:#333;white-space:nowrap}.bad{color:#b42318}
    .sgi{display:inline-block;vertical-align:middle;text-align:center}.sgi img{display:block;height:12mm;margin:0 auto}
    .ul{display:inline-block;min-width:35mm;border-bottom:1px solid #000;text-align:center;padding:0 2mm}
  `;

  function ledgerPages(def, rows, settings) {
    const cols = def.print.columns;
    const head = headerRows(cols);
    const per = def.rowsPerPage || 15;
    const total = Math.max(1, Math.ceil(rows.length / per));
    const rowH = def.orientation === 'landscape' ? 9 : 11;
    const hl = headLines(def, settings);
    let html = '';
    for (let p = 0; p < total; p++) {
      html += `<div class="page">${def.formNo === false ? '' : `<div class="formno">&lt; ${esc(def.no)} &gt;</div>`}<h1>${esc(titleOf(def, settings))}</h1>`;
      if (hl.left || hl.right) html += `<div class="mgr hl"><span>${esc(hl.left)}</span><span>${esc(hl.right)}</span></div>`;
      html += '<table class="outer"><colgroup>' + cols.map((c) => `<col style="width:${c.width}%">`).join('') + '</colgroup><thead>';
      for (const hr of head) html += '<tr>' + hr.map((h) => `<th colspan="${h.colspan}" rowspan="${h.rowspan}">${nl(h.label)}</th>`).join('') + '</tr>';
      html += '</thead><tbody>';
      for (let i = 0; i < per; i++) {
        const idx = p * per + i;
        const r = rows[idx];
        html += `<tr style="height:${rowH}mm">` + cols.map((c) => `<td>${r ? (c.sign && window.ESign ? window.ESign.printCell(def, r, fill(def, c.value, r, idx + 1)) : nl(fill(def, c.value, r, idx + 1))) : ''}</td>`).join('') + '</tr>';
      }
      html += '</tbody></table>';
      if (def.printNote) html += `<div class="pnote">${esc(def.printNote)}</div>`;
      html += `<div class="foot">${esc(srcOf(def))}${total > 1 ? `${srcOf(def) ? ' · ' : ''}${p + 1}/${total}쪽` : ''}</div></div>`;
    }
    return html;
  }

  function countText(items, kind) {
    const list = items.filter((x) => x.kind === kind);
    const types = new Set(list.map((x) => (x.mediaType || '').trim()).filter(Boolean));
    return list.length ? `${types.size || 1}종 ${list.length}점` : '　종　점';
  }

  function documentPage(def, doc) {
    const cols = def.print.columns;
    const items = doc.items || [];
    const per = Math.max(def.rowsPerPage || 8, items.length);
    const d = doc.confirmDate ? doc.confirmDate.split('-') : null;
    let html = `<div class="page"><div class="formno">&lt; ${esc(def.no)} &gt;</div><h1>${esc(def.title)}</h1>`;
    html += `<div class="req">아래와 같이 ${esc(def.itemNoun)}(${countText(items, '불용처리')}) 불용처리 및 ${esc(def.itemNoun)}(${countText(items, '재사용')}) 재사용에 대해 확인을 요청함</div>`;
    html += '<table class="outer"><colgroup>' + cols.map((c) => `<col style="width:${c.width}%">`).join('') + '</colgroup><thead><tr>';
    html += cols.map((c) => `<th>${nl(c.label)}</th>`).join('') + '</tr></thead><tbody>';
    for (let i = 0; i < per; i++) {
      const r = items[i];
      html += '<tr style="height:11mm">' + cols.map((c) => `<td>${r ? nl(fill(def, c.value, r, i + 1)) : (c.value === '{#}' ? i + 1 : '')}</td>`).join('') + '</tr>';
    }
    html += '</tbody></table>';
    html += '<div class="sign">';
    html += `<div class="row"><span class="k">확인일자 :</span><span class="v">${d ? `${d[0]}년 ${+d[1]}월 ${+d[2]}일` : '　　　　년　　월　　일'}</span></div>`;
    html += `<div class="row"><span class="k">요 청 자 :</span><span class="v">소속ㆍ직책 <span class="ul">${esc(doc.reqPos || '')}</span>　성명 <span class="ul">${esc(doc.reqName || '')}</span> (인)</span></div>`;
    const sg = window.ESign && def.esign ? window.ESign.status(def, doc) : { state: 'none' };
    const mark = sg.state === 'ok' && window.ESign.imgOk(sg.sign.img) ? `<span class="sgi"><img src="${sg.sign.img}" alt="서명"><small>${esc(window.ESign.fmtAt(sg.sign.at))} · 지문 ${esc(window.ESign.fp(sg.sign))}</small></span>` : sg.state === 'none' ? '(인)' : '<small class="bad">(서명 후 수정됨 · 다시 서명 필요)</small>';
    html += `<div class="row"><span class="k">확 인 자 :</span><span class="v">분임사이버보안담당관　　　성명 <span class="ul">${esc(doc.confName || '')}</span> ${mark}</span></div>`;
    html += '</div>';
    html += `<div class="foot" style="margin-top:8mm">${esc(window.APP_DEF.SRC)} ${esc(def.no)} · 근거: 제13조·제14조②(6쪽)</div></div>`;
    return html;
  }

  /** target: ledger면 rows 배열, document면 문서 배열 */
  function buildHTML(def, list, settings) {
    const landscape = def.orientation === 'landscape';
    const body = def.kind === 'document'
      ? (list.length ? list.map((d) => documentPage(def, d)).join('') : documentPage(def, { items: [] }))
      : ledgerPages(def, sortRows(def, list), settings);
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(titleOf(def, settings))}</title><style>
      @page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:${landscape ? '12mm 14mm' : '16mm 16mm'}}
      ${BASE_CSS}
      @media screen{body{background:#e9ecef;padding:16px}.page{background:#fff;margin:0 auto 16px;padding:${landscape ? '12mm 14mm' : '16mm'};width:${landscape ? '297mm' : '210mm'};min-height:${landscape ? '210mm' : '297mm'};box-shadow:0 1px 6px rgba(0,0,0,.2)}}
    </style></head><body>${body}</body></html>`;
  }

  window.Fmt = { esc, fmtDate, fill, display, sortRows, sortKey, headerRows, fieldMap, pad, countText, srcOf, titleOf, headLines };
  window.Printer = { buildHTML };
})();
