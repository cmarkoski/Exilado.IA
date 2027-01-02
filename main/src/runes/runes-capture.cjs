'use strict';
// Only with "Read the runes from the screen" on: ONE picture per key press, with the game in front. It stays in memory,
// is used only to read the text and is never saved or sent.
const { desktopCapturer, nativeImage, screen } = require('electron');
const { gameBounds } = require('../windowing/game-place.cjs');
const { gameInShot, panelRect, readScale, inkOnPaper } = require('./runes-image.cjs');
const { readLines } = require('./runes-ocr.cjs');

// Under this the picture is one flat colour: Windows gives a black one in exclusive full screen.
const MIN_RANGE = 24;

/** The game's own area of the screen, or null when it cannot be seen. */
async function captureGame() {
  const game = gameBounds();
  if (!game) return null;
  const display = screen.getDisplayMatching(game);
  const k = display.scaleFactor || 1;
  const thumbnailSize = {
    width: Math.round(display.size.width * k),
    height: Math.round(display.size.height * k),
  };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const source =
    sources.find((s) => s.display_id === String(display.id)) ||
    (sources.length === 1 ? sources[0] : null);
  if (!source || source.thumbnail.isEmpty()) return null;
  const rect = gameInShot(game, display.bounds, source.thumbnail.getSize());
  return rect.width && rect.height ? source.thumbnail.crop(rect) : null;
}

async function readImage(image, gameHeight, layout) {
  const size = image.getSize();
  const scaled = image.resize({
    width: Math.round(size.width * readScale(gameHeight)),
    quality: 'best',
  });
  const px = Buffer.from(scaled.toBitmap());
  if (inkOnPaper(px) < MIN_RANGE) return null;
  return readLines(nativeImage.createFromBitmap(px, scaled.getSize()).toPNG(), layout);
}

/** Lines of the runeshape window; null = nothing visible there. */
function readPanel(shot) {
  const size = shot.getSize();
  return readImage(shot.crop(panelRect(size)), size.height, 'page');
}

/** The whole game, for when the window is somewhere else. Same picture, no second capture. */
function readAll(shot) {
  return readImage(shot, shot.getSize().height, 'scattered');
}

module.exports = { captureGame, readPanel, readAll };
