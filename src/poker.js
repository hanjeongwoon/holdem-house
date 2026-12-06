// Texas Hold'em engine (host-authoritative, pure-ish state machine)
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';
export const MAX_SEATS = 6;

export function newDeck(rng = Math.random) {
  const d = [];
  for (const r of RANKS) for (const s of SUITS) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const HAND_NAMES = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];

// score 5 cards -> array comparable lexicographically
function score5(cards) {
  const vals = cards.map(c => RANKS.indexOf(c[0])).sort((a, b) => b - a);
  const suits = cards.map(c => c[1]);
  const flush = suits.every(s => s === suits[0]);
  const uniq = [...new Set(vals)];
  let straightHigh = -1;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals[0] === 12 && vals[1] === 3 && vals[4] === 0) straightHigh = 3; // wheel
  }
  const counts = {};
  for (const v of vals) counts[v] = (counts[v] || 0) + 1;
  const groups = Object.entries(counts).map(([v, c]) => [c, +v]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const kick = groups.map(g => g[1]);
  if (straightHigh >= 0 && flush) return [8, straightHigh];
  if (groups[0][0] === 4) return [7, ...kick];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...kick];
  if (flush) return [5, ...vals];
  if (straightHigh >= 0) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, ...kick];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...kick];
  if (groups[0][0] === 2) return [1, ...kick];
  return [0, ...vals];
}

export function cmpScore(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

export function bestHand(cards) {
  let best = null, bestCards = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
    for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const h = [cards[a], cards[b], cards[c], cards[d], cards[e]];
      const s = score5(h);
      if (!best || cmpScore(s, best) > 0) { best = s; bestCards = h; }
    }
  return { score: best, cards: bestCards, name: HAND_NAMES[best[0]] };
}

export function createTable(settings = {}) {
  return {
    settings: { sb: 10, bb: 20, startChips: 1000, turnSeconds: 30, ...settings },
    players: {},           // id -> {id,nick,avatar,seat,chips,connected,sitOut}
    dealerSeat: -1,
    handNum: 0,
    hand: null,
    log: [],
  };
}

export function seatOf(t, id) { return t.players[id]?.seat ?? -1; }
export function playerAt(t, seat) { return Object.values(t.players).find(p => p.seat === seat); }
export function freeSeat(t) {
  // spread players around the table: pick the free seat farthest from everyone
  const taken = Object.values(t.players).map(p => p.seat);
  let best = -1, bestD = -1;
  for (const s of [0, 3, 2, 5, 4, 1]) {
    if (taken.includes(s)) continue;
    const d = taken.length ? Math.min(...taken.map(o => Math.min((s - o + MAX_SEATS) % MAX_SEATS, (o - s + MAX_SEATS) % MAX_SEATS))) : 9;
    if (d > bestD) { bestD = d; best = s; }
  }
  return best;
}

function nextSeat(from, pred) {
  for (let i = 1; i <= MAX_SEATS; i++) {
    const s = (from + i) % MAX_SEATS;
    if (pred(s)) return s;
  }
  return -1;
}

function addLog(t, msg) {
  t.log.push(msg);
  if (t.log.length > 40) t.log.shift();
}

export function eligibleForHand(t) {
  return Object.values(t.players).filter(p => p.chips > 0 && p.connected && !p.sitOut);
}

export function startHand(t, rng = Math.random) {
  const elig = eligibleForHand(t);
  if (elig.length < 2) return false;
  const eligSeats = new Set(elig.map(p => p.seat));
  const isE = s => eligSeats.has(s);
  t.dealerSeat = nextSeat(t.dealerSeat < 0 ? MAX_SEATS - 1 : t.dealerSeat, isE);
  const headsUp = elig.length === 2;
  const sbSeat = headsUp ? t.dealerSeat : nextSeat(t.dealerSeat, isE);
  const bbSeat = nextSeat(sbSeat, isE);
  const deck = newDeck(rng);
  const seats = {};
  for (const p of elig) {
    seats[p.seat] = { id: p.id, hole: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, actedBet: -1, lastAction: '' };
  }
  // deal 2 cards each, starting left of dealer
  for (let r = 0; r < 2; r++) {
    let s = t.dealerSeat;
    for (let i = 0; i < elig.length; i++) { s = nextSeat(s, isE); seats[s].hole.push(deck.pop()); }
  }
  t.handNum++;
  t.hand = {
    num: t.handNum, deck, board: [], stage: 'preflop', seats,
    sbSeat, bbSeat, currentBet: 0, minRaise: t.settings.bb, toAct: -1,
    results: null, turnStarted: Date.now(),
  };
  post(t, sbSeat, t.settings.sb, '스몰 블라인드');
  post(t, bbSeat, t.settings.bb, '빅 블라인드');
  t.hand.currentBet = Math.max(seats[sbSeat].bet, seats[bbSeat].bet, t.settings.bb);
  t.hand.minRaise = t.settings.bb;
  addLog(t, `#${t.handNum} 핸드 시작`);
  t.hand.toAct = nextActor(t, bbSeat);
  if (t.hand.toAct < 0 || roundComplete(t)) advance(t);
  return true;
}

function post(t, seat, amt, label) {
  const p = playerAt(t, seat), hs = t.hand.seats[seat];
  const a = Math.min(amt, p.chips);
  p.chips -= a; hs.bet += a; hs.total += a;
  if (p.chips === 0) hs.allIn = true;
  hs.lastAction = label;
}

function canAct(t, s) { const hs = t.hand.seats[s]; return hs && !hs.folded && !hs.allIn; }
function nextActor(t, from) { return nextSeat(from, s => canAct(t, s)); }
function live(t) { return Object.keys(t.hand.seats).map(Number).filter(s => !t.hand.seats[s].folded); }

function roundComplete(t) {
  const h = t.hand;
  const actors = Object.keys(h.seats).map(Number).filter(s => canAct(t, s));
  if (live(t).length <= 1) return true;
  if (actors.length === 0) return true;
  if (actors.length === 1) {
    const hs = h.seats[actors[0]];
    return hs.bet >= h.currentBet; // lone player not facing a bet need not act
  }
  return actors.every(s => h.seats[s].acted && h.seats[s].bet === h.currentBet);
}

export function legalActions(t, seat) {
  const h = t.hand;
  if (!h || h.stage === 'showdown' || h.toAct !== seat) return null;
  const hs = h.seats[seat], p = playerAt(t, seat);
  const toCall = h.currentBet - hs.bet;
  const maxTo = hs.bet + p.chips;
  const reopened = !hs.acted || (h.currentBet - hs.actedBet) >= h.minRaise;
  const minTo = Math.min(h.currentBet + h.minRaise, maxTo);
  return {
    canCheck: toCall <= 0,
    toCall: Math.min(toCall, p.chips),
    canRaise: reopened && maxTo > h.currentBet,
    minRaiseTo: minTo, maxRaiseTo: maxTo, currentBet: h.currentBet,
  };
}

// action: {type:'fold'|'check'|'call'|'raise'|'allin', amount?(raise-to)}
export function act(t, seat, action) {
  const h = t.hand;
  const la = legalActions(t, seat);
  if (!la) return { ok: false, err: '차례가 아닙니다' };
  const hs = h.seats[seat], p = playerAt(t, seat);
  let { type } = action;
  if (type === 'allin') {
    if (la.canRaise && la.maxRaiseTo > h.currentBet) { type = 'raise'; action = { amount: la.maxRaiseTo }; }
    else type = 'call';
  }
  if (type === 'check' && !la.canCheck) return { ok: false, err: '체크할 수 없습니다' };
  if (type === 'call' && la.canCheck) type = 'check';
  if (type === 'fold') {
    hs.folded = true; hs.lastAction = '폴드';
    addLog(t, `${p.nick} 폴드`);
  } else if (type === 'check') {
    hs.lastAction = '체크'; addLog(t, `${p.nick} 체크`);
  } else if (type === 'call') {
    const a = la.toCall;
    p.chips -= a; hs.bet += a; hs.total += a;
    if (p.chips === 0) hs.allIn = true;
    hs.lastAction = hs.allIn ? '올인' : '콜';
    addLog(t, `${p.nick} ${hs.lastAction} ${a}`);
  } else if (type === 'raise') {
    if (!la.canRaise) return { ok: false, err: '레이즈할 수 없습니다' };
    let to = Math.floor(Number(action.amount) || 0);
    to = Math.min(Math.max(to, la.minRaiseTo), la.maxRaiseTo);
    const add = to - hs.bet;
    p.chips -= add; hs.bet = to; hs.total += add;
    if (p.chips === 0) hs.allIn = true;
    const inc = to - h.currentBet;
    if (inc >= h.minRaise) h.minRaise = inc;
    const prevBet = h.currentBet;
    h.currentBet = Math.max(h.currentBet, to);
    hs.lastAction = hs.allIn ? '올인' : (prevBet === 0 ? '벳' : '레이즈');
    addLog(t, `${p.nick} ${hs.lastAction} ${to}`);
    for (const s of Object.keys(h.seats).map(Number)) if (s !== seat && canAct(t, s)) h.seats[s].acted = false;
  } else return { ok: false, err: '알 수 없는 액션' };
  hs.acted = true; hs.actedBet = h.currentBet;
  if (roundComplete(t)) advance(t);
  else { h.toAct = nextActor(t, seat); h.turnStarted = Date.now(); }
  return { ok: true };
}

// end of a betting round: bets go to the pot. With t.paced the next street waits for dealStreet()
// (the host calls it after a pause, so the table can breathe: flop quick, river slow).
function advance(t) {
  const h = t.hand;
  if (h.pending) return;
  if (live(t).length <= 1) return finish(t);
  const actors = Object.keys(h.seats).map(Number).filter(s => canAct(t, s));
  for (const s in h.seats) { h.seats[s].bet = 0; h.seats[s].acted = false; h.seats[s].actedBet = -1; if (!h.seats[s].folded && !h.seats[s].allIn) h.seats[s].lastAction = ''; }
  h.currentBet = 0; h.minRaise = t.settings.bb;
  if (actors.length <= 1) h.tabled = true; // nobody left to act: cards are turned face up, the board runs out
  if (t.paced) { h.toAct = -1; h.pending = true; return; }
  dealStreet(t);
}
export function dealStreet(t) {
  const h = t.hand;
  if (!h || h.stage === 'showdown') return;
  h.pending = false;
  if (live(t).length <= 1) return finish(t);
  const order = { preflop: 'flop', flop: 'turn', turn: 'river', river: 'showdown' };
  h.stage = order[h.stage];
  if (h.stage === 'flop') { h.deck.pop(); h.board.push(h.deck.pop(), h.deck.pop(), h.deck.pop()); }
  else if (h.stage === 'turn' || h.stage === 'river') { h.deck.pop(); h.board.push(h.deck.pop()); }
  if (h.stage === 'showdown') return finish(t);
  const actors = Object.keys(h.seats).map(Number).filter(s => canAct(t, s));
  if (actors.length <= 1) { h.tabled = true; if (t.paced) { h.toAct = -1; h.pending = true; return; } return dealStreet(t); } // run it out
  h.toAct = nextActor(t, t.dealerSeat);
  h.turnStarted = Date.now();
}

function finish(t) {
  const h = t.hand;
  h.toAct = -1;
  const liveSeats = live(t);
  const results = { pots: [], shown: {}, hands: {} };
  const pay = {};
  const give = (seat, amt) => { playerAt(t, seat).chips += amt; pay[seat] = (pay[seat] || 0) + amt; };
  for (const s in h.seats) h.seats[s].bet = 0;
  if (liveSeats.length === 1) {
    const total = Object.values(h.seats).reduce((a, s) => a + s.total, 0);
    const w = liveSeats[0];
    give(w, total);
    results.pots.push({ amount: total, winners: [w], hand: '' });
    addLog(t, `${playerAt(t, w).nick} ${total} 획득`);
  } else {
    while (h.board.length < 5) h.board.push(h.deck.pop());
    for (const s of liveSeats) {
      const bh = bestHand([...h.seats[s].hole, ...h.board]);
      results.hands[s] = bh; results.shown[s] = h.seats[s].hole;
    }
    // side pots
    const contrib = Object.entries(h.seats).map(([s, x]) => ({ s: +s, amt: x.total, folded: x.folded }));
    const levels = [...new Set(contrib.filter(c => !c.folded && c.amt > 0).map(c => c.amt))].sort((a, b) => a - b);
    let prev = 0;
    for (let li = 0; li < levels.length; li++) {
      const L = levels[li];
      let amount = 0;
      for (const c of contrib) amount += Math.max(0, Math.min(c.amt, L) - prev);
      // last level also sweeps any folded money above it
      if (li === levels.length - 1) for (const c of contrib) amount += Math.max(0, c.amt - L);
      const elig = contrib.filter(c => !c.folded && c.amt >= L).map(c => c.s);
      prev = L;
      if (!amount) continue;
      if (elig.length === 1 && li > 0) { // uncalled excess returned
        give(elig[0], amount);
        results.pots.push({ amount, winners: elig, hand: '' });
        continue;
      }
      let best = null, winners = [];
      for (const s of elig) {
        const sc = results.hands[s].score;
        const c = best ? cmpScore(sc, best) : 1;
        if (c > 0) { best = sc; winners = [s]; } else if (c === 0) winners.push(s);
      }
      // odd chips go to first winner left of dealer
      winners.sort((a, b) => ((a - t.dealerSeat + MAX_SEATS - 1) % MAX_SEATS) - ((b - t.dealerSeat + MAX_SEATS - 1) % MAX_SEATS));
      const share = Math.floor(amount / winners.length);
      let rem = amount - share * winners.length;
      for (const w of winners) give(w, share + (rem-- > 0 ? 1 : 0));
      results.pots.push({ amount, winners, hand: results.hands[winners[0]].name });
      addLog(t, `${winners.map(w => playerAt(t, w).nick).join(', ')} ${amount} 획득 (${results.hands[winners[0]].name})`);
    }
  }
  // emotions: how much each player won/lost and how close the showdown was
  const cats = {};
  for (const s of liveSeats) if (results.hands[s]) cats[s] = results.hands[s].score[0];
  const catVals = Object.values(cats).sort((a, b) => b - a);
  results.emotes = {};
  for (const [s, x] of Object.entries(h.seats)) {
    const net = (pay[s] || 0) - x.total;
    if (!net) continue;
    if (x.folded && -net <= t.settings.bb * 2) continue;
    let close = 0;
    if (cats[s] !== undefined && catVals.length > 1) {
      const losers = Object.keys(cats).filter(o => ((pay[o] || 0) - h.seats[o].total) <= 0).map(o => cats[o]);
      const rival = net > 0 ? (losers.length ? Math.max(...losers) : catVals[1]) : catVals[0];
      const diff = Math.abs(cats[s] - rival);
      close = diff === 0 ? 1 : diff === 1 ? .5 : 0;
    }
    const money = Math.min(1, Math.abs(net) / (t.settings.startChips * .6));
    const i = Math.min(1, .15 + .6 * money + .3 * close + (x.allIn ? .15 : 0));
    results.emotes[s] = { type: net > 0 ? 'win' : 'lose', i: Math.round(i * 100) / 100, net };
  }
  h.stage = 'showdown';
  h.results = results;
  h.endedAt = Date.now();
}

// remove a seat from the current hand (kick / leave): folds it right away
export function forceFold(t, seat) {
  const h = t.hand;
  if (!h || h.stage === 'showdown' || !h.seats[seat] || h.seats[seat].folded) return;
  if (h.toAct === seat) { act(t, seat, { type: 'fold' }); return; }
  h.seats[seat].folded = true; h.seats[seat].lastAction = '폴드';
  if (roundComplete(t)) advance(t);
}

// Public view for a given viewer id
export function viewFor(t, viewerId) {
  const h = t.hand;
  const players = Object.values(t.players).map(p => ({ id: p.id, nick: p.nick, seat: p.seat, chips: p.chips, connected: p.connected, sitOut: p.sitOut }));
  let hand = null;
  if (h) {
    const seats = {};
    for (const [s, x] of Object.entries(h.seats)) {
      const showAll = (h.results && h.results.shown[s]) || (h.tabled && !x.folded);
      seats[s] = {
        id: x.id, bet: x.bet, total: x.total, folded: x.folded, allIn: x.allIn, lastAction: x.lastAction,
        hole: (x.id === viewerId || showAll) ? x.hole : (x.folded ? [] : ['??', '??']),
      };
    }
    const pot = Object.values(h.seats).reduce((a, s) => a + s.total, 0);
    hand = {
      num: h.num, board: h.board, stage: h.stage, seats, sbSeat: h.sbSeat, bbSeat: h.bbSeat,
      currentBet: h.currentBet, minRaise: h.minRaise, toAct: h.toAct, pot, turnStarted: h.turnStarted, pending: !!h.pending, tabled: !!h.tabled,
      results: h.results ? {
        pots: h.results.pots,
        hands: Object.fromEntries(Object.entries(h.results.hands).map(([s, v]) => [s, { name: v.name, cards: v.cards }])),
        emotes: h.results.emotes,
      } : null,
    };
  }
  const mySeat = t.players[viewerId]?.seat ?? -1;
  return {
    settings: t.settings, players, dealerSeat: t.dealerSeat, hand, log: t.log.slice(-12),
    legal: h && mySeat >= 0 ? legalActions(t, mySeat) : null,
  };
}
