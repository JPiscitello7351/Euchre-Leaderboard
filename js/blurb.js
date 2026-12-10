// A player's "About" write-up, worked out from their stats so it stays current
// as games are added. It is deliberately over the top — a nickname, a hyped
// list of strengths, a savage list of weaknesses, and a closing hot take — but
// every claim is still tied to a real number, and thin samples are left out.
//
// To keep profiles from reading alike, phrasings are assigned by COHORT: all
// players are worked out together, and within each pool (a tier for the
// intro/epithet/hot-take, the set of players sharing a trait for the bullets)
// each player is handed a different variant, round-robin by their position in
// that cohort. So two players never get the same phrase unless a pool runs out
// of variants.

import { leaderboard, pairStats, sortGames, GUEST } from './stats.js';
import { computeElo } from './elo.js';
import { playerName } from './format.js';
import { rankedIn } from './members.js';

const MIN_PAIR_GAMES = 5;      // a praised pairing needs this many games together
const MIN_CRITIC_GAMES = 6;    // a criticised one needs a few more before it counts
const MIN_GAMES = 5;           // below this, no write-up at all
const MAX_TRAITS = 6;          // keep each column punchy

const pct = (v) => `${Math.round(v * 100)}%`;
const one = (v) => v.toFixed(1);
const rec = (p) => `${p.wins}–${p.games - p.wins}`;
const article = (num) => (/^(8|11|18|8\d|11\d|18\d)/.test(String(num)) ? 'An' : 'A');
const ordinal = (num) => {
  const tens = num % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][num % 10] ?? 'th';
  return `${num}${suffix}`;
};

// ---- Tier pools (one per tier; picked by the player's index within its tier)
const EPITHET = {
  champ: ['The Final Boss', 'The Ceiling', 'The House', 'Fear Itself', 'The Apex Predator', 'The Reigning Nightmare', 'The Tollbooth', 'The Standard'],
  contender: ['Certified Dangerous', 'The Number One Seed', 'The Dark Horse', 'The Closer', 'The Problem', 'The Riptide', 'The Buzzsaw', 'The Uphill Battle'],
  cellar: ['The Participation Trophy', 'The Warm Body', 'Everyone’s Favorite Matchup', 'The Free Square', 'The Designated Victim', 'A Charitable Donation', 'The Welcome Mat', 'The Bye Week'],
  middle: ['The Wildcard', 'The Coin Flip', 'The Journeyman', 'The Role Player', 'Mr. Room Temperature', 'The Question Mark', 'The Mixed Bag', 'Allegedly Good at This', 'A Guy Who Plays Euchre', 'The Fifty-Fifty'],
};

const INTRO = {
  champ: [
    (f, e) => `They call ${f.name} “${e},” and for once the nickname undersells it: ${f.record} across ${f.g}, ${f.myElo} Elo, and the rest of the league fighting over scraps. This is the ceiling — bring a ladder.`,
    (f, e) => `${f.name} — “${e}” — sits alone on top of the table: ${f.record} over ${f.g}, ${f.myElo} Elo. Everyone else is auditioning for second.`,
    (f, e) => `Meet ${f.name}, “${e}”: ${f.record}, ${f.g}, ${f.myElo} Elo, and a throne nobody has come within arm’s reach of. The bar is set grotesquely high.`,
    (f, e) => `${f.name} (“${e}”) runs the whole table: ${f.record}, ${f.myElo} Elo over ${f.g}. The standings are less a leaderboard than a shrine.`,
  ],
  contender: [
    (f, e) => `${f.name}, aka “${e}”: ${f.record} over ${f.g}, ${f.where}, ${f.myElo} Elo. The kind of name you groan at when it lands on the other team.`,
    (f, e) => `“${e}” is no bit — ${f.name} is ${f.where} at ${f.record} across ${f.g} (${f.myElo} Elo) and makes every table harder to leave with a win.`,
    (f, e) => `${f.name} (“${e}”) has quietly become a problem: ${f.record}, ${f.where}, ${f.myElo} Elo over ${f.g}. Draw them as an opponent and your night just got longer.`,
    (f, e) => `Say hello to “${e}”: ${f.name}, ${f.where} at ${f.record} (${f.myElo} Elo) over ${f.g}. One hot stretch from being the whole conversation.`,
    (f, e) => `${f.name} — “${e}” — is ${f.record}, ${f.myElo} Elo, ${f.where} across ${f.g}. Not the favorite yet, but absolutely the problem.`,
  ],
  cellar: [
    (f, e) => `Ladies and gentlemen, “${e}”: ${f.name} has absorbed a genuine beating — ${f.record} over ${f.g}, ${f.where}, ${f.myElo} Elo. The cards keep getting blamed. The cards have lawyered up.`,
    (f, e) => `${f.name}, lovingly known as “${e},” is ${f.where} at ${f.record} over ${f.g} (${f.myElo} Elo). At this sample size it stopped being bad luck and became a personality trait.`,
    (f, e) => `“${e}” — ${f.name} — is ${f.record} across ${f.g}, ${f.myElo} Elo, ${f.where}. Opponents should be sending a fruit basket.`,
    (f, e) => `Presenting ${f.name}, “${e}”: ${f.record}, ${f.where}, ${f.myElo} Elo over ${f.g}. The schedule’s most reliable source of free wins.`,
    (f, e) => `${f.name} (“${e}”) sits ${f.where} at ${f.record}, ${f.myElo} Elo over ${f.g}. The effort is real. The results have filed a missing-persons report.`,
  ],
  middle: [
    (f, e) => `${f.name}, better known as “${e},” lives dead in the middle: ${f.record} over ${f.g}, ${f.where}, ${f.myElo} Elo — can beat anyone on a good night and hand one over on a bad one.`,
    (f, e) => `“${e}” is the human coin flip: ${f.name} sits ${f.where} at ${f.record} across ${f.g} (${f.myElo} Elo). Which version shows up is anyone’s guess, theirs included.`,
    (f, e) => `${f.name} (“${e}”) is ${f.record}, ${f.where}, ${f.myElo} Elo over ${f.g} — perfectly, maddeningly average, and oddly at peace with it.`,
    (f, e) => `Meet ${f.name}, “${e}”: ${f.record}, ${f.myElo} Elo, ${f.where} over ${f.g}. Solidly, stubbornly in the middle of everything.`,
    (f, e) => `${f.name} — “${e}” — checks in ${f.where} at ${f.record} (${f.myElo} Elo) over ${f.g}. Good enough to annoy the top, loose enough to lose to the bottom.`,
    (f, e) => `“${e}” ${f.name} is ${f.record}, ${f.where}, ${f.myElo} Elo across ${f.g}. The thermostat of the league: always somewhere in the middle.`,
    (f, e) => `${f.name} (“${e}”): ${f.record} over ${f.g}, ${f.where}, ${f.myElo} Elo. Equally capable of a signature win and an inexplicable giveaway.`,
    (f, e) => `They call ${f.name} “${e}” — ${f.record}, ${f.where}, ${f.myElo} Elo over ${f.g}. A different player every week, sometimes every hand.`,
  ],
};

const HOTTAKE = {
  champ: ['The leaderboard is basically their personal diary at this point.', 'Everyone else is playing for second and they know it.', 'Should be forced to spot the table two games a night.', 'At some point this stops being a league and becomes their highlight reel.', 'The only suspense is by how much.', 'Anything short of the title would count as a collapse.'],
  contender: ['A title is coming unless someone stops them, and nobody has.', 'The scary part: there’s still another gear.', 'Quietly building a case nobody wants to argue with.', 'One of maybe two people you actually have to game-plan for.', 'Not the favorite yet — just the problem everyone’s pretending not to see.', 'Give them one hot month and it’s over for everyone else.'],
  cellar: ['The good news is it can only go up. Probably.', 'A rebuild year. The rebuild has lasted several years.', 'Beloved by opponents, feared by teammates.', 'Brings the snacks, which is the most valuable thing they bring.', 'Undefeated in the parking lot.', 'The heart is there. Everything downstream of the heart is the issue.', 'Statistically, a very generous person.'],
  middle: ['Exactly as good as their last three hands, every week.', 'A coin flip in a collared shirt.', 'The most dangerous kind of player: unpredictable, mostly to themselves.', 'Capable of greatness and catastrophe, often the same night.', 'The definition of “fine,” weaponized.', 'Will either beat the champ or lose to the cellar, no in-between.', 'Perfectly cromulent at euchre.', 'Somehow both overrated and underrated, depending on the night.'],
};

// Build the raw (unpicked) trait pools for one player. Each entry carries an
// id (so players sharing it can be grouped) plus label and detail variant
// pools. Pushed in priority order so the strongest points survive the cap.
function buildTraits(f) {
  const S = [];
  const W = [];
  const addS = (id, labels, details) => S.push({ id, labels, details });
  const addW = (id, labels, details) => W.push({ id, labels, details });
  const m = f.me;

  // ---- Strengths
  if (m.rank === 1) addS('win-champ', ['The best record in the league, full stop', 'Nobody does it better', 'King of the hill', 'The one everybody is chasing', 'Simply the problem'],
    [`${f.record}. Nobody has wrung more out of their hands — this isn’t a hot streak, it’s a reign.`, `${f.record}, and the gap to everyone else is less a gap than a canyon.`, `${f.record}. The rest of the league is essentially a support group formed in their honor.`]);
  else if (f.top(f.winPlace)) addS('win-top', ['Just wins', 'A win-rate machine', 'Always in the hunt', 'Allergic to losing', 'Wins and keeps winning'],
    [`${f.record}, the ${f.best(f.winPlace)} win rate of ${f.n}. Whatever the secret is, it keeps cashing.`, `${f.record} (${f.best(f.winPlace)} of ${f.n}). Not flashy, just ruthlessly, repeatedly correct.`, `${f.record}, ${f.best(f.winPlace)} of ${f.n}. You keep waiting for the regression. It keeps not coming.`]);
  if (f.top(f.eloPlace) && m.rank !== 1) addS('elo-top', ['Elo doesn’t lie', 'Rated and dangerous', 'The algorithm’s favorite', 'The math is a fan'],
    [`${f.myElo} Elo, ${f.best(f.eloPlace)} of ${f.n}. The math did the scouting and the math is scared.`, `${f.myElo} Elo (${f.best(f.eloPlace)} of ${f.n}). Even the spreadsheet respects them, and the spreadsheet respects nothing.`]);
  if (f.top(f.ppgPlace)) addS('ppg-top', ['Puts up points in bunches', 'Scoreboard pressure', 'A points printer', 'Cashes every hand', 'Drops crooked numbers'],
    [`${one(m.ppg)} a game, ${one(Math.abs(m.ppgPlusMinus))} clear of league average and ${f.best(f.ppgPlace)} of ${f.n}. Hand them anything live and it’s on the board.`, `${one(m.ppg)} a game (${f.best(f.ppgPlace)} of ${f.n}). Scoring isn’t a phase of their night, it’s the whole plan.`, `${f.best(f.ppgPlace)} in the league at ${one(m.ppg)} a game. Points fall out of their pockets.`]);
  if (f.top(f.defPlace)) addS('def-top', ['Brutal to score on', 'Locks the door and eats the key', 'A human wall', 'Nothing comes easy against them', 'Defense as a bloodsport'],
    [`Opponents scrape together just ${one(f.allowedMe)} a game against them, ${f.best(f.defPlace)} in the league. Points are rationed.`, `${one(f.allowedMe)} allowed a game, ${f.best(f.defPlace)} of ${f.n}. Scoring on them is a grant application, not a right.`, `Just ${one(f.allowedMe)} a game surrendered (${f.best(f.defPlace)} of ${f.n}). Rallies check in and never check out.`]);
  if (m.avgSynergy >= 0.4 || (f.top(f.synPlace) && m.avgSynergy > 0)) addS('syn-top', ['Makes their partner rich', 'Lifts whoever sits down next to them', 'A partner upgrade', 'Raises the whole table', 'Carries, quietly'],
    [`Teams with ${f.name} beat their paper projection by ${one(m.avgSynergy)} points a game. The name you pray gets called next to yours.`, `+${one(m.avgSynergy)} points a game over expectation with ${f.name} aboard. Partners should be paying rent.`]);
  if (f.biggestWin >= 9) addS('blowout-win', ['Runs up the score', 'Takes no prisoners', 'Merciless', 'Keeps the foot down', 'No concept of mercy', 'Pours it on', 'Leaves marks'],
    [`Owns a ${f.biggestWin}-point beatdown on the record${f.blowoutWins >= 3 ? ` and ${f.blowoutWins} total blowout wins (8+)` : ''}. Mercy is not in the toolkit.`, `Hung a ${f.biggestWin}-point loss on somebody${f.blowoutWins >= 3 ? `, one of ${f.blowoutWins} blowouts (8+)` : ''}. They do not call off the dogs.`]);
  if (f.onePointWins >= 3 && f.onePointWins >= f.onePointLosses) addS('clutch', ['Ice cold in the clutch', 'Wins the coin-flip games', 'Nerveless at 9–9', 'Closes', 'Lives for the close ones'],
    [`${f.onePointWins} wins decided by a single point. On a knife’s edge, bet on them.`, `${f.onePointWins} one-point wins. When the game is a coin flip, their coin lands on its edge and salutes.`]);
  if (m.idiotPoints === 0) addS('clean', ['Flawless discipline', 'Never rattled', 'Ice in the veins', 'Not one moment of madness', 'Immaculate'],
    [`${m.games} games, zero idiot points. Not one brain-fade on the books.`, `Zero idiot points in ${m.games} games. A sheet so spotless it’s almost suspicious.`]);
  else if (f.top(f.ipPlace)) addS('ip-top', ['Keeps it clean', 'Disciplined to a fault', 'Rarely beats themselves', 'No unforced errors', 'Boringly reliable'],
    [`Just ${m.idiotPoints} idiot point${m.idiotPoints === 1 ? '' : 's'} in ${m.games} games (${m.idiotPpg.toFixed(2)} a game), ${f.best(f.ipPlace)} discipline of ${f.n}.`, `${m.idiotPpg.toFixed(2)} idiot points a game, ${f.best(f.ipPlace)} of ${f.n}. They lose the honest way, if at all.`]);
  if (m.longestWinStreak >= 5) addS('streak-win', ['Catches fire', 'Goes supernova', 'Runs in streaks', 'Can end your night early', 'Gets scary hot'],
    [`${article(m.longestWinStreak)} ${m.longestWinStreak}-game win streak on the books. When it clicks, pull up a chair and watch.`, `Once ripped off ${m.longestWinStreak} straight. When they’re rolling, the night is a formality.`]);
  if (f.top(f.sosPlace) && f.inRanked) addS('sos-top', ['Earned every bit of it', 'Schedule from hell, still standing', 'No soft landing spots', 'Beat the bracket of death'],
    [`${ordinal(m.sosRank)}-toughest schedule in the league and still ${f.where}. Nothing here is padded.`, `Faced the ${ordinal(m.sosRank)}-hardest slate and is ${f.where} anyway. No cupcakes on the menu.`]);
  if (f.top(f.gamesPlace)) addS('games-top', ['Iron man', 'Never misses a Thursday', 'Always at the table', 'Logs the hours', 'Part of the furniture'],
    [`${m.games} games played, ${f.best(f.gamesPlace)} of ${f.n}. Durability is a skill and they’ve got it.`, `${m.games} games deep (${f.best(f.gamesPlace)} of ${f.n}). If the lights are on, they’re in a seat.`]);
  if (f.topPartner) addS('partner-top', [`Deadly alongside ${f.topPartner.name}`, `Unstoppable with ${f.topPartner.name}`, `Built to play with ${f.topPartner.name}`, `${f.topPartner.name} brings out their best`],
    [`${rec(f.topPartner)} together (${pct(f.topPartner.winPct)}). That pairing is a league-wide problem.`, `${pct(f.topPartner.winPct)} (${rec(f.topPartner)}) next to ${f.topPartner.name}. Somebody should check if that’s legal.`]);
  if (f.topFoe) addS('foe-top', [`Owns ${f.topFoe.name}`, `${f.topFoe.name} can’t solve them`, `Has ${f.topFoe.name}’s number on speed dial`, `${f.topFoe.name} is a free square`],
    [`${rec(f.topFoe)} head to head. That matchup was settled long ago.`, `${rec(f.topFoe)} against ${f.topFoe.name}. At this point it’s less a rivalry, more a lease.`]);
  if (f.recentWins >= 7 && f.recentLen >= 8) addS('hot', ['Rolling right now', 'Hot hand, do not draw', 'Peaking at the right time', 'In absolutely ridiculous form'],
    [`${f.recentWins}–${f.recentLen - f.recentWins} in their last ${f.recentLen}. Nobody wants this seat assignment right now.`, `${f.recentWins} wins in the last ${f.recentLen}. Whatever they’re eating before games, bottle it.`]);

  // ---- Weaknesses
  if (f.bottom(f.winPlace) && f.inRanked) addW('lose', ['Loses. A lot.', 'The record is a confession', 'On the wrong side of the ledger', 'A reliable source of other people’s wins', 'Generous to a fault'],
    [`${f.record}, ${f.worst(f.winPlace)} of ${f.n} on win rate. ${m.games} games is well past the point where “bad cards” holds up in court.`, `${f.record}, ${f.worst(f.winPlace)} of ${f.n}. The losses aren’t a slump anymore, they’re a body of work.`, `${f.worst(f.winPlace)} of ${f.n} at ${f.record}. Opponents pencil them in as a win and the pencil is rarely wrong.`]);
  if (f.bottom(f.eloPlace) && f.inRanked) addW('elo-bot', ['Elo has seen enough', 'The math gave up', 'Rated for comedy', 'The algorithm winced'],
    [`${f.myElo} Elo, ${f.worst(f.eloPlace)} of ${f.n}. The rating system ran the numbers and filed them under “free points.”`, `${f.myElo} Elo (${f.worst(f.eloPlace)} of ${f.n}). Even the spreadsheet is being polite about it.`]);
  if (f.bottom(f.ppgPlace)) addW('ppg-bot', ['Can’t buy a bucket', 'Punchless', 'Points are a rumor', 'Allergic to the scoreboard', 'Offensively offensive'],
    [`${one(m.ppg)} a game, ${f.worst(f.ppgPlace)} of ${f.n}. Their teams panhandle for points instead of taking them.`, `${f.worst(f.ppgPlace)} of ${f.n} at ${one(m.ppg)} a game. Scoring appears to be optional and they have opted out.`]);
  if (f.bottom(f.defPlace)) addW('def-bot', ['A turnstile', 'Defense is optional, apparently', 'Too easy to score on', 'The welcome mat', 'Hospitality, defensively'],
    [`Opponents hang ${one(f.allowedMe)} a game on them, ${f.worst(f.defPlace)} of ${f.n}. This is where the wheels come off.`, `${one(f.allowedMe)} allowed a game, ${f.worst(f.defPlace)} of ${f.n}. Guarding them is less defense, more valet parking for points.`]);
  if (m.avgSynergy <= -0.4 || (f.bottom(f.synPlace) && m.avgSynergy < 0)) addW('syn-bot', ['An anchor, and not the good kind', 'Teams get worse on contact', 'Lowers the ceiling', 'A partnership tax', 'A built-in handicap'],
    [`Lineups with ${f.name} finish ${one(-m.avgSynergy)} points a game below projection. Looks fine on paper, costs you at the table.`, `${one(-m.avgSynergy)} points a game worse than expected with ${f.name} aboard. Partners draw the short straw and know it.`]);
  if (f.worstLoss >= 9) addW('blowout-loss', ['Gets run off the floor', 'Has been housed', 'No bottom to the bad nights', 'Owns a crater', 'Gets taken to the woodshed', 'Has been left for dead', 'Knows what a blowout feels like'],
    [`On the business end of a ${f.worstLoss}-point demolition${f.blowoutLosses >= 3 ? ` and ${f.blowoutLosses} blowout losses (8+) in total` : ''}. It happens, and it happens loudly.`, `Took a ${f.worstLoss}-point beating once${f.blowoutLosses >= 3 ? ` — one of ${f.blowoutLosses} such routs` : ''}. Some nights the kindest thing is a mercy rule.`]);
  if (f.onePointLosses >= 3 && f.onePointLosses > f.onePointWins) addW('choke', ['Chokes at the wire', 'Can’t close', 'Folds at 9–9', 'Allergic to the finish line'],
    [`${f.onePointLosses} losses by a single point. Gets to the doorstep and leaves the keys inside.`, `${f.onePointLosses} one-point losses. Great at everything except the part where you win.`]);
  if (f.bottom(f.ipPlace) && m.idiotPoints > 0) addW('ip-bot', ['A walking idiot-point generator', 'Self-inflicted wounds', 'Their own worst enemy', 'Chaos agent', 'The call is coming from inside the house'],
    [`${m.idiotPoints} idiot points, ${m.idiotPpg.toFixed(2)} a game — ${f.worst(f.ipPlace)} of ${f.n}. Every one of those was a decision.`, `${m.idiotPpg.toFixed(2)} idiot points a game, ${f.worst(f.ipPlace)} of ${f.n}. Opponents barely need to show up; they’re outnumbered by the mistakes.`]);
  if (m.longestLossStreak >= 5 && m.longestLossStreak >= m.longestWinStreak) addW('streak-loss', ['Spirals', 'When it goes, it really goes', 'Bad runs turn into bad months', 'No parachute'],
    [`${article(m.longestLossStreak)} ${m.longestLossStreak}-game losing streak on the books. When it turns, it stays turned.`, `Once dropped ${m.longestLossStreak} in a row. The wheels don’t come off, they roll into the next county.`]);
  if (f.badPartner) addW('bad-partner', [`A dead end with ${f.badPartner.name}`, `${f.badPartner.name} is not the answer`, `Zero chemistry with ${f.badPartner.name}`, `${f.badPartner.name} deserves better`],
    [`${rec(f.badPartner)} together (${pct(f.badPartner.winPct)}). That pairing needs to enter witness protection.`, `${pct(f.badPartner.winPct)} (${rec(f.badPartner)}) with ${f.badPartner.name}. Two people making each other measurably worse, on video.`]);
  if (f.nemesis) addW('nemesis', [`${f.nemesis.name} owns them`, `Haunted by ${f.nemesis.name}`, `${f.nemesis.name} is a brick wall`, `No answer for ${f.nemesis.name}`],
    [`${rec(f.nemesis)} in those games. Stopped being a coincidence a long time ago.`, `${rec(f.nemesis)} versus ${f.nemesis.name}. That’s not a matchup, it’s a recurring nightmare with a name.`]);
  if (f.recentWins <= 3 && f.recentLen >= 8) addW('cold', ['Ice cold right now', 'In a full slump', 'Off the boil', 'Stuck in the mud'],
    [`${f.recentWins}–${f.recentLen - f.recentWins} in their last ${f.recentLen}. Whatever’s broken is still broken.`, `${f.recentWins} wins in the last ${f.recentLen}. The form slump has unpacked and put up curtains.`]);

  // Always say something on both sides.
  if (!S.length) {
    const b = [[f.winPlace, `a ${pct(m.winPct)} win rate`], [f.ppgPlace, `${one(m.ppg)} points a game`], [f.defPlace, `${one(f.allowedMe)} allowed a game`]].sort((a, c) => a[0] - c[0])[0];
    addS('fb-strength', ['Keeps showing up', 'Puts in the hours', 'Always at the table', 'Refuses to quit'],
      [`${m.games} games deep, and their standout number is ${b[1]} (${ordinal(b[0])} of ${f.n}). Something to build a legend on. Eventually.`, `${m.games} games in. Best thing on the sheet is ${b[1]} (${ordinal(b[0])} of ${f.n}). Hey, it’s a start.`]);
  }
  if (!W.length) {
    const w = [[f.winPlace, 'win rate'], [f.ppgPlace, 'scoring'], [f.defPlace, 'points allowed'], [f.ipPlace, 'discipline']].sort((a, c) => c[0] - a[0])[0];
    addW('fb-weak', ['No real hole', 'Nothing to pick at', 'Annoyingly complete', 'No soft spot to find'],
      [`Nothing here is bad. The nearest thing to a flaw is ${w[1]}, ${ordinal(w[0])} of ${f.n} — and bringing it up is just jealousy.`, `Genuinely hard to roast. The closest thing to a weakness is ${w[1]} (${ordinal(w[0])} of ${f.n}), which is barely an insult.`]);
  }

  return { S, W };
}

export function playerBlurb(league, key, format) {
  const games = league.games.filter((g) => g.format === format);
  const rows = leaderboard(games, { isRanked: rankedIn(league, null) });
  if (!rows.find((r) => r.key === key && r.games >= MIN_GAMES)) return null;

  const perTeam = format / 2;
  const allowed = (r) => r.pointsAgainst / r.games / perTeam;
  const elo = computeElo(games);
  const pairs = pairStats(games);

  // Per-player per-game results, in one pass, for the obscure callouts.
  const perGameByKey = new Map();
  for (const g of sortGames(games)) {
    for (const seat of g.players) {
      const k = seat.player_id ?? GUEST;
      const [ours, theirs] = seat.team === 'A' ? [g.team_a_points, g.team_b_points] : [g.team_b_points, g.team_a_points];
      if (!perGameByKey.has(k)) perGameByKey.set(k, []);
      perGameByKey.get(k).push({ diff: ours - theirs, won: ours > theirs });
    }
  }

  const rankedField = rows.filter((r) => r.rank !== null && r.games >= MIN_GAMES);
  const rankedCount = rankedField.length;

  const factsFor = (pr) => {
    const inRanked = pr.rank !== null;
    const field = inRanked ? rankedField : [...rankedField, pr];
    const n = field.length;
    const high = (val, arr) => 1 + arr.filter((v) => v > val).length;
    const low = (val, arr) => 1 + arr.filter((v) => v < val).length;
    const winPlace = high(pr.winPct, field.map((r) => r.winPct));
    const ppgPlace = high(pr.ppg, field.map((r) => r.ppg));
    const defPlace = low(allowed(pr), field.map(allowed));
    const ipPlace = low(pr.idiotPpg, field.map((r) => r.idiotPpg));
    const synPlace = high(pr.avgSynergy, field.map((r) => r.avgSynergy));
    const sosPlace = high(pr.sos, field.map((r) => r.sos));
    const eloPlace = 1 + field.filter((r) => (elo.get(r.key) ?? 1000) > (elo.get(pr.key) ?? 1000)).length;
    const gamesPlace = high(pr.games, field.map((r) => r.games));
    const top = (p) => p <= Math.max(2, Math.round(n / 4));
    const bottom = (p) => p > n - Math.max(2, Math.round(n / 4));
    const best = (p) => (p === 1 ? 'best' : `${ordinal(p)} best`);
    const worst = (p) => (p === n ? 'worst' : `${ordinal(n + 1 - p)} worst`);

    let tier = 'middle';
    if (pr.rank === 1) tier = 'champ';
    else if (inRanked && top(winPlace)) tier = 'contender';
    else if (inRanked && bottom(winPlace)) tier = 'cellar';

    const mineList = (map) => [...map]
      .filter(([id, s]) => id.startsWith(`${pr.key}|`) && s.games >= MIN_PAIR_GAMES)
      .map(([id, s]) => ({ key: id.split('|')[1] === GUEST ? GUEST : Number(id.split('|')[1]), name: playerName(league, id.split('|')[1] === GUEST ? GUEST : Number(id.split('|')[1])), ...s }))
      .filter((p) => p.key !== GUEST);
    const partners = mineList(pairs.partners).sort((a, b) => b.winPct - a.winPct);
    const foes = mineList(pairs.opponents).sort((a, b) => b.winPct - a.winPct);
    const topPartner = partners.length && partners[0].winPct >= 0.6 ? partners[0] : null;
    const topFoe = foes.length && foes[0].winPct >= 0.65 ? foes[0] : null;
    const badPartner = partners.length >= 2 ? [...partners].reverse().find((p) => p.games >= MIN_CRITIC_GAMES && p.winPct <= 0.4) ?? null : null;
    const nemesis = [...foes].reverse().find((fo) => fo.games >= MIN_CRITIC_GAMES && fo.winPct <= 0.35) ?? null;

    const pg = perGameByKey.get(pr.key) ?? [];
    const biggestWin = Math.max(0, ...pg.filter((x) => x.won).map((x) => x.diff));
    const worstLoss = Math.max(0, ...pg.filter((x) => !x.won).map((x) => -x.diff));
    const onePointWins = pg.filter((x) => x.won && x.diff === 1).length;
    const onePointLosses = pg.filter((x) => !x.won && x.diff === -1).length;
    const blowoutWins = pg.filter((x) => x.won && x.diff >= 8).length;
    const blowoutLosses = pg.filter((x) => !x.won && x.diff <= -8).length;
    const recent = pg.slice(-10);

    return {
      key: pr.key, me: pr, inRanked, n, tier,
      winPlace, ppgPlace, defPlace, ipPlace, synPlace, sosPlace, eloPlace, gamesPlace,
      top, bottom, best, worst,
      myElo: Math.round(elo.get(pr.key) ?? 1000),
      allowedMe: allowed(pr),
      topPartner, topFoe, badPartner, nemesis,
      biggestWin, worstLoss, onePointWins, onePointLosses, blowoutWins, blowoutLosses,
      recentLen: recent.length, recentWins: recent.filter((x) => x.won).length,
      name: playerName(league, pr.key),
      record: `${pr.wins}–${pr.losses} (${pct(pr.winPct)})`,
      g: `${pr.games} ${format}-handed games`,
      where: inRanked ? `${ordinal(pr.rank)} of ${rankedCount}` : `${ordinal(winPlace)} of ${n} by win rate`,
    };
  };

  // Work out every qualifying player together, in a stable order, so phrasings
  // can be hand out round-robin within each cohort.
  const everyone = rows
    .filter((r) => r.games >= MIN_GAMES)
    .map((pr) => {
      const f = factsFor(pr);
      const { S, W } = buildTraits(f);
      return { key: pr.key, f, S, W };
    })
    .sort((a, b) => a.f.winPlace - b.f.winPlace || String(a.key).localeCompare(String(b.key)));

  const me = everyone.find((e) => e.key === key);
  if (!me) return null;

  // Tier cohort: this player's position among same-tier players.
  const tierPeers = everyone.filter((e) => e.f.tier === me.f.tier).map((e) => e.key);
  const tierIdx = tierPeers.indexOf(key);
  const pickTier = (pool) => pool[tierIdx % pool.length];

  const epithet = pickTier(EPITHET[me.f.tier]);
  let intro = pickTier(INTRO[me.f.tier])(me.f, epithet);
  if (!me.f.inRanked) intro += ' Their book is closed, but the numbers are forever.';
  const hotTake = pickTier(HOTTAKE[me.f.tier]);

  // Trait cohorts: players sharing a trait id each get a different variant.
  const assign = (sel) => me[sel].map((t) => {
    const peers = everyone.filter((e) => e[sel].some((x) => x.id === t.id)).map((e) => e.key);
    const idx = peers.indexOf(key);
    return { label: t.labels[idx % t.labels.length], detail: t.details[idx % t.details.length] };
  }).slice(0, MAX_TRAITS);

  return { intro, epithet, hotTake, strengths: assign('S'), weaknesses: assign('W') };
}
