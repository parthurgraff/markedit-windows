// The preview is rebuilt after every edit. Pictures and diagrams load a moment later, so a
// rebuild that started them from nothing let the text below them jump up and drop back on each
// keystroke. Instead, what is already on screen is carried into the new preview and replaced
// only once its successor is ready. This module decides which shown item goes with which new one.

/**
 * @param {string[]} shown   keys of the items now on screen, in document order
 * @param {string[]} wanted  keys of the items in the new preview, in document order
 * @param {{ allowStale?: boolean }} [options]  allowStale: when both lists are the same length,
 *   an item whose key changed keeps the shown item in the same position until its own
 *   replacement is ready (an edit in place, such as changing one diagram).
 * @returns {({ from: number, exact: boolean } | null)[]}  for each wanted item, the shown item
 *   to carry over (each shown item is used at most once), or null to start from nothing.
 */
export function pairUp(shown, wanted, { allowStale = false } = {}) {
  const free = new Map();
  shown.forEach((key, index) => {
    if (!free.has(key)) free.set(key, []);
    free.get(key).push(index);
  });
  const used = new Set();
  const pairs = wanted.map(key => {
    const from = free.get(key)?.shift();
    if (from === undefined) return null;
    used.add(from);
    return { from, exact: true };
  });
  if (allowStale && shown.length === wanted.length) {
    pairs.forEach((pair, index) => {
      if (pair === null && !used.has(index)) { pairs[index] = { from: index, exact: false }; used.add(index); }
    });
  }
  return pairs;
}
