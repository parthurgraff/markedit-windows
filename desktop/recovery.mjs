// Crash recovery: while a document has unsaved changes, a copy of its text is kept
// in the app's local profile (IndexedDB). The copy is removed when the document is
// saved, replaced or closed on purpose. A copy left behind by a session that is no
// longer running is offered for restore at the next start. Nothing leaves the device.

const DATABASE = 'markedit-recovery';
const STORE = 'drafts';
const lockName = id => `markedit-session-${id}`;

const request = operation => new Promise((resolve, reject) => {
  operation.onsuccess = () => resolve(operation.result);
  operation.onerror = () => reject(operation.error);
});

// Storage backed by IndexedDB, which is shared by every MarkEdit window on this PC.
export function indexedDbStore(factory = globalThis.indexedDB) {
  let opening;
  const open = () => opening ??= new Promise((resolve, reject) => {
    const operation = factory.open(DATABASE, 1);
    operation.onupgradeneeded = () => operation.result.createObjectStore(STORE, { keyPath: 'id' });
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => { opening = undefined; reject(operation.error); };
  });
  const run = async (mode, work) => {
    const transaction = (await open()).transaction(STORE, mode);
    return request(work(transaction.objectStore(STORE)));
  };
  return {
    list: () => run('readonly', store => store.getAll()),
    put: draft => run('readwrite', store => store.put(draft)),
    remove: id => run('readwrite', store => store.delete(id)),
  };
}

// Each window holds a lock for as long as it lives; the browser releases it when the
// window closes or its process dies, which is how abandoned copies are told apart.
export function webLocks(locks = globalThis.navigator?.locks) {
  if (!locks) return null;
  return {
    hold: id => { void locks.request(lockName(id), () => new Promise(() => {})); },
    alive: async () => new Set((await locks.query()).held.map(lock => lock.name)),
  };
}

// A short label for the restore prompt: the first heading, or else the first line of text.
export function describeDraft(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const heading = lines.find(line => /^#{1,6}\s+\S/.test(line));
  const label = (heading ? heading.replace(/^#{1,6}\s+/, '').replace(/\s+#+$/, '') : lines.find(line => !/^(---|\.\.\.)$/.test(line)) || '').slice(0, 60);
  return { label, words: (text.match(/\S+/gu) || []).length };
}

export function createRecovery({ store, locks, sessionId, now = () => Date.now(), delay = 1000, maxDelay = 5000,
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id) }) {
  let timer, firstPending, latest, suspended = false, queue = Promise.resolve();
  // Writes and removals run one at a time, so a late write can never undo a removal.
  const serial = work => (queue = queue.then(work, work));
  const cancel = () => { if (timer !== undefined) clearTimer(timer); timer = undefined; firstPending = undefined; };
  const write = text => serial(() => store.put({ id: sessionId, text, updatedAt: now() })).catch(error => console.error(error));
  const erase = () => serial(() => store.remove(sessionId)).catch(error => console.error(error));

  return {
    available: Boolean(store && locks),
    start() { locks.hold(sessionId); },

    // Call on every change with the current text and whether it differs from the saved file.
    track(text, dirty) {
      latest = { text, dirty };
      if (suspended) return;
      if (!dirty || !text.trim()) { cancel(); void erase(); return; }
      const elapsed = firstPending === undefined ? 0 : now() - firstPending;
      if (timer !== undefined) clearTimer(timer);
      firstPending ??= now();
      timer = setTimer(() => { cancel(); void write(text); }, Math.max(0, Math.min(delay, maxDelay - elapsed)));
    },

    // Write immediately, for example right after restoring a copy.
    keepNow(text) { cancel(); latest = { text, dirty: true }; return write(text); },

    // The window is about to close on purpose: drop the copy first, since no code runs
    // after the native side destroys the window. resume() puts it back if closing is cancelled.
    suspend() { suspended = true; cancel(); return erase(); },
    resume() { suspended = false; if (latest) this.track(latest.text, latest.dirty); },

    // Copies whose session is gone, newest first. Empty leftovers are cleaned up.
    async orphans() {
      const alive = await locks.alive();
      const found = [];
      for (const draft of await store.list()) {
        if (draft.id === sessionId || alive.has(lockName(draft.id))) continue;
        if (typeof draft.text !== 'string' || !draft.text.trim()) { await store.remove(draft.id); continue; }
        found.push({ ...draft, ...describeDraft(draft.text) });
      }
      return found.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    discard: id => serial(() => store.remove(id)),
  };
}
