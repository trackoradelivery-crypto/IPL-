const PURSE = 12000, MAX = 25, MIN = 18, OS = 8, FLOOR = 30; // amounts in lakh
const FR = [
  'Chennai Super Kings',
  'Delhi Capitals',
  'Gujarat Titans',
  'Kolkata Knight Riders',
  'Lucknow Super Giants',
  'Mumbai Indians',
  'Punjab Kings',
  'Rajasthan Royals',
  'Royal Challengers Bengaluru',
  'Sunrisers Hyderabad'
];

// Backend API client (no API keys or DB URIs stored on the frontend)
async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// name|role|country|base (lakh)|game rating
const RAW = `Virat Kohli,BAT,India,200,95;Rohit Sharma,BAT,India,200,90;Shubman Gill,BAT,India,200,91;Yashasvi Jaiswal,BAT,India,200,90;Suryakumar Yadav,BAT,India,200,90;Shreyas Iyer,BAT,India,200,89;Ruturaj Gaikwad,BAT,India,200,85;Rinku Singh,BAT,India,100,81;Tilak Varma,BAT,India,150,85;Travis Head,BAT,Australia,200,90;David Miller,BAT,South Africa,150,82;Harry Brook,BAT,England,200,81;Devon Conway,BAT,New Zealand,150,81;KL Rahul,WK,India,200,89;Rishabh Pant,WK,India,200,87;Sanju Samson,WK,India,200,88;Ishan Kishan,WK,India,200,85;Jitesh Sharma,WK,India,100,78;Dhruv Jurel,WK,India,100,79;Jos Buttler,WK,England,200,90;Heinrich Klaasen,WK,South Africa,200,91;Nicholas Pooran,WK,West Indies,200,90;Phil Salt,WK,England,200,85;Quinton de Kock,WK,South Africa,100,81;Hardik Pandya,AR,India,200,90;Ravindra Jadeja,AR,India,200,87;Axar Patel,AR,India,200,87;Abhishek Sharma,AR,India,200,91;Washington Sundar,AR,India,150,80;Shivam Dube,AR,India,150,83;Sunil Narine,AR,West Indies,200,90;Andre Russell,AR,West Indies,200,83;Cameron Green,AR,Australia,200,85;Marco Jansen,AR,South Africa,150,83;Sam Curran,AR,England,200,80;Mitchell Marsh,AR,Australia,200,85;Liam Livingstone,AR,England,200,80;Jasprit Bumrah,BOWL,India,200,97;Arshdeep Singh,BOWL,India,200,88;Mohammed Siraj,BOWL,India,200,84;Mohammed Shami,BOWL,India,200,82;Kuldeep Yadav,BOWL,India,200,88;Yuzvendra Chahal,BOWL,India,200,84;Varun Chakaravarthy,BOWL,India,200,89;Ravi Bishnoi,BOWL,India,200,80;Bhuvneshwar Kumar,BOWL,India,200,84;Prasidh Krishna,BOWL,India,150,83;Harshit Rana,BOWL,India,100,79;Rashid Khan,BOWL,Afghanistan,200,91;Noor Ahmad,BOWL,Afghanistan,150,85;Trent Boult,BOWL,New Zealand,200,86;Josh Hazlewood,BOWL,Australia,200,91;Pat Cummins,BOWL,Australia,200,87;Mitchell Starc,BOWL,Australia,200,88;Kagiso Rabada,BOWL,South Africa,200,85;Jofra Archer,BOWL,England,200,85;Matheesha Pathirana,BOWL,Sri Lanka,200,80;Wanindu Hasaranga,BOWL,Sri Lanka,200,79`;
const R = Math.random, rnd = n => Math.floor(R() * n);
const P = RAW.split(';').map(s => { const [n, role, c, b, r] = s.split(','); return { n, role, c, base: +b, r: +r }; });
P.forEach((p, i) => {
  p.id = i; p.photo = '';
  p.m = 10 + rnd(p.r);
  p.runs = p.role == 'BOWL' ? rnd(200) : p.r * p.m / 3 | 0;
  p.wk = /BOWL|AR/.test(p.role) ? p.m * p.r / 90 | 0 : 0;
  p.sr = 110 + p.r / 2 | 0;
});

let user = null;
let userProfile = null;
let S = null;
let view = 'Auction';
let timer;
let msg = '';
let previewRoomData = null;
let adminBaskets = {};
let adminSequence = [];
let adminLogos = {};
let adminPolicy = 'Your Name, Email ID, User ID, Age, and auction progress are stored securely in the database to run your IPL Auction profile.';
let hostTeamIdx = 0;
let soldCelebration = null;
let soldTimer = null;
let audioCtx = null;
let gameToastMsg = '';
let gameToastType = 'info';
let gameToastTimer = null;
let pendingGameConfirm = null;

function showGameToast(text, type = 'info') {
  gameToastMsg = text;
  gameToastType = type;
  clearTimeout(gameToastTimer);
  gameToastTimer = setTimeout(() => { gameToastMsg = ''; render(); }, 3000);
  render();
}

function askGameConfirm(message, onConfirm, confirmLabel = 'Confirm', danger = false) {
  pendingGameConfirm = { message, onConfirm, confirmLabel, danger };
  render();
}

function resolveGameConfirm(ok) {
  const act = pendingGameConfirm?.onConfirm;
  pendingGameConfirm = null;
  render();
  if (ok && act) act();
}

function teamLogo(idx) {
  const url = adminLogos && adminLogos[String(idx)];
  return url ? `<img class="team-logo" src="${esc(url)}" alt="">` : '';
}

function playWarningBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.19);
  } catch {}
}

async function syncAdminCatalog() {
  try {
    const data = await api('/api/admin/data');
    if (Array.isArray(data.players) && data.players.length) {
      P.length = 0;
      data.players.forEach(p => P.push(p));
    }
    adminBaskets = data.baskets || {};
    adminSequence = Array.isArray(data.sequence) ? data.sequence : [];
    adminLogos = data.logos || {};
    if (data.policy) adminPolicy = data.policy;
    if (S && view === 'Auction') render();
  } catch {}
}

// UI / Navigation state
let trophyDone = false;
let trophyTimer = null;
let authView = 'trophy'; // 'trophy' | 'signin' | 'register'
let authErr = '';
let dashMode = 'home'; // 'home' | 'ai-setup' | 'friends-setup' | 'friends-join'
let showPrivacyNote = false;

// Friends setup state
let fSlots = 2;
let fConfig = Array.from({ length: 10 }, (_, i) => ({
  name: i === 0 ? '' : `Friend ${i + 1}`,
  teamIdx: i
}));
let joinCodeInput = '';
let myRoomCode = '';
let myJoinedTeamIdx = null; // null = host/all-local, number = joined specific team via room code
let bc = null;
let roomSSE = null;
let roomPollTimer = null;
let bidInFlight = false;
let lastSeenEventSeq = 0;

function applyIncomingRoomState(nextS, nextMsg) {
  if (!nextS) return;
  const curV = S && typeof S.v === 'number' ? S.v : 0;
  const incV = typeof nextS.v === 'number' ? nextS.v : 0;
  if (S && S.roomCode === nextS.roomCode && incV < curV) return;
  S = nextS;
  if (nextMsg !== undefined) msg = nextMsg;
  if (S.lastEvent && S.lastEvent.seq && S.lastEvent.seq > lastSeenEventSeq) {
    lastSeenEventSeq = S.lastEvent.seq;
    if (S.lastEvent.type === 'sold') {
      triggerSoldCelebration(S.lastEvent.player, S.lastEvent.team, S.lastEvent.human, S.lastEvent.price, S.lastEvent.teamIdx);
    }
  }
  render();
}

const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cr = l => l < 100 ? '₹' + l + ' L' : '₹' + (l / 100).toFixed(2) + ' Cr';
const inc = b => b < 100 ? 5 : b < 200 ? 10 : b < 300 ? 20 : 25;
const byId = id => P.find(x => x.id == id);
const squad = t => S.teams[t].squad.map(x => byId(x.id)).filter(Boolean);
const os = p => String(p?.c || '').trim().toLowerCase() !== 'india';
const spent = t => S.teams[t].squad.reduce((a, x) => a + x.price, 0);
const left = t => PURSE - spent(t);
const can = (t, p, pr) => {
  const q = squad(t);
  return q.length < MAX && !(os(p) && q.filter(os).length >= OS) && pr <= left(t) - Math.max(0, MIN - q.length - 1) * FLOOR;
};
const next = () => S.bidder < 0 ? (byId(S.cur)?.base || FLOOR) : S.bid + inc(S.bid);
const isHuman = t => S && Array.isArray(S.humans) ? S.humans.some(h => h.teamIdx === t) : t === S?.mine;
const humanOf = t => S && Array.isArray(S.humans) ? S.humans.find(h => h.teamIdx === t) : null;

function getUserProfile() {
  return userProfile || (user ? { id: user, name: user } : null);
}

function save() {
  if (!user) return;
  api('/api/game', { method: 'POST', body: JSON.stringify({ state: S }) }).catch(() => {});
  if (S && S.mode === 'friends' && S.roomCode) {
    const expectedVersion = typeof S.v === 'number' ? S.v : 0;
    fetch('/api/room', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode: S.roomCode, state: S, msg, expectedVersion })
    }).then(r => r.json().then(d => ({ ok: r.ok, status: r.status, d }))).then(({ ok, status, d }) => {
      if (ok && d.v) {
        if (S && d.v > (S.v || 0)) S.v = d.v;
      } else if (status === 409 && d.S) {
        applyIncomingRoomState(d.S, d.msg);
      }
    }).catch(() => {});
    if (bc) bc.postMessage({ type: 'state', S, msg });
  }
}

function connectRoomChannel(code) {
  if (bc) { try { bc.close(); } catch {} bc = null; }
  if (roomSSE) { try { roomSSE.close(); } catch {} roomSSE = null; }
  if (roomPollTimer) { clearInterval(roomPollTimer); roomPollTimer = null; }
  if (!code) return;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel('ipl_auction_' + code);
    bc.onmessage = e => {
      const d = e.data;
      if (!d) return;
      if (d.type === 'state' && d.S) {
        applyIncomingRoomState(d.S, d.msg);
      } else if (d.type === 'bid' && myJoinedTeamIdx === null && S && S.cur != null) {
        bid(d.teamIdx);
      }
    };
  }
  if (typeof EventSource !== 'undefined') {
    roomSSE = new EventSource('/api/room/stream?code=' + encodeURIComponent(code));
    roomSSE.onmessage = e => {
      try {
        const d = JSON.parse(e.data);
        if (d && d.S) applyIncomingRoomState(d.S, d.msg);
      } catch {}
    };
  }
  roomPollTimer = setInterval(() => {
    if (!S || S.mode !== 'friends' || S.roomCode !== code) return;
    const v = typeof S.v === 'number' ? S.v : 0;
    fetch(`/api/room?code=${encodeURIComponent(code)}&v=${v}`, { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && !d.unchanged && d.room && d.room.S) {
          applyIncomingRoomState(d.room.S, d.room.msg);
        }
      })
      .catch(() => {});
  }, 600);
}

const av = p => {
  const init = esc(p.n.split(' ').map(w => w[0]).join('').slice(0, 2));
  return p.photo
    ? `<img class="av" src="${esc(p.photo)}" alt="${esc(p.n)}" onerror="this.outerHTML='<div class=\\'av\\'>${init}</div>'">`
    : `<div class="av">${init}</div>`;
};

function value(t, p) {
  const q = squad(t), same = q.filter(x => x.role == p.role).length, need = { BAT: 7, WK: 3, AR: 5, BOWL: 8 }[p.role];
  let v = (30 + Math.pow(Math.max(0, p.r - 55) / 40, 3) * 2000) * (same < need ? 1.15 : .55) * (.75 + R() * .6);
  if (q.length < MIN) v = Math.max(v, p.base);
  return Math.min(v, left(t) * .3);
}

function buildOrder() {
  const basketMap = {};
  const basketOrder = [];
  const used = new Set();

  for (const bName of adminSequence) {
    const ids = adminBaskets[bName] || [];
    for (const id of ids) {
      if (byId(id) && !used.has(id)) {
        used.add(id);
        basketOrder.push(id);
        basketMap[id] = bName;
      }
    }
  }

  // If admin configured baskets with players, strictly follow ONLY that basket sequence
  if (basketOrder.length > 0) {
    return { order: basketOrder, basketMap };
  }

  const rest = [...P]
    .filter(p => !used.has(p.id))
    .sort((a, b) => (b.r >= 88) - (a.r >= 88) || (b.base > 30) - (a.base > 30) || 'BAT AR WK BOWL'.indexOf(a.role) - 'BAT AR WK BOWL'.indexOf(b.role) || R() - .5)
    .map(p => p.id);

  return { order: rest, basketMap };
}

function downloadBasketsPDF() {
  const sections = [];
  const seq = adminSequence.length ? adminSequence : Object.keys(adminBaskets);
  for (const bName of seq) {
    const ids = (adminBaskets[bName] || []).filter(id => byId(id));
    if (!ids.length) continue;
    sections.push({ title: `Basket ${bName} (${ids.length} Players)`, list: ids.map(id => byId(id)) });
  }
  if (!sections.length) {
    sections.push({ title: `All Auction Players (${P.length})`, list: P });
  }

  const rowsHtml = sec => sec.list.map((p, idx) => {
    const h = S && S.hist ? S.hist.find(x => x.id === p.id) : null;
    const status = h ? (h.t < 0 ? 'UNSOLD' : `SOLD → ${S.teams[h.t].n} (${cr(h.price)})`) : 'Available';
    return `<tr><td>${idx + 1}</td><td><strong>${esc(p.n)}</strong></td><td>${esc(p.role)}</td><td>${esc(p.c)}</td><td>${cr(p.base)}</td><td>${p.r}</td><td>${p.runs}</td><td>${p.wk}</td><td>${esc(status)}</td></tr>`;
  }).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>IPL Auction — Baskets PDF</title>
  <style>
    body{font-family:Arial,sans-serif;color:#111;padding:20px;font-size:12px}
    h1{margin:0 0 4px;color:#0b183e}
    h2{margin:18px 0 6px;color:#0b183e;border-bottom:2px solid #ffc531;padding-bottom:4px}
    table{width:100%;border-collapse:collapse;margin-bottom:12px}
    th,td{border:1px solid #ccc;padding:5px 7px;text-align:left}
    th{background:#f4f6fb}
    @media print{button{display:none}}
  </style></head><body>
  <h1>IPL Auction — Complete Basket List</h1>
  <p>Generated on ${new Date().toLocaleString()} <button onclick="window.print()" style="margin-left:12px;padding:6px 12px;cursor:pointer">Save / Print PDF</button></p>
  ${sections.map(sec => `<h2>${esc(sec.title)}</h2><table><tr><th>#</th><th>Player</th><th>Role</th><th>Country</th><th>Base</th><th>Rating</th><th>Runs</th><th>Wkts</th><th>Status</th></tr>${rowsHtml(sec)}</table>`).join('')}
  <script>window.onload=()=>{setTimeout(()=>window.print(),250);}<\/script>
  </body></html>`;

  const win = window.open('', '_blank');
  if (!win) return showGameToast('Please allow pop-ups in your browser to download the Baskets PDF.', 'error');
  win.document.open();
  win.document.write(html);
  win.document.close();
  showGameToast('Opened Baskets PDF print preview.', 'success');
}

async function toInlineDataUrl(url) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise(resolve => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result || '');
      fr.onerror = () => resolve('');
      fr.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

async function downloadSquadsPDF(targetTeamIdx = null) {
  const win = window.open('', '_blank');
  if (!win) return showGameToast('Please allow pop-ups in your browser to download the Squad PDF.', 'error');
  win.document.open();
  win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Preparing A4 Squad PDF...</title></head><body style="font-family:Arial,sans-serif;padding:24px;text-align:center"><h2>Preparing A4 Squad PDF with player photos...</h2></body></html>');
  win.document.close();

  showGameToast('Preparing A4 squad PDF with player images...', 'info');
  const indices = targetTeamIdx !== null ? [targetTeamIdx] : S.teams.map((_, i) => i);

  // Pre-fetch & inline all team logos and player photos so every image appears in the PDF
  const imgCache = {};
  const urlsToFetch = new Set();
  for (const ti of indices) {
    const logoUrl = adminLogos && adminLogos[String(ti)];
    if (logoUrl) urlsToFetch.add(logoUrl);
    for (const item of S.teams[ti].squad) {
      const pl = byId(item.id);
      if (pl && pl.photo) urlsToFetch.add(pl.photo);
    }
  }
  await Promise.all([...urlsToFetch].map(async u => { imgCache[u] = await toInlineDataUrl(u); }));

  const teamHtml = indices.map(ti => {
    const t = S.teams[ti];
    const h = humanOf(ti);
    const ctrl = h ? `${h.name} (Human)` : 'AI Controlled';
    const bestXi = xi(ti);
    const logoSrc = (adminLogos && adminLogos[String(ti)]) ? imgCache[adminLogos[String(ti)]] : '';
    const mono = esc(t.n.split(' ').map(w => w[0]).join('').slice(0, 3));
    const logoHtml = logoSrc
      ? `<img class="tlogo" src="${logoSrc}" alt="${esc(t.n)}">`
      : `<div class="tlogo-init">${mono}</div>`;

    // Sort squad by buying price (highest to lowest)
    const sortedSquad = [...t.squad].sort((a, b) => b.price - a.price);

    const rows = sortedSquad.map((x, idx) => {
      const pl = byId(x.id);
      if (!pl) return '';
      const pSrc = pl.photo ? imgCache[pl.photo] : '';
      const init = esc(pl.n.split(' ').map(w => w[0]).join('').slice(0, 2));
      const pImg = pSrc
        ? `<img class="pimg" src="${pSrc}" alt="${esc(pl.n)}">`
        : `<div class="pinit">${init}</div>`;
      const isXi = bestXi.includes(pl) ? ' ★' : '';
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${pImg}</td>
          <td><strong>${esc(pl.n)}${isXi}</strong></td>
          <td>${esc(pl.role)}</td>
          <td>${esc(pl.c)}</td>
          <td>${pl.r}</td>
          <td>${pl.m}M · ${pl.runs}R · ${pl.wk}W · SR ${pl.sr}</td>
          <td><strong>${cr(x.price)}</strong></td>
        </tr>
      `;
    }).join('');

    return `
      <section class="a4-page">
        <div class="center-header">
          <div class="brand-title">IPL AUCTION GAME</div>
          ${logoHtml}
          <h2 class="team-title">${esc(t.n)}</h2>
          <div class="team-sub">${esc(ctrl)}</div>
          <div class="meta-bar">
            <span>Squad: <strong>${t.squad.length}/25</strong></span>
            <span>Overseas: <strong>${squad(ti).filter(os).length}/8</strong></span>
            <span>Spent: <strong>${cr(spent(ti))}</strong></span>
            <span>Purse Left: <strong>${cr(left(ti))}</strong></span>
          </div>
        </div>
        ${sortedSquad.length ? `
          <table>
            <tr><th>#</th><th>Photo</th><th>Player (★ XI)</th><th>Role</th><th>Country</th><th>Rating</th><th>Stats</th><th>Buying Price</th></tr>
            ${rows}
          </table>
        ` : '<p style="text-align:center;color:#555;margin-top:24px">No players bought in this squad yet.</p>'}
      </section>
    `;
  }).join('');

  const title = targetTeamIdx !== null ? `${S.teams[targetTeamIdx].n} — Squad (A4)` : 'IPL Auction Game — All Team Squads (A4)';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>
    @page{size:A4 portrait;margin:10mm}
    *{box-sizing:border-box}
    body{font-family:Arial,sans-serif;color:#111;margin:0;padding:12px;background:#eef2f8;font-size:12px}
    .toolbar{max-width:210mm;margin:0 auto 12px;display:flex;justify-content:space-between;align-items:center}
    .a4-page{width:210mm;min-height:277mm;margin:0 auto 16px;padding:12mm;background:#fff;border:1px solid #d5dce8;box-shadow:0 4px 16px rgba(0,0,0,0.08);page-break-after:always}
    .a4-page:last-child{page-break-after:auto}
    .center-header{text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;border-bottom:2.5px solid #ffc531;padding-bottom:10px;margin-bottom:12px}
    .brand-title{font-size:22px;font-weight:800;letter-spacing:1.5px;color:#0b183e}
    .tlogo{width:72px;height:72px;border-radius:50%;object-fit:cover;border:3px solid #ffc531}
    .tlogo-init{width:72px;height:72px;border-radius:50%;background:#0b183e;color:#ffc531;border:3px solid #ffc531;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:22px}
    .team-title{margin:2px 0 0;font-size:20px;color:#0b183e}
    .team-sub{font-size:12px;color:#4a5a7a;font-weight:600}
    .meta-bar{display:flex;flex-wrap:wrap;justify-content:center;gap:14px;font-size:12px;margin-top:4px;background:#f4f6fb;padding:6px 14px;border-radius:999px;border:1px solid #d9e1f2}
    .pimg{width:34px;height:34px;border-radius:50%;object-fit:cover;border:1.5px solid #ffc531;display:block}
    .pinit{width:34px;height:34px;border-radius:50%;background:#1d3a86;color:#ffc531;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px}
    table{width:100%;border-collapse:collapse}
    th,td{border:1px solid #cfd8ea;padding:5px 6px;text-align:left;vertical-align:middle}
    th{background:#0b183e;color:#ffc531;font-size:11px}
    tr:nth-child(even) td{background:#f9fbff}
    @media print{
      body{background:#fff;padding:0}
      .toolbar{display:none}
      .a4-page{width:auto;min-height:auto;margin:0;padding:0;border:0;box-shadow:none}
    }
  </style></head><body>
  <div class="toolbar">
    <span>Generated on ${new Date().toLocaleString()}</span>
    <button onclick="window.print()" style="padding:8px 16px;background:#0b183e;color:#ffc531;border:0;border-radius:6px;font-weight:700;cursor:pointer">Save / Print A4 PDF</button>
  </div>
  ${teamHtml}
  <script>window.onload=()=>{setTimeout(()=>window.print(),300);}<\/script>
  </body></html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  showGameToast('A4 Squad PDF ready with embedded player photos!', 'success');
}

function newGame(mine, name) {
  const prof = getUserProfile(user);
  const names = [...FR];
  if (name) names[mine] = name;
  myJoinedTeamIdx = null;
  myRoomCode = '';
  const { order, basketMap } = buildOrder();
  S = {
    mode: 'ai',
    mine,
    humans: [{ teamIdx: mine, name: prof?.name || user }],
    teams: names.map(n => ({ n, squad: [] })),
    q: order,
    basketMap,
    unsold: [],
    acc: false,
    hist: [],
    cur: null,
    season: null
  };
  nextLot();
  save();
  render();
}

function startFriendsGame() {
  const prof = getUserProfile(user);
  const code = 'IPL-' + (1000 + rnd(9000));
  myRoomCode = code;
  myJoinedTeamIdx = null;
  connectRoomChannel(code);
  const { order, basketMap } = buildOrder();
  S = {
    mode: 'friends',
    phase: 'lobby',
    maxHumans: fSlots,
    roomCode: code,
    host: user,
    mine: hostTeamIdx,
    humans: [{ teamIdx: hostTeamIdx, name: prof?.name || user, userId: user }],
    chat: [],
    teams: FR.map(n => ({ n, squad: [] })),
    q: order,
    basketMap,
    unsold: [],
    acc: false,
    hist: [],
    cur: null,
    season: null
  };
  msg = `Friends Room ${code} created! Share code with friends to join (${1}/${fSlots} joined).`;
  nextLot();
  save();
  render();
}

async function joinFriendsRoom() {
  const code = joinCodeInput.trim().toUpperCase();
  if (!code) return showGameToast('Please enter a Room Code.', 'error');
  const selEl = document.getElementById('joinTeamSel');
  if (!selEl) return showGameToast('No available franchise selected.', 'error');
  const teamIdx = +selEl.value;
  try {
    const res = await api('/api/room/join', {
      method: 'POST',
      body: JSON.stringify({ roomCode: code, teamIdx })
    });
    S = res.S;
    msg = res.msg || '';
    myRoomCode = code;
    myJoinedTeamIdx = res.teamIdx;
    connectRoomChannel(code);
    render();
  } catch (e) {
    showGameToast(e.message || 'Could not join room.', 'error');
  }
}

async function sendRoomChat() {
  const inp = document.getElementById('chatInput');
  if (!inp || !S || !S.roomCode) return;
  const text = inp.value.trim();
  if (!text) return;
  inp.value = '';
  try {
    const res = await api('/api/room/chat', {
      method: 'POST',
      body: JSON.stringify({ roomCode: S.roomCode, text })
    });
    if (res.S) {
      S = res.S;
      if (bc) bc.postMessage({ type: 'state', S, msg });
      render();
    }
  } catch (e) {
    showGameToast(e.message || 'Failed to send chat.', 'error');
  }
}

function evaluateLotWithAI(lotId) {
  const p = byId(lotId);
  if (!p) return;
  const teamsPayload = S.teams.map((t, i) => {
    const q = squad(i);
    return {
      name: t.n,
      purse_left: left(i),
      squad_len: q.length,
      os_len: q.filter(os).length,
      same_role_count: q.filter(x => x.role == p.role).length,
      is_human: isHuman(i)
    };
  });
  api('/api/ai/evaluate', {
    method: 'POST',
    body: JSON.stringify({ player: p, teams: teamsPayload })
  }).then(res => {
    if (S && S.cur === lotId && Array.isArray(res.valuations)) {
      S.val = res.valuations;
      S.aiNote = res.scoutingNote || '';
      S.aiSource = res.source || 'fallback';
      render();
    }
  }).catch(() => {});
}

function nextLot() {
  if (!S.q.length && !S.acc) { S.q = S.unsold; S.unsold = []; S.acc = true; }
  S.q = S.q.filter(id => byId(id));
  if (!S.q.length || S.teams.every((t, i) => t.squad.length >= MAX || left(i) < FLOOR)) { S.cur = null; return; }
  S.cur = S.q.shift(); S.bid = 0; S.bidder = -1; S.log = []; S.t = 5; S.paused = true;
  S.val = S.teams.map((_, i) => value(i, byId(S.cur)));
  S.aiNote = 'Analyzing player performance with AI Brain...';
  S.aiSource = 'pending';
  evaluateLotWithAI(S.cur);
}

async function bid(t) {
  if (!S || S.cur == null || bidInFlight) return;
  const p = byId(S.cur), a = next();
  if (!p || t == S.bidder || !can(t, p, a)) return;

  if (S.mode === 'friends' && S.roomCode) {
    bidInFlight = true;
    const h = humanOf(t);
    const label = h ? `${S.teams[t].n} (${h.name})` : `${S.teams[t].n} [AI]`;
    try {
      const res = await api('/api/room/bid', {
        method: 'POST',
        body: JSON.stringify({
          roomCode: S.roomCode,
          teamIdx: t,
          expectedLot: S.cur,
          expectedBid: S.bid,
          nextAmount: a,
          label,
          isAi: !isHuman(t),
          isOverseas: os(p)
        })
      });
      if (res.S) S = res.S;
      if (res.msg !== undefined) msg = res.msg;
      if (bc) bc.postMessage({ type: 'state', S, msg });
      render();
    } catch (e) {
      // Refresh latest state on race condition (409 Outbid)
      try {
        const latest = await api('/api/room?code=' + encodeURIComponent(S.roomCode));
        if (latest.room && latest.room.S) {
          S = latest.room.S;
          msg = latest.room.msg || '';
        }
      } catch {}
      msg = e.message || 'Outbid!';
      render();
    } finally {
      bidInFlight = false;
    }
    return;
  }

  S.bid = a;
  S.bidder = t;
  S.t = 5;
  S.paused = false;
  const h = humanOf(t);
  const label = h ? `${S.teams[t].n} (${h.name})` : `${S.teams[t].n} [AI]`;
  S.log.unshift(label + ' bids ' + cr(a));
  save();
  render();
}

function triggerSoldCelebration(playerName, teamName, humanName, price, teamIdx = null) {
  soldCelebration = { player: playerName, team: teamName, human: humanName, price, teamIdx };
  clearTimeout(soldTimer);
  soldTimer = setTimeout(() => {
    soldCelebration = null;
    render();
  }, 2400);
}

function close_() {
  if (S.mode === 'friends' && S.host !== user) return;
  const id = S.cur, t = S.bidder, cp = byId(id);
  const pname = cp ? cp.n : 'Player';
  if (t < 0) {
    S.unsold.push(id); S.hist.unshift({ id, t, price: 0 });
    msg = pname + ' is UNSOLD';
    S.lastEvent = { type: 'unsold', id, player: pname, seq: Date.now() };
  } else {
    S.teams[t].squad.push({ id, price: S.bid }); S.hist.unshift({ id, t, price: S.bid });
    const h = humanOf(t);
    msg = `SOLD! ${pname} to ${S.teams[t].n}${h ? ` (${h.name})` : ' [AI]'} for ${cr(S.bid)}`;
    S.lastEvent = { type: 'sold', id, player: pname, team: S.teams[t].n, teamIdx: t, human: h ? h.name : '', price: S.bid, seq: Date.now() };
    lastSeenEventSeq = S.lastEvent.seq;
    triggerSoldCelebration(pname, S.teams[t].n, h ? h.name : '', S.bid, t);
  }
  nextLot();
  save();
}

// instant lot: AI decides for every team (host only in Friends mode)
function quick() {
  if (S.mode === 'friends' && S.host !== user) return;
  const p = byId(S.cur);
  if (!p) return close_();
  for (;;) {
    const a = next(), c = S.teams.map((_, i) => i).filter(i => i != S.bidder && a <= S.val[i] && can(i, p, a));
    if (!c.length) break;
    S.bid = a; S.bidder = c[rnd(c.length)];
  }
  close_();
}

function tick() {
  if (!S || S.cur == null || S.paused || view != 'Auction') return;
  if (myJoinedTeamIdx !== null) return; // only host drives the clock & AI bids
  const p = byId(S.cur), a = next();
  if (!p) return;
  // AI bids ONLY for non-human (AI-takeover) slots within the 5s window
  const c = S.teams.map((_, i) => i).filter(i => !isHuman(i) && i != S.bidder && a <= S.val[i] && can(i, p, a));
  if (c.length && R() < .65 && S.t < 5 - rnd(2)) return bid(c[rnd(c.length)]);
  --S.t;
  if (S.t > 0 && S.t <= 2) playWarningBeep();
  if (S.t <= 0) close_();
  save();
  render();
}

function xi(t) {
  const q = squad(t).sort((a, b) => b.r - a.r), x = []; let o = 0;
  const take = (f, n) => { for (const p of q) { if (n < 1 || x.length >= 11) break; if (f(p) && !x.includes(p) && !(os(p) && o >= 4)) { x.push(p); o += os(p); n--; } } };
  take(p => p.role == 'WK', 1); take(p => /BOWL|AR/.test(p.role), 5); take(() => true, 11);
  return x;
}
const rating = t => { const x = xi(t); return x.length ? Math.round(x.reduce((a, p) => a + p.r, 0) / 11) : 0; };

function match(a, b, table) {
  const sc = (i, j) => Math.max(90, 165 + (rating(i) - rating(j)) * 3 + rnd(50) - 25), x = sc(a, b), y = sc(b, a), w = x > y || (x == y && R() < .5) ? a : b;
  [[a, x], [b, y]].forEach(([t, runs]) => {
    const e = xi(t), bats = e.slice(0, 7), bw = e.filter(p => /BOWL|AR/.test(p.role));
    for (let k = 0; k < runs; k += 10) { const p = bats[rnd(bats.length)]; S.season.runs[p.id] = (S.season.runs[p.id] || 0) + Math.min(10, runs - k); }
    for (let k = 0; k < 6 && bw.length; k++) { const p = bw[rnd(bw.length)]; S.season.wk[p.id] = (S.season.wk[p.id] || 0) + 1; }
  });
  if (table) { [[a, x, y], [b, y, x]].forEach(([t, f, g]) => { const r = table[t]; r.p++; r[t == w ? 'w' : 'l']++; r.pts += t == w ? 2 : 0; r.nrr += (f - g) / 20; }); }
  return { w, text: `${S.teams[a].n} ${x} v ${y} ${S.teams[b].n}${x == y ? ' (Super Over)' : ''}` };
}

function season() {
  if (S.teams.some((_, i) => xi(i).length < 11)) return showGameToast('Every team needs a legal XI (min 11 players). Finish the auction first.', 'error');
  const table = S.teams.map((_, t) => ({ t, p: 0, w: 0, l: 0, pts: 0, nrr: 0 }));
  S.season = { runs: {}, wk: {}, log: [] };
  for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) match(i, j, table);
  table.sort((a, b) => b.pts - a.pts || b.nrr - a.nrr);
  const [a, b, c, d] = table.map(r => r.t);
  const po = (n, x, y) => { const m = match(x, y); S.season.log.push(n + ': ' + m.text + '. Winner: ' + S.teams[m.w].n); return m.w; };
  const q = po('Qualifier 1', a, b), e = po('Eliminator', c, d), f = po('Qualifier 2', q == a ? b : a, e);
  S.season.champ = po('Final', q, f); S.season.table = table; save(); render();
}

async function signIn() {
  authErr = '';
  const u = document.getElementById('au').value.trim();
  const pw = document.getElementById('ap').value;
  if (u.length < 3 || pw.length < 6) {
    authErr = 'User ID must be at least 3 characters and password at least 6 characters.';
    return render();
  }
  try {
    const res = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({ userId: u, password: pw })
    });
    user = res.user.id;
    userProfile = res.user;
    const gameRes = await api('/api/game').catch(() => ({ state: null }));
    S = gameRes.state || null;
    if (S && S.cur != null) S.paused = true;
    dashMode = 'home';
    render();
  } catch (e) {
    authErr = e.message || 'Invalid User ID or password.';
    render();
  }
}

async function registerUser() {
  authErr = '';
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const u = document.getElementById('regId').value.trim();
  const pw = document.getElementById('regPw').value;
  const ageVal = document.getElementById('regAge').value.trim();
  const age = Number(ageVal);
  const privacyOk = document.getElementById('regPrivacy').checked;

  if (name.length < 2) { authErr = 'Please enter your full name (2+ characters).'; return render(); }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { authErr = 'Please enter a valid Email ID.'; return render(); }
  if (u.length < 3 || /\s/.test(u)) { authErr = 'User ID must be 3+ characters with no spaces.'; return render(); }
  if (pw.length < 6) { authErr = 'Password must be at least 6 characters.'; return render(); }
  if (!ageVal || isNaN(age) || age < 10 || age > 120) { authErr = 'Please enter a valid age (10–120).'; return render(); }
  if (!privacyOk) { authErr = 'You must agree to the Privacy Policy checkbox to register.'; return render(); }

  try {
    const res = await api('/api/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, userId: u, password: pw, age, privacyAccepted: true })
    });
    user = res.user.id;
    userProfile = res.user;
    S = null;
    dashMode = 'home';
    fConfig[0].name = name;
    render();
  } catch (e) {
    authErr = e.message || 'Registration failed.';
    render();
  }
}

async function logoutUser() {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  user = null;
  userProfile = null;
  S = null;
  myJoinedTeamIdx = null;
  authView = 'trophy';
  trophyDone = true;
  render();
}

const table = (h, rows) => `<table><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;

function renderChatPanel() {
  const msgs = (S && S.chat) || [];
  return `
    <div class="card" style="margin-top:12px">
      <h3>Room Chat (Real-Time)</h3>
      <div class="chat-box" id="chatBox">
        ${msgs.length ? msgs.map(m => `<div class="chat-msg"><strong>${esc(m.name)}:</strong> ${esc(m.text)}</div>`).join('') : '<small class="mute">No messages yet. Say hi to your friends!</small>'}
      </div>
      <div style="display:flex;gap:8px">
        <input id="chatInput" placeholder="Type a message..." style="flex:1" onkeydown="if(event.key==='Enter')sendRoomChat()">
        <button class="go" onclick="sendRoomChat()">Send</button>
      </div>
    </div>
  `;
}

function renderAuctionCompleteCard() {
  return `
    <div class="card">
      <h2>Auction complete</h2>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 16px">
        <button class="go" onclick="view='Season';render()">Go to tournament</button>
        <button class="secondary" onclick="downloadSquadsPDF()">Download All Squads PDF (With Photos)</button>
      </div>
      <h3>Download Team-Wise Squad (with Player Photos &amp; Details)</h3>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
        ${S.teams.map((t, i) => `
          <button class="secondary" onclick="downloadSquadsPDF(${i})">
            ${teamLogo(i)}${esc(t.n)} (${t.squad.length})
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

const V = {
  Auction() {
    if (S.cur == null) return renderAuctionCompleteCard();
    const p = byId(S.cur);
    if (!p) { S.cur = null; return renderAuctionCompleteCard(); }
    const isFriends = S.mode === 'friends';
    const isHost = !isFriends || S.host === user;
    const isGuest = isFriends && !isHost;
    const mySlot = isFriends ? S.humans.find(h => h.userId === user) : null;
    const activeHumans = isFriends ? (mySlot ? [mySlot] : []) : S.humans;
    const aiTeams = S.teams.map((t, i) => ({ t, i })).filter(({ i }) => !isHuman(i));

    return `
      ${isFriends ? `
        <div class="card" style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <span class="badge badge-gold">PLAY WITH FRIENDS</span>
            <span class="badge badge-human">${S.humans.length} Human Slots</span>
            <span class="badge badge-ai">${aiTeams.length} AI Takeover Slots</span>
            ${S.roomCode ? `<small style="margin-left:8px">Room Code: <strong>${esc(S.roomCode)}</strong></small>` : ''}
          </div>
          <small class="mute">AI automatically bids for: ${aiTeams.map(x => esc(x.t.n)).join(', ') || 'None'}</small>
        </div>
      ` : ''}

      <div class="grid">
        <div class="card">
          <div class="player-card-top">
            ${av(p)}
            ${(() => {
              const bidTeam = isFriends ? (mySlot ? mySlot.teamIdx : -1) : S.mine;
              if (bidTeam < 0) return '';
              const dis = S.bidder == bidTeam || !can(bidTeam, p, next());
              return `
                <div class="mobile-bid-inline">
                  <small style="color:var(--gold);font-weight:700">${cr(S.bid || p.base)}</small>
                  <button class="go" onclick="bid(${bidTeam})" ${dis ? 'disabled' : ''}>
                    ${S.bidder == bidTeam ? 'Leading' : `Bid ${cr(next())}`}
                  </button>
                </div>
              `;
            })()}
          </div>
          <h2>${p.n}</h2>
          ${p.role} · ${p.c}${os(p) ? ' ✈' : ''}<br>
          Base ${cr(p.base)} · Rating ${p.r}<br>
          <small>Simulated stats: ${p.m} matches, ${p.runs} runs, SR ${p.sr}, ${p.wk} wickets</small>
          ${S.aiNote ? `<div style="margin-top:8px;padding:6px 8px;border-radius:6px;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.3);font-size:12px"><strong>AI Brain${S.aiSource === 'gemini' ? ' (Gemini)' : ''}:</strong> ${esc(S.aiNote)}</div>` : ''}
        </div>

        <div class="card">
          ${S.basketMap && S.basketMap[S.cur] ? `<span class="badge badge-gold" style="margin-right:6px">BASKET ${esc(S.basketMap[S.cur])}</span>` : ''}
          <small>${S.acc ? 'Accelerated round' : 'Main round'} · ${S.q.length} lots after this</small>
          <div class="big pop">${cr(S.bid || p.base)}</div>
          <h3>${S.bidder < 0 ? 'Awaiting opening bid' : esc(S.teams[S.bidder].n) + (humanOf(S.bidder) ? ` (${esc(humanOf(S.bidder).name)})` : ' [AI]')}</h3>
          <h2 style="${!S.paused && S.t <= 2 ? 'color:var(--red)' : ''}">${S.paused ? 'Paused (5s)' : S.t + 's' + (S.t <= 2 ? ' ⚠' : '')}</h2>

          ${!isFriends ? `
            <button class="go" onclick="bid(S.mine)" ${S.bidder == S.mine || !can(S.mine, p, next()) ? 'disabled' : ''}>
              ${(os(p) && squad(S.mine).filter(os).length >= OS) ? 'Overseas Limit (8/8)' : `Bid ${cr(next())}`}
            </button>
          ` : ''}

          ${!isGuest ? `
            <button onclick="S.paused=!S.paused;save();render()">${S.paused ? 'Start clock' : 'Pause'}</button>
            <button onclick="quick();render()">Auto-resolve lot</button>
            <button onclick="askGameConfirm('Mark this player UNSOLD and skip to the next lot?',()=>{S.bidder=-1;close_();render()},'Skip Lot')">Skip Lot</button>
            <button onclick="askGameConfirm('AI will finish every remaining lot, including human bids. Continue?',()=>{while(S.cur!=null)quick();render()},'Simulate Rest')">Simulate rest</button>
            <button style="border-color:var(--red);color:#ffb3bc" onclick="askGameConfirm('End the auction now and proceed to the tournament?',()=>{S.cur=null;msg='Auction ended by Host';save();render()},'End Auction',true)">End Auction</button>
          ` : '<small class="mute">Host controls the auction timer &amp; game flow</small>'}
          <button class="secondary" style="margin-top:6px" onclick="downloadBasketsPDF()">Download Baskets PDF</button>
        </div>

        <div class="card">
          ${!isFriends ? `
            <h3>Your purse ${cr(left(S.mine))}</h3>
            ${squad(S.mine).length}/25 players · ${squad(S.mine).filter(os).length}/8 overseas
          ` : `
            <h3>Your Franchise Bid Control</h3>
            ${activeHumans.map(h => {
              const t = h.teamIdx;
              const disabled = S.bidder == t || !can(t, p, next());
              return `
                <div class="human-bid-card ${S.bidder == t ? 'leading' : ''}" style="margin-bottom:10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <strong>${esc(h.name)} (You)</strong>
                    <span class="badge badge-human">${teamLogo(t)}${esc(S.teams[t].n)}</span>
                  </div>
                  <small>Purse: ${cr(left(t))} · Squad: ${squad(t).length}/25 · OS: ${squad(t).filter(os).length}/8</small>
                  <button class="go" onclick="bid(${t})" ${disabled ? 'disabled' : ''}>
                    ${S.bidder == t ? 'Highest Bidder' : (os(p) && squad(t).filter(os).length >= OS) ? 'Overseas Limit (8/8)' : `Bid ${cr(next())}`}
                  </button>
                </div>
              `;
            }).join('') || '<small class="mute">Spectator mode</small>'}
            <div style="margin-bottom:8px;display:flex;flex-wrap:wrap;gap:4px">
              ${S.humans.filter(h => h.userId !== user).map(h => `<span class="badge badge-human">${teamLogo(h.teamIdx)}${esc(h.name)} (${cr(left(h.teamIdx))})</span>`).join('')}
            </div>
            <small>Next bid: <strong>${cr(next())}</strong></small>
          `}
          <h3>Bid history</h3>
          <div style="max-height:110px;overflow-y:auto">${S.log.slice(0, 8).join('<br>') || '<small>No bids yet</small>'}</div>
        </div>
      </div>

      ${isFriends ? renderChatPanel() : ''}

      <h2 class="${msg.startsWith('SOLD') ? 'sold' : 'unsold'}" style="margin-top:12px">${esc(msg)}</h2>
    `;
  },

  Teams() {
    const rank = S.teams.map((_, i) => i).sort((a, b) => rating(b) - rating(a));
    return `
      <div class="card">
        <div class="topbar" style="margin-bottom:8px">
          <h2 style="margin:0">Leaderboard and comparison</h2>
          <button class="secondary" onclick="downloadSquadsPDF()">Download All Squads PDF (With Photos)</button>
        </div>
        ${table(
          ['Team', 'Controller', 'Strength', 'Players', 'Overseas', 'Bat', 'Bowl', 'AR', 'WK', 'Spent', 'Left'],
          rank.map(i => {
            const q = squad(i), n = r => q.filter(p => p.role == r).length;
            const h = humanOf(i);
            const ctrl = h ? `<span class="badge badge-human">${esc(h.name)}</span>` : `<span class="badge badge-ai">AI</span>`;
            return [
              teamLogo(i) + esc(S.teams[i].n),
              ctrl,
              rating(i),
              q.length + (q.length < MIN ? ' (min 18)' : ''),
              q.filter(os).length,
              n('BAT'), n('BOWL'), n('AR'), n('WK'),
              cr(spent(i)), cr(left(i))
            ];
          })
        )}
      </div>
      <div class="grid" style="margin-top:12px">
        ${S.teams.map((t, i) => `
          <details class="card">
            <summary>${teamLogo(i)}${esc(t.n)} ${humanOf(i) ? `(${esc(humanOf(i).name)})` : '[AI]'}</summary>
            <div style="margin:8px 0">
              <button class="secondary" onclick="downloadSquadsPDF(${i})">Download ${esc(t.n)} Squad PDF (With Photos)</button>
            </div>
            ${table(['Player', 'Role', 'Price'], t.squad.map(x => { const pl = byId(x.id); return pl ? [pl.n + (xi(i).includes(pl) ? ' ★' : ''), pl.role, cr(x.price)] : null; }).filter(Boolean))}
          </details>
        `).join('')}
      </div>
      <small>★ best XI (max 4 overseas)</small>
    `;
  },

  Players() {
    return `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <input id="fq" placeholder="Search name or country" oninput="filter()" style="flex:1;min-width:200px">
        <select id="fr" onchange="filter()">
          <option value="">All roles</option>
          <option>BAT</option><option>BOWL</option><option>AR</option><option>WK</option>
        </select>
        <button class="secondary" onclick="downloadBasketsPDF()">Download Baskets PDF</button>
      </div>
      <div id="list"></div>
    `;
  },

  History() {
    const s = S.hist.filter(h => h.t >= 0), top = [...s].sort((a, b) => b.price - a.price).slice(0, 5);
    return `
      <div class="card">
        <h2>Analytics</h2>
        Sold ${s.length} · Unsold ${S.hist.length - s.length} · Total ${cr(s.reduce((a, h) => a + h.price, 0))}
        <h3>Top buys</h3>
        ${top.map(h => (byId(h.id)?.n || 'Player') + ' ' + cr(h.price)).join('<br>')}
      </div>
      <div class="card" style="margin-top:12px">
        ${table(['Player', 'Result', 'Team', 'Price'], S.hist.map(h => [byId(h.id)?.n || 'Player', h.t < 0 ? '<span class="unsold">UNSOLD</span>' : '<span class="sold">SOLD</span>', h.t < 0 ? '' : teamLogo(h.t) + esc(S.teams[h.t].n), h.t < 0 ? '' : cr(h.price)]))}
      </div>
    `;
  },

  Season() {
    const s = S.season;
    const cap = (o, l) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([i, v]) => `${byId(i)?.n || 'Player'}: ${v} ${l}`).join('<br>');
    return `
      <button class="go" onclick="season()">Simulate tournament</button>
      ${s ? `
        <div class="card" style="margin-top:12px">
          <div class="big">${esc(S.teams[s.champ].n)} are champions</div>
          ${s.log.map(esc).join('<br>')}
        </div>
        <div class="card" style="margin-top:12px">
          ${table(['Team', 'P', 'W', 'L', 'Pts', 'NRR'], s.table.map(r => [esc(S.teams[r.t].n), r.p, r.w, r.l, r.pts, (r.nrr / r.p).toFixed(2)]))}
        </div>
        <div class="grid" style="margin-top:12px">
          <div class="card"><h3>Orange Cap</h3>${cap(s.runs, 'runs')}</div>
          <div class="card"><h3>Purple Cap</h3>${cap(s.wk, 'wickets')}</div>
        </div>
      ` : ''}
    `;
  }
};

function filter() {
  const q = fq.value.toLowerCase();
  const role = fr.value;
  const match = p => (p.n + p.c).toLowerCase().includes(q) && (!role || p.role == role);
  const rowOf = p => {
    const h = S.hist.find(h => h.id == p.id && h.t >= 0);
    return [p.n, p.role, p.c, cr(p.base), p.r, p.runs, p.wk, h ? teamLogo(h.t) + esc(S.teams[h.t].n) : 'Available'];
  };

  let html = '';
  const shownIds = new Set();

  for (const bName of adminSequence) {
    const ids = (adminBaskets[bName] || []).filter(id => byId(id) && match(byId(id)));
    if (!ids.length) continue;
    ids.forEach(id => shownIds.add(id));
    html += `
      <div class="card" style="margin-bottom:12px">
        <h3 style="color:var(--gold)">Basket ${esc(bName)} (${ids.length} players)</h3>
        ${table(['Player', 'Role', 'Country', 'Base', 'Rating', 'Runs', 'Wkts', 'Status'], ids.map(id => rowOf(byId(id))))}
      </div>
    `;
  }

  const hasBaskets = adminSequence.some(b => (adminBaskets[b] || []).length > 0);
  if (!hasBaskets) {
    const other = P.filter(p => !shownIds.has(p.id) && match(p));
    if (other.length) {
      html += `
        <div class="card">
          <h3>All Players (${other.length})</h3>
          ${table(['Player', 'Role', 'Country', 'Base', 'Rating', 'Runs', 'Wkts', 'Status'], other.map(rowOf))}
        </div>
      `;
    }
  }

  list.innerHTML = html || '<div class="card"><small>No matching players found.</small></div>';
}

function trophyRealConstruction() {
  const src = 'assets/ipl-trophy.jpg';
  if (trophyDone) {
    return `
      <div class="trophy-stage" aria-label="IPL Championship Trophy">
        <div class="trophy-glow" style="opacity:1"></div>
        <div class="trophy-parts">
          <img class="tp-layer tp-full" style="opacity:1;animation:none" src="${src}" alt="IPL Championship Trophy">
        </div>
      </div>
    `;
  }
  return `
    <div class="trophy-stage" aria-label="IPL Trophy Construction Animation">
      <div class="trophy-glow"></div>
      <div class="trophy-parts">
        <img class="tp-layer tp-base" src="${src}" alt="">
        <img class="tp-layer tp-stem" src="${src}" alt="">
        <img class="tp-layer tp-bowl" src="${src}" alt="">
        <img class="tp-layer tp-left" src="${src}" alt="">
        <img class="tp-layer tp-right" src="${src}" alt="">
        <img class="tp-layer tp-lid" src="${src}" alt="">
        <img class="tp-layer tp-full" src="${src}" alt="IPL Championship Trophy">
      </div>
    </div>
  `;
}

function startTrophySequence() {
  if (trophyDone || trophyTimer) return;
  trophyTimer = setTimeout(() => {
    trophyDone = true;
    trophyTimer = null;
    if (!user && authView === 'trophy') render();
  }, 2400);
}

function renderSideTeams(indices) {
  const logos = indices.map(i => {
    const url = adminLogos && adminLogos[String(i)];
    const mono = FR[i].split(' ').map(w => w[0]).join('').slice(0, 3);
    return url
      ? `<img class="side-team-logo" src="${esc(url)}" alt="${esc(FR[i])}" title="${esc(FR[i])}">`
      : `<div class="side-team-logo" title="${esc(FR[i])}">${esc(mono)}</div>`;
  }).join('');
  return `
    <div class="landing-side">
      <div class="side-track">
        ${logos}
        ${logos}
      </div>
    </div>
  `;
}

function renderLanding() {
  if (authView === 'trophy') {
    startTrophySequence();
    return `
      <div class="landing-shell">
        ${renderSideTeams([0, 1, 2, 3, 4])}
        <div class="landing-wrap" style="min-height:auto">
          ${trophyRealConstruction()}
          <h1 class="big" style="margin-bottom:0">IPL AUCTION</h1>
          <div class="trophy-status">
            ${trophyDone ? 'Trophy Constructed · Ready for Auction' : 'Constructing Championship Trophy...'}
          </div>
          <div class="disclaimer-ticker" aria-label="Game notice">
            <div class="disclaimer-track">
              <span>⚠ Fun fan game to enjoy building squads &amp; playing with friends — Not an official IPL site or affiliated with IPL/BCCI.</span>
              <span>⚠ Fun fan game to enjoy building squads &amp; playing with friends — Not an official IPL site or affiliated with IPL/BCCI.</span>
            </div>
          </div>
          ${trophyDone ? `
            <div class="auth-choice-row">
              <button class="go" onclick="authErr='';authView='signin';render()">Sign In</button>
              <button class="secondary" onclick="authErr='';authView='register';render()">Register</button>
            </div>
          ` : ''}
        </div>
        ${renderSideTeams([5, 6, 7, 8, 9])}
      </div>
    `;
  }

  if (authView === 'signin') {
    return `
      <div class="landing-wrap">
        <div class="card auth-card">
          <h1 class="big" style="font-size:42px">Sign In</h1>
          <p class="mute" style="margin-top:0">Enter your User ID and Password to enter the Auction Hall.</p>
          ${authErr ? `<div class="error-msg">${esc(authErr)}</div>` : ''}
          <div class="field">
            <label for="au">User ID</label>
            <input id="au" placeholder="Enter your User ID" autocomplete="username">
          </div>
          <div class="field">
            <label for="ap">Password</label>
            <input id="ap" type="password" placeholder="Enter your password" autocomplete="current-password">
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
            <button class="go" onclick="signIn()">Sign In</button>
            <button class="secondary" onclick="authErr='';authView='register';render()">Create New ID</button>
            <button onclick="authErr='';authView='trophy';render()">Back</button>
          </div>
        </div>
      </div>
    `;
  }

  // authView === 'register'
  // Shows ONLY: Name, User ID, Password, Age, and Privacy Policy checkbox (right box option)
  return `
    <div class="landing-wrap">
      <div class="card auth-card">
        <h1 class="big" style="font-size:42px">Register</h1>
        <p class="mute" style="margin-top:0">Register your name and create your User ID to enter the IPL Auction.</p>
        ${authErr ? `<div class="error-msg">${esc(authErr)}</div>` : ''}
        <div class="field">
          <label for="regName">Your Name</label>
          <input id="regName" placeholder="Enter your full name" autocomplete="name">
        </div>
        <div class="field">
          <label for="regEmail">Email ID</label>
          <input id="regEmail" type="email" placeholder="Enter your email address" autocomplete="email">
        </div>
        <div class="field">
          <label for="regId">Create User ID</label>
          <input id="regId" placeholder="Choose a unique User ID (3+ chars)" autocomplete="username">
        </div>
        <div class="field">
          <label for="regPw">Password</label>
          <input id="regPw" type="password" placeholder="Create password (6+ chars)" autocomplete="new-password">
        </div>
        <div class="field">
          <label for="regAge">Age</label>
          <input id="regAge" type="number" min="10" max="120" placeholder="Enter your age">
        </div>
        <div class="privacy-row">
          <input id="regPrivacy" type="checkbox">
          <label for="regPrivacy">
            I agree to the <strong>Privacy Policy</strong> and game rules.
            <a href="#" style="color:var(--gold)" onclick="event.preventDefault();showPrivacyNote=!showPrivacyNote;render()">View policy</a>
          </label>
        </div>
        ${showPrivacyNote ? `
          <div class="card" style="padding:10px;margin-bottom:12px;font-size:12px;background:rgba(5,13,36,0.9)">
            ${esc(adminPolicy)}
          </div>
        ` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="go" onclick="registerUser()">Register &amp; Enter</button>
          <button class="secondary" onclick="authErr='';authView='signin';render()">Already have an ID? Sign In</button>
        </div>
      </div>
    </div>
  `;
}

function renderDashboard() {
  const prof = getUserProfile(user);
  const topBar = `
    <div class="topbar card">
      <div>
        <h1 style="margin:0;font-size:32px;color:var(--gold)">IPL Auction Hall</h1>
        <small>Welcome, <strong>${esc(prof?.name || user)}</strong> (ID: ${esc(user)})</small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${dashMode !== 'home' ? `<button onclick="dashMode='home';render()">Back to Modes</button>` : ''}
        <button onclick="logoutUser()">Log out</button>
      </div>
    </div>
  `;

  if (dashMode === 'home') {
    return `
      ${topBar}
      <div class="mode-grid">
        <div class="card mode-card">
          <div>
            <span class="badge badge-ai">MODE 1</span>
            <h2 style="font-size:36px;color:var(--gold);margin-top:8px">Play with AI</h2>
            <p class="mute">Choose your IPL franchise and compete against 9 intelligent AI franchises in the mega auction &amp; full season tournament.</p>
          </div>
          <button class="go" onclick="dashMode='ai-setup';render()">Select Play with AI</button>
        </div>

        <div class="card mode-card">
          <div>
            <span class="badge badge-human">MODE 2</span>
            <h2 style="font-size:36px;color:var(--gold);margin-top:8px">Play with Friends</h2>
            <p class="mute">Host a multiplayer auction! Decide how many human friend slots play — all remaining team slots are automatically taken over by AI.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="go" onclick="fConfig[0].name=fConfig[0].name||'${esc(prof?.name || user)}';dashMode='friends-setup';render()">Host Friends Room</button>
            <button class="secondary" onclick="dashMode='friends-join';render()">Join via Code</button>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:16px">
        <h2 style="font-size:30px;color:var(--gold);margin-bottom:10px">All IPL Franchises (10 Teams)</h2>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
          ${FR.map((name, i) => {
            const url = adminLogos && adminLogos[String(i)];
            const mono = name.split(' ').map(w => w[0]).join('').slice(0, 3);
            const logo = url
              ? `<img class="team-logo" style="width:38px;height:38px" src="${esc(url)}" alt="${esc(name)}">`
              : `<span class="side-team-logo" style="width:38px;height:38px;font-size:15px">${esc(mono)}</span>`;
            return `
              <div style="display:flex;align-items:center;gap:10px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid var(--line)">
                ${logo}
                <strong>${esc(name)}</strong>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  if (dashMode === 'ai-setup') {
    return `
      ${topBar}
      <div class="card">
        <h2>Play with AI — Choose Your Franchise</h2>
        <p class="mute">You control 1 franchise; the other 9 teams are controlled by AI.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <select id="ft">${FR.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select>
          <input id="tn" maxlength="30" placeholder="Custom team name (optional)">
          <button class="go" onclick="newGame(+ft.value,tn.value.trim())">Start AI Auction</button>
        </div>
      </div>
    `;
  }

  if (dashMode === 'friends-setup') {
    const prof = getUserProfile(user);
    return `
      ${topBar}
      <div class="card">
        <h2>Play with Friends — Create Room</h2>
        <p class="mute">Step 1: Choose how many human slots and pick <strong>your own franchise</strong>. Share the Room Code so friends can join and pick from the remaining available franchises. Unfilled/remaining teams are taken over by AI.</p>

        <div class="field" style="max-width:340px;margin-top:12px">
          <label for="slotCount">Total Human Slots: <strong style="color:var(--gold)">${fSlots}</strong> (AI Takeover: <strong>${10 - fSlots}</strong>)</label>
          <select id="slotCount" onchange="fSlots=+this.value;render()">
            ${[2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}" ${fSlots === n ? 'selected' : ''}>${n} Human Slots (${10 - n} AI)</option>`).join('')}
          </select>
        </div>

        <div class="field" style="max-width:340px">
          <label for="hostTeamSel">Your Franchise (${esc(prof?.name || user)} — Host)</label>
          <select id="hostTeamSel" onchange="hostTeamIdx=+this.value;render()">
            ${FR.map((fn, ti) => `<option value="${ti}" ${hostTeamIdx === ti ? 'selected' : ''}>${fn}</option>`).join('')}
          </select>
        </div>

        <div style="margin-top:16px">
          <button class="go" onclick="startFriendsGame()">Create Room &amp; Get Code</button>
        </div>
      </div>
    `;
  }

  // dashMode === 'friends-join'
  const previewRoom = previewRoomData;
  const takenSet = new Set((previewRoom?.S?.humans || []).map(h => h.teamIdx));
  const availableTeams = FR.map((n, i) => ({ n, i })).filter(x => !takenSet.has(x.i));
  const alreadyJoined = (previewRoom?.S?.humans || []).find(h => h.userId === user);
  const isFull = previewRoom?.S && previewRoom.S.humans.length >= (previewRoom.S.maxHumans || 10);

  return `
    ${topBar}
    <div class="card" style="max-width:500px">
      <h2>Join Friends Room</h2>
      <p class="mute">Enter the temporary Room Code from your host and choose 1 available franchise.</p>
      <div class="field">
        <label for="rcInput">Room Code</label>
        <div style="display:flex;gap:8px">
          <input id="rcInput" placeholder="e.g. IPL-4829" value="${esc(joinCodeInput)}" oninput="joinCodeInput=this.value">
          <button class="secondary" onclick="lookupRoom()">Find Room</button>
        </div>
      </div>
      ${previewRoom && previewRoom.S ? (
        alreadyJoined ? `
          <p style="color:var(--green)">You already joined as <strong>${esc(FR[alreadyJoined.teamIdx])}</strong>.</p>
          <button class="go" onclick="S=previewRoomData.S;msg=previewRoomData.msg||'';myRoomCode=S.roomCode;myJoinedTeamIdx=${alreadyJoined.teamIdx};connectRoomChannel(S.roomCode);render()">Re-enter Room</button>
        ` : isFull ? `
          <div class="error-msg">This Friends Room is already full (${previewRoom.S.humans.length}/${previewRoom.S.maxHumans} joined).</div>
        ` : `
          <div class="field">
            <label for="joinTeamSel">Choose 1 Available Franchise (${availableTeams.length} available)</label>
            <select id="joinTeamSel">
              ${availableTeams.map(t => `<option value="${t.i}">${esc(t.n)}</option>`).join('')}
            </select>
          </div>
          <button class="go" onclick="joinFriendsRoom()">Join Room</button>
        `
      ) : `<small class="mute">${joinCodeInput.trim() ? 'Click Find Room to check this Room Code.' : 'Enter a valid room code to see available franchises.'}</small>`}
    </div>
  `;
}

function render() {
  if (!user) {
    app.innerHTML = renderLanding();
    return;
  }
  if (!S) {
    app.innerHTML = renderDashboard();
    return;
  }
  if (S.mode === 'friends' && S.phase === 'lobby') {
    const isHost = S.host === user;
    const maxH = S.maxHumans || 10;
    app.innerHTML = `
      <div class="topbar">
        <h1 style="margin:0;font-size:34px;color:var(--gold)">Friends Room Lobby · ${esc(S.roomCode)}</h1>
        <nav style="margin:0">
          <button onclick="askGameConfirm('Leave this Friends Room?',()=>{S=null;myJoinedTeamIdx=null;dashMode='home';save();render()},'Leave Room',true)">Leave Room</button>
          <button onclick="logoutUser()">Log out</button>
        </nav>
      </div>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <span class="badge badge-gold">ROOM CODE: ${esc(S.roomCode)}</span>
            <span class="badge badge-human">${S.humans.length} / ${maxH} Human Slots Filled</span>
            <span class="badge badge-ai">${10 - S.humans.length} AI Takeover Slots</span>
          </div>
          ${isHost ? `<button class="go" onclick="S.phase='auction';save();render()">Start Friends Auction</button>` : `<small class="mute">Waiting for Host to start the auction...</small>`}
        </div>
        <h3 style="margin-top:14px">Joined Players</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          ${S.humans.map(h => `<span class="badge badge-human">${teamLogo(h.teamIdx)}${esc(h.name)} (${esc(S.teams[h.teamIdx].n)})${h.userId === S.host ? ' ★ Host' : ''}</span>`).join('')}
        </div>
        <p class="mute" style="margin-top:10px;font-size:13px">${esc(msg)}</p>
      </div>
      ${renderChatPanel()}
    `;
    return;
  }

  const headerTitle = S.mode === 'friends'
    ? `IPL Auction · Friends Room${S.roomCode ? ' (' + esc(S.roomCode) + ')' : ''}`
    : esc(S.teams[S.mine].n);

  app.innerHTML = `
    <div class="topbar">
      <h1 style="margin:0;font-size:34px;color:var(--gold)">${headerTitle}</h1>
      <nav style="margin:0">
        ${Object.keys(V).map(k => `<button class="${k == view ? 'go' : ''}" onclick="view='${k}';render()">${k}</button>`).join('')}
        <button onclick="askGameConfirm('Leave this game and return to mode selection?',()=>{S=null;myJoinedTeamIdx=null;dashMode='home';save();render()},'Leave Game',true)">Modes / New Game</button>
        <button onclick="logoutUser()">Log out</button>
      </nav>
    </div>
    ${V[view]()}
    ${soldCelebration ? `
      <div class="sold-celebration-overlay" onclick="soldCelebration=null;clearTimeout(soldTimer);render()">
        ${Array.from({ length: 36 }, (_, i) => {
          const colors = ['#37d996', '#ffc531', '#38bdf8', '#ff5468', '#ffffff'];
          const leftPct = (i * 2.8 + (i % 3) * 2) % 100;
          const delay = ((i % 7) * 0.08).toFixed(2);
          return `<div class="confetti-piece" style="left:${leftPct}%;background:${colors[i % colors.length]};animation-delay:${delay}s"></div>`;
        }).join('')}
        <div class="sold-banner">SOLD!</div>
        <div class="sold-details">
          <div>${esc(soldCelebration.player)}</div>
          <div class="sold-team-row">
            ${soldCelebration.teamIdx !== null && soldCelebration.teamIdx !== undefined ? teamLogo(soldCelebration.teamIdx) : ''}
            <span>${esc(soldCelebration.team)}${soldCelebration.human ? ` (${esc(soldCelebration.human)})` : ''}</span>
          </div>
        </div>
        <div class="sold-price">${cr(soldCelebration.price)}</div>
        <small style="color:var(--mute);margin-top:14px">Click anywhere to continue</small>
      </div>
    ` : ''}
    ${gameToastMsg ? `<div class="game-toast ${gameToastType}">${esc(gameToastMsg)}</div>` : ''}
    ${pendingGameConfirm ? `
      <div class="modal-backdrop">
        <div class="modal-box">
          <h3 style="font-size:26px;color:var(--gold);margin-top:0">Confirm Action</h3>
          <p style="margin:8px 0 18px">${esc(pendingGameConfirm.message)}</p>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button onclick="resolveGameConfirm(false)">Cancel</button>
            <button class="${pendingGameConfirm.danger ? '' : 'go'}" style="${pendingGameConfirm.danger ? 'border-color:var(--red);color:#ffb3bc;background:rgba(255,84,104,0.18)' : ''}" onclick="resolveGameConfirm(true)">${esc(pendingGameConfirm.confirmLabel)}</button>
          </div>
        </div>
      </div>
    ` : ''}
  `;
  if (view == 'Players') filter();
}

async function lookupRoom() {
  const code = joinCodeInput.trim().toUpperCase();
  if (!code) return;
  try {
    const { room } = await api('/api/room?code=' + encodeURIComponent(code));
    previewRoomData = room;
  } catch {
    previewRoomData = null;
    showGameToast('No active room found for code ' + code, 'error');
  }
  render();
}

async function initSession() {
  // Render immediately so trophy animation & UI appear at 0ms
  render();
  timer = setInterval(tick, 1000);

  // Fetch admin catalog & session in parallel without blocking first paint
  try {
    const [, meRes] = await Promise.all([
      syncAdminCatalog(),
      api('/api/me').catch(() => ({ user: null }))
    ]);
    if (meRes && meRes.user) {
      user = meRes.user.id;
      userProfile = meRes.user;
      const gameRes = await api('/api/game').catch(() => ({ state: null }));
      S = gameRes.state || null;
      if (S && S.cur != null) {
        if (!byId(S.cur)) nextLot();
        if (S.cur != null) S.paused = true;
      }
      if (S && S.mode === 'friends' && S.roomCode) connectRoomChannel(S.roomCode);
    }
  } catch {}
  render();

  // Real-time <1s sync for admin updates when logged in
  setInterval(() => {
    if (user && (view === 'Players' || !S)) {
      syncAdminCatalog().then(() => { if (view === 'Players' && document.getElementById('list')) filter(); });
    }
  }, 1000);
}

initSession();
