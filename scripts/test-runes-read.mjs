// Usage: npm run test:runes-read
// The picture is drawn for this test (names on an imitation page, already in grey), not a game screenshot.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    /^\.\.?\//.test(spec) && !path.extname(spec) && ctx.parentURL?.endsWith('.ts')
      ? next(spec + '.ts', ctx)
      : next(spec, ctx),
});
const require = createRequire(import.meta.url);
const img = require('../main/src/runes/runes-image.cjs');
const ocr = require('../main/src/runes/runes-ocr.cjs');
const rn = await import('../renderer/src/web/runes/runes-logic.ts');

const root = path.resolve(import.meta.dirname, '..');
let errors = 0;
let checked = 0;
const same = (a, b, msg) => {
  checked++;
  if (JSON.stringify(a) !== JSON.stringify(b) && ++errors)
    console.log(`ERRO: ${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
};

// --- where the window is ---
const screen = { x: 0, y: 0, width: 1920, height: 1080 };
same(img.gameInShot(screen, screen, { width: 1920, height: 1080 }), screen, 'jogo na tela toda');
same(
  img.gameInShot(
    { x: 1920, y: 0, width: 1280, height: 720 },
    { x: 1920, y: 0, width: 1280, height: 720 },
    { width: 2560, height: 1440 },
  ),
  { x: 0, y: 0, width: 2560, height: 1440 },
  'segundo monitor com escala de 200%',
);
same(
  img.gameInShot({ x: -50, y: 900, width: 800, height: 600 }, screen, {
    width: 1920,
    height: 1080,
  }),
  { x: 0, y: 900, width: 800, height: 180 },
  'janela saindo da tela',
);
same(
  img.panelRect({ width: 1920, height: 1080 }),
  { x: 0, y: 108, width: 543, height: 918 },
  'janela das runas em 1080p',
);
same(
  [720, 1080, 1440, 2160, 4320, 0].map(img.readScale),
  [3, 2, 1.5, 1, 1, 1],
  'aumento por resolução',
);

// --- ink and paper get the full range ---
const ink = [20, 24, 30, 255];
const paper = [120, 150, 170, 255];
const px = Buffer.from([...Array(1900).fill(paper), ...Array(100).fill(ink)].flat());
same(img.inkOnPaper(px), 140, 'contraste');
same([px[0], px[1990 * 4]], [255, 0], 'papel branco e letra preta');
same(
  img.inkOnPaper(Buffer.alloc(400, 0)),
  0,
  'imagem preta (tela cheia exclusiva) não tem contraste',
);

// --- text to rewards ---
const defs = JSON.parse(
  fs.readFileSync(path.join(root, 'renderer/public/data/runeshape-rewards.json'), 'utf8'),
).rewards;
const price = {
  'Perfect Flux': 30,
  'Divine Orb': 1,
  'Chaos Orb': 0.05,
  'Exalted Orb': 0.003,
  'Greater Orb of Augmentation': 0.002,
  'Orb of Augmentation': 0.001,
  'Uncut Skill Gem (Level 19)': 0.03,
  'Uncut Skill Gem (Level 20)': 0.4,
};
const rows = rn.buildRows(defs, [
  ...Object.entries(price).map(([name, div]) => ({
    name,
    cat: defs.find((d) => d.name === name)?.cat ?? 'Currency',
    div,
    image: '',
  })),
  { name: 'New League Orb', cat: 'Currency', div: 2, image: '' },
]);
const pt = {
  'Chaos Orb': 'Orbe do Caos',
  'Divine Orb': 'Orbe Divino',
  'Orb of Annulment': 'Orbe de Anulação',
};
const read = (lines) =>
  rn.picksFromLines(lines, rows, (en) => pt[en] ?? en).map((p) => `${p.qty} ${p.name}`);

same(
  read(['1x Exalted Orb', '1x Perfect Flux']),
  ['1 Perfect Flux', '1 Exalted Orb'],
  'mais valiosa primeiro',
);
same(
  read(['3x Greater Orb of Augmentation']),
  ['3 Greater Orb of Augmentation'],
  'o nome maior vence o que está dentro dele',
);
same(
  read(['3x Greater Orb of', 'Augmentation']),
  ['3 Greater Orb of Augmentation'],
  'nome em duas linhas',
);
same(
  read(['2x Chaos 0rb', '1x WardingR une of Disintegration', '1x Perfect F1ux']),
  ['1 Perfect Flux', '2 Chaos Orb', '1 Warding Rune of Disintegration'],
  'letras trocadas e espaço fora do lugar',
);
same(read(['1x Uncut SkillGem (Level 20)']), ['1 Uncut Skill Gem (Level 20)'], 'palavras grudadas');
same(
  read(['Uncut Skill Gem (Level 19)']),
  ['1 Uncut Skill Gem (Level 19)'],
  'nível 19 não vira 20',
);
same(read(['Uncut Skill Gem (Level 13)']), [], 'nível fora da lista não vira outro');
same(
  read(['Divine Orb x3', '@ 10x Chaos Orb']),
  ['1 Divine Orb', '10 Chaos Orb'],
  'quantidade só antes do nome; sujeira do ícone ignorada',
);
same(
  read(['3x Orbe do Caos', '1x Orbe de Anula¢io']),
  ['3 Chaos Orb', '1 Orb of Annulment'],
  'jogo em português, acentos mal lidos',
);
same(
  read(['2x New League Orb']),
  ['2 New League Orb'],
  'recompensa nova, fora da lista, mas com preço',
);
same(read(['1x Chaos Orb', '3x Chaos Orb']), ['3 Chaos Orb'], 'repetida: fica a maior quantidade');
same(
  read(['Runeshape Combinations', 'Reward', 'Combine', '']),
  [],
  'textos da janela não são recompensa',
);
same(
  rn.picksFromLines(
    defs.slice(0, 40).map((d) => d.name),
    rows,
  ).length,
  rn.MAX_PICKS,
  'no máximo as que cabem na comparação',
);
// Every known name must come back as itself.
for (const d of defs)
  same(rn.picksFromLines([`2x ${d.name}`], rows), [{ name: d.name, qty: 2 }], 'nome da lista');

// --- the real reader, offline ---
try {
  const lines = await ocr.readLines(
    fs.readFileSync(path.join(root, 'scripts/fixtures/runes-panel.png')),
  );
  same(
    rn
      .picksFromLines(lines, rows)
      .map((p) => `${p.qty} ${p.name}`)
      .sort(),
    [
      "1 Hinekora's Lock",
      "1 Olroth's Saga",
      '1 Perfect Flux',
      '1 Uncut Skill Gem (Level 19)',
      '1 Warding Rune of Disintegration',
      '10 Exalted Orb',
      '2 Chaos Orb',
      '3 Greater Orb of Augmentation',
    ],
    `leitura da imagem (${JSON.stringify(lines)})`,
  );
} finally {
  await ocr.stopReader();
}

if (errors) {
  console.log(`\n${errors} erro(s) em ${checked} conferências.`);
  process.exit(1);
}
console.log(`ok: ${checked} conferências`);
