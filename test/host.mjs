globalThis.localStorage = { getItem: () => null, setItem() {} };
const { RoomHost } = await import('../src/host.js');
const out = [];
const H = new RoomHost('ABCDEF', {}, (k, m) => out.push([k, m]));
for (let i = 0; i < 7; i++) H.onMsg('k' + i, { t: 'hello', pid: 'p' + i, nick: 'N' + i, avatar: {} });
console.log('players', Object.keys(H.t.players).length, 'watchers', [...H.watchers.keys()]);
H.onMsg('k0', { t: 'start' }); // k0 not host (no self) -> ignored
H.hostPid = 'p0'; H.onMsg('k0', { t: 'start' });
console.log('hand', H.t.hand?.num, 'running', H.running);
H.onMsg('k0', { t: 'kick', pid: 'p3' });
console.log('after kick in hand: p3 in players?', !!H.t.players.p3, 'folded', H.t.hand.seats[Object.values(H.t.players).length && 3]?.folded);
// finish hand by folding everyone to act
let g = 0; while (H.t.hand.stage !== 'showdown' && g++ < 50) { const s = H.t.hand.toAct; const pid = Object.values(H.t.players).find(p => p.seat === s).id; H.onMsg('k' + pid.slice(1), { t: 'act', type: 'fold' }); }
clearTimeout(H.nextTimer); H.nextTimer = null; H.maybeNext();
console.log('next hand', H.t.hand.num, 'watcher seated?', !!H.t.players.p6, 'watchers', [...H.watchers.keys()]);
H.destroy(); process.exit(0);
