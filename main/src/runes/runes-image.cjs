'use strict';
// Pure pixel work, tested by `npm run test:runes-read`.

// The game's runeshape window (a page with black names on light paper) as fractions of the game height, from the game's left edge.
const PANEL = { x: 0, y: 1 / 10, width: 1 / 8 + 17 / 45, height: 17 / 20 };

// Tesseract reads best with capitals around 30 px; the game draws them around 1/75 of its height.
const TARGET_HEIGHT = 2160;
const MAX_SCALE = 3;

const clampRect = (r, size) => {
  const x = Math.max(0, Math.min(Math.round(r.x), size.width));
  const y = Math.max(0, Math.min(Math.round(r.y), size.height));
  return {
    x,
    y,
    width: Math.max(0, Math.min(Math.round(r.width), size.width - x)),
    height: Math.max(0, Math.min(Math.round(r.height), size.height - y)),
  };
};

/** Game window inside the picture of its screen. `game` and `display` share one unit; the picture may use another. */
function gameInShot(game, display, shot) {
  const k = shot.width / display.width;
  return clampRect(
    {
      x: (game.x - display.x) * k,
      y: (game.y - display.y) * k,
      width: game.width * k,
      height: game.height * k,
    },
    shot,
  );
}

function panelRect(game) {
  const h = game.height;
  return clampRect(
    { x: h * PANEL.x, y: h * PANEL.y, width: h * PANEL.width, height: h * PANEL.height },
    { width: game.width, height: h },
  );
}

const readScale = (gameHeight) =>
  gameHeight > 0 ? Math.max(1, Math.min(MAX_SCALE, TARGET_HEIGHT / gameHeight)) : 1;

/** BGRA to grey with the full range from ink to paper. Returns the range found, 0 = flat picture. */
function inkOnPaper(px) {
  const hist = new Uint32Array(256);
  const n = Math.floor(px.length / 4);
  // The brightest channel: brown stains on the paper fade, black ink stays.
  for (let i = 0; i < n * 4; i += 4) hist[Math.max(px[i], px[i + 1], px[i + 2])]++;
  const at = (share) => {
    let sum = 0;
    for (let v = 0; v < 256; v++) if ((sum += hist[v]) >= n * share) return v;
    return 255;
  };
  const ink = at(0.01);
  const range = at(0.99) - ink;
  for (let i = 0; i < n * 4; i += 4) {
    const v = Math.max(px[i], px[i + 1], px[i + 2]);
    px[i] =
      px[i + 1] =
      px[i + 2] =
        range > 0 ? Math.max(0, Math.min(255, Math.round(((v - ink) / range) * 255))) : 255;
    px[i + 3] = 255;
  }
  return range;
}

module.exports = { gameInShot, panelRect, readScale, inkOnPaper };
