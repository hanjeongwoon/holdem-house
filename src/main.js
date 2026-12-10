import { hostRoom, joinRoom, makeCode } from './net.js';
import { RoomHost } from './host.js';
import { PokerScene } from './scene.js';
import { PRESETS, OPTS, SKINS, COLORS, sanitize, randomAvatar, Preview, faceIcon, humansReady } from './avatar.js';
import { bestHand } from './poker.js';
import { unlock, play, isMuted, setMuted, duck, isMusicOn, setMusic } from './sound.js';
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
};
const NET = new URLSearchParams(location.search).get('net') === 'local' ? 'local' : 'relay';
let pid = sessionStorage.getItem('khold-pid');
if (!pid) { pid = 'u' + Math.random().toString(36).slice(2, 12); sessionStorage.setItem('khold-pid', pid); }

const me = { nick: store.get('khold-nick', ''), avatar: sanitize(store.get('khold-avatar', null) || PRESETS[Math.floor(Math.random() * PRESETS.length)]) };
let myAvatars = store.get('khold-my-avatars', []).map(sanitize);
let lib = [];
let conn = null, host = null, hostTransport = null, scene = null;
let view = null, running = false, hostPid = null, turnLeft = 0, stateAt = 0;
let posts = [], seenPosts = 0, avatars = {}, watchers = [], avLocked = false, roomClosed = false;

// ---------- lobby ----------
$('nick').value = me.nick;
const lobPrev = new Preview($('lobPrev')); lobPrev.set(me.avatar);
const hash = location.hash.replace('#', '').toUpperCase();
if (/^[A-Z0-9]{5,6}$/.test(hash)) { $('jcode').value = hash; $('jcode').focus(); }
const saved = store.get('khold-create', null);
if (saved) { $('cSB').value = saved.sb || Math.floor(saved.bb / 2); $('cBB').value = saved.bb; $('cChips').value = saved.startChips; $('cSec').value = saved.turnSeconds; }

function lobErr(t) { $('lobErr').textContent = t; }
function readNick() {
  const n = $('nick').value.trim().slice(0, 12);
  if (!n) { lobErr('닉네임을 입력해 주세요'); $('nick').focus(); return null; }
  me.nick = n; store.set('khold-nick', n); return n;
}
function busy(b) { $('create').disabled = $('join').disabled = b; }

$('create').onclick = async () => {
  if (!readNick()) return;
  const settings = { sb: Math.max(1, +$('cSB').value || 10), bb: Math.max(2, +$('cBB').value || 20), startChips: Math.max(100, +$('cChips').value || 1000), turnSeconds: Math.min(120, Math.max(10, +$('cSec').value || 30)) };
  settings.sb = Math.min(settings.sb, settings.bb);
  store.set('khold-create', settings);
  busy(true); lobErr('방을 여는 중…');
  try { await startHosting(makeCode(), settings); }
  catch (e) { lobErr('방을 열지 못했어요: ' + e.message + ' (인터넷 연결을 확인해 주세요)'); }
  busy(false);
};

async function startHosting(code, settings, tries = 0) {
  const prev = store.get('khold-room-' + code, null);
  if (prev?.settings && !settings) settings = prev.settings;
  let tr;
  try {
    tr = await hostRoom(NET, code, {
      onMsg: (k, m) => host.onMsg(k, m), onOpen: k => host.onOpen(k), onClose: k => host.onClose(k),
    });
  } catch (e) {
    if (e.message === 'id-taken' && tries < 3 && !prev) return startHosting(makeCode(), settings, tries + 1);
    throw e;
  }
  hostTransport = tr;
  addEventListener('pagehide', () => { try { tr.close(); } catch { } });
  host = new RoomHost(code, settings || {}, (key, msg) => {
    if (key === 'self') queueMicrotask(() => onMsg(structuredClone(msg)));
    else tr.send(key, msg);
  });
  if (new URLSearchParams(location.search).get('net') === 'local') window.__host = host;   // tests only
  const hosted = store.get('khold-hosted', []); if (!hosted.includes(code)) { hosted.push(code); store.set('khold-hosted', hosted.slice(-10)); }
  conn = { send: m => host.onMsg('self', structuredClone(m)), close() { } };
  enterGame(code);
  conn.send({ t: 'hello', pid, nick: me.nick, avatar: me.avatar });
}

$('join').onclick = async () => {
  if (!readNick()) return;
  const code = $('jcode').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) { lobErr('6자리 방 코드를 입력해 주세요'); return; }
  busy(true); lobErr('방에 연결하는 중…');
  try {
    conn = await joinRoom(NET, code, { onMsg, onClose: why => { closed(why === 'closed' ? '방장이 나가서 방이 닫혔어요' : '방장과 연결이 끊겼어요'); }, onRejoin: () => conn?.send({ t: 'hello', pid, nick: me.nick, avatar: me.avatar }) });
    enterGame(code);
    conn.send({ t: 'hello', pid, nick: me.nick, avatar: me.avatar });
  } catch (e) {
    if (e.message === 'not-found' && store.get('khold-hosted', []).includes(code)) {
      lobErr('내가 만들었던 방이라 다시 열게요…');
      try { await startHosting(code, null); } catch (e2) { lobErr('방을 다시 열지 못했어요: ' + e2.message); }
    } else lobErr(e.message === 'not-found' ? '그 코드의 방을 찾을 수 없어요. 방장이 방을 열어 두었는지 확인해 주세요.' : e.message === 'timeout' ? '연결 시간이 초과됐어요. 다시 시도해 주세요.' : '연결 오류: ' + e.message);
  }
  busy(false);
};
$('jcode').addEventListener('keydown', e => { if (e.key === 'Enter') $('join').click(); });
$('lobAv').onclick = () => openAv();

function closed(msg) {
  if ($('game').classList.contains('hidden')) { lobErr(msg); return; }
  roomClosed = true;
  if (view) { view = { ...view, players: [], hand: null, legal: null }; scene?.update(view, pid); }
  $('acts').classList.add('hidden'); $('wait').classList.add('hidden'); $('banner').classList.add('hidden');
  $('closedMsg').textContent = msg;
  $('closedModal').classList.remove('hidden');
}
$('closedBtn').onclick = () => { location.href = location.pathname + location.search; };

// ---------- game ----------
let roomCode = '';
function enterGame(code) {
  roomCode = code;
  $('lobby').classList.add('hidden'); $('game').classList.remove('hidden');
  $('roomCode').textContent = code;
  history.replaceState(null, '', location.pathname + location.search + '#' + code);
  scene = new PokerScene($('view'), { onLook: (y, p) => conn?.send({ t: 'look', y: +y.toFixed(3), p: +p.toFixed(3) }), onSfx: (n, d, a) => play(n, d, a), onFx: (k, d) => onFx(k, d) }); window.__scene = scene;
  updMute();
  lobErr('');
}

function onMsg(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'welcome': break;
    case 'reject': closed(m.reason); break;
    case 'avs': if (m.avs && typeof m.avs === 'object') { avatars = m.avs; if (view) render(); } break;
    case 'state': if (roomClosed) return; avLocked = !!m.locked; sfx(view, m.v); view = m.v; running = m.running; hostPid = m.host; turnLeft = m.turnLeft; watchers = Array.isArray(m.watchers) ? m.watchers : []; stateAt = performance.now(); render(); if (!$('peopleModal').classList.contains('hidden')) renderPeople(); break;
    case 'react': onReact(m); break;
    case 'board': posts = Array.isArray(m.posts) ? m.posts : []; renderBoard(); break;
    case 'lib': lib = (Array.isArray(m.lib) ? m.lib : []).map(sanitize); if (!$('avModal').classList.contains('hidden') && avTab === 'shared') renderAvPane(); break;
    case 'looks': if (m.looks && typeof m.looks === 'object') { const l = { ...m.looks }; delete l[pid]; scene?.setLooks(l); } break;
    case 'toast': toast(String(m.text || '')); break;
  }
}

// sounds derived from state changes
const ACT_SFX = { '체크': 'check', '올인': 'allin' };  // bets and calls are heard through the chips the scene moves
function sfx(prev, next) {
  const ph = prev?.hand, nh = next?.hand;
  if (!nh) return;
  if (!ph || ph.num !== nh.num) return;
  for (const [s, x] of Object.entries(nh.seats)) {
    const was = ph.seats[s]?.lastAction;
    if (x.lastAction && x.lastAction !== was && ACT_SFX[x.lastAction]) play(ACT_SFX[x.lastAction]);
  }
  if (next.legal && !prev.legal) play('turn', .15);
  if (nh.results && !ph.results) {
    const mine = next.players.find(p => p.id === pid);
    const e = mine && nh.results.emotes?.[mine.seat];
    play(e ? (e.type === 'win' ? 'win' : 'lose') : 'pop', .4);
  }
}
function updMute() { const m = isMuted(); $('muteBtn').textContent = m ? '소리 꺼짐' : '소리 켜짐'; $('muteBtn').setAttribute('aria-pressed', m); }
$('muteBtn').onclick = () => { setMuted(!isMuted()); updMute(); unlock(); play('pop'); };
function updMusic() { const m = isMusicOn(); $('musicBtn').textContent = m ? '음악 켜짐' : '음악 꺼짐'; $('musicBtn').setAttribute('aria-pressed', m); }
$('musicBtn').onclick = () => { unlock(); setMusic(!isMusicOn()); updMusic(); };
updMusic();

// reactions
const REACT_LABEL = { laugh: '🤣 하하하!', thumbs: '👍 최고!', taunt: '😤 덤벼!', cry: '😭 흑흑…', point: '👉🤣 너 졌어 ㅋㅋ', yawn: '🥱 하암~ 지루해', shush: '🤫 쉿, 조용~', slowclap: '👏… 자알~ 했네', money: '💸 칩 잘 받을게~', shrug: '🤷 어쩌라고~', clap: '👏 짝짝짝!', wave: '👋 안녕~' };
let bubbleT;
// scene events: peeks are shown to the others, all-ins duck the music, board reveals update the HUD
function onFx(k, d) {
  if (k === 'peek') { conn?.send({ t: 'react', kind: 'peek' }); if (view?.hand) { peekedHand = view.hand.num; render(); } }
  else if (k === 'allin') duck(.25, 2.5, d);
  else if (k === 'suspense') duck(.4, 1.2, Math.max(0, d - 1.2));
  else if (k === 'board') render();
  else if (k === 'paid') conn?.send({ t: 'paid', num: d });
}
let peekedHand = -1;
let tableSettled = true, settledSent = '';
function settled() { const h = view?.hand; if (!h || !scene) return true; return scene.T > (scene.dealEnd || 0) && scene.shownBoard().length >= h.board.length; }
function onReact(m) {
  const kind = String(m.kind), text = String(m.text || '');
  if (kind === 'peek') { if (m.pid !== pid) scene?.react(m.pid, 'peek'); return; }
  if (m.pid === pid) {
    scene?.selfReact(kind);
    const b = $('myBubble'); b.textContent = '나: ' + (text || REACT_LABEL[kind] || ''); b.classList.remove('hidden');
    clearTimeout(bubbleT); bubbleT = setTimeout(() => b.classList.add('hidden'), 3000);
  } else if (!scene?.react(m.pid, kind, text)) {
    const w = watchers.find(x => x.id === m.pid); if (w) toast(`${w.nick}: ${text || REACT_LABEL[kind] || ''}`);
  }
  play(kind === 'slowclap' || kind === 'money' ? 'chip' : 'pop');
}
const sendReact = (kind, text) => { conn?.send({ t: 'react', kind, text }); };
function toggleReact(v) { const o = v ?? $('reactPop').classList.contains('hidden'); $('reactPop').classList.toggle('hidden', !o); $('reactBtn').setAttribute('aria-expanded', o); }
$('reactBtn').onclick = () => toggleReact();
document.querySelectorAll('[data-react]').forEach(b => b.onclick = () => { sendReact(b.dataset.react); toggleReact(false); });
document.querySelectorAll('[data-say]').forEach(b => b.onclick = () => { sendReact('say', b.dataset.say); toggleReact(false); });
$('sayForm').onsubmit = e => { e.preventDefault(); const t = $('sayTxt').value.trim(); if (!t) return; sendReact('say', t); $('sayTxt').value = ''; toggleReact(false); };

// people panel (seats, spectators, host tools)
function btn(label, cls, fn) { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = fn; return b; }
let kickArm = { id: '', at: 0 };
function kickBtn(id) {
  const armed = kickArm.id === id && Date.now() - kickArm.at < 4000;
  return btn(armed ? '정말 내보내기' : '내보내기', 'wine', () => {
    if (kickArm.id === id && Date.now() - kickArm.at < 4000) { kickArm = { id: '', at: 0 }; conn.send({ t: 'kick', pid: id }); }
    else { kickArm = { id, at: Date.now() }; renderPeople(); setTimeout(renderPeople, 4100); }
  });
}
function renderPeople() {
  if (!view) return;
  const isHost = hostPid === pid, mine = view.players.find(p => p.id === pid);
  const inHand = s => view.hand && view.hand.stage !== 'showdown' && view.hand.seats[s];
  $('pplNote').textContent = isHost ? '방장은 참가자를 내보내거나 관전으로 보낼 수 있어요. 빈 자리를 누르면 그 자리로 옮겨요.' : '빈 자리를 누르면 그 자리로 옮겨요 (핸드 중이 아닐 때).';
  const rows = [];
  for (let s = 0; s < 6; s++) {
    const p = view.players.find(x => x.seat === s);
    const r = document.createElement('div'); r.className = 'prow' + (p ? '' : ' vacant');
    const nm = document.createElement('span'); nm.className = 'nm';
    if (p) {
      nm.textContent = `${s + 1}. ${p.nick}`;
      const sm = document.createElement('small'); sm.textContent = `${p.chips.toLocaleString()} 칩${p.id === hostPid ? ' · 방장' : ''}${p.id === pid ? ' · 나' : ''}${p.connected ? '' : ' · 연결 끊김'}`; nm.append(sm);
      r.append(nm);
      if (p.id === pid) r.append(btn('관전하기', 'ghost', () => conn.send({ t: 'watch' })));
      else if (isHost) r.append(btn('관전으로', 'ghost', () => conn.send({ t: 'watch', pid: p.id })), kickBtn(p.id));
    } else {
      nm.textContent = `${s + 1}. 빈 자리`; r.append(nm);
      if (mine && !inHand(mine.seat)) r.append(btn('여기 앉기', 'green', () => conn.send({ t: 'seat', to: s })));
      else if (!mine) r.append(btn('여기 앉기', 'green', () => conn.send({ t: 'join' })));
    }
    rows.push(r);
  }
  $('seatList').replaceChildren(...rows);
  const wr = watchers.map((w, i) => {
    const r = document.createElement('div'); r.className = 'prow';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = `${i + 1}. ${w.nick}`;
    if (w.id === pid) { const sm = document.createElement('small'); sm.textContent = '나'; nm.append(sm); }
    r.append(nm);
    if (w.id === pid && view.players.length < 6) r.append(btn('자리에 앉기', 'green', () => conn.send({ t: 'join' })));
    if (isHost && w.id !== pid) r.append(kickBtn(w.id));
    return r;
  });
  $('watchList').replaceChildren(...(wr.length ? wr : [Object.assign(document.createElement('p'), { className: 'note', textContent: '관전 중인 사람이 없어요. 6명이 다 차면 새로 온 사람은 여기서 기다렸다가 자리가 나면 자동으로 앉아요.' })]));
}
$('peopleBtn').onclick = () => { $('peopleModal').classList.remove('hidden'); renderPeople(); };
$('pplClose').onclick = () => $('peopleModal').classList.add('hidden');
$('peopleModal').addEventListener('click', e => { if (e.target.id === 'peopleModal') $('peopleModal').classList.add('hidden'); });

function toast(text) {
  const d = document.createElement('div'); d.textContent = text; $('toasts').append(d);
  setTimeout(() => d.remove(), 4000);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}

const STAGE = { preflop: '프리플랍', flop: '플랍', turn: '턴', river: '리버', showdown: '쇼다운' };
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
function cardEl(c, cls) {
  const d = document.createElement('div'); d.className = cls;
  if (c === '??') { d.classList.add('back'); return d; }
  d.textContent = (c[0] === 'T' ? '10' : c[0]) + SUIT[c[1]];
  if (c[1] === 'h' || c[1] === 'd') d.classList.add('r');
  return d;
}

function render() {
  if (!view) return;
  for (const p of view.players) p.avatar = avatars[p.id] || {};
  if (avatars[pid]?.skin) scene.setMySkin(avatars[pid].skin);
  const h0 = view.hand;
  const shownBoard = h0 ? scene.shownBoard() : [];
  const h = h0 ? { ...h0, board: h0.board.slice(0, shownBoard.length) } : null;
  const mine = view.players.find(p => p.id === pid);
  const isHost = hostPid === pid;
  $('hostStart').classList.toggle('hidden', !isHost);
  $('hostSet').classList.toggle('hidden', !isHost);
  $('hostStart').textContent = running ? '일시정지' : '게임 시작';
  $('stage').textContent = h ? `#${h.num} ${STAGE[h.stage]}` : (running ? '다음 핸드 대기' : '대기 중');
  $('potTxt').textContent = (h ? ` · 팟 ${h.pot.toLocaleString()}` : ` · ${view.players.length}/6명`) + ` · 블라인드 ${view.settings.sb}/${view.settings.bb}`;
  // best-hand highlight + board bar (5 slots)
  const hsMe = h && mine ? h.seats[mine.seat] : null;
  let hi = [];
  if (h && h.results?.hands) { const w = h.results.pots[0]?.winners?.[0]; hi = h.results.hands[w]?.cards || []; }
  else if (hsMe && !hsMe.folded && hsMe.hole[0] !== '??' && h.board.length >= 3 && seen()) hi = bestHand([...hsMe.hole, ...h.board]).cards;
  scene.setHi(hi.filter(c => h.board.includes(c)));
  const slots = [];
  for (let i = 0; i < 5; i++) { const c = h?.board[i]; const el = c ? cardEl(c, 'bc') : Object.assign(document.createElement('div'), { className: 'bc empty' }); if (c && hi.includes(c)) el.classList.add('hi'); slots.push(el); }
  $('boardBar').replaceChildren(...slots);
  scene.update(view, pid);
  // my panel
  const hs = h && mine ? h.seats[mine.seat] : null;
  $('myNick').textContent = me.nick + (isHost ? ' (방장)' : '');
  $('myChips').textContent = mine ? `${scene.chipsShown(mine.seat, mine.chips).toLocaleString()} 칩` + (hs?.bet ? ` · 베팅 ${hs.bet}` : '') : '관전 중';
  // my cards stay face down until I look at them ("카드 보기")
  $('myCards').replaceChildren(...(hs && !hs.folded ? hs.hole : []).map(c => { const el = cardEl(seen() ? c : '??', 'bc'); if (hi.includes(c)) el.classList.add('hi'); return el; }));
  const canSee = !!(hs && !hs.folded && h.stage !== 'showdown');
  if (peekOn && (!canSee || h.num !== peekHandNum)) peek(false);   // folded, or a new hand: put the cards down
  peekHandNum = h?.num;
  $('peekBtn').classList.toggle('hidden', !canSee);
  let hn = '';
  if (hs && hs.hole.length === 2 && hs.hole[0] !== '??' && seen()) {
    if (h.board.length >= 3) hn = bestHand([...hs.hole, ...h.board]).name;
    else hn = hs.hole[0][0] === hs.hole[1][0] ? '포켓 페어' : '';
    if (hs.folded) hn = '폴드함';
  }
  $('myHand').textContent = hn;
  // actions
  // the buttons come up once the dealer is done: your cards have landed and every board card is turned
  tableSettled = settled();
  const la = tableSettled ? view.legal : null;
  // my turn and everything is dealt on my screen: tell the host to start my clock
  if (la && h0) { const key = `${h0.num}|${h0.stage}|${h0.toAct}`; if (key !== settledSent) { settledSent = key; conn?.send({ t: 'settled', key }); } }
  $('acts').classList.toggle('hidden', !la);
  if (la) {
    $('bCall').textContent = la.canCheck ? '체크 (C)' : `콜 ${la.toCall.toLocaleString()} (C)`;
    $('raiseRow').classList.toggle('hidden', !la.canRaise);
    $('bRaise').disabled = !la.canRaise;
    const r = $('rSlider'), n = $('rNum');
    r.min = n.min = la.minRaiseTo; r.max = n.max = la.maxRaiseTo; r.step = 1;
    if (!(+n.value >= la.minRaiseTo && +n.value <= la.maxRaiseTo) || n.dataset.hand !== String(h.num) + h.stage) { n.value = r.value = la.minRaiseTo; n.dataset.hand = String(h.num) + h.stage; }
    updRaiseLabel();
  }
  // waiting / info
  let w = '';
  if (!mine) { const qi = watchers.findIndex(x => x.id === pid); w = qi >= 0 ? `관전 중이에요 (대기 ${qi + 1}번). 자리가 나면 자동으로 앉아요. 참가자 버튼에서 바로 앉을 수도 있어요.` : '관전 중이에요.'; }
  else if (mine.chips === 0 && (!hs || h.stage === 'showdown')) w = 'rebuy';
  else if (!running) w = isHost ? (view.players.length < 2 ? '친구에게 방 링크나 코드를 보내 주세요. 2명 이상이면 게임 시작을 누를 수 있어요.' : '준비되면 위의 게임 시작을 눌러 주세요.') : '방장이 게임을 시작하길 기다리는 중…';
  else if (!hs && h && h.stage !== 'showdown') w = '다음 핸드부터 참가해요.';
  else if (h && !la && h.stage !== 'showdown' && hs && !hs.folded) { const ap = view.players.find(p => p.seat === h.toAct); w = ap ? `${ap.nick} 님 차례` : ''; }
  const wait = $('wait');
  wait.classList.toggle('hidden', !w);
  if (w === 'rebuy') { wait.replaceChildren(Object.assign(document.createElement('span'), { textContent: '칩이 모두 떨어졌어요.' }), Object.assign(document.createElement('button'), { className: 'gold', textContent: `칩 다시 받기 (${view.settings.startChips})`, onclick: () => conn.send({ t: 'rebuy' }) })); }
  else wait.textContent = w;
  // log
  $('log').replaceChildren(...view.log.slice(-8).map(t => Object.assign(document.createElement('div'), { textContent: t })));
  // showdown banner
  const b = $('banner');
  if (h && h.results && h.results.pots.length && h.board.length === h0.board.length) {
    b.replaceChildren();
    const main = h.results.pots[0];
    const names = s => view.players.find(p => p.seat === s)?.nick || '?';
    const h2 = document.createElement('h2'); h2.textContent = `${main.winners.map(names).join(', ')} 승리!`;
    b.append(h2);
    for (const pt of h.results.pots) {
      const d = document.createElement('div');
      d.textContent = `${pt.winners.map(names).join(', ')} +${pt.amount.toLocaleString()}${pt.hand ? ' · ' + pt.hand : ''}`; b.append(d);
    }
    b.classList.remove('hidden');
  } else b.classList.add('hidden');
}

function updRaiseLabel() {
  const la = view?.legal; if (!la) return;
  const v = +$('rNum').value;
  $('bRaise').textContent = v >= la.maxRaiseTo ? `올인 ${v.toLocaleString()}` : `${la.currentBet ? '레이즈' : '벳'} ${v.toLocaleString()}`;
}
$('rSlider').oninput = () => { $('rNum').value = $('rSlider').value; updRaiseLabel(); };
$('rNum').oninput = () => { $('rSlider').value = $('rNum').value; updRaiseLabel(); };
document.querySelectorAll('[data-r]').forEach(bt => bt.onclick = () => {
  const la = view?.legal; if (!la) return;
  const h = view.hand, mine = view.players.find(p => p.id === pid), hs = h.seats[mine.seat];
  const potAfterCall = h.pot + la.toCall;
  const map = { min: la.minRaiseTo, max: la.maxRaiseTo, half: la.currentBet + Math.floor(potAfterCall / 2), pot: la.currentBet + potAfterCall };
  const v = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, map[bt.dataset.r]));
  $('rNum').value = $('rSlider').value = v; updRaiseLabel();
});
const act = (type, amount) => { if (view?.legal && tableSettled) conn.send({ t: 'act', type, amount }); };
$('bFold').onclick = () => act('fold');
$('bCall').onclick = () => act(view.legal.canCheck ? 'check' : 'call');
$('bRaise').onclick = () => act('raise', +$('rNum').value);

setInterval(() => {
  if (view && settled() !== tableSettled) render();
  if (!view?.hand || view.hand.toAct < 0) return;
  const left = turnLeft - (performance.now() - stateAt);
  $('timerBar').style.width = Math.max(0, Math.min(100, left / (view.settings.turnSeconds * 10))) + '%';
}, 200);

// keyboard
const keys = new Set();
const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range';
addEventListener('keydown', e => {
  if ($('game').classList.contains('hidden') || typing() || !$('avModal').classList.contains('hidden')) return;
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(k)) { keys.add(k); e.preventDefault(); }
  if (k === 'f' && view?.legal) act('fold');
  if (k === 'c' && view?.legal) $('bCall').click();
  if (k === 'r' && view?.legal?.canRaise) $('bRaise').click();
  if (k === 'b') toggleBoard();
  if (e.key === ' ') { e.preventDefault(); setZoom(!zoomOn); }
  if (k === 'v' && !e.repeat) peek(!peekOn);
  const rk = /^[0-9]$/.test(e.key) && ['shrug', 'laugh', 'thumbs', 'taunt', 'cry', 'point', 'yawn', 'shush', 'slowclap', 'money'][+e.key]; if (rk) sendReact(rk);
});
addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); });
(function keyLoop() {
  requestAnimationFrame(keyLoop);
  if (!scene || !keys.size) return;
  let dx = 0, dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= .03;
  if (keys.has('arrowright') || keys.has('d')) dx += .03;
  if (keys.has('arrowup') || keys.has('w')) dy -= .02;
  if (keys.has('arrowdown') || keys.has('s')) dy += .02;
  scene.turn(dx, dy);
})();

// top buttons
$('copyLink').onclick = async () => {
  const url = location.protocol.startsWith('http') ? location.origin + location.pathname + location.search + '#' + roomCode : '';
  const text = url || roomCode;
  try { await navigator.clipboard.writeText(text); toast(url ? '방 링크를 복사했어요' : `방 코드 ${roomCode} 를 복사했어요`); }
  catch { toast(url ? url : '방 코드: ' + roomCode); }
};
$('hostStart').onclick = () => conn.send({ t: running ? 'pause' : 'start' });
$('hostSet').onclick = () => {
  const s = view.settings; $('sSB').value = s.sb; $('sBB').value = s.bb; $('sChips').value = s.startChips; $('sSec').value = s.turnSeconds;
  $('setModal').classList.remove('hidden');
};
$('setCancel').onclick = () => $('setModal').classList.add('hidden');
$('setSave').onclick = () => { conn.send({ t: 'settings', sb: +$('sSB').value, bb: +$('sBB').value, startChips: +$('sChips').value, turnSeconds: +$('sSec').value }); $('setModal').classList.add('hidden'); };
$('leave').onclick = () => {
  if (host && !$('leave').dataset.sure) { $('leave').dataset.sure = 1; $('leave').textContent = '방이 닫혀요. 정말 나가기'; setTimeout(() => { delete $('leave').dataset.sure; $('leave').textContent = '나가기'; }, 3000); return; }
  try { conn?.close(); hostTransport?.close(); } catch { }
  location.href = location.pathname + location.search;
};
$('avBtn').onclick = () => openAv();
let zoomOn = false;
// "카드 보기": a toggle. The cards stay lifted until you press it again (or the hand ends)
const seen = () => view?.hand && (peekedHand === view.hand.num || view.hand.stage === 'showdown' || view.hand.tabled);
let peekOn = false, peekHandNum = -1;
function peek(on) {
  peekOn = !!on; scene?.setPeek(peekOn); const b = $('peekBtn');
  b.setAttribute('aria-pressed', peekOn); b.firstChild.textContent = peekOn ? '카드 덮기 ' : '카드 보기 ';
}
$('peekBtn').addEventListener('click', () => peek(!peekOn));
function setZoom(v) { zoomOn = v; scene?.setZoom(v); $('zoomBtn').setAttribute('aria-pressed', v); }
$('zoomBtn').onclick = () => setZoom(!zoomOn);

// ---------- board ----------
function toggleBoard(open) {
  const p = $('boardPanel'); const o = open ?? !p.classList.contains('open');
  p.classList.toggle('open', o); $('game').classList.toggle('bopen', o);
  if (o) { seenPosts = posts.length; $('unread').classList.add('hidden'); setTimeout(() => $('btext').focus(), 250); }
}
$('boardBtn').onclick = () => toggleBoard();
$('boardClose').onclick = () => toggleBoard(false);
const iconCache = new Map();
humansReady.then(() => { iconCache.clear(); if (posts.length) renderBoard(); if (!$('avModal').classList.contains('hidden')) renderAvPane(); });
const icon = a => { const k = JSON.stringify(a); if (!iconCache.has(k)) iconCache.set(k, faceIcon(a || {}, 72)); return iconCache.get(k); };
function renderBoard() {
  const box = $('posts');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  if (!posts.length) { box.replaceChildren(Object.assign(document.createElement('p'), { className: 'empty', textContent: '아직 글이 없어요. 첫 글을 남겨 보세요!' })); }
  else box.replaceChildren(...posts.map(p => {
    const d = document.createElement('div'); d.className = 'post';
    const img = document.createElement('img'); img.src = icon(p.avatar); img.alt = '';
    const body = document.createElement('div');
    const meta = document.createElement('div'); meta.className = 'meta';
    const b = document.createElement('b'); b.textContent = p.nick;
    const tm = document.createElement('span'); const dt = new Date(p.ts); tm.textContent = dt.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    meta.append(b, tm);
    if (p.pid === pid || hostPid === pid) { const x = document.createElement('button'); x.className = 'del'; x.textContent = '삭제'; x.onclick = () => conn.send({ t: 'delpost', id: p.id }); meta.append(x); }
    const tx = document.createElement('div'); tx.className = 'txt'; tx.textContent = p.text;
    body.append(meta, tx); d.append(img, body); return d;
  }));
  if (atBottom || posts[posts.length - 1]?.pid === pid) box.scrollTop = box.scrollHeight;
  if ($('boardPanel').classList.contains('open')) seenPosts = posts.length;
  else {
    const n = posts.length - seenPosts;
    $('unread').classList.toggle('hidden', n <= 0); $('unread').textContent = n;
    if (n > 0 && posts.length) { const l = posts[posts.length - 1]; if (l.pid !== pid) toast(`게시판 · ${l.nick}: ${l.text.slice(0, 40)}`); }
  }
}
$('bform').onsubmit = e => {
  e.preventDefault();
  const t = $('btext').value.trim(); if (!t) return;
  conn.send({ t: 'post', text: t }); $('btext').value = '';
};
$('btext').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('bform').requestSubmit(); } });

// ---------- avatar modal ----------
let avTab = 'preset', draft = sanitize(me.avatar), avPrev = null;
function openAv() {
  draft = sanitize(me.avatar);
  $('avModal').classList.remove('hidden'); avUseState();
  if (!avPrev) avPrev = new Preview($('avPrev'));
  avPrev.set(draft);
  setTab(avTab);
}
$('avClose').onclick = () => $('avModal').classList.add('hidden');
$('avModal').addEventListener('click', e => { if (e.target.id === 'avModal') $('avModal').classList.add('hidden'); });
document.querySelectorAll('.tabs [data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
function setTab(t) {
  avTab = t;
  document.querySelectorAll('.tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  renderAvPane();
}
function setDraft(a) { draft = sanitize(a); avPrev.set(draft); }
function tiles(list, empty) {
  const g = document.createElement('div'); g.className = 'grid';
  if (!list.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = empty; return p; }
  list.forEach(a => {
    const b = document.createElement('button'); b.className = 'tile';
    b.setAttribute('aria-pressed', JSON.stringify(sanitize({ ...a, id: '', by: '', name: '' })) === JSON.stringify(sanitize({ ...draft, id: '', by: '', name: '' })));
    const img = document.createElement('img'); img.src = icon(a); img.alt = '';
    const n = document.createElement('span'); n.textContent = a.name || '이름 없음';
    b.append(img, n);
    if (a.by) { const s = document.createElement('small'); s.textContent = 'by ' + a.by; b.append(s); }
    b.onclick = () => { setDraft(a); renderAvPane(); };
    g.append(b);
  });
  return g;
}
function renderAvPane() {
  const pane = $('avPane'); pane.replaceChildren();
  $('avShare').disabled = !conn;
  if (avTab === 'preset') { pane.append(tiles(PRESETS, '')); const r = document.createElement('button'); r.className = 'ghost'; r.style.marginTop = '12px'; r.textContent = '무작위 외형'; r.onclick = () => { setDraft(randomAvatar()); }; pane.append(r); }
  else if (avTab === 'mine') {
    pane.append(tiles(myAvatars, '아직 저장한 외형이 없어요. "직접 만들기"에서 만들어 보세요.'));
    const wrap = document.createElement('div'); wrap.className = 'ed'; wrap.style.marginTop = '16px';
    const lb = document.createElement('label'); lb.textContent = '외형 코드로 가져오기'; lb.htmlFor = 'impTxt';
    const ta = document.createElement('textarea'); ta.id = 'impTxt'; ta.rows = 2; ta.placeholder = '친구가 복사해 준 외형 코드를 붙여넣기';
    const bt = document.createElement('button'); bt.className = 'ghost'; bt.textContent = '가져와서 내 외형에 추가';
    const msg = document.createElement('div'); msg.className = 'note';
    bt.onclick = () => {
      try { const a = sanitize(JSON.parse(decodeURIComponent(escape(atob(ta.value.trim()))))); a.id = 'm-' + Date.now(); myAvatars.push(a); saveMine(); setDraft(a); renderAvPane(); }
      catch { msg.textContent = '코드를 읽지 못했어요. 전체를 정확히 붙여넣었는지 확인해 주세요.'; }
    };
    if (myAvatars.length && myAvatars.some(a => a.id === draft.id)) {
      const del = document.createElement('button'); del.className = 'ghost'; del.textContent = '선택한 외형 삭제';
      del.onclick = () => { myAvatars = myAvatars.filter(a => a.id !== draft.id); saveMine(); renderAvPane(); };
      wrap.append(del);
    }
    wrap.append(lb, ta, bt, msg); pane.append(wrap);
  }
  else if (avTab === 'shared') pane.append(tiles(lib, conn ? '이 방에 공유된 외형이 아직 없어요. 직접 만든 외형을 "방에 공유"로 올려 보세요.' : '방에 들어가면 다른 사람이 공유한 외형을 볼 수 있어요.'));
  else pane.append(editor());
}
function saveMine() { store.set('khold-my-avatars', myAvatars.slice(-30)); }
function editor() {
  const ed = document.createElement('div'); ed.className = 'ed';
  const field = (label, el) => { const w = document.createElement('div'); w.style.display = 'grid'; w.style.gap = '6px'; const l = document.createElement('label'); l.textContent = label; w.append(l, el); ed.append(w); };
  const nm = document.createElement('input'); nm.maxLength = 16; nm.placeholder = '외형 이름'; nm.value = draft.name || ''; nm.oninput = () => { draft.name = nm.value; };
  field('이름', nm);
  const opt = (key, label) => {
    const o = document.createElement('div'); o.className = 'opt';
    OPTS[key].forEach(([v, t]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', draft[key] === v); b.onclick = () => { setDraft({ ...draft, [key]: v }); o.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }; o.append(b); });
    field(label, o);
  };
  const sw = (key, label, list) => {
    const o = document.createElement('div'); o.className = 'sw';
    list.forEach(c => { const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', label + ' ' + c); b.setAttribute('aria-pressed', draft[key] === c); b.onclick = () => { setDraft({ ...draft, [key]: c }); o.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }; o.append(b); });
    const cp = document.createElement('input'); cp.type = 'color'; cp.value = draft[key]; cp.style.width = '44px'; cp.style.padding = '2px'; cp.setAttribute('aria-label', label + ' 직접 고르기');
    cp.oninput = () => setDraft({ ...draft, [key]: cp.value }); o.append(cp);
    field(label, o);
  };
  opt('body', '체형'); sw('skin', '피부색', SKINS); opt('head', '얼굴형'); opt('nose', '코'); opt('lips', '입술'); opt('eyeColor', '눈 색'); opt('hair', '머리'); sw('hairColor', '머리색', COLORS);
  opt('facial', '수염'); opt('eyewear', '안경'); opt('hat', '모자'); sw('hatColor', '모자색', COLORS); opt('outfit', '옷'); sw('top', '옷 색', COLORS); opt('acc', '액세서리');
  const sv = document.createElement('button'); sv.className = 'green'; sv.textContent = '내 외형에 저장';
  const msg = document.createElement('span'); msg.className = 'note';
  sv.onclick = () => { const a = sanitize({ ...draft, id: 'm-' + Date.now(), name: draft.name || `내 외형 ${myAvatars.length + 1}` }); myAvatars.push(a); saveMine(); draft = a; msg.textContent = '저장했어요'; };
  const row = document.createElement('div'); row.className = 'row'; row.append(sv, msg); ed.append(row);
  return ed;
}
function avUseState() {
  const lock = !!conn && avLocked;
  $('avUse').disabled = lock; $('avUse').textContent = lock ? '게임 중에는 외형을 바꿀 수 없어요' : '이 외형 사용';
}
$('avUse').onclick = () => {
  if (conn && avLocked) return;
  me.avatar = sanitize(draft); store.set('khold-avatar', me.avatar); lobPrev.set(me.avatar);
  conn?.send({ t: 'avatar', avatar: me.avatar });
  $('avModal').classList.add('hidden');
};
$('avShare').onclick = () => {
  if (!conn) return;
  const a = sanitize(draft); if (!a.name) a.name = (me.nick || '누군가') + '의 외형';
  conn.send({ t: 'share', avatar: a }); setTab('shared');
};
$('avExport').onclick = async () => {
  const code = btoa(unescape(encodeURIComponent(JSON.stringify({ ...sanitize(draft), id: '', by: '' }))));
  try { await navigator.clipboard.writeText(code); toast('외형 코드를 복사했어요. 친구가 "내 외형 > 코드로 가져오기"에 붙여넣으면 돼요.'); }
  catch { setTab('mine'); const t = $('impTxt'); if (t) { t.value = code; t.select(); } toast('복사가 막혀 있어요. 아래 칸의 코드를 직접 복사해 주세요.'); }
};
addEventListener('keydown', e => { if (e.key === 'Escape') { $('avModal').classList.add('hidden'); $('setModal').classList.add('hidden'); $('peopleModal').classList.add('hidden'); toggleReact(false); toggleBoard(false); } });
