// Room host: owns the table, the board and the shared avatar library
import * as P from './poker.js';
import { sanitize } from './avatar.js';

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

const turnKey = h => `${h.num}|${h.stage}|${h.toAct}`;

export class RoomHost {
  constructor(code, settings, transportSend) {
    this.code = code;
    this.sendRaw = transportSend; // (key,msg)
    this.t = P.createTable(settings);
    this.t.paced = true; // streets are dealt after a pause (see pace())
    this.keys = new Map();   // key -> pid
    this.watchers = new Map(); // pid -> {nick, avatar, chips, joined}
    this.banned = new Map();   // pid -> until
    this.lastReact = {};
    this.running = false;
    this.looks = {};
    const saved = this.load();
    this.posts = saved.posts || [];
    this.lib = saved.lib || [];
    this.nextTimer = null;
    this.tick = setInterval(() => this.onTick(), 1000);
    this.lookTimer = setInterval(() => this.flushLooks(), 150);
    this.lookDirty = false;
  }
  load() { try { return JSON.parse(localStorage.getItem('khold-room-' + this.code)) || {}; } catch { return {}; } }
  save() { try { localStorage.setItem('khold-room-' + this.code, JSON.stringify({ posts: this.posts.slice(-200), lib: this.lib.slice(-60), settings: this.t.settings })); } catch { } }
  destroy() { clearInterval(this.tick); clearInterval(this.lookTimer); clearTimeout(this.nextTimer); clearTimeout(this.paceTimer); }

  send(key, msg) { this.sendRaw(key, msg); }
  each(fn) { for (const [k, pid] of this.keys) fn(k, pid); }
  broadcast(msg) { this.each(k => this.send(k, msg)); }
  pushState() {
    const h = this.t.hand;
    let turnLeft = 0;
    if (h && h.toAct >= 0) {
      const p = P.playerAt(this.t, h.toAct), limit = (p && p.connected ? this.t.settings.turnSeconds : 2) * 1000;
      // a new turn: the clock waits until that player's own screen has finished dealing (they tell us: 'settled')
      const key = turnKey(h);
      if (key !== this.turnKey) { this.turnKey = key; h.waitSettle = !!(p && p.connected); h.settleSince = Date.now(); }
      turnLeft = h.waitSettle ? limit : limit - (Date.now() - h.turnStarted);
    }
    const watchers = [...this.watchers.entries()].sort((a, b) => a[1].joined - b[1].joined).map(([id, w]) => ({ id, nick: w.nick }));
    this.each((k, pid) => this.send(k, { t: 'state', v: P.viewFor(this.t, pid), running: this.running, locked: !!this.started, host: this.hostPid, turnLeft, watchers }));
    this.pace();
  }
  // Dealer rhythm: chips are gathered, then the next street comes. Flop quick, turn a beat, river a held breath.
  // When everyone is all-in the hands are turned up and the board runs out slowly.
  pace() {
    const h = this.t.hand;
    if (!h || !h.pending || h.stage === 'showdown' || this.paceTimer) return;
    const run = h.tabled;
    const ms = { preflop: run ? 2800 : 1500, flop: run ? 3600 : 2400, turn: run ? 4800 : 3000, river: run ? 4400 : 1200 }[h.stage] ?? 1500;
    const rakeMs = h.gathered ? 700 + 800 * h.gathered : 0, extra = Math.max(0, rakeMs + 200 - ms);   // the dealer rakes the bets in first
    const num = h.num;
    this.paceTimer = setTimeout(() => {
      this.paceTimer = null;
      const h2 = this.t.hand;
      if (!h2 || h2.num !== num || !h2.pending) return;
      P.dealStreet(this.t);
      if (h2.toAct >= 0) h2.turnStarted = Date.now() + extra + ({ flop: 2000, turn: 1600, river: 2400 }[h2.stage] ?? 1500); // the clock starts once the dealer has turned the card(s)
      this.pushState();
      if (h2.stage === 'showdown') this.scheduleNext(3200 + extra); // the last card is still being turned when the pot is decided
    }, ms);
  }
  pushAvatars(key) {
    const avs = Object.fromEntries(Object.values(this.t.players).map(p => [p.id, p.avatar]));
    if (key) this.send(key, { t: 'avs', avs }); else this.broadcast({ t: 'avs', avs });
  }
  toast(text) { this.broadcast({ t: 'toast', text }); }

  onOpen(key) { /* wait for hello */ }
  onClose(key) {
    const pid = this.keys.get(key);
    this.keys.delete(key);
    if (!pid) return;
    if (this.watchers.has(pid) && ![...this.keys.values()].includes(pid)) { this.watchers.delete(pid); this.pushState(); return; }
    const p = this.t.players[pid];
    if (p && ![...this.keys.values()].includes(pid)) {
      p.connected = false;
      this.toast(`${p.nick} 님이 나갔습니다`);
      const h = this.t.hand;
      if (!h || h.stage === 'showdown' || !h.seats[p.seat]) { this.removeIfGone(pid); if (!h || h.stage === 'showdown') this.seatWatchers(); }
      else if (h.toAct === p.seat) this.doAct(p.seat, { type: 'fold' });
    }
    delete this.looks[pid];
    this.pushState();
  }
  toWatcher(pid) {
    const p = this.t.players[pid]; if (!p) return;
    delete this.t.players[pid];
    this.watchers.set(pid, { nick: p.nick, avatar: p.avatar, chips: p.chips, joined: Date.now(), parked: true });
    this.toast(`${p.nick} 님이 관전으로 바꿨어요`);
  }
  seatWatchers(only) {
    const queue = [...this.watchers.entries()].filter(([id, w]) => only ? id === only : !w.parked).sort((a, b) => a[1].joined - b[1].joined);
    for (const [id, w] of queue) {
      const seat = P.freeSeat(this.t); if (seat < 0) break;
      if (![...this.keys.values()].includes(id)) { this.watchers.delete(id); continue; }
      this.watchers.delete(id);
      this.t.players[id] = { id, nick: w.nick, avatar: w.avatar, seat, chips: w.chips > 0 ? w.chips : this.t.settings.startChips, connected: true, sitOut: false };
      this.toast(`${w.nick} 님이 ${seat + 1}번 자리에 앉았어요`);
    }
    this.pushAvatars();
  }
  removeIfGone(pid) {
    const p = this.t.players[pid];
    if (p && !p.connected) delete this.t.players[pid];
  }

  onMsg(key, m) {
    if (!m || typeof m !== 'object') return;
    const pid = this.keys.get(key);
    if (m.t === 'hello') return this.hello(key, m);
    if (!pid) return;
    const p = this.t.players[pid];
    const me = p || this.watchers.get(pid);
    const inHand = p && this.t.hand && this.t.hand.stage !== 'showdown' && this.t.hand.seats[p.seat];
    switch (m.t) {
      case 'act': if (p) this.doAct(p.seat, { type: String(m.type), amount: +m.amount }); break;
      case 'settled': {   // the player to act has all the cards in front of them: their clock starts now
        const h = this.t.hand;
        if (p && h && h.waitSettle && h.toAct === p.seat && m.key === turnKey(h)) { h.waitSettle = false; h.turnStarted = Date.now(); this.pushState(); }
        break;
      }
      case 'paid': {   // the host's own table has finished paying the pot out: the next hand can come
        const h = this.t.hand;
        if (key === 'self' && h && h.stage === 'showdown' && m.num === h.num && this.nextTimer) {
          clearTimeout(this.nextTimer);
          this.nextTimer = setTimeout(() => { this.nextTimer = null; this.maybeNext(); }, Math.max(2500, (this.showdownAt || 0) + 5000 - Date.now()));
        }
        break;
      }
      case 'post': {
        const text = clean(m.text, 400); if (!text) return;
        this.posts.push({ id: Math.random().toString(36).slice(2, 10), pid, nick: me?.nick || '?', avatar: me ? { ...me.avatar, faceImg: '' } : null, text, ts: Date.now() });
        if (this.posts.length > 200) this.posts.shift();
        this.save(); this.broadcast({ t: 'board', posts: this.posts }); break;
      }
      case 'delpost': {
        const i = this.posts.findIndex(x => x.id === m.id && (x.pid === pid || pid === this.hostPid));
        if (i >= 0) { this.posts.splice(i, 1); this.save(); this.broadcast({ t: 'board', posts: this.posts }); }
        break;
      }
      case 'share': {
        const a = sanitize(m.avatar);
        a.by = me?.nick || ''; a.id = 's-' + Math.random().toString(36).slice(2, 9);
        if (!a.name) a.name = '이름 없는 외형';
        this.lib.push(a); if (this.lib.length > 60) this.lib.shift();
        this.save(); this.broadcast({ t: 'lib', lib: this.lib });
        this.toast(`${a.by} 님이 새 외형 "${a.name}"을(를) 공유했어요`);
        break;
      }
      case 'avatar': if (this.started) { this.send(key, { t: 'toast', text: '게임이 시작된 뒤에는 외형을 바꿀 수 없어요' }); return; }
        if (p) { p.avatar = sanitize(m.avatar); this.pushAvatars(); this.pushState(); } break;
      case 'look': this.looks[pid] = [+m.y || 0, +m.p || 0]; this.lookDirty = true; break;
      case 'rebuy':
        if (p && p.chips === 0 && !(this.t.hand && this.t.hand.stage !== 'showdown' && this.t.hand.seats[p.seat])) {
          p.chips = this.t.settings.startChips; this.toast(`${p.nick} 님이 칩을 다시 받았어요`); this.pushState(); this.maybeNext();
        }
        break;
      case 'sitout': if (p) { p.sitOut = !!m.v; this.pushState(); this.maybeNext(); } break;
      case 'react': {
        const kinds = ['laugh', 'thumbs', 'taunt', 'cry', 'point', 'yawn', 'shush', 'slowclap', 'money', 'shrug', 'clap', 'wave', 'say', 'peek'];
        if (!p || !kinds.includes(m.kind)) return;
        if (m.kind === 'peek') { if (Date.now() - (this.lastPeek?.[pid] || 0) < 1500) return; (this.lastPeek ||= {})[pid] = Date.now(); }
        else { if (Date.now() - (this.lastReact[pid] || 0) < 900) return; this.lastReact[pid] = Date.now(); }
        this.broadcast({ t: 'react', pid, kind: m.kind, text: clean(m.text, 30) });
        break;
      }
      case 'seat': {   // move to an empty seat (self, or host moves anyone)
        const target = m.pid && pid === this.hostPid ? this.t.players[m.pid] : p;
        const to = Math.floor(+m.to);
        if (!target || !(to >= 0 && to < P.MAX_SEATS) || P.playerAt(this.t, to)) return;
        const h = this.t.hand;
        if (h && h.stage !== 'showdown' && h.seats[target.seat]) { this.send(key, { t: 'toast', text: '핸드가 끝난 뒤에 자리를 옮길 수 있어요' }); return; }
        target.seat = to; this.toast(`${target.nick} 님이 ${to + 1}번 자리로 옮겼어요`); this.pushState(); break;
      }
      case 'watch': {  // leave the seat and spectate (self, or host sends someone)
        const tp = m.pid && pid === this.hostPid ? m.pid : pid;
        const target = this.t.players[tp];
        if (!target) return;
        if (this.t.hand && this.t.hand.stage !== 'showdown' && this.t.hand.seats[target.seat]) { this.send(key, { t: 'toast', text: '이번 핸드가 끝나면 관전으로 바뀌어요' }); target.toWatch = true; return; }
        this.toWatcher(tp); this.seatWatchers(); this.pushState(); break;
      }
      case 'join': {   // spectator asks for a seat now
        const w = this.watchers.get(pid); if (!w) return;
        this.seatWatchers(pid); this.pushState(); break;
      }
      case 'kick': {
        if (pid !== this.hostPid || m.pid === pid) return;
        const target = this.t.players[m.pid] || this.watchers.get(m.pid);
        if (!target) return;
        this.banned.set(m.pid, Date.now() + 10 * 60 * 1000);
        for (const [k, v] of this.keys) if (v === m.pid) { this.send(k, { t: 'reject', reason: '방장이 방에서 내보냈어요' }); this.keys.delete(k); }
        this.watchers.delete(m.pid);
        const tp = this.t.players[m.pid];
        if (tp) {
          tp.connected = false;
          P.forceFold(this.t, tp.seat);
          if (this.t.hand?.stage === 'showdown') this.scheduleNext();
          if (!this.t.hand || this.t.hand.stage === 'showdown' || !this.t.hand.seats[tp.seat]) this.removeIfGone(m.pid);
        }
        this.toast(`${target.nick} 님을 내보냈어요`); this.pushAvatars(); this.pushState(); break;
      }
      case 'start':
        if (pid !== this.hostPid) return;
        this.running = true; this.started = true; this.maybeNext(true); this.pushState(); break;
      case 'pause': if (pid === this.hostPid) { this.running = false; this.pushState(); } break;
      case 'settings':
        if (pid !== this.hostPid) return;
        if (!this.t.hand || this.t.hand.stage === 'showdown') this.applySettings(m);
        else { this.pendingSettings = m; this.toast('설정은 이번 핸드가 끝나면 적용돼요'); }
        break;
    }
  }

  hello(key, m) {
    const pid = clean(m.pid, 24) || key;
    const nick = clean(m.nick, 12) || '플레이어';
    if ((this.banned.get(pid) || 0) > Date.now()) { this.send(key, { t: 'reject', reason: '방장이 내보낸 방이에요' }); return; }
    let p = this.t.players[pid];
    const w = this.watchers.get(pid);
    if (!p && (w || P.freeSeat(this.t) < 0)) {
      if (w) { w.nick = w.nick || nick; w.avatar = sanitize(m.avatar); }
      else { this.watchers.set(pid, { nick, avatar: sanitize(m.avatar), chips: 0, joined: Date.now() }); this.toast(`${nick} 님이 관전으로 들어왔어요 (자리가 나면 자동 참가)`); }
    } else if (!p) {
      const seat = P.freeSeat(this.t);
      const taken = Object.values(this.t.players).some(x => x.nick === nick);
      p = this.t.players[pid] = { id: pid, nick: taken ? nick + seat : nick, avatar: sanitize(m.avatar), seat, chips: this.t.settings.startChips, connected: true, sitOut: false };
      this.toast(`${p.nick} 님이 입장했어요`);
    } else { p.connected = true; p.avatar = sanitize(m.avatar); this.toast(`${p.nick} 님이 다시 들어왔어요`); }
    if (key === 'self') this.hostPid = pid;
    this.keys.set(key, pid);
    this.send(key, { t: 'welcome', you: pid, code: this.code });
    this.send(key, { t: 'board', posts: this.posts });
    this.send(key, { t: 'lib', lib: this.lib });
    this.pushAvatars();
    this.pushState();
    this.maybeNext();
  }

  doAct(seat, a) {
    const r = P.act(this.t, seat, a);
    if (!r.ok) return;
    this.pushState();
    if (this.t.hand.stage === 'showdown') this.scheduleNext();
  }

  // the next hand starts a moment after the pot has been paid out on the host's screen ('paid'); this timer is
  // only the fallback for a host whose tab is in the background
  scheduleNext(extra = 0) {
    clearTimeout(this.nextTimer); this.showdownAt = Date.now();
    const winners = new Set((this.t.hand?.results?.pots || []).flatMap(p => p.winners)).size;
    this.nextTimer = setTimeout(() => { this.nextTimer = null; this.maybeNext(); }, 12000 + extra + 1500 * Math.max(0, winners - 1));
  }

  // blinds / start chips / timer. A new start-chip amount also resets the stacks of everyone who still has the old
  // starting stack (before the first hand that is everyone), so the chips on the table always match the setting.
  applySettings(m) {
    const s = this.t.settings, old = s.startChips;
    const bb = Math.max(2, Math.min(100000, Math.floor(+m.bb || s.bb)));
    s.bb = bb; s.sb = Math.max(1, Math.min(bb, Math.floor(+m.sb || Math.floor(bb / 2)))); s.startChips = Math.max(bb * 10, Math.min(1e6, Math.floor(+m.startChips || s.startChips)));
    s.turnSeconds = Math.max(10, Math.min(120, Math.floor(+m.turnSeconds || s.turnSeconds)));
    let reset = 0;
    if (s.startChips !== old) {
      for (const p of Object.values(this.t.players)) if (!this.started || p.chips === old) { if (p.chips !== s.startChips) reset++; p.chips = s.startChips; }
      for (const w of this.watchers.values()) if (!this.started || w.chips === old) w.chips = s.startChips;
    }
    const f = n => n.toLocaleString();
    this.toast(`설정 변경: 블라인드 ${f(s.sb)}/${f(s.bb)}, 시작 칩 ${f(s.startChips)}` + (reset ? ` · ${reset}명의 칩을 ${f(s.startChips)}으로 맞췄어요` : ''));
    this.save(); this.pushState();
  }

  maybeNext(force) {
    if (!this.running || this.nextTimer) return;
    const h = this.t.hand;
    if (h && h.stage !== 'showdown') return;
    if (this.pendingSettings) { const m = this.pendingSettings; this.pendingSettings = null; this.applySettings(m); }
    for (const p of Object.values(this.t.players)) { this.removeIfGone(p.id); if (p.toWatch && this.t.players[p.id]) this.toWatcher(p.id); }
    this.seatWatchers();
    if (P.startHand(this.t)) {
      const h = this.t.hand, n = Object.keys(h.seats).length;
      if (h.toAct >= 0) h.turnStarted = Date.now() + (n * 2 * .3 + 1.1) * 1000; // the dealer pitches the cards first
      this.pushState();
      if (this.t.hand.stage === 'showdown') this.scheduleNext();
    } else if (force) {
      this.toast('칩이 있는 플레이어가 2명 이상 필요해요');
    }
  }

  onTick() {
    const h = this.t.hand;
    if (!h || h.stage === 'showdown' || h.toAct < 0) return;
    const p = P.playerAt(this.t, h.toAct);
    if (h.waitSettle) {   // still dealing on their screen; if we never hear back (a stuck tab), start after 15 s anyway
      if (Date.now() - h.settleSince > 15000 || !(p && p.connected)) { h.waitSettle = false; h.turnStarted = Date.now(); this.pushState(); }
      return;
    }
    const limit = (p && p.connected ? this.t.settings.turnSeconds : 2) * 1000;
    if (Date.now() - h.turnStarted > limit) {
      const la = P.legalActions(this.t, h.toAct);
      this.doAct(h.toAct, { type: la?.canCheck ? 'check' : 'fold' });
    }
  }

  flushLooks() {
    if (!this.lookDirty) return;
    this.lookDirty = false;
    this.broadcast({ t: 'looks', looks: this.looks });
  }
}
