// Usage: node scripts/test-guided-craft.mjs  (craft guiado do Exilado.IA)
import assert from 'node:assert/strict';
// item-fixtures.mjs registra o resolvedor do upstream (imports .ts sem extensão); por isso os imports do app são dinâmicos.
import './item-fixtures.mjs';
const { parseItem } = await import('../renderer/src/parser/item-parser.ts');
const G = await import('../renderer/src/web/guided/guided-craft.ts');

const item = (rarity, names, mods = [], extra = '') =>
  parseItem(
    [
      'Item Class: Body Armours',
      `Rarity: ${rarity}`,
      ...names,
      '--------',
      'Evasion Rating: 120',
      '--------',
      'Item Level: 80',
      ...(mods.length ? ['--------', ...mods] : []),
      ...(extra ? ['--------', extra] : []),
    ].join('\n'),
  );

const life = ['{ Prefix Modifier "Hale" (Tier: 8) — Life }', '+30(25-34) to maximum Life'];
const fire = ['{ Suffix Modifier "of the Whelpling" (Tier: 7) — Elemental, Fire, Resistance }', '+20(16-20)% to Fire Resistance'];
const cold = ['{ Suffix Modifier "of the Seal" (Tier: 7) — Elemental, Cold, Resistance }', '+18(16-20)% to Cold Resistance'];
const goals = G.parseGoals('# metas\nmaximum Life\n+% to Fire Resistance\n\nto Lightning Resistance');
assert.deepEqual(goals, ['maximum life', 'to fire resistance', 'to lightning resistance']);

const normal = item('Normal', ['Sleek Jacket']);
assert.equal(G.advise(normal, goals).key, 'guided.adv.transmute');
assert.equal(G.advise(normal, []).key, 'guided.adv.noGoals');

const magic1 = item('Magic', ['Hale Sleek Jacket'], life);
assert.equal(magic1.base, 'Sleek Jacket');
assert.equal(G.advise(magic1, goals).key, 'guided.adv.augment');
const magic2 = item('Magic', ['Hale Sleek Jacket of the Whelpling'], [...life, ...fire]);
assert.equal(G.advise(magic2, goals).key, 'guided.adv.regal');
const magicMiss = item('Magic', ['Sleek Jacket of the Seal'], cold);
assert.equal(G.advise(magicMiss, goals).key, 'guided.adv.magicMiss');

const rare = item('Rare', ['Doom Shell', 'Sleek Jacket'], [...life, ...fire, ...cold]);
const adv = G.advise(rare, goals);
assert.equal(adv.key, 'guided.adv.exalt');
assert.deepEqual(adv.note, { key: 'guided.sides.free', params: { missing: 1, prefixes: 2, suffixes: 1 } });
assert.equal(G.advise(rare, goals.slice(0, 2)).key, 'guided.adv.done');
assert.equal(G.goalStatus(rare, goals)[1].line, '+20% to Fire Resistance');
const corrupted = item('Rare', ['Doom Shell', 'Sleek Jacket'], [...life], 'Corrupted');
assert.equal(G.advise(corrupted, goals).key, 'guided.adv.blocked');
const simple = parseItem('Item Class: Body Armours\nRarity: Rare\nDoom Shell\nSleek Jacket\n--------\nItem Level: 80\n--------\n+30 to maximum Life');
assert.equal(G.advise(simple, goals).key, 'guided.adv.needAdvanced');
assert.equal(G.advise(rare, goals, 6, 6).key, 'guided.adv.limit');

// Sessões: Augment renomeia o mágico sem zerar; Regal continua; outra peça guarda e depois retoma.
const s = new G.CraftSessions();
assert.equal(s.update(normal).attempts, 0);
assert.equal(s.update(magic1).attempts, 1);
assert.equal(s.update(magic2).attempts, 2);
assert.equal(s.update(rare).attempts, 3);
const other = item('Rare', ['Grim Coat', 'Sleek Jacket'], [...cold]);
assert.equal(s.update(other).attempts, 0);
assert.equal(s.resumed, false);
const back = s.update(rare);
assert.equal(back.attempts, 3);
assert.equal(s.resumed, true);
assert.equal(s.update(rare).attempts, 3, 'copiar de novo sem mudar não conta');
const restored = G.CraftSessions.from(JSON.parse(JSON.stringify(s)));
assert.equal(restored.current.attempts, 3);
assert.equal(restored.saved.size, 1);

console.log('craft guiado: ok');
