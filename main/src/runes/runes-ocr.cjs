'use strict';
// Reads text from a picture on this computer: the language file ships with the app and nothing is downloaded or saved.
const path = require('node:path');
// Exact version in package.json: 7.0.0 always loads the full core under Node, so the release leaves the "-lstm" ones out.
const { createWorker, OEM, PSM } = require('tesseract.js');

// English only: names are matched without accents, so Portuguese ones still match.
const LANG = 'eng';
const LANG_PATH = path.join(
  path.dirname(require.resolve('@tesseract.js-data/eng/package.json')),
  '4.0.0_best_int',
);
const IDLE_MS = 2 * 60 * 1000;

let worker = null;
let idleTimer = null;
let queue = Promise.resolve();

function start() {
  return createWorker(LANG, OEM.LSTM_ONLY, {
    langPath: LANG_PATH,
    cacheMethod: 'none',
    gzip: true,
    errorHandler: () => undefined,
  });
}

function stop() {
  clearTimeout(idleTimer);
  const w = worker;
  worker = null;
  return w ? w.then((x) => x.terminate()).catch(() => undefined) : Promise.resolve();
}

// 'page' = one column of text (best on the runeshape window, tested on a real one); 'scattered' = text anywhere.
const LAYOUT = { page: PSM.SINGLE_BLOCK, scattered: PSM.SPARSE_TEXT };

async function readNow(png, layout) {
  clearTimeout(idleTimer);
  worker ??= start();
  try {
    const w = await worker;
    await w.setParameters({ tessedit_pageseg_mode: LAYOUT[layout] });
    const { data } = await w.recognize(png, {}, { blocks: true, text: false });
    // Unref: the timer must not keep the app (or a test) running.
    idleTimer = setTimeout(stop, IDLE_MS);
    idleTimer.unref?.();
    return linesOf(data.blocks);
  } catch (err) {
    await stop();
    throw err;
  }
}

// Top to bottom, left to right.
function linesOf(blocks) {
  const lines = (blocks || []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines);
  return lines
    .map((l) => ({ text: String(l.text || '').trim(), y: l.bbox.y0, x: l.bbox.x0 }))
    .filter((l) => l.text)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((l) => l.text);
}

/** One picture at a time. */
function readLines(png, layout) {
  const run = queue.then(() => readNow(png, layout));
  queue = run.catch(() => undefined);
  return run;
}

module.exports = { readLines, stopReader: stop };
