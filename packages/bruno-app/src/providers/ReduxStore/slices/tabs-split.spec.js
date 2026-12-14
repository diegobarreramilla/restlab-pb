import reducer, { addTab, closeTabs, focusTab, splitWorkArea, focusOtherPane, closeSplit, syncTabUid } from 'providers/ReduxStore/slices/tabs';
import { selectSplit } from 'src/selectors/tab';

const withTabs = () => ['a', 'b', 'c'].reduce(
  (state, uid) => reducer(state, addTab({ uid, collectionUid: 'c1', type: 'http-request', preview: false })),
  undefined
);

const split = (orientation = 'vertical') => reducer(withTabs(), splitWorkArea({ orientation }));

describe('the split work area', () => {
  it('opens a second pane on the active tab, focused, to the right of the first', () => {
    const state = split();
    expect(state.activeTabUid).toBe('c');
    expect(state.split).toEqual({ orientation: 'vertical', otherTabUid: 'c', otherFirst: true });
  });

  it('lets the tab bar change the focused pane while the other keeps its tab', () => {
    const state = reducer(split(), focusTab({ uid: 'a' }));
    expect(state.activeTabUid).toBe('a');
    expect(state.split.otherTabUid).toBe('c');
  });

  it('swaps the roles of the panes when the focus moves, keeping each pane in place', () => {
    const state = reducer(reducer(split(), focusTab({ uid: 'a' })), focusOtherPane());
    expect(state.activeTabUid).toBe('c');
    expect(state.split).toEqual({ orientation: 'vertical', otherTabUid: 'a', otherFirst: false });
  });

  it('only turns an existing split when split again', () => {
    const state = reducer(reducer(split(), focusTab({ uid: 'a' })), splitWorkArea({ orientation: 'horizontal' }));
    expect(state.split).toEqual({ orientation: 'horizontal', otherTabUid: 'c', otherFirst: true });
  });

  it('closes when the other pane loses its tab, and on demand', () => {
    const focusedOnA = reducer(split(), focusTab({ uid: 'a' }));
    expect(reducer(focusedOnA, closeTabs({ tabUids: ['c'] })).split).toBeNull();
    expect(reducer(focusedOnA, closeSplit()).split).toBeNull();
  });

  it('follows the other tab when its uid changes', () => {
    const state = reducer(reducer(split(), focusTab({ uid: 'a' })), syncTabUid({ oldUid: 'c', newUid: 'c2' }));
    expect(state.split.otherTabUid).toBe('c2');
  });

  it('is not reported while the other tab is missing', () => {
    expect(selectSplit({ tabs: { tabs: [{ uid: 'a' }], split: { otherTabUid: 'gone' } } })).toBeNull();
  });
});
