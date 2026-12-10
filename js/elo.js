// Elo ratings, computed on the fly from game history (nothing is stored).
//
// Euchre here is a team game, so we use team-averaged Elo: a team's rating is
// the average of its members, the expected result comes from the two team
// averages, and every player on a team moves by the same amount. Simple fixed
// K, no margin-of-victory — a 10–9 win and a 10–0 win move ratings the same.
//
// Pass one format's games at a time (don't mix 4- and 6-handed). Pass a
// season's games for a "quarterly" rating (resets to 1000 each season) or all
// of a format's games for an all-time rating. Guests are pooled as one Guest
// entity, consistent with the rest of the app.

import { GUEST, sortGames } from './stats.js';

export const ELO_BASE = 1000;
export const ELO_K = 24;

const keyOf = (seat) => seat.player_id ?? GUEST;

// Apply one game to a ratings map (mutates it). Returns the keys involved and
// each team's rating change.
function applyGame(ratings, game, k) {
  const a = game.players.filter((p) => p.team === 'A').map(keyOf);
  const b = game.players.filter((p) => p.team === 'B').map(keyOf);
  if (!a.length || !b.length) return { keys: [], deltaA: 0, deltaB: 0 };
  const get = (key) => (ratings.has(key) ? ratings.get(key) : ELO_BASE);
  const ra = a.reduce((s, key) => s + get(key), 0) / a.length;
  const rb = b.reduce((s, key) => s + get(key), 0) / b.length;
  const expectedA = 1 / (1 + 10 ** ((rb - ra) / 400));
  const aWon = game.team_a_points > game.team_b_points;
  const deltaA = k * ((aWon ? 1 : 0) - expectedA);
  const deltaB = k * ((aWon ? 0 : 1) - (1 - expectedA));
  for (const key of a) ratings.set(key, get(key) + deltaA);
  for (const key of b) ratings.set(key, get(key) + deltaB);
  return { keys: [...a, ...b], deltaA, deltaB };
}

// Final ratings for a set of games: Map(key -> rating).
export function computeElo(games, { k = ELO_K } = {}) {
  const ratings = new Map();
  for (const game of sortGames(games)) applyGame(ratings, game, k);
  return ratings;
}

// Rating over time, snapshotted after each game-night, for charts. Returns:
//   dates: the distinct play dates in order
//   byKey: Map(key -> number[]) aligned to dates; entries are null before a
//          player's first game and carry forward on weeks they didn't play.
export function eloTimeline(games, { k = ELO_K } = {}) {
  const sorted = sortGames(games);
  const dates = [...new Set(sorted.map((g) => g.played_on))];
  const indexOfDate = new Map(dates.map((d, i) => [d, i]));
  const ratings = new Map();
  const byKey = new Map();
  const touch = (key) => {
    if (!byKey.has(key)) byKey.set(key, new Array(dates.length).fill(null));
  };
  const snapshot = (di) => {
    for (const [key, arr] of byKey) arr[di] = ratings.has(key) ? ratings.get(key) : ELO_BASE;
  };

  let currentDi = 0;
  for (const game of sorted) {
    const di = indexOfDate.get(game.played_on);
    if (di !== currentDi) {
      snapshot(currentDi);
      currentDi = di;
    }
    applyGame(ratings, game, k).keys.forEach(touch);
  }
  if (dates.length) snapshot(currentDi);
  return { dates, byKey };
}

// Each game's rating change, for the Game History view. Replays the whole set
// in order and returns Map(game id -> { a, b }) — team A's and team B's delta
// (every player on a team moves by the same amount).
export function eloGameDeltas(games, { k = ELO_K } = {}) {
  const ratings = new Map();
  const byGame = new Map();
  for (const game of sortGames(games)) {
    const { deltaA, deltaB } = applyGame(ratings, game, k);
    byGame.set(game.id, { a: deltaA, b: deltaB });
  }
  return byGame;
}
