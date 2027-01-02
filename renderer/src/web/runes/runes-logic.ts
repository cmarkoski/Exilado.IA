// Pure logic, tested by `npm run test:runes`.
import { plainText } from '../background/plain-text';

export interface RewardDef {
  name: string;
  cat: string;
  qty: number[];
}

export interface PriceLine {
  name: string;
  cat: string;
  div: number;
  image: string;
}

export interface RewardRow {
  name: string;
  cat: string;
  qty: number[];
  // Divine; null = no price in this league.
  div: number | null;
  image: string;
  // false = another item of the same categories, shown only in searches.
  known: boolean;
}

export interface Pick {
  name: string;
  qty: number;
}

export interface PickTotal extends Pick {
  row: RewardRow | null;
  unit: number | null;
  total: number | null;
}

export const MAX_QTY = 999;
export const MAX_PICKS = 8;

export function clampQty(n: unknown): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v >= 1 ? Math.min(v, MAX_QTY) : 1;
}

// As the game writes it: "3x Name", "3 x aug", "x3 aug", "aug x3" or "aug" (quantity 1).
export function parseQuick(input: string): { qty: number; text: string } {
  const s = String(input ?? '').trim().replace(/\s+/g, ' ');
  const lead = /^(\d{1,3})\s*[x×*]?\s+(.*)$/i.exec(s) ?? /^(\d{1,3})[x×*](.*)$/i.exec(s) ?? /^[x×*]\s*(\d{1,3})\s+(.*)$/i.exec(s);
  if (lead) return { qty: clampQty(lead[1]), text: lead[2].trim() };
  const tail = /^(.*?)\s+[x×*]\s*(\d{1,3})$/i.exec(s);
  if (tail) return { qty: clampQty(tail[2]), text: tail[1].trim() };
  return { qty: 1, text: s };
}

const key = (cat: string, name: string): string => `${cat}\n${name.toLowerCase()}`;

// Other priced items of the same categories follow (known: false), so a reward missing from the list can still be found.
export function buildRows(defs: readonly RewardDef[], lines: readonly PriceLine[]): RewardRow[] {
  const priced = new Map<string, PriceLine>();
  for (const l of lines) if (Number.isFinite(l.div) && l.div > 0) priced.set(key(l.cat, l.name), l);
  const seen = new Set<string>();
  const rows: RewardRow[] = [];
  for (const d of defs) {
    const k = key(d.cat, d.name);
    if (seen.has(k)) continue;
    seen.add(k);
    const p = priced.get(k);
    rows.push({ name: d.name, cat: d.cat, qty: [...d.qty], div: p ? p.div : null, image: p?.image ?? '', known: true });
  }
  const cats = new Set(defs.map((d) => d.cat));
  for (const [k, p] of priced) {
    if (seen.has(k) || !cats.has(p.cat)) continue;
    seen.add(k);
    rows.push({ name: p.name, cat: p.cat, qty: [1], div: p.div, image: p.image, known: false });
  }
  return rows;
}

function matches(row: RewardRow, query: string, gameName: (en: string) => string = (en) => en): boolean {
  const words = plainText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = plainText(row.name + '\n' + gameName(row.name));
  return words.every((w) => hay.includes(w));
}

// Without a search only known rewards; most expensive first, unpriced last by name.
export function visibleRows(rows: readonly RewardRow[], query: string, gameName?: (en: string) => string): RewardRow[] {
  const text = parseQuick(query).text;
  const list = text ? rows.filter((r) => matches(r, text, gameName)) : rows.filter((r) => r.known);
  return sortByUnit(list);
}

// Anything else is ambiguous ("aug" = Orb, Greater or Perfect): null, the player clicks.
export function quickMatch(rows: readonly RewardRow[], query: string, gameName: (en: string) => string = (en) => en): RewardRow | null {
  const text = parseQuick(query).text;
  if (!text) return null;
  const list = visibleRows(rows, query, gameName);
  if (list.length === 1) return list[0];
  const typed = plainText(text);
  const exact = list.find((r) => plainText(r.name) === typed || plainText(gameName(r.name)) === typed);
  if (exact) return exact;
  const known = list.filter((r) => r.known);
  return known.length === 1 ? known[0] : null;
}

function sortByUnit(rows: readonly RewardRow[]): RewardRow[] {
  return [...rows].sort((a, b) => {
    if (a.div !== null && b.div !== null) return b.div - a.div || a.name.localeCompare(b.name);
    if (a.div !== null) return -1;
    if (b.div !== null) return 1;
    if (a.known !== b.known) return a.known ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

// Oldest picks drop past MAX_PICKS.
export function addPick(picks: readonly Pick[], name: string, qty: number): Pick[] {
  const q = clampQty(qty);
  if (picks.some((p) => p.name === name)) return picks.map((p) => (p.name === name ? { name, qty: q } : p));
  return [...picks, { name, qty: q }].slice(-MAX_PICKS);
}

export function setPickQty(picks: readonly Pick[], name: string, qty: number): Pick[] {
  return picks.map((p) => (p.name === name ? { name, qty: clampQty(qty) } : p));
}

export function removePick(picks: readonly Pick[], name: string): Pick[] {
  return picks.filter((p) => p.name !== name);
}

// Known rows win over other items with the same name.
export function pickTotals(picks: readonly Pick[], rows: readonly RewardRow[]): PickTotal[] {
  const byName = new Map<string, RewardRow>();
  for (const r of rows) if (!byName.has(r.name) || (r.known && !byName.get(r.name)!.known)) byName.set(r.name, r);
  return picks.map((p) => {
    const row = byName.get(p.name) ?? null;
    const unit = row?.div ?? null;
    return { ...p, row, unit, total: unit === null ? null : unit * p.qty };
  });
}

export function bestPick(totals: readonly PickTotal[]): string | null {
  let best: PickTotal | null = null;
  for (const t of totals) if (t.total !== null && (best === null || t.total > best.total!)) best = t;
  return best ? best.name : null;
}

// `rates` = units of each currency per Divine; unknown rate = null (shown in Divine).
export function toCore(div: number | null, rates: Readonly<Record<string, number>>, core: string): number | null {
  if (div === null || !Number.isFinite(div)) return null;
  if (core === 'divine') return div;
  const rate = rates[core];
  return Number.isFinite(rate) && rate > 0 ? div * rate : null;
}

// Two significant digits under 0.01, one decimal under 100, whole numbers above.
export function formatAmount(n: number, locale: string): string {
  if (n > 0 && n < 0.01) return n.toLocaleString(locale, { maximumSignificantDigits: 2 });
  const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
  return r.toLocaleString(locale);
}

// Share of equal letters after the cheapest edits; 1 = same text.
function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (!max) return 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / max;
}

// One wrong letter in a short name, two in a usual one.
const MIN_SIMILAR = 0.84;

const wordsOf = (s: string): string[] =>
  plainText(s)
    .replace(/[\u2018\u2019`\u00b4]/g, "'")
    .replace(/¢/g, 'c') // the reader's "ç"
    .replace(/[^\p{L}\p{N}'×]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
const digitsOf = (words: readonly string[]): string =>
  words.filter((w) => /^\d+$/.test(w)).join(' ');

// "3x", "x3", "3" or "3 x" right before the name. Beyond the game's own stacks it is a misread: 1.
function qtyBefore(words: readonly string[]): number {
  const last = words.at(-1) ?? '';
  const one =
    /^(\d{1,2})[x×]?$/.exec(last) ??
    /^[x×](\d{1,2})$/.exec(last) ??
    (/^[x×]$/.test(last) ? /^(\d{1,2})$/.exec(words.at(-2) ?? '') : null);
  return one ? clampQty(one[1]) : 1;
}

interface Hit {
  row: RewardRow;
  qty: number;
  score: number;
  length: number;
}

function bestHit(
  words: readonly string[],
  names: readonly { row: RewardRow; words: string[] }[],
): Hit | null {
  let best: Hit | null = null;
  for (const { row, words: name } of names) {
    // One word more or less: the reader sometimes splits or joins them.
    for (const size of [name.length, name.length + 1, name.length - 1])
      for (let at = 0; size > 0 && at + size <= words.length; at++) {
        const part = words.slice(at, at + size);
        // "Level 19" read as "Level 20" is another item, not a misread letter.
        if (digitsOf(part) !== digitsOf(name)) continue;
        const score = similarity(part.join(' '), name.join(' '));
        if (score < MIN_SIMILAR) continue;
        // "Orb of Augmentation" is inside "Greater Orb of Augmentation": the longer name wins.
        const length = name.join(' ').length;
        if (!best || length * score > best.length * best.score)
          best = { row, qty: qtyBefore(words.slice(0, at)), score, length };
      }
  }
  return best;
}

// Rewards named in the text read from the screen, each once with its biggest amount, the most valuable first.
// `gameName` gives the Portuguese names: the game may run in either language.
export function picksFromLines(
  lines: readonly string[],
  rows: readonly RewardRow[],
  gameName: (en: string) => string = (en) => en,
): Pick[] {
  const names: { row: RewardRow; words: string[] }[] = [];
  for (const row of rows)
    for (const n of new Set([row.name, gameName(row.name)])) names.push({ row, words: wordsOf(n) });
  const text = lines.map(wordsOf);
  const found = new Map<string, number>();
  for (let i = 0; i < text.length; i++) {
    const own = bestHit(text[i], names);
    // A long name takes two lines; only a longer name than each line has alone counts.
    const both = i + 1 < text.length ? bestHit([...text[i], ...text[i + 1]], names) : null;
    const next = both ? bestHit(text[i + 1], names) : null;
    const wrapped = !!both && both.length > Math.max(own?.length ?? 0, next?.length ?? 0);
    const hit = wrapped ? both : own;
    if (!hit) continue;
    found.set(hit.row.name, Math.max(hit.qty, found.get(hit.row.name) ?? 0));
    if (wrapped) i++;
  }
  const picks = [...found].map(([name, qty]) => ({ name, qty }));
  const worth = new Map(pickTotals(picks, rows).map((t) => [t.name, t.total ?? -1]));
  return picks.sort((a, b) => worth.get(b.name)! - worth.get(a.name)!).slice(0, MAX_PICKS);
}
