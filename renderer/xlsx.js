// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/* 엑셀(.xlsx) 내보내기: 종이 서식과 같은 칸 구성으로 만들어요. */
(function () {
  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
  const FONT = 'Malgun Gothic';

  function colLetter(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  function setupSheet(ws, def, cols) {
    ws.pageSetup = { paperSize: 9, orientation: def.orientation === 'landscape' ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } };
    ws.columns = cols.map((c) => ({ width: Math.max(6, c.width * (def.orientation === 'landscape' ? 1.45 : 1.05)) }));
  }

  function titleRows(ws, def, n, settings) {
    if (def.formNo !== false) ws.addRow([`< ${def.no} >`]).font = { name: FONT, size: 9 };
    const r = ws.addRow([window.Fmt.titleOf(def, settings)]);
    ws.mergeCells(r.number, 1, r.number, n);
    r.height = 30;
    r.getCell(1).font = { name: FONT, size: 16, bold: true };
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  }

  function headerCells(ws, cols) {
    const head = window.Fmt.headerRows(cols);
    const start = ws.rowCount + 1;
    // 두 줄 머리글을 격자로 채우고 병합해요
    const grid = head.map(() => new Array(cols.length).fill(null));
    const merges = [];
    head.forEach((hr, ri) => {
      let ci = 0;
      for (const h of hr) {
        while (grid[ri][ci] !== null) ci++;
        for (let a = 0; a < h.rowspan; a++) for (let b = 0; b < h.colspan; b++) grid[ri + a][ci + b] = a === 0 && b === 0 ? h.label : '';
        if (h.rowspan > 1 || h.colspan > 1) merges.push([start + ri, ci + 1, start + ri + h.rowspan - 1, ci + h.colspan]);
        ci += h.colspan;
      }
    });
    grid.forEach((g) => {
      const r = ws.addRow(g);
      r.height = 32;
      r.eachCell({ includeEmpty: true }, (c) => {
        c.font = { name: FONT, size: 10, bold: true };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c.border = BORDER;
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };
      });
    });
    merges.forEach((m) => ws.mergeCells(m[0], m[1], m[2], m[3]));
  }

  function dataRow(ws, values) {
    const r = ws.addRow(values);
    r.height = 30;
    for (let i = 1; i <= values.length; i++) {
      const c = r.getCell(i);
      c.font = { name: FONT, size: 10 };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = BORDER;
    }
  }

  // 전자서명 그림을 서명 칸에 얹어요 (글자는 칸 아래쪽에 남아요)
  function addSignImage(wb, ws, def, row, cols) {
    const ci = cols.findIndex((c) => c.sign);
    if (ci < 0 || !window.ESign) return;
    const st = window.ESign.status(def, row);
    if (st.state !== 'ok' || !window.ESign.imgOk(st.sign.img)) return;
    const r = ws.lastRow;
    r.height = 58;
    r.getCell(ci + 1).alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
    r.getCell(ci + 1).font = { name: FONT, size: 7 };
    const id = wb.addImage({ base64: st.sign.img, extension: 'png' });
    ws.addImage(id, { tl: { col: ci + 0.1, row: r.number - 1 + 0.05 }, ext: { width: 70, height: 25 } });
  }

  function ledgerSheet(wb, def, rows, settings) {
    const cols = def.print.columns;
    const ws = wb.addWorksheet(def.no.replace(/[\s\\/?*[\]:]/g, '').slice(0, 31) || '대장');
    setupSheet(ws, def, cols);
    titleRows(ws, def, cols.length, settings);
    const hl = window.Fmt.headLines(def, settings);
    if (hl.left || hl.right) {
      const n = cols.length, half = Math.max(1, Math.floor(n / 2));
      const r = ws.addRow(new Array(n).fill(''));
      r.getCell(1).value = hl.left;
      if (hl.left && n > 1) ws.mergeCells(r.number, 1, r.number, half);
      if (n > half + 1) ws.mergeCells(r.number, half + 1, r.number, n);
      if (hl.right) { r.getCell(half + 1).value = hl.right; r.getCell(half + 1).alignment = { horizontal: 'right' }; r.getCell(half + 1).font = { name: FONT, size: 10 }; }
      r.getCell(1).font = { name: FONT, size: 10 };
    }
    headerCells(ws, cols);
    const sorted = window.Fmt.sortRows(def, rows);
    const n = Math.max(sorted.length, def.rowsPerPage || 15);
    for (let i = 0; i < n; i++) {
      const row = sorted[i];
      dataRow(ws, cols.map((c) => (row ? (c.sign && window.ESign ? window.ESign.xlsxText(def, row, window.Fmt.fill(def, c.value, row, i + 1)) : window.Fmt.fill(def, c.value, row, i + 1)) : '')));
      if (row) addSignImage(wb, ws, def, row, cols);
    }
    if (def.printNote) ws.addRow([def.printNote]).font = { name: FONT, size: 9 };
    ws.addRow([]);
    if (window.Fmt.srcOf(def)) ws.addRow([window.Fmt.srcOf(def)]).font = { name: FONT, size: 8, color: { argb: 'FF555555' } };
  }

  function documentSheet(wb, def, doc, idx) {
    const cols = def.print.columns;
    const ws = wb.addWorksheet(`${def.no.replace(/\s/g, '')}_${idx + 1}`);
    setupSheet(ws, def, cols);
    titleRows(ws, def, cols.length);
    const items = doc.items || [];
    const req = ws.addRow([`아래와 같이 ${def.itemNoun}(${window.Fmt.countText(items, '불용처리')}) 불용처리 및 ${def.itemNoun}(${window.Fmt.countText(items, '재사용')}) 재사용에 대해 확인을 요청함`]);
    ws.mergeCells(req.number, 1, req.number, cols.length);
    req.height = 36;
    req.getCell(1).alignment = { wrapText: true, vertical: 'middle' };
    req.getCell(1).font = { name: FONT, size: 11 };
    headerCells(ws, cols);
    const n = Math.max(items.length, def.rowsPerPage || 8);
    for (let i = 0; i < n; i++) {
      const it = items[i];
      dataRow(ws, cols.map((c) => (it ? window.Fmt.fill(def, c.value, it, i + 1) : (c.value === '{#}' ? i + 1 : ''))));
    }
    ws.addRow([]);
    const d = doc.confirmDate ? doc.confirmDate.split('-') : null;
    const lines = [
      `확인일자 :  ${d ? `${d[0]}년 ${+d[1]}월 ${+d[2]}일` : '      년    월    일'}`,
      `요 청 자 :  소속ㆍ직책 ${doc.reqPos || '              '}    성명 ${doc.reqName || '          '}  (인)`,
      `확 인 자 :  분임사이버보안담당관    성명 ${doc.confName || '          '}  ${def.esign && window.ESign ? (window.ESign.status(def, doc).state === 'ok' ? '(전자서명 ' + window.ESign.fmtAt(window.ESign.status(def, doc).sign.at) + ' · 지문 ' + window.ESign.fp(window.ESign.status(def, doc).sign) + ')' : window.ESign.status(def, doc).state === 'none' ? '(인)' : '(서명 후 수정됨 · 다시 서명 필요)') : '(인)'}`,
    ];
    for (const t of lines) {
      const r = ws.addRow([t]);
      ws.mergeCells(r.number, 1, r.number, cols.length);
      r.height = 26;
      r.getCell(1).font = { name: FONT, size: 11 };
    }
  }

  async function build(def, list, settings, note) {
    const wb = new window.ExcelJS.Workbook();
    wb.creator = '정보업무 프로그램';
    if (def.kind === 'document') {
      (list.length ? list : [{ items: [] }]).forEach((d, i) => documentSheet(wb, def, d, i));
    } else {
      ledgerSheet(wb, def, list, settings);
    }
    if (note) wb.worksheets.forEach((ws) => { ws.addRow([]); ws.addRow([note]).font = { name: FONT, size: 10, bold: true, color: { argb: 'FFB54708' } }; });
    return wb.xlsx.writeBuffer();
  }

  window.XlsxExport = { build, colLetter };
})();
