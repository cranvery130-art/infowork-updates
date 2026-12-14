// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/* 구글 공유판 저장소: window.CLOUD가 있을 때(구글 Apps Script 웹 앱으로 열었을 때)만 써요.
 * 공유 대장의 기록은 대장마다 구글 시트 하나에 저장돼요. 시트 편집 권한이 있는 사람만 열고 고칠 수 있어요. */
(function () {
  if (!window.CLOUD) return;
  const base = window.Store;
  const { LEDGERS } = window.APP_DEF;
  const DEFS = Object.fromEntries(LEDGERS.map((d) => [d.id, d]));
  let snap = {}; // 대장별 마지막으로 서버와 맞춘 기록 (id → JSON)
  let lastSettings = '';

  function call(fn, ...args) {
    return new Promise((resolve, reject) => {
      const run = window.google && window.google.script && window.google.script.run;
      if (!run) return reject(new Error('구글 공유판에서만 쓸 수 있어요.'));
      run.withSuccessHandler(resolve).withFailureHandler((e) => reject(e instanceof Error ? e : new Error(String(e && e.message || e))))[fn](...args);
    });
  }

  /** 대장의 시트 칸: id·만든 때·고친 때 + 입력 칸들 (+확인서는 items, 점검은 checked) */
  function columnsOf(def) {
    const keys = ['id', 'createdAt', 'updatedAt'], labels = ['기록 번호', '처음 적은 때', '마지막 고친 때'];
    for (const f of (def.docFields || []).concat(def.kind === 'document' ? [] : def.fields)) {
      if (keys.includes(f.key)) continue;
      keys.push(f.key); labels.push(f.label);
    }
    if (def.kind === 'document') { keys.push('items'); labels.push('매체 목록'); }
    return { keys, labels };
  }

  function takeSnap(id, rows) { snap[id] = Object.fromEntries(rows.map((r) => [r.id, JSON.stringify(r)])); }

  function apply(st) {
    const d = base.normalize(null);
    d.settings = Object.assign(d.settings, st.settings || {});
    d.ledgers = {};
    for (const id of Object.keys(st.ledgers || {})) d.ledgers[id] = st.ledgers[id] || [];
    d.cloud = { me: st.me, owner: st.owner || '', handover: st.handover || null, history: st.history || [], isOwner: !!st.isOwner, ownerSet: !!st.ownerSet, access: st.access || {}, share: st.share || {}, webUrl: st.webUrl || '', start: window.CLOUD.ledger || '' };
    snap = {};
    for (const id of Object.keys(d.ledgers)) takeSnap(id, d.ledgers[id]);
    lastSettings = JSON.stringify(d.settings);
    return d;
  }

  const Cloud = Object.assign({}, base, {
    isDesktop: false,
    isCloud: true,
    call,
    columnsOf,
    async load() {
      return apply(await call('getState'));
    },
    async reload() { return Cloud.load(); },
    /** 바뀐 줄만 골라 대장별로 보내요. */
    async save(data) {
      data.savedAt = new Date().toISOString();
      const c = data.cloud || {};
      for (const id of Object.keys(c.access || {})) {
        const rows = data.ledgers[id] || [];
        const before = snap[id] || {};
        const now = Object.fromEntries(rows.map((r) => [r.id, JSON.stringify(r)]));
        const ups = rows.filter((r) => before[r.id] !== now[r.id]);
        const dels = Object.keys(before).filter((rid) => !(rid in now));
        if (!ups.length && !dels.length) continue;
        const { keys, labels } = columnsOf(DEFS[id]);
        const res = await call('saveRows', id, keys, labels, ups, dels);
        // 다른 사람이 그사이 적은 줄도 함께 받아요
        data.ledgers[id] = res.rows;
        takeSnap(id, res.rows);
      }
      const s = JSON.stringify(data.settings);
      if (c.isOwner && s !== lastSettings) { await call('saveSettings', data.settings); lastSettings = s; }
      return true;
    },
    async where() { return '구글 시트 (공유 대장마다 시트 하나, 편집 권한이 있는 사람만 열 수 있어요)'; },
    sizeOf(data) { return base.sizeOf(data); },
  });

  window.Store = Cloud;
})();
