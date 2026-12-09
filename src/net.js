// Transport layer.
//  - 'relay' (default): messages go through public MQTT-over-WebSocket brokers, so it works
//    across any network (no direct device-to-device connection needed).
//  - 'local': BroadcastChannel between tabs of one browser (testing).
import mqtt from 'mqtt';

const params = new URLSearchParams(location.search);
const BROKERS = params.get('broker') ? [params.get('broker')] : [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const NS = 'khold/v3/';
const HB = 4000, DEAD = 45000;

export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

function connectBroker(url, opts = {}, timeout = 7000) {
  return new Promise((resolve, reject) => {
    const c = mqtt.connect(url, { keepalive: 20, reconnectPeriod: 2000, connectTimeout: timeout, clean: true, ...opts });
    const t = setTimeout(() => { c.end(true); reject(new Error('timeout')); }, timeout);
    c.once('connect', () => { clearTimeout(t); resolve(c); });
    c.once('error', () => { });
  });
}
// ---- end-to-end encryption: the room code is the secret ----
// PBKDF2(code) -> AES-GCM key + an opaque channel id, so the relay never sees the code or the content.
const te = new TextEncoder(), td = new TextDecoder();
async function roomSecret(code) {
  if (!crypto?.subtle) throw new Error('보안 연결(https)에서만 열 수 있어요');
  const base = await crypto.subtle.importKey('raw', te.encode('khold:' + code.toUpperCase()), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('holdem-house-v3'), iterations: 200000 }, base, 512));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const room = [...bits.slice(32, 48)].map(b => b.toString(16).padStart(2, '0')).join('');
  return { key, room };
}
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return out;
}
async function open_(key, buf) {
  try {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u.length < 29) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12));
    return JSON.parse(td.decode(pt));
  } catch { return null; }
}
// keeps encrypt/decrypt results in their original order
function serial() { let p = Promise.resolve(); return fn => (p = p.then(fn, fn)); }


// Host: listens for clients. h = {onMsg(key,msg), onOpen(key), onClose(key)}
export function hostRoom(mode, code, h) {
  if (mode === 'local') return localHost(code, h);
  return roomSecret(code).then(async ({ key: K, room }) => {
    // pre-sealed "room closed" notice: sent on leave, and by the broker as last will if the host drops
    const closedMsg = await seal(K, { sys: 'closed' }), allTopic = NS + room + '/all';
    return new Promise((resolve, reject) => {
    const hostTopic = NS + room + '/h', cTopic = k => NS + room + '/c/' + k;
    const outQ = serial(), inQ = serial();
    const pub = (c, topic, obj) => outQ(async () => c.publish(topic, await seal(K, obj)));
    const clients = new Map(); // key -> {c: broker client, seen}
    const brokers = [];
    let resolved = false, failures = 0;
    const api = {
      send(key, msg) { const x = clients.get(key); if (x) pub(x.c, cTopic(key), msg); },
      kick(key) { this.send(key, { sys: 'kick' }); },
      close() {
        brokers.forEach(b => { try { b.publish(allTopic, closedMsg); } catch { } });
        clearInterval(iv); setTimeout(() => brokers.forEach(b => b.end(true)), 300);
      },
    };
    const iv = setInterval(() => {
      const now = Date.now();
      for (const [k, x] of clients) {
        if (now - x.seen > DEAD) { clients.delete(k); h.onClose?.(k); }
        else pub(x.c, cTopic(k), { sys: 'hb' });
      }
    }, HB);
    BROKERS.forEach(url => connectBroker(url, { will: { topic: allTopic, payload: closedMsg, qos: 0 } }).then(c => {
      brokers.push(c);
      c.subscribe(hostTopic);
      c.on('message', (topic, payload) => inQ(async () => {
        if (topic !== hostTopic) return;
        const m = await open_(K, payload); if (!m || typeof m.from !== 'string' || m.from.length > 40) return;
        const key = m.from;
        if (m.sys === 'open') {
          const isNew = !clients.has(key);
          clients.set(key, { c, seen: Date.now() });
          pub(c, cTopic(key), { sys: 'ok' });
          if (isNew) h.onOpen?.(key);
          return;
        }
        const x = clients.get(key);
        if (!x) { if (m.sys !== 'bye') pub(c, cTopic(key), { sys: 'who' }); return; }
        x.seen = Date.now();
        if (m.sys === 'bye') { clients.delete(key); h.onClose?.(key); return; }
        if (m.sys === 'ping') return;
        if (m.msg) h.onMsg(key, m.msg);
      }));
      if (!resolved) { resolved = true; resolve(api); }
    }).catch(() => { if (++failures === BROKERS.length && !resolved) reject(new Error('중계 서버에 연결할 수 없어요')); }));
    });
  });
}

// Client
export function joinRoom(mode, code, h) {
  if (mode === 'local') return localJoin(code, h);
  const me = 'c' + Math.random().toString(36).slice(2, 11);
  let K, hostTopic, myTopic, allTopic, will;
  const outQ = serial(), inQ = serial();
  const send = (c, obj) => outQ(async () => c.publish(hostTopic, await seal(K, obj)));
  const tryBroker = url => new Promise((resolve, reject) => {
    connectBroker(url, { will: { topic: hostTopic, payload: will, qos: 0 } }).then(c => {
      let ok = false, lastHost = Date.now(), ping;
      const t = setTimeout(() => { if (!ok) { c.end(true); reject(new Error('not-found')); } }, 5000);
      c.subscribe(allTopic);
      c.subscribe(myTopic, () => send(c, { from: me, sys: 'open' }));
      c.on('message', (topic, payload) => inQ(async () => {
        if (topic === allTopic) {
          const m = await open_(K, payload);
          if (m?.sys === 'closed' && ok) { clearInterval(ping); h.onClose?.('closed'); }
          return;
        }
        if (topic !== myTopic) return;
        const m = await open_(K, payload); if (!m) return;
        lastHost = Date.now();
        if (m.sys === 'who') { send(c, { from: me, sys: 'open' }); return; }
        if (m.sys === 'ok') {
          if (ok) { h.onRejoin?.(); return; } // re-ack after reconnect
          ok = true; clearTimeout(t);
          ping = setInterval(() => {
            const quiet = Date.now() - lastHost;
            if (quiet > 40000) { clearInterval(ping); h.onClose?.('timeout'); return; }
            send(c, quiet > 12000 ? { from: me, sys: 'open' } : { from: me, sys: 'ping' });
          }, HB);
          addEventListener('pagehide', () => c.publish(hostTopic, will));
          resolve({
            send(msg) { send(c, { from: me, msg }); },
            close() { clearInterval(ping); c.publish(hostTopic, will); setTimeout(() => c.end(true), 200); },
          });
          return;
        }
        if (m.sys === 'kick') { clearInterval(ping); h.onClose?.(); return; }
        if (m.sys) return;
        h.onMsg(m);
      }));
      // after a dropped connection, re-announce so the host keeps us
      c.on('connect', () => { if (ok) { c.subscribe(allTopic); c.subscribe(myTopic); send(c, { from: me, sys: 'open' }); } });
    }).catch(reject);
  });
  return (async () => {
    const sec = await roomSecret(code);
    K = sec.key; hostTopic = NS + sec.room + '/h'; myTopic = NS + sec.room + '/c/' + me; allTopic = NS + sec.room + '/all';
    will = await seal(K, { from: me, sys: 'bye' });
    let last;
    for (const url of BROKERS) {
      try { return await tryBroker(url); } catch (e) { last = e; }
    }
    throw last?.message === 'not-found' ? last : new Error('중계 서버에 연결할 수 없어요');
  })();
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
    for (const [k, ts] of alive) if (Date.now() - ts > 30000) { alive.delete(k); h.onClose?.(k); }   // (test transport: busy tabs ping late)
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
      if (sys === 'kick') { clearInterval(ping); h.onClose?.('closed'); return; }
      if (msg) h.onMsg(msg);
    };
    ch.postMessage({ from: me, to: 'host', sys: 'open' });
  });
}
