/**
 * Règles de score de Skull King (livret officiel FR, p. 14-20 et 25-26).
 * Module pur, sans React : importé par l'app et par les tests unitaires.
 */

export const VARIANTS = [
  { id: "classic", name: "Classique", desc: "10 manches · 1 → 10", seq: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  { id: "even", name: "Pas d'impair", desc: "5 manches · 2 → 10", seq: [2, 4, 6, 8, 10] },
  { id: "combat", name: "Prêt au combat", desc: "5 manches · 6 → 10", seq: [6, 7, 8, 9, 10] },
  { id: "eclair", name: "Attaque éclair", desc: "5 manches · 5 cartes", seq: [5, 5, 5, 5, 5] },
  { id: "barrage", name: "Tir de barrage", desc: "10 manches · 10 cartes", seq: Array(10).fill(10) },
  { id: "tourbillon", name: "Tourbillon", desc: "5 manches · 9 → 1", seq: [9, 7, 5, 3, 1] },
];

/**
 * Ce qui exige d'avoir gagné au moins un pli : captures, 14 et pouvoirs de pirate (mise du Flambeur, pari modifié par Harry).
 * L'alliance Butin n'en fait pas partie : celui qui pose le Butin s'allie au gagnant du pli, il peut donc n'en avoir aucun.
 */
export const TRICK_BONUS = {
  b14c: 0, b14n: false, mermaid: 0, pirate: 0, skc: false, wager: 0, harry: null,
  seven: 0, eight: 0, second: 0, locker: 0,
};

/** Extension Skull King (PDF officiel) : points des cartes additionnelles. */
export const SEVEN_PENALTY = 5;
export const EIGHT_BONUS = 5;
export const SECOND_BONUS = 30;
export const LOCKER_BONUS_PER_LEVIATHAN = 20;
/** Cartes ajoutées à la pioche : 12 cartes de couleur, joker 15, Mary Throne, Dernière salve, Supplice, Raie, Casier. */
export const EXPANSION_DECK_CARDS = 18;
/** Un 7 et un 8 par couleur, noir compris : 4 de chaque au plus. */
export const EXPANSION_COLOR_CARDS_MAX = 4;
export const LEVIATHANS_MAX = 3;
/** 5 pirates + Tigresse + Mary Throne en jeu avec l'extension. */
export const PIRATES_MAX = 6;
export const PIRATES_MAX_WITH_EXPANSION = 7;

/** Plis perdus de la manche (extension Léviathans) : une seule carte de chaque, donc au plus 1 pli chacun. */
export const NO_LOSS = { kraken: false, whale: false };

/**
 * Harry le Géant : `harry` vaut null si le joueur n'a pas la carte, sinon −1, 0 ou +1 (ajustement choisi).
 * Pari retenu pour le score : la mise ajustée de ±1 après le dernier pli.
 */
export const effectiveBet = (e, cards) => Math.min(cards, Math.max(0, e.bet + (e.harry ?? 0)));
export const hasHarry = (e) => e.harry != null;

/** Carte unique : donner Harry à un joueur (valeur −1/0/+1) la retire à tous les autres ; null la rend. */
export const assignHarry = (entries, pid, value) =>
  Object.fromEntries(Object.entries(entries).map(([id, e]) => [id, { ...e, harry: id === pid ? value : null }]));
export const newEntry = () => ({ bet: 0, tricks: 0, ...TRICK_BONUS, loot: 0, cannon: false });
export const freshEntries = (players) => Object.fromEntries(players.map((p) => [p.id, newEntry()]));

/** Séquence de cartes par manche, plafonnée par la taille de la pioche (7-8 joueurs). */
export function roundSequence(settings, nPlayers) {
  const v = VARIANTS.find((x) => x.id === settings.variant) ?? VARIANTS[0];
  const deck = 70 + (settings.loot ? 2 : 0) + (settings.leviathans ? 2 : 0) + (settings.expansion ? EXPANSION_DECK_CARDS : 0);
  const cap = Math.floor(deck / Math.max(nPlayers, 1));
  return v.seq.map((c) => Math.min(c, cap));
}

/** Bonus de l'extension, valables comme les autres captures : pari réussi et au moins un pli. */
const expansionBonus = (e) =>
  (e.eight ?? 0) * EIGHT_BONUS + (e.second ?? 0) * SECOND_BONUS + (e.locker ?? 0) * LOCKER_BONUS_PER_LEVIATHAN;

/** Somme des bonus déclarés. Sans pli gagné, aucune carte n'a pu être capturée : seule l'alliance Butin peut compter. */
export const rawBonus = (e, st) =>
  (e.tricks > 0
    ? e.b14c * 10 + (e.b14n ? 20 : 0) + e.mermaid * 20 + e.pirate * 30 + (e.skc ? 40 : 0) + (st.expansion ? expansionBonus(e) : 0)
    : 0) +
  (st.loot ? e.loot * 20 : 0);

/** Les 7 de l'extension retirent des points à leur vainqueur, que le pari soit réussi ou non. */
export const sevenPenalty = (e, st) => (st.expansion && e.tricks > 0 ? -(e.seven ?? 0) * SEVEN_PENALTY : 0);

/** Nombre de plis à attribuer : les cartes, moins le pli détruit par le Kraken et celui défaussé par la Baleine blanche. */
export const expectedTricks = (cards, settings, lost = NO_LOSS) =>
  cards - (settings.leviathans ? Number(!!lost.kraken) + Number(!!lost.whale) : 0);

/** Tous les plis attribués : somme des plis = plis effectivement remportés. */
export function tricksComplete(entries, players, cards, settings, lost = NO_LOSS) {
  const sum = players.reduce((a, p) => a + (entries[p.id]?.tricks ?? 0), 0);
  return sum === expectedTricks(cards, settings, lost);
}

/** Barème officiel : Skull King (classique) ou Rascal (Chevrotine ou Boulet de canon, choisi par joueur à chaque manche) + mise du Flambeur. */
export function scoreEntry(entry, cards, st) {
  const e = st.powers ? { ...entry, bet: effectiveBet(entry, cards) } : entry;
  const diff = Math.abs(e.bet - e.tricks);
  const raw = rawBonus(e, st);
  let base = 0, bonus = 0, label = "", tone = "miss";
  if (st.scoring === "rascal") {
    if (e.cannon) {
      if (diff === 0) { base = 15 * cards; bonus = raw; label = "Boulet au but"; tone = "hit"; }
      else label = "Boulet à l’eau";
    } else {
      const f = diff === 0 ? 1 : diff === 1 ? 0.5 : 0;
      base = Math.round(10 * cards * f);
      bonus = Math.round(raw * f);
      label = diff === 0 ? "Coup direct" : diff === 1 ? "Frappe à revers" : "Échec cuisant";
      tone = diff === 0 ? "hit" : diff === 1 ? "half" : "miss";
    }
  } else if (diff === 0) {
    base = e.bet === 0 ? 10 * cards : 20 * e.bet; bonus = raw;
    label = e.bet === 0 ? "Zéro tenu !" : "Pari réussi"; tone = "hit";
  } else {
    // Pari à zéro raté : −10 × cartes, quel que soit le nombre de plis. Sinon −10 par pli d'écart.
    base = e.bet === 0 ? -10 * cards : -10 * diff;
    label = `Raté de ${diff}`;
  }
  const wager = st.powers && e.wager && e.tricks > 0 ? (diff === 0 ? e.wager : -e.wager) : 0;
  const penalty = sevenPenalty(e, st);
  return { bet: e.bet, base, bonus, raw, wager, penalty, total: base + bonus + wager + penalty, hit: diff === 0, diff, label, tone };
}
