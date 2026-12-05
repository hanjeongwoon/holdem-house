// Room host: owns the table, the board and the shared avatar library
import * as P from './poker.js';
import { sanitize } from './avatar.js';

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export class RoomHost {
  constructor(code, settings, transportSend) {
    this.code = code;
    this.sendRaw = transportSend; // (key,msg)
    this.t = P.createTable(settings);
    this.keys = new Map();   // key -> pid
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
  destroy() { clearInterval(this.tick); clearInterval(this.lookTimer); clearTimeout(this.nextTimer); }

  send(key, msg) { this.sendRaw(key, msg); }
  each(fn) { for (const [k, pid] of this.keys) fn(k, pid); }
  broadcast(msg) { this.each(k => this.send(k, msg)); }
  pushState() {
    const h = this.t.hand;
    let turnLeft = 0;
    if (h && h.toAct >= 0) { const p = P.playerAt(this.t, h.toAct); turnLeft = (p && p.connected ? this.t.settings.turnSeconds : 2) * 1000 - (Date.now() - h.turnStarted); }
    this.each((k, pid) => this.send(k, { t: 'state', v: P.viewFor(this.t, pid), running: this.running, host: this.hostPid, turnLeft }));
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
    const p = this.t.players[pid];
    if (p && ![...this.keys.values()].includes(pid)) {
      p.connected = false;
      this.toast(`${p.nick} 님이 나갔습니다`);
      const h = this.t.hand;
      if (!h || h.stage === 'showdown' || !h.seats[p.seat]) this.removeIfGone(pid);
      else if (h.toAct === p.seat) this.doAct(p.seat, { type: 'fold' });
    }
    delete this.looks[pid];
    this.pushState();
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
    switch (m.t) {
      case 'act': if (p) this.doAct(p.seat, { type: String(m.type), amount: +m.amount }); break;
      case 'post': {
        const text = clean(m.text, 400); if (!text) return;
        this.posts.push({ id: Math.random().toString(36).slice(2, 10), pid, nick: p?.nick || '?', avatar: p ? { ...p.avatar, faceImg: '' } : null, text, ts: Date.now() });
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
        a.by = p?.nick || ''; a.id = 's-' + Math.random().toString(36).slice(2, 9);
        if (!a.name) a.name = '이름 없는 외형';
        this.lib.push(a); if (this.lib.length > 60) this.lib.shift();
        this.save(); this.broadcast({ t: 'lib', lib: this.lib });
        this.toast(`${a.by} 님이 새 외형 "${a.name}"을(를) 공유했어요`);
        break;
      }
      case 'avatar': if (p) { p.avatar = sanitize(m.avatar); this.pushAvatars(); this.pushState(); } break;
      case 'look': this.looks[pid] = [+m.y || 0, +m.p || 0]; this.lookDirty = true; break;
      case 'rebuy':
        if (p && p.chips === 0 && !(this.t.hand && this.t.hand.stage !== 'showdown' && this.t.hand.seats[p.seat])) {
          p.chips = this.t.settings.startChips; this.toast(`${p.nick} 님이 칩을 다시 받았어요`); this.pushState(); this.maybeNext();
        }
        break;
      case 'sitout': if (p) { p.sitOut = !!m.v; this.pushState(); this.maybeNext(); } break;
      case 'start':
        if (pid !== this.hostPid) return;
        this.running = true; this.maybeNext(true); this.pushState(); break;
      case 'pause': if (pid === this.hostPid) { this.running = false; this.pushState(); } break;
      case 'settings':
        if (pid !== this.hostPid) return;
        if (!this.t.hand || this.t.hand.stage === 'showdown') {
          const s = this.t.settings;
          const bb = Math.max(2, Math.min(100000, Math.floor(+m.bb || s.bb)));
          s.bb = bb; s.sb = Math.max(1, Math.min(bb, Math.floor(+m.sb || Math.floor(bb / 2)))); s.startChips = Math.max(bb * 10, Math.min(1e6, Math.floor(+m.startChips || s.startChips)));
          s.turnSeconds = Math.max(10, Math.min(120, Math.floor(+m.turnSeconds || s.turnSeconds)));
          this.toast(`설정 변경: 블라인드 ${s.sb}/${s.bb}, 시작 칩 ${s.startChips}`); this.save(); this.pushState();
        }
        break;
    }
  }

  hello(key, m) {
    const pid = clean(m.pid, 24) || key;
    const nick = clean(m.nick, 12) || '플레이어';
    let p = this.t.players[pid];
    if (!p) {
      const seat = P.freeSeat(this.t);
      if (seat < 0) { this.send(key, { t: 'reject', reason: '방이 가득 찼어요 (최대 6명)' }); return; }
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

  scheduleNext() {
    clearTimeout(this.nextTimer);
    this.nextTimer = setTimeout(() => { this.nextTimer = null; this.maybeNext(); }, 7000);
  }

  maybeNext(force) {
    if (!this.running || this.nextTimer) return;
    const h = this.t.hand;
    if (h && h.stage !== 'showdown') return;
    for (const p of Object.values(this.t.players)) this.removeIfGone(p.id);
    if (P.startHand(this.t)) {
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
