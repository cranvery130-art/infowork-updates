// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/*
 * 서식 파일 읽기 (v2.6): 엑셀(.xlsx)·한글(.hwpx, .hwp)·CSV에서 표를 찾아
 * 대장 이름과 칸 이름(머리줄)을 뽑아요. 모두 이 PC 안에서만 읽고 밖으로 보내지 않아요.
 *
 *  FormRead.read(name, arrayBuffer) → { kind, tables: [{ title, formNo, rows, cols, cells:[{r,c,rs,cs,text,w}] }] }
 *  FormRead.analyze(table) → { title, formNo, columns: [{ label, group, width, serial }] } | null
 */
(function () {
  // ------------------------------------------------------------ 공통
  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('이 환경에서는 압축된 서식을 풀 수 없어요.');
    // 한글 파일은 압축 끝 뒤에 남는 바이트가 있어서, 크로뮴이 오류를 내도 그때까지 푼 내용은 써요
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter();
    w.write(u8).catch(() => {}); w.close().catch(() => {});
    const r = ds.readable.getReader();
    const parts = []; let n = 0;
    try { for (;;) { const { value, done } = await r.read(); if (done) break; parts.push(value); n += value.length; } }
    catch (e) { if (!n) throw new Error('압축된 내용을 풀지 못했어요. 파일이 깨졌는지 확인해 주세요.'); }
    const out = new Uint8Array(n); let o = 0;
    for (const x of parts) { out.set(x, o); o += x.length; }
    return out;
  }
  const clean = (s) => {
    let t = String(s == null ? '' : s).replace(/\r/g, '').replace(/[ \t\u00a0\u3000]+/g, ' ').split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
    // "연 번", "비  고"처럼 칸을 맞추려고 띄운 글자는 붙여요
    t = t.split('\n').map((x) => (/^([가-힣] )+[가-힣]$/.test(x) ? x.replace(/ /g, '') : x)).join('\n');
    return t;
  };

  // ------------------------------------------------------------ zip (hwpx, xlsx 안쪽)
  async function readZip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('압축 파일 모양이 아니에요.');
    const n = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    const dec = new TextDecoder('utf-8');
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      files[name] = { method, csize, off };
      p += 46 + nl + el + cl;
    }
    return {
      names: Object.keys(files),
      async text(name) {
        const f = files[name];
        if (!f) return null;
        const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
        const raw = u8.subarray(start, start + f.csize);
        const data = f.method === 8 ? await inflateRaw(raw) : raw;
        return dec.decode(data);
      },
    };
  }

  // ------------------------------------------------------------ hwpx
  const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] != null ? ENT[e] : m));
  const attr = (a, k) => { const m = a.match(new RegExp('\\b' + k + '="([^"]*)"')); return m ? m[1] : null; };

  function parseHwpxSection(xml, out, body) {
    const re = /<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m, tbl = null, depth = 0, cell = null, inT = false;
    while ((m = re.exec(xml))) {
      if (m[5] != null) {
        if (!inT) continue;
        const t = unent(m[5]);
        if (tbl && cell) cell.text += t; else if (!tbl) body.cur += t;
        continue;
      }
      const close = m[1] === '/', tag = m[2].replace(/^\w+:/, ''), a = m[3], self = m[4] === '/';
      if (tag === 'tbl') {
        if (!close) {
          if (!tbl) { tbl = { rows: +attr(a, 'rowCnt') || 0, cols: +attr(a, 'colCnt') || 0, cells: [], before: body.lines.concat(body.cur ? [body.cur] : []).slice(-4) }; depth = 1; }
          else depth++;
        } else if (tbl && --depth === 0) { out.push(tbl); tbl = null; cell = null; }
        continue;
      }
      if (!tbl || depth !== 1) {
        if (tag === 't') inT = !close && !self;
        else if (!tbl && tag === 'p' && close) { if (body.cur.trim()) body.lines.push(body.cur.trim()); body.cur = ''; }
        else if (tbl && cell && (tag === 'lineBreak' || (tag === 'p' && close))) cell.text += '\n';
        continue;
      }
      if (tag === 'tc' && !close) { cell = { r: 0, c: 0, rs: 1, cs: 1, text: '', w: 0 }; tbl.cells.push(cell); }
      else if (tag === 'cellAddr' && cell) { cell.c = +attr(a, 'colAddr') || 0; cell.r = +attr(a, 'rowAddr') || 0; }
      else if (tag === 'cellSpan' && cell) { cell.cs = +attr(a, 'colSpan') || 1; cell.rs = +attr(a, 'rowSpan') || 1; }
      else if (tag === 'cellSz' && cell) cell.w = +attr(a, 'width') || 0;
      else if (tag === 't') inT = !close && !self;
      else if (cell && (tag === 'lineBreak' || (tag === 'p' && close))) cell.text += '\n';
      else if (tag === 'tab' && cell && inT) cell.text += ' ';
    }
  }

  async function readHwpx(buf) {
    const z = await readZip(buf);
    const secs = z.names.filter((n) => /^Contents\/section\d+\.xml$/i.test(n)).sort((a, b) => +a.match(/(\d+)\.xml/i)[1] - +b.match(/(\d+)\.xml/i)[1]);
    if (!secs.length) throw new Error('한글(.hwpx) 본문을 찾지 못했어요.');
    const tables = [], body = { lines: [], cur: '' };
    for (const s of secs) parseHwpxSection(await z.text(s), tables, body);
    return tables;
  }

  // ------------------------------------------------------------ hwp (한글 97 이후 5.0 형식, OLE 복합 파일)
  function readCfb(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    if (dv.getUint32(0, true) !== 0xe011cfd0 || dv.getUint32(4, true) !== 0xe11ab1a1) throw new Error('한글(.hwp) 파일 모양이 아니에요.');
    const ss = 1 << dv.getUint16(30, true), mss = 1 << dv.getUint16(32, true);
    const nFat = dv.getUint32(44, true), dirStart = dv.getUint32(48, true), cutoff = dv.getUint32(56, true);
    const miniFatStart = dv.getUint32(60, true);
    let difatSec = dv.getUint32(68, true);
    const sec = (i) => 512 + i * ss;
    const fatSecs = [];
    for (let i = 0; i < 109 && fatSecs.length < nFat; i++) fatSecs.push(dv.getUint32(76 + i * 4, true));
    for (let guard = 0; difatSec < 0xfffffffa && fatSecs.length < nFat && guard < 10000; guard++) {
      const base = sec(difatSec);
      for (let i = 0; i < ss / 4 - 1 && fatSecs.length < nFat; i++) fatSecs.push(dv.getUint32(base + i * 4, true));
      difatSec = dv.getUint32(base + ss - 4, true);
    }
    const fat = [];
    for (const s of fatSecs) { const b = sec(s); for (let i = 0; i < ss / 4; i++) fat.push(dv.getUint32(b + i * 4, true)); }
    const chain = (start, table) => { const a = []; for (let s = start, g = 0; s < 0xfffffffa && g < 1e6; g++) { a.push(s); s = table[s]; } return a; };
    const readBig = (start, size) => {
      const out = new Uint8Array(size); let o = 0;
      for (const s of chain(start, fat)) { const n = Math.min(ss, size - o); if (n <= 0) break; out.set(u8.subarray(sec(s), sec(s) + n), o); o += n; }
      return out;
    };
    // 디렉터리
    const dirBytes = (() => { const c = chain(dirStart, fat); const out = new Uint8Array(c.length * ss); c.forEach((s, i) => out.set(u8.subarray(sec(s), sec(s) + ss), i * ss)); return out; })();
    const ddv = new DataView(dirBytes.buffer);
    const entries = [];
    for (let i = 0; i < dirBytes.length / 128; i++) {
      const b = i * 128, nl = ddv.getUint16(b + 64, true);
      let name = '';
      for (let k = 0; k < Math.max(0, nl - 2); k += 2) name += String.fromCharCode(ddv.getUint16(b + k, true));
      entries.push({ name, type: dirBytes[b + 66], left: ddv.getUint32(b + 68, true), right: ddv.getUint32(b + 72, true), child: ddv.getUint32(b + 76, true), start: ddv.getUint32(b + 116, true), size: ddv.getUint32(b + 120, true) });
    }
    const root = entries[0];
    const miniStream = root && root.size ? readBig(root.start, root.size) : new Uint8Array(0);
    const miniFat = [];
    if (miniFatStart < 0xfffffffa) { const mf = readBig(miniFatStart, chain(miniFatStart, fat).length * ss); const mdv = new DataView(mf.buffer); for (let i = 0; i < mf.length / 4; i++) miniFat.push(mdv.getUint32(i * 4, true)); }
    const readMini = (start, size) => { const out = new Uint8Array(size); let o = 0; for (const s of chain(start, miniFat)) { const n = Math.min(mss, size - o); if (n <= 0) break; out.set(miniStream.subarray(s * mss, s * mss + n), o); o += n; } return out; };
    // 경로 모으기
    const paths = {};
    const walk = (idx, prefix, seen = new Set()) => {
      if (idx >= entries.length || idx === 0xffffffff || seen.has(idx)) return;
      seen.add(idx);
      const e = entries[idx];
      walk(e.left, prefix, seen); walk(e.right, prefix, seen);
      const p = prefix + e.name;
      if (e.type === 2) paths[p] = e;
      else if (e.type === 1) walk(e.child, p + '/', seen);
    };
    if (root) walk(root.child, '');
    return {
      paths: Object.keys(paths),
      read(p) { const e = paths[p]; if (!e) return null; return e.size < cutoff ? readMini(e.start, e.size) : readBig(e.start, e.size); },
    };
  }

  function hwpText(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let s = '';
    for (let i = 0; i + 1 < u8.length; i += 2) {
      const c = dv.getUint16(i, true);
      if (c >= 32) { s += String.fromCharCode(c); continue; }
      if (c === 10 || c === 13) { s += '\n'; continue; }
      if (c === 0 || (c >= 24 && c <= 31)) continue;
      if (c === 9) s += ' ';
      i += 14; // 나머지 조종 문자는 8글자(16바이트) 자리를 차지해요
    }
    return s;
  }

  async function readHwp(buf) {
    const cfb = readCfb(buf);
    const fh = cfb.read('FileHeader');
    if (!fh || new TextDecoder('latin1').decode(fh.subarray(0, 17)) !== 'HWP Document File') throw new Error('한글(.hwp) 파일 모양이 아니에요.');
    const prop = new DataView(fh.buffer, fh.byteOffset).getUint32(36, true);
    if (prop & 2) throw new Error('암호가 걸린 한글 파일이에요. 암호를 풀고 다시 넣어 주세요.');
    if (prop & 4) throw new Error('배포용 한글 문서라 표를 읽을 수 없어요. 한글에서 [다른 이름으로 저장]으로 일반 문서를 만들어 넣어 주세요.');
    const compressed = !!(prop & 1);
    const secs = cfb.paths.filter((p) => /^BodyText\/Section\d+$/.test(p)).sort((a, b) => +a.match(/\d+$/)[0] - +b.match(/\d+$/)[0]);
    if (!secs.length) throw new Error('한글(.hwp) 본문을 찾지 못했어요.');
    const tables = [], body = [];
    for (const p of secs) {
      let data = cfb.read(p);
      if (compressed) data = await inflateRaw(data);
      const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
      let i = 0, tbl = null, cell = null;
      while (i + 4 <= data.length) {
        const h = dv.getUint32(i, true);
        const tag = h & 0x3ff, level = (h >>> 10) & 0x3ff;
        let size = h >>> 20; i += 4;
        if (size === 0xfff) { size = dv.getUint32(i, true); i += 4; }
        const rec = data.subarray(i, i + size); i += size;
        if (tbl && level <= tbl.level) { tables.push(tbl); tbl = null; cell = null; }
        if (tag === 71 && !tbl && rec.length >= 4) { // CTRL_HEADER
          const id = String.fromCharCode(rec[3], rec[2], rec[1], rec[0]);
          if (id === 'tbl ') tbl = { level, rows: 0, cols: 0, cells: [], before: body.slice(-4) };
        } else if (tbl && tag === 77 && level === tbl.level + 1 && rec.length >= 8) { // TABLE
          const r = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
          tbl.rows = r.getUint16(4, true); tbl.cols = r.getUint16(6, true);
        } else if (tbl && tag === 72 && level === tbl.level + 1 && rec.length >= 24) { // LIST_HEADER(셀)
          const r = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
          const at = (o) => ({ c: r.getUint16(o, true), r: r.getUint16(o + 2, true), cs: r.getUint16(o + 4, true), rs: r.getUint16(o + 6, true), w: r.getUint32(o + 8, true) });
          let a = at(8);
          if (!(a.c < (tbl.cols || 999) && a.r < (tbl.rows || 999) && a.cs >= 1 && a.rs >= 1)) a = at(6);
          cell = { r: a.r, c: a.c, rs: Math.max(1, a.rs), cs: Math.max(1, a.cs), text: '', w: a.w };
          tbl.cells.push(cell);
        } else if (tag === 67) { // PARA_TEXT
          const t = hwpText(rec);
          if (tbl) { if (cell && level >= tbl.level + 2) cell.text += t + '\n'; }
          else if (t.trim()) body.push(t.trim());
        }
      }
      if (tbl) tables.push(tbl);
    }
    return tables;
  }

  // ------------------------------------------------------------ 엑셀
  async function readXlsx(buf) {
    const wb = new window.ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const tables = [];
    for (const ws of wb.worksheets) {
      const rows = Math.min(ws.rowCount || 0, 300), cols = Math.min(ws.columnCount || 0, 60);
      if (!rows || !cols) continue;
      const cells = [], covered = new Set();
      const merges = ((ws.model && ws.model.merges) || []).map((s) => {
        const [a, b] = s.split(':'), d = (x) => { const m = x.match(/^([A-Z]+)(\d+)$/); let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return { r: +m[2] - 1, c: c - 1 }; };
        const p = d(a), q = d(b || a); return { r: p.r, c: p.c, rs: q.r - p.r + 1, cs: q.c - p.c + 1 };
      });
      for (const m of merges) for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(r + ':' + c);
      const widths = []; for (let c = 0; c < cols; c++) widths[c] = (ws.getColumn(c + 1).width || 9) * 100;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (covered.has(r + ':' + c)) continue;
        const m = merges.find((x) => x.r === r && x.c === c);
        const v = ws.getCell(r + 1, c + 1).value;
        let text = '';
        if (v == null) text = '';
        else if (v instanceof Date) text = v.toISOString().slice(0, 10);
        else if (typeof v === 'object') text = v.richText ? v.richText.map((x) => x.text).join('') : v.text != null ? v.text : v.result != null ? String(v.result) : '';
        else text = String(v);
        const cs = m ? m.cs : 1;
        let w = 0; for (let k = c; k < c + cs; k++) w += widths[k] || 900;
        cells.push({ r, c, rs: m ? m.rs : 1, cs, text, w });
      }
      tables.push({ rows, cols, cells, sheet: ws.name, before: [] });
    }
    return tables;
  }

  function readCsv(buf) {
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\ufffd')) text = new TextDecoder('euc-kr').decode(buf);
    const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).slice(0, 300);
    const grid = lines.map((l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).slice(0, -1).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
    const cols = Math.max(0, ...grid.map((r) => r.length));
    const cells = [];
    grid.forEach((row, r) => { for (let c = 0; c < cols; c++) cells.push({ r, c, rs: 1, cs: 1, text: row[c] || '', w: 0 }); });
    return [{ rows: grid.length, cols, cells, before: [] }];
  }

  // ------------------------------------------------------------ 표 → 칸 이름
  const SERIAL = /^(연번|번호|순번|일련번호|순|no\.?)$/i;
  const FORMNO = /^[<〈［\[(]?\s*(?:별지\s*)?제?\s*\d+\s*호\s*서식\s*[>〉］\])]?$/;

  function grid(t) {
    let rows = t.rows, cols = t.cols;
    for (const c of t.cells) { rows = Math.max(rows, c.r + c.rs); cols = Math.max(cols, c.c + c.cs); }
    const g = Array.from({ length: rows }, () => new Array(cols).fill(null));
    for (const c of t.cells) for (let r = c.r; r < Math.min(rows, c.r + c.rs); r++) for (let k = c.c; k < Math.min(cols, c.c + c.cs); k++) g[r][k] = c;
    return { g, rows, cols };
  }

  function analyze(t) {
    const { g, rows, cols } = grid(t);
    if (cols < 2 || rows < 1) return null;
    const startsIn = (r) => [...new Set(g[r].filter(Boolean))].filter((c) => c.r === r);
    let title = '', formNo = '', managerLine = false;
    const noteTitle = (s) => {
      for (const line of clean(s).split('\n')) {
        if (FORMNO.test(line)) { formNo = line.replace(/[<>〈〉［］\[\]()]/g, '').replace(/^별지\s*/, '').trim(); continue; }
        if (/관리자\s*:/.test(line)) { managerLine = true; continue; }
        if (/^[<〈※*▷■□○●◦❍-]/.test(line) || /^서\s*식$/.test(line)) continue;
        if (line.length >= 2 && line.length <= 40 && !/^[\d\s.\-]+$/.test(line)) title = line;
      }
    };
    (t.before || []).forEach(noteTitle);
    const mgrBefore = managerLine; managerLine = false;
    let h = -1;
    for (let r = 0; r < Math.min(rows, 15); r++) {
      const st = startsIn(r).filter((c) => clean(c.text));
      const distinct = new Set(g[r].filter(Boolean)).size;
      if (distinct === 1 && st.length === 1) { noteTitle(st[0].text); continue; } // 표 안의 제목 줄
      if (st.length >= 2 && distinct >= Math.max(2, Math.ceil(cols * 0.4))) { h = r; break; }
      st.forEach((c) => noteTitle(c.text));
    }
    if (h < 0) return null;
    const depth = Math.min(2, Math.max(...startsIn(h).map((c) => c.rs)));
    const colW = new Array(cols).fill(0);
    for (const c of t.cells) if (c.w) for (let k = c.c; k < c.c + c.cs; k++) colW[k] = colW[k] || c.w / c.cs;
    const columns = [];
    const seen = new Set();
    for (let c = 0; c < cols; c++) {
      const top = g[h][c];
      if (!top) continue;
      let sub = depth === 2 && top.rs === 1 && h + 1 < rows ? g[h + 1][c] : null;
      if (sub && sub.r !== h + 1) sub = null;
      const owner = sub || top;
      if (seen.has(owner)) { const last = columns[columns.length - 1]; if (last) last.width += colW[c] || 1; continue; }
      seen.add(owner);
      const label = clean(owner.text) || (sub ? clean(top.text) : '');
      columns.push({ label, group: sub ? clean(top.text).replace(/\n/g, ' ') : '', width: colW[c] || 1 });
    }
    const named = columns.filter((x) => x.label);
    if (named.length < 2) return null;
    const sum = named.reduce((n, x) => n + x.width, 0) || 1;
    named.forEach((x) => { x.width = Math.max(4, Math.round((x.width / sum) * 100)); x.serial = SERIAL.test(x.label.replace(/\s/g, '')); });
    // 비어 있는 몸통 줄 수(종이 대장이면 빈 줄이 많아요)
    const bodyRows = rows - h - depth;
    return { title: title || t.sheet || '', formNo, managerLine: mgrBefore || managerLine, columns: named, bodyRows, headerRow: h, depth };
  }

  async function read(name, buf) {
    const ext = (String(name).match(/\.([a-z0-9]+)$/i) || [])[1];
    const e = (ext || '').toLowerCase();
    let tables;
    if (e === 'xlsx') tables = await readXlsx(buf);
    else if (e === 'hwpx') tables = await readHwpx(buf);
    else if (e === 'hwp') tables = await readHwp(buf);
    else if (e === 'csv') tables = readCsv(buf);
    else if (e === 'xls') throw new Error('옛 엑셀(.xls)은 읽지 못해요. 엑셀에서 [다른 이름으로 저장] → "Excel 통합 문서(.xlsx)"로 저장해 넣어 주세요.');
    else throw new Error('엑셀(.xlsx)이나 한글(.hwp, .hwpx) 파일을 넣어 주세요.');
    return { kind: e, tables };
  }

  /** 표들 중 대장으로 쓸 만한 것을 골라 점수 순으로 돌려줘요 */
  function candidates(tables) {
    return tables.map((t, i) => ({ i, t, a: analyze(t) })).filter((x) => x.a)
      .map((x) => ({ ...x, score: x.a.columns.length * 3 + Math.min(x.a.bodyRows, 15) }))
      .sort((p, q) => q.score - p.score || p.i - q.i);
  }

  const api = { read, analyze, candidates, _readZip: readZip, _clean: clean };
  if (typeof window !== 'undefined') window.FormRead = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
