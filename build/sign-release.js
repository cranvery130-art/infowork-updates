// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
// 깃허브 자동 릴리스에서 SHA256SUMS.txt에 서명해요.
// 비밀 열쇠와 암호는 저장소 비밀 금고(Secrets)의 INFOWORK_SIGN_KEY, INFOWORK_SIGN_PASS로만 받아요. 화면·기록에 찍지 않아요.
// 서명한 뒤 프로그램에 들어 있는 공개 열쇠(main.js UPDATE_PUBKEYS)로 다시 확인해서, 열쇠가 짝이 아니면 멈춰요.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sums = process.argv[2] || path.join(__dirname, '..', 'dist', 'SHA256SUMS.txt');
const pem = (process.env.INFOWORK_SIGN_KEY || '').replace(/\r/g, '').replace(/\\n/g, '\n').trim();
if (!pem) { console.error('비밀 금고에 INFOWORK_SIGN_KEY가 없어요.'); process.exit(1); }
const pass = (process.env.INFOWORK_SIGN_PASS || '').replace(/[\r\n]+$/, '');
if (!pass) { console.error('비밀 금고에 INFOWORK_SIGN_PASS(암호)가 없어요.'); process.exit(1); }
const LABEL = 'ENCRYPTED ' + 'PRIVATE KEY'; // 글자를 나눠 써서 공개 점검이 이 줄을 열쇠로 오해하지 않게 해요
if (!pem.startsWith(`-----BEGIN ${LABEL}-----`) || !pem.endsWith(`-----END ${LABEL}-----`)) {
  // 머리줄 이름만 알려 줘요(열쇠 내용은 찍지 않아요)
  const heads = (pem.match(/-----(BEGIN|END) [A-Z ]+-----/g) || []).join(', ') || '머리줄 없음';
  console.error(`금고 값 머리줄: ${heads} · 줄 수 ${pem.split('\n').length}`); console.error('INFOWORK_SIGN_KEY 내용이 열쇠 파일 모양이 아니에요. -----BEGIN부터 -----END까지 전부 넣어 주세요.'); process.exit(1); }
let key;
try { key = crypto.createPrivateKey({ key: pem + '\n', passphrase: pass }); }
catch (e) { console.error('서명 열쇠를 열지 못했어요. INFOWORK_SIGN_PASS(암호)를 확인해 주세요.'); process.exit(1); }
const data = fs.readFileSync(sums);
if (!/^[0-9a-f]{64}\s+\*?InfoWork-Setup-[\d.]+\.exe\s*$/i.test(data.toString('utf8').trim())) { console.error('SHA256SUMS.txt 모양이 달라요.'); process.exit(1); }
const sig = crypto.sign(null, data, key);
const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const block = (src.match(/UPDATE_PUBKEYS = [\s\S]*?\]\.filter/) || [''])[0];
const pubs = block.match(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/g) || [];
if (!pubs.length) { console.error('main.js에 공개 열쇠(UPDATE_PUBKEYS)가 없어요. 이대로 내면 프로그램이 업데이트를 거절해요.'); process.exit(1); }
const hit = pubs.findIndex((pub) => crypto.verify(null, data, pub, sig));
if (hit < 0) { console.error('비밀 금고의 열쇠가 프로그램의 공개 열쇠(지금 열쇠·예비 열쇠) 어느 것과도 짝이 아니에요.'); process.exit(1); }
console.log(hit === 0 ? '지금 열쇠로 서명했어요.' : '예비 열쇠로 서명했어요. 다음 버전에서 새 예비 열쇠를 넣어 주세요.');
fs.writeFileSync(sums + '.sig', sig.toString('base64') + '\n');
console.log('서명했고, 프로그램의 공개 열쇠로 확인했어요.');
