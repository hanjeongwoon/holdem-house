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
const NS = 'khold/v2/';
const HB = 4000, DEAD = 45000;

export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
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
const enc = o => JSON.stringify(o);
const dec = b => { try { return JSON.parse(typeof b === 'string' ? b : new TextDecoder().decode(b)); } catch { return null; } };

// Host: listens for clients. h = {onMsg(key,msg), onOpen(key), onClose(key)}
export function hostRoom(mode, code, h) {
  if (mode === 'local') return localHost(code, h);
  return new Promise((resolve, reject) => {
    const hostTopic = NS + code + '/h';
    const clients = new Map(); // key -> {c: broker client, seen}
    const brokers = [];
    let resolved = false, failures = 0;
    const api = {
      send(key, msg) { const x = clients.get(key); if (x) x.c.publish(NS + code + '/c/' + key, enc(msg)); },
      kick(key) { this.send(key, { sys: 'kick' }); },
      close() {
        for (const k of clients.keys()) this.send(k, { sys: 'kick' });
        clearInterval(iv); setTimeout(() => brokers.forEach(b => b.end(true)), 300);
      },
    };
    const iv = setInterval(() => {
      const now = Date.now();
      for (const [k, x] of clients) {
        if (now - x.seen > DEAD) { clients.delete(k); h.onClose?.(k); }
        else x.c.publish(NS + code + '/c/' + k, enc({ sys: 'hb' }));
      }
    }, HB);
    BROKERS.forEach(url => connectBroker(url).then(c => {
      brokers.push(c);
      c.subscribe(hostTopic);
      c.on('message', (topic, payload) => {
        if (topic !== hostTopic) return;
        const m = dec(payload); if (!m || typeof m.from !== 'string' || m.from.length > 40) return;
        const key = m.from;
        if (m.sys === 'open') {
          const isNew = !clients.has(key);
          clients.set(key, { c, seen: Date.now() });
          c.publish(NS + code + '/c/' + key, enc({ sys: 'ok' }));
          if (isNew) h.onOpen?.(key);
          return;
        }
        const x = clients.get(key);
        if (!x) { if (m.sys !== 'bye') c.publish(NS + code + '/c/' + key, enc({ sys: 'who' })); return; }
        x.seen = Date.now();
        if (m.sys === 'bye') { clients.delete(key); h.onClose?.(key); return; }
        if (m.sys === 'ping') return;
        if (m.msg) h.onMsg(key, m.msg);
      });
      if (!resolved) { resolved = true; resolve(api); }
    }).catch(() => { if (++failures === BROKERS.length && !resolved) reject(new Error('중계 서버에 연결할 수 없어요')); }));
  });
}

// Client
export function joinRoom(mode, code, h) {
  if (mode === 'local') return localJoin(code, h);
  const me = 'c' + Math.random().toString(36).slice(2, 11);
  const hostTopic = NS + code + '/h', myTopic = NS + code + '/c/' + me;
  const tryBroker = url => new Promise((resolve, reject) => {
    connectBroker(url, { will: { topic: hostTopic, payload: enc({ from: me, sys: 'bye' }), qos: 0 } }).then(c => {
      let ok = false, lastHost = Date.now(), ping;
      const t = setTimeout(() => { if (!ok) { c.end(true); reject(new Error('not-found')); } }, 5000);
      c.subscribe(myTopic, () => c.publish(hostTopic, enc({ from: me, sys: 'open' })));
      c.on('message', (topic, payload) => {
        if (topic !== myTopic) return;
        const m = dec(payload); if (!m) return;
        lastHost = Date.now();
        if (m.sys === 'who') { c.publish(hostTopic, enc({ from: me, sys: 'open' })); return; }
        if (m.sys === 'ok') {
          if (ok) { h.onRejoin?.(); return; } // re-ack after reconnect
          ok = true; clearTimeout(t);
          ping = setInterval(() => {
            const quiet = Date.now() - lastHost;
            if (quiet > 90000) { clearInterval(ping); h.onClose?.(); return; }
            c.publish(hostTopic, enc(quiet > 12000 ? { from: me, sys: 'open' } : { from: me, sys: 'ping' }));
          }, HB);
          addEventListener('pagehide', () => c.publish(hostTopic, enc({ from: me, sys: 'bye' })));
          resolve({
            send(msg) { c.publish(hostTopic, enc({ from: me, msg })); },
            close() { clearInterval(ping); c.publish(hostTopic, enc({ from: me, sys: 'bye' })); setTimeout(() => c.end(true), 200); },
          });
          return;
        }
        if (m.sys === 'kick') { clearInterval(ping); h.onClose?.(); return; }
        if (m.sys) return;
        h.onMsg(m);
      });
      // after a dropped connection, re-announce so the host keeps us
      c.on('connect', () => { if (ok) { c.subscribe(myTopic); c.publish(hostTopic, enc({ from: me, sys: 'open' })); } });
    }).catch(reject);
  });
  return (async () => {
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
