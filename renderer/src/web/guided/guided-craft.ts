// Craft guiado (Exilado.IA): diz a próxima moeda a usar na peça copiada, comparando com as metas do jogador.
// Lógica pura (sem Angular), testada em scripts/test-guided-craft.mjs. Porte do "Guia do Exilado" em Python do Markoski.
import type { ItemMod, ModPart, ParsedItem } from '../../parser/item-parser';

export interface GuidedAdvice {
  /** Chave de tradução (guided.adv.*) e parâmetros. */
  key: string;
  params?: Record<string, string | number>;
  /** Observação extra sobre as vagas livres (guided.sides.*), quando faz sentido. */
  note?: { key: string; params?: Record<string, string | number> };
}

export interface GoalStatus {
  goal: string;
  /** Linha do item que atende a meta, se houver. */
  line: string | null;
}

const CRAFTABLE = new Set(['Normal', 'Magic', 'Rare']);
const RANK: Record<string, number> = { Normal: 0, Magic: 1, Rare: 2 };

export function lineText(parts: ModPart[]): string {
  return parts.map((p) => p.text ?? p.shown ?? (p.value !== undefined ? String(p.value) : '')).join('');
}

function explicitMods(item: ParsedItem): ItemMod[] {
  return item.mods.filter((m) => m.kind === 'prefix' || m.kind === 'suffix' || (m.kind === 'desecrated' && m.origin === 'desecrated'));
}

/** Texto sem números, sinais e pontuação, para comparar "+45 to maximum Life" com a meta "maximum life". */
export function plain(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\([^)]*\d[^)]*\)/g, ' ')
    .replace(/[\d.,%+#-]+/g, ' ')
    .replace(/[^a-z' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** Metas em texto livre, uma por linha; linhas vazias e comentários (#) são ignorados. */
export function parseGoals(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => plain(l).trim())
    .filter(Boolean);
}

export function matchesGoal(line: string, goal: string): boolean {
  return plain(line).includes(` ${goal} `);
}

export function goalStatus(item: ParsedItem, goals: string[]): GoalStatus[] {
  const lines = explicitMods(item).flatMap((m) => m.lines.map(lineText));
  return goals.map((goal) => ({ goal, line: lines.find((l) => matchesGoal(l, goal)) ?? null }));
}

function unrevealed(mod: ItemMod): boolean {
  return mod.origin === 'desecrated' && mod.lines.some((parts) => /unrevealed/i.test(lineText(parts)));
}

function sidesNote(item: ParsedItem, missing: number): GuidedAdvice['note'] {
  const prefixes = item.mods.filter((m) => m.kind === 'prefix').length;
  const suffixes = item.mods.filter((m) => m.kind === 'suffix').length;
  if (prefixes >= 3) return { key: 'guided.sides.prefixFull', params: { missing } };
  if (suffixes >= 3) return { key: 'guided.sides.suffixFull', params: { missing } };
  return { key: 'guided.sides.free', params: { missing, prefixes: 3 - prefixes, suffixes: 3 - suffixes } };
}

/** Próxima ação para a peça. `attempts`/`limit` (0 = sem limite) seguem o contador da sessão. */
export function advise(item: ParsedItem, goals: string[], attempts = 0, limit = 0): GuidedAdvice {
  if (!CRAFTABLE.has(item.rarity) || item.corrupted || item.mirrored || item.sanctified || item.unidentified) return { key: 'guided.adv.blocked' };
  const mods = explicitMods(item);
  if (item.rarity !== 'Normal' && !item.advanced) return { key: 'guided.adv.needAdvanced' };
  if (limit > 0 && attempts >= limit) return { key: 'guided.adv.limit', params: { n: attempts } };
  if (mods.some(unrevealed)) return { key: 'guided.adv.reveal' };
  if (!goals.length) return { key: 'guided.adv.noGoals' };
  if (item.rarity === 'Normal') return { key: 'guided.adv.transmute' };
  const status = goalStatus(item, goals);
  const hits = status.filter((s) => s.line).length;
  if (!hits) return { key: item.rarity === 'Magic' ? 'guided.adv.magicMiss' : 'guided.adv.rareMiss' };
  if (item.rarity === 'Magic') return { key: mods.length <= 1 ? 'guided.adv.augment' : 'guided.adv.regal' };
  const missing = status.length - hits;
  if (!missing) return { key: 'guided.adv.done' };
  if (mods.length >= 6) return { key: 'guided.adv.full', params: { missing } };
  return { key: 'guided.adv.exalt', note: sidesNote(item, missing) };
}

/** O que identifica a mesma peça durante o craft (o nome do mágico muda a cada Augment). */
export function craftIdentity(item: ParsedItem): string {
  const base = item.rarity === 'Rare' ? `${item.name}|${item.base}` : item.base || item.name;
  return [item.itemClass, item.rarity === 'Rare' ? 'rare' : 'low', base, item.itemLevel ?? ''].join('|');
}

/** A peça copiada continua o mesmo craft? Subir a raridade (Transmute, Regal) continua; descer ou trocar de peça, não. */
export function sameCraft(old: ParsedItem, next: ParsedItem): boolean {
  if (old.itemClass !== next.itemClass || old.itemLevel !== next.itemLevel) return false;
  const a = RANK[old.rarity];
  const b = RANK[next.rarity];
  if (a === undefined || b === undefined) return craftIdentity(old) === craftIdentity(next);
  if (b > a) return (old.base || '') === (next.base || '') || !old.base || !next.base;
  return b === a && craftIdentity(old) === craftIdentity(next);
}

export function modsSignature(item: ParsedItem): string {
  return [item.rarity, ...explicitMods(item).flatMap((m) => m.lines.map(lineText)).sort()].join('\n');
}

export interface CraftSession {
  item: ParsedItem;
  attempts: number;
}

/**
 * Sessões de craft: a peça atual e até 6 guardadas. Copiar outra peça (para ver o preço, por exemplo)
 * guarda a atual; copiar de novo a guardada retoma o contador de onde parou.
 */
export class CraftSessions {
  current: CraftSession | null = null;
  saved = new Map<string, CraftSession>();
  resumed = false;

  private readonly max: number;

  constructor(max = 6) {
    this.max = max;
  }

  update(item: ParsedItem): CraftSession {
    this.resumed = false;
    const cur = this.current;
    if (cur && !sameCraft(cur.item, item)) {
      this.saved.delete(craftIdentity(cur.item));
      this.saved.set(craftIdentity(cur.item), cur);
      while (this.saved.size > this.max) this.saved.delete(this.saved.keys().next().value as string);
      const back = this.saved.get(craftIdentity(item));
      if (back) this.saved.delete(craftIdentity(item));
      this.current = back ?? null;
      this.resumed = !!back;
    }
    const prev = this.current;
    const attempts = prev ? prev.attempts + (modsSignature(prev.item) !== modsSignature(item) ? 1 : 0) : 0;
    this.current = { item, attempts };
    return this.current;
  }

  reset(): void {
    this.current = null;
  }

  toJSON(): { current: CraftSession | null; saved: [string, CraftSession][] } {
    return { current: this.current, saved: [...this.saved] };
  }

  static from(data: unknown, max = 6): CraftSessions {
    const out = new CraftSessions(max);
    const d = data as ReturnType<CraftSessions['toJSON']> | null;
    if (d && typeof d === 'object') {
      out.current = d.current ?? null;
      if (Array.isArray(d.saved)) out.saved = new Map(d.saved);
    }
    return out;
  }
}

/** Classe do item → nome curto da lista de metas (as metas valem para a classe inteira). */
export function goalsFor(goalsByClass: Record<string, string>, itemClass: string): string[] {
  return parseGoals(goalsByClass[itemClass] ?? '');
}
