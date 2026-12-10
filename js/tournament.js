// Tournament scoring (matches the tournament spreadsheets):
//   +1 per point your team scores
//   +2 per set (euchre) your team gets
//   +4 per hand you win alone
//   +5 per game your team wins
//   −3 per idiot point you give
// Ties are broken by wins, then alone wins, then sets, then fewest points
// allowed per game (holding opponents' scoring down).

import { GUEST, sortGames } from './stats.js';

export const SCORING = { point: 1, set: 2, alone: 4, win: 5, idiot: -3 };

const keyOf = (seat) => seat.player_id ?? GUEST;

export function standings(games) {
  const rows = new Map();
  const row = (key) => {
    if (!rows.has(key)) {
      rows.set(key, {
        key, games: 0, wins: 0, losses: 0, gamePoints: 0, sets: 0, aloneWins: 0, idiotPoints: 0,
        oppPoints: 0, prelimTotal: 0, finalTotal: 0,
      });
    }
    return rows.get(key);
  };

  for (const g of sortGames(games)) {
    for (const team of ['A', 'B']) {
      const pts = team === 'A' ? g.team_a_points : g.team_b_points;
      const against = team === 'A' ? g.team_b_points : g.team_a_points;
      const sets = (team === 'A' ? g.team_a_sets : g.team_b_sets) ?? 0;
      const won = pts > against;
      for (const seat of g.players.filter((p) => p.team === team)) {
        const r = row(keyOf(seat));
        const score =
          SCORING.point * pts + SCORING.set * sets + SCORING.alone * seat.alone_wins +
          (won ? SCORING.win : 0) + SCORING.idiot * seat.idiot_points;
        r.games += 1;
        r[won ? 'wins' : 'losses'] += 1;
        r.gamePoints += pts;
        r.sets += sets;
        r.aloneWins += seat.alone_wins;
        r.idiotPoints += seat.idiot_points;
        r.oppPoints += against;
        if (g.tournament_phase === 'final') r.finalTotal += score;
        else r.prelimTotal += score;
      }
    }
  }

  const out = [...rows.values()].map((r) => ({
    ...r,
    total: r.prelimTotal + r.finalTotal,
    oppPpg: r.games ? r.oppPoints / r.games : 0,
  }));
  out.sort(
    (a, b) =>
      b.total - a.total || b.wins - a.wins || b.aloneWins - a.aloneWins || b.sets - a.sets || a.oppPpg - b.oppPpg
  );
  out.forEach((r, i) => (r.place = i + 1));
  return out;
}

// Prelim standings decide the finals tables: top 4, next 4, ... ; anyone
// left over sits out the finals.
export function prelimStandings(games) {
  return standings(games.filter((g) => g.tournament_phase !== 'final'));
}

// Round-by-round progression for charts. Rounds run prelims first (by round
// number) then finals. Returns:
//   labels: ['P1','P2',...,'F1',...]
//   keys:   player keys that appear
//   cumByKey:   Map(key -> cumulative tournament score after each round;
//               null before a player's first round, flat on rounds they sit out)
//   ranksByKey: Map(key -> standing (1 = leader) after each round; null until
//               they've played)
//   behindByKey: Map(key -> points behind the leader after each round; 0 for
//               whoever is leading, null until they've played)
export function tournamentProgression(games) {
  const sorted = sortGames(games);
  const roundKey = (g) => `${g.tournament_phase}-${g.tournament_round}`;
  const order = [];
  const seen = new Set();
  for (const g of sorted) {
    if (seen.has(roundKey(g))) continue;
    seen.add(roundKey(g));
    order.push({ phase: g.tournament_phase, round: g.tournament_round, key: roundKey(g) });
  }
  order.sort((a, b) => (a.phase === 'final') - (b.phase === 'final') || a.round - b.round);
  const labels = order.map((o) => `${o.phase === 'final' ? 'F' : 'P'}${o.round}`);
  const roundIndex = new Map(order.map((o, i) => [o.key, i]));

  const keys = new Set();
  const gained = new Map();
  const played = new Map();
  const slot = (map, key, fill) => {
    if (!map.has(key)) map.set(key, new Array(order.length).fill(fill));
    return map.get(key);
  };

  for (const g of sorted) {
    const ri = roundIndex.get(roundKey(g));
    for (const team of ['A', 'B']) {
      const pts = team === 'A' ? g.team_a_points : g.team_b_points;
      const against = team === 'A' ? g.team_b_points : g.team_a_points;
      const sets = (team === 'A' ? g.team_a_sets : g.team_b_sets) ?? 0;
      const won = pts > against;
      for (const seat of g.players.filter((p) => p.team === team)) {
        const key = keyOf(seat);
        keys.add(key);
        const score =
          SCORING.point * pts + SCORING.set * sets + SCORING.alone * seat.alone_wins +
          (won ? SCORING.win : 0) + SCORING.idiot * seat.idiot_points;
        slot(gained, key, 0)[ri] += score;
        slot(played, key, false)[ri] = true;
      }
    }
  }

  const cumByKey = new Map();
  for (const key of keys) {
    let run = 0;
    let started = false;
    cumByKey.set(key, order.map((_, i) => {
      if (played.get(key)[i]) { run += gained.get(key)[i]; started = true; return run; }
      return started ? run : null;
    }));
  }

  const ranksByKey = new Map([...keys].map((k) => [k, new Array(order.length).fill(null)]));
  const behindByKey = new Map([...keys].map((k) => [k, new Array(order.length).fill(null)]));
  order.forEach((_, i) => {
    const present = [...keys].filter((k) => cumByKey.get(k)[i] != null);
    present
      .sort((a, b) => cumByKey.get(b)[i] - cumByKey.get(a)[i] || String(a).localeCompare(String(b)))
      .forEach((k, idx) => (ranksByKey.get(k)[i] = idx + 1));
    if (present.length) {
      const leader = Math.max(...present.map((k) => cumByKey.get(k)[i]));
      for (const k of present) behindByKey.get(k)[i] = leader - cumByKey.get(k)[i];
    }
  });

  return { labels, keys: [...keys], cumByKey, ranksByKey, behindByKey };
}
