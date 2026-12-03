import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecovery, describeDraft } from '../desktop/recovery.mjs';

// In-memory stand-ins for IndexedDB, Web Locks and timers.
function harness(sessionId = 'this-window') {
  const drafts = new Map(), held = new Set(), timers = new Map();
  let clock = 1000, nextTimer = 0;
  const store = {
    list: async () => [...drafts.values()],
    put: async draft => { drafts.set(draft.id, draft); },
    remove: async id => { drafts.delete(id); },
  };
  const locks = { hold: id => held.add(`markedit-session-${id}`), alive: async () => new Set(held) };
  const recovery = createRecovery({ store, locks, sessionId, now: () => clock,
    setTimer: (callback, ms) => { timers.set(++nextTimer, { callback, at: clock + ms }); return nextTimer; },
    clearTimer: id => timers.delete(id) });
  const advance = async ms => {
    clock += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= clock) { timers.delete(id); timer.callback(); }
    await new Promise(resolve => setImmediate(resolve));
  };
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return { recovery, drafts, held, timers, advance, settle, sessionId };
}

test('unsaved text is copied after a pause, and removed once it is saved', async () => {
  const { recovery, drafts, advance, settle, sessionId } = harness();
  recovery.start();
  recovery.track('# Memo\n\nDraft', true);
  assert.equal(drafts.size, 0, 'nothing is written while typing continues');
  await advance(999);
  assert.equal(drafts.size, 0);
  await advance(1);
  assert.equal(drafts.get(sessionId).text, '# Memo\n\nDraft');
  recovery.track('# Memo\n\nDraft', false);
  await settle();
  assert.equal(drafts.size, 0, 'saving removes the copy');
});

test('continuous typing still produces a copy within five seconds', async () => {
  const { recovery, drafts, advance, sessionId } = harness();
  for (let i = 0; i < 9; i++) { recovery.track(`text ${i}`, true); await advance(600); }
  assert.equal(drafts.get(sessionId).text, 'text 8');
});

test('a clean or empty document never leaves a copy behind', async () => {
  const { recovery, drafts, timers, advance } = harness();
  recovery.track('typed', true);
  recovery.track('typed', false);
  assert.equal(timers.size, 0, 'the pending write is cancelled');
  recovery.track('   \n', true);
  await advance(6000);
  assert.equal(drafts.size, 0);
});

test('closing on purpose drops the copy, and cancelling the close restores it', async () => {
  const { recovery, drafts, advance, sessionId } = harness();
  recovery.track('unsaved', true);
  await advance(1000);
  await recovery.suspend();
  assert.equal(drafts.size, 0);
  recovery.track('unsaved', true);
  await advance(6000);
  assert.equal(drafts.size, 0, 'nothing is written while the close is pending');
  recovery.resume();
  await advance(1000);
  assert.equal(drafts.get(sessionId).text, 'unsaved');
});

test('only copies from windows that are no longer running are offered, newest first', async () => {
  const { recovery, drafts, held } = harness();
  drafts.set('crashed-old', { id: 'crashed-old', text: '# Older\nbody', updatedAt: 10 });
  drafts.set('crashed-new', { id: 'crashed-new', text: 'First line\nmore words here', updatedAt: 20 });
  drafts.set('still-open', { id: 'still-open', text: 'live window', updatedAt: 30 });
  drafts.set('empty', { id: 'empty', text: '  ', updatedAt: 40 });
  drafts.set('this-window', { id: 'this-window', text: 'mine', updatedAt: 50 });
  held.add('markedit-session-still-open');
  const orphans = await recovery.orphans();
  assert.deepEqual(orphans.map(draft => draft.id), ['crashed-new', 'crashed-old']);
  assert.deepEqual(orphans.map(draft => draft.label), ['First line', 'Older']);
  assert.equal(orphans[0].words, 5);
  assert.equal(drafts.has('empty'), false, 'empty leftovers are cleaned up');
  assert.equal(drafts.has('still-open'), true);
  await recovery.discard('crashed-old');
  assert.equal(drafts.has('crashed-old'), false);
});

test('restoring writes the new copy at once', async () => {
  const { recovery, drafts, timers, sessionId } = harness();
  recovery.track('older text', true);
  await recovery.keepNow('restored text');
  assert.equal(timers.size, 0);
  assert.equal(drafts.get(sessionId).text, 'restored text');
});

test('draft labels use the first heading, skip frontmatter fences, and stay short', () => {
  assert.deepEqual(describeDraft('---\ntitle: x\n---\n\n## Budget memo ##\n\nBody text'), { label: 'Budget memo', words: 10 });
  assert.equal(describeDraft('---\nPlain opening line').label, 'Plain opening line');
  assert.equal(describeDraft('x'.repeat(200)).label.length, 60);
  assert.deepEqual(describeDraft(''), { label: '', words: 0 });
});
