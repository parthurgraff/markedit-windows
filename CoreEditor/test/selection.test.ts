import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { EditorView, ViewUpdate } from '@codemirror/view';
import { EditorSelection } from '@codemirror/state';
import { editingState } from '../src/common/store';
import { refreshEditFocus, scrollCaretToVisible, isPositionVisible } from '../src/modules/selection';

import * as editor from './utils/editor';
import selectionChanged from '../src/modules/selection/selectionChanged';

describe('selectionChanged', () => {
  afterEach(() => {
    window.editor.destroy();
    document.body.innerHTML = '';
  });

  test('true when selection moves to a different position', () => {
    const update = captureUpdate(() => {
      window.editor.dispatch({ selection: EditorSelection.cursor(3) });
    });
    expect(selectionChanged(update)).toBe(true);
  });

  test('false when re-dispatching the current selection (refreshEditFocus pattern)', () => {
    const update = captureUpdate(() => {
      window.editor.dispatch({
        selection: window.editor.state.selection,
        userEvent: 'select',
      });
    });
    expect(update.selectionSet).toBe(true);
    expect(selectionChanged(update)).toBe(false);
  });

  test('false when no selection spec is dispatched', () => {
    const update = captureUpdate(() => {
      window.editor.dispatch({ changes: { from: 0, insert: '!' } });
    });
    expect(update.selectionSet).toBe(false);
    expect(selectionChanged(update)).toBe(false);
  });
});

describe('refreshEditFocus', () => {
  afterEach(() => {
    window.editor.destroy();
    document.body.innerHTML = '';
    editingState.compositionEnded = true;
  });

  function refresh(allowWhileComposing?: boolean) {
    editor.setUp('Hello');
    const dispatch = jest.spyOn(window.editor, 'dispatch');
    refreshEditFocus(allowWhileComposing);
    return dispatch;
  }

  test('refreshes when no composition is active', () => {
    expect(refresh()).toHaveBeenCalled();
  });

  // E.g., the window becomes key again while marked text is still uncommitted
  test('does not refresh during a composition', () => {
    editingState.compositionEnded = false;
    expect(refresh()).not.toHaveBeenCalled();
  });

  // The invisibles workaround in the input module depends on this
  test('refreshes during a composition when explicitly allowed', () => {
    editingState.compositionEnded = false;
    expect(refresh(true)).toHaveBeenCalled();
  });

  // CodeMirror also observes 'compositionupdate', so it sees compositions our flag misses
  test('does not refresh when only CodeMirror knows about the composition', () => {
    editor.setUp('Hello');
    window.editor.contentDOM.dispatchEvent(new CompositionEvent('compositionstart'));

    const dispatch = jest.spyOn(window.editor, 'dispatch');
    refreshEditFocus();

    expect(window.editor.compositionStarted).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });
});

function captureUpdate(action: () => void): ViewUpdate {
  let captured: ViewUpdate | undefined;
  const listener = EditorView.updateListener.of(update => { captured = update; });
  editor.setUp('Hello World', listener);
  action();

  if (captured === undefined) {
    throw new Error('No ViewUpdate captured');
  }

  return captured;
}

// In the Windows app a toolbar sits above the editor, so the pane does not start at the top of
// the window. These checks must measure against the pane, not against the window's top edge.
describe('caret visibility in a pane below a toolbar', () => {
  const paneTop = 156;
  const paneHeight = 574;

  afterEach(() => {
    jest.restoreAllMocks();
    window.editor.destroy();
    document.body.innerHTML = '';
  });

  function placeCaret(bottomInWindow: number, lineHeight = 22) {
    editor.setUp('Hello World');
    const scroller = window.editor.scrollDOM;
    jest.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({ top: paneTop, bottom: paneTop + paneHeight, left: 0, right: 600, width: 600, height: paneHeight, x: 0, y: paneTop, toJSON: () => ({}) });
    jest.spyOn(scroller, 'clientHeight', 'get').mockReturnValue(paneHeight);
    jest.spyOn(window.editor.dom, 'clientHeight', 'get').mockReturnValue(paneHeight);
    jest.spyOn(window.editor, 'coordsAtPos').mockReturnValue({ top: bottomInWindow - lineHeight, bottom: bottomInWindow, left: 20, right: 20 });
    return jest.spyOn(window.editor, 'dispatch');
  }

  test('leaves the text alone when the caret has room below it', () => {
    // 444px down a 574px pane. Measured from the window's top edge this is 600, which the old
    // check took to be off screen, and so it scrolled on every keystroke.
    const dispatch = placeCaret(paneTop + 444);
    scrollCaretToVisible();
    expect(dispatch).not.toHaveBeenCalled();
  });

  test('scrolls when the caret is closer to the bottom of the pane than the margin', () => {
    const dispatch = placeCaret(paneTop + paneHeight - 30);
    scrollCaretToVisible();
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test('does not ask again for a position that is a fraction of a pixel short', () => {
    // After scrolling, the caret sits 55px above the bottom give or take sub-pixel rounding.
    const dispatch = placeCaret(paneTop + paneHeight - 54.75);
    scrollCaretToVisible();
    expect(dispatch).not.toHaveBeenCalled();
  });

  test('isPositionVisible uses the pane as its bounds', () => {
    placeCaret(paneTop + 500);
    expect(isPositionVisible(0)).toBe(true);

    // Hidden under the toolbar: inside the window, above the pane
    jest.spyOn(window.editor, 'coordsAtPos').mockReturnValue({ top: paneTop - 40, bottom: paneTop - 18, left: 20, right: 20 });
    expect(isPositionVisible(0)).toBe(false);

    // Near the bottom of the pane: further down the window than the pane is tall, yet visible
    jest.spyOn(window.editor, 'coordsAtPos').mockReturnValue({ top: paneTop + 540, bottom: paneTop + 562, left: 20, right: 20 });
    expect(isPositionVisible(0)).toBe(true);

    // Below the pane
    jest.spyOn(window.editor, 'coordsAtPos').mockReturnValue({ top: paneTop + 580, bottom: paneTop + 602, left: 20, right: 20 });
    expect(isPositionVisible(0)).toBe(false);
  });
});
