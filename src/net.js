// Transport layer: PeerJS (WebRTC P2P) or BroadcastChannel (same-browser tabs, for testing)
import { Peer } from 'peerjs';

const PREFIX = 'khold-room-';

export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

// Host: listens for clients. onMsg(clientKey, msg), onOpen(clientKey), onClose(clientKey)
export function hostRoom(mode, code, h) {
  if (mode === 'local') return localHost(code, h);
  return new Promise((resolve, reject) => {
    const peer = new Peer(PREFIX + code.toLowerCase(), { debug: 0 });
    const conns = new Map();
    let opened = false;
    peer.on('open', () => {
      opened = true;
      resolve({
        send(key, msg) { const c = conns.get(key); if (c && c.open) try { c.send(msg); } catch (e) { } },
        kick(key) { const c = conns.get(key); if (c) c.close(); },
        close() { peer.destroy(); },
      });
    });
    peer.on('connection', conn => {
      const key = conn.peer;
      conn.on('open', () => { conns.set(key, conn); h.onOpen?.(key); });
      conn.on('data', d => h.onMsg(key, d));
      conn.on('close', () => { conns.delete(key); h.onClose?.(key); });
      conn.on('error', () => { });
    });
    peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
    peer.on('error', e => {
      if (!opened) reject(e.type === 'unavailable-id' ? new Error('id-taken') : new Error(e.type || 'net'));
    });
  });
}

// Client: connects to host. returns {send, close}
export function joinRoom(mode, code, h) {
  if (mode === 'local') return localJoin(code, h);
  return new Promise((resolve, reject) => {
    const peer = new Peer({ debug: 0 });
    let done = false;
    const fail = (m) => { if (!done) { done = true; reject(new Error(m)); peer.destroy(); } };
    const timer = setTimeout(() => fail('timeout'), 15000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code.toLowerCase(), { reliable: true });
      conn.on('open', () => {
        done = true; clearTimeout(timer);
        resolve({ send(m) { if (conn.open) conn.send(m); }, close() { peer.destroy(); } });
      });
      conn.on('data', d => h.onMsg(d));
      conn.on('close', () => { if (done) h.onClose?.(); });
    });
    peer.on('error', e => {
      if (!done) fail(e.type === 'peer-unavailable' ? 'not-found' : (e.type || 'net'));
      else if (e.type === 'network' || e.type === 'server-error') { /* keep data channel */ }
    });
  });
}

// ---- local (BroadcastChannel) ----
function localHost(code, h) {
  const ch = new BroadcastChannel('khold-' + code);
  const alive = new Map();
  ch.onmessage = ev => {
    const { from, to, msg, sys } = ev.data;
    if (to !== 'host') return;
    if (sys === 'open') { alive.set(from, Date.now()); ch.postMessage({ to: from, sys: 'ok' }); h.onOpen?.(from); return; }
    if (sys === 'bye') { alive.delete(from); h.onClose?.(from); return; }
    if (sys === 'ping') { alive.set(from, Date.now()); return; }
    if (alive.has(from)) h.onMsg(from, msg);
  };
  const iv = setInterval(() => {
    for (const [k, ts] of alive) if (Date.now() - ts > 8000) { alive.delete(k); h.onClose?.(k); }
  }, 2000);
  return Promise.resolve({
    send(key, msg) { ch.postMessage({ to: key, msg }); },
    kick(key) { ch.postMessage({ to: key, sys: 'kick' }); },
    close() { clearInterval(iv); ch.postMessage({ to: '*', sys: 'kick' }); ch.close(); },
  });
}

function localJoin(code, h) {
  return new Promise((resolve, reject) => {
    const me = 'c' + Math.random().toString(36).slice(2, 9);
    const ch = new BroadcastChannel('khold-' + code);
    let done = false;
    const timer = setTimeout(() => { if (!done) { ch.close(); reject(new Error('not-found')); } }, 3000);
    let ping;
    ch.onmessage = ev => {
      const { to, msg, sys } = ev.data;
      if (to !== me && to !== '*') return;
      if (sys === 'ok' && !done) {
        done = true; clearTimeout(timer);
        ping = setInterval(() => ch.postMessage({ from: me, to: 'host', sys: 'ping' }), 2000);
        addEventListener('beforeunload', () => ch.postMessage({ from: me, to: 'host', sys: 'bye' }));
        resolve({ send(m) { ch.postMessage({ from: me, to: 'host', msg: m }); }, close() { clearInterval(ping); ch.postMessage({ from: me, to: 'host', sys: 'bye' }); ch.close(); } });
        return;
      }
      if (sys === 'kick') { clearInterval(ping); h.onClose?.(); return; }
      if (msg) h.onMsg(msg);
    };
    ch.postMessage({ from: me, to: 'host', sys: 'open' });
  });
}
