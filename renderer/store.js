// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/* 저장소: 데스크톱 앱이면 PC의 파일에, 브라우저로 열면 브라우저 저장공간에 저장해요. 외부 전송은 없어요. */
(function () {
  const KEY = 'infowork-data-v1';
  const isDesktop = !!window.api;

  function emptyData() {
    const ledgers = {};
    for (const d of window.APP_DEF.LEDGERS) ledgers[d.id] = [];
    return {
      app: 'infowork',
      version: 1,
      settings: {
        schoolName: '',
        managerRank: '교사',
        managerName: '',
        subOfficerName: '',
        depts: ['정보부', '교무부', '행정실'],
        cycle: 'semester',
        overdueDays: 7,
        warnMB: isDesktop ? 10 : 3,
        spycamManager: '',
        retentionYears: 5,
      },
      ledgers,
      archives: [],
      savedAt: null,
    };
  }

  function normalize(d) {
    const base = emptyData();
    if (!d || typeof d !== 'object') return base;
    d.settings = Object.assign(base.settings, d.settings || {});
    d.ledgers = Object.assign(base.ledgers, d.ledgers || {});
    if (!Array.isArray(d.archives)) d.archives = [];
    if (!Array.isArray(d.signers)) d.signers = []; // 전자서명 할 사람 (v2.5)
    if (!Array.isArray(d.signLog)) d.signLog = []; // 전자서명 이력, 지우지 않아요
    d.app = 'infowork';
    d.version = 1;
    return d;
  }

  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept;
      inp.onchange = () => {
        const f = inp.files[0];
        if (!f) return resolve(null);
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsText(f, 'utf-8');
      };
      inp.click();
    });
  }

  const Store = {
    isDesktop,
    emptyData,
    normalize,
    async load() {
      try {
        const txt = isDesktop ? await window.api.load() : localStorage.getItem(KEY);
        return normalize(txt ? JSON.parse(txt) : null);
      } catch (e) {
        console.error(e);
        return normalize(null);
      }
    },
    async save(data) {
      data.savedAt = new Date().toISOString();
      const txt = JSON.stringify(data, null, 1);
      if (isDesktop) return window.api.save(txt);
      try { localStorage.setItem(KEY, txt); } catch (e) { console.error(e); }
      return true;
    },
    async where() {
      return isDesktop ? window.api.dataPath() : '이 브라우저의 저장공간(다른 PC·브라우저와 공유되지 않아요)';
    },
    async openDataFolder() { if (isDesktop) window.api.openDataFolder(); },
    /** 텍스트 파일로 저장 (백업) */
    async saveText(name, text) {
      if (isDesktop) return window.api.saveFile({ name, text, filters: [{ name: '정보업무 백업', extensions: ['json'] }] });
      download(name, new Blob([text], { type: 'application/json' }));
      return true;
    },
    async openText() {
      if (isDesktop) return window.api.openFile({ filters: [{ name: '정보업무 백업', extensions: ['json'] }] });
      return pickFile('.json,application/json');
    },
    async saveBinary(name, buffer, ext, label) {
      if (isDesktop) return window.api.saveFile({ name, base64: toB64(buffer), filters: [{ name: label, extensions: [ext] }] });
      download(name, new Blob([buffer]));
      return true;
    },
    /** 기록 정리용: 폴더 고르기 (브라우저판은 내려받기 폴더로 저장돼요) */
    async pickDir() {
      if (isDesktop) return window.api.pickDir();
      return '내려받기 폴더';
    },
    async writeToDir(dir, name, data) {
      const isText = typeof data === 'string';
      if (isDesktop) return window.api.writeToDir({ dir, name, text: isText ? data : undefined, base64: isText ? undefined : toB64(data) });
      download(name, new Blob([data], { type: isText ? 'application/json' : 'application/octet-stream' }));
      await new Promise((r) => setTimeout(r, 400));
      return name;
    },
    async openDir(dir) { if (isDesktop) window.api.openDir(dir); },
    /** 저장된 기록 크기(바이트) */
    sizeOf(data) { return new Blob([JSON.stringify(data, null, 1)]).size; },
    async print(html, opts) {
      if (isDesktop) return window.api.printHtml(html, opts);
      const w = window.open('', '_blank');
      if (!w) return false;
      w.document.write(html);
      w.document.close();
      setTimeout(() => w.print(), 300);
      return true;
    },
    async pdf(html, opts) {
      if (isDesktop) return window.api.savePdf(html, opts);
      // 브라우저 버전: 인쇄 창에서 "PDF로 저장"을 고르게 해요.
      return Store.print(html, opts);
    },
  };

  function toB64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  window.Store = Store;
})();
