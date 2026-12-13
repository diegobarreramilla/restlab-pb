import { COMMANDS, PALETTE_COMMANDS, findCommand, getActiveModule } from './index';
import { KEY_BINDING_SECTIONS } from 'providers/Hotkeys/keyMappings';
import en from 'i18n/translation/en.json';
import get from 'lodash/get';

jest.mock('utils/terminal', () => ({ openDevtoolsAndSwitchToTerminal: jest.fn() }));

const { openDevtoolsAndSwitchToTerminal } = require('utils/terminal');

const collection = { uid: 'c1', pathname: '/work/api', items: [], settingsSelectedTab: 'overview' };

const makeState = ({ tabs, activeTabUid, app = {} }) => ({
  tabs: { tabs, activeTabUid },
  collections: { collections: [collection] },
  workspaces: { workspaces: [{ uid: 'w1', pathname: '/work', scratchCollectionUid: 'scratch' }], activeWorkspaceUid: 'w1' },
  app: { focusedSidebarPath: null, sidebarCollapsed: false, preferences: {}, ...app }
});

const tabs = [
  { uid: 'r1', collectionUid: 'c1', type: 'http-request' },
  { uid: 'r2', collectionUid: 'c1', type: 'graphql-request' },
  { uid: 'env', collectionUid: 'c1', type: 'environment-settings' },
  { uid: 'other', collectionUid: 'c2', type: 'http-request' }
];

const run = (id, state, ui = {}) => {
  const dispatch = jest.fn();
  const result = findCommand(id).run({ getState: () => state, dispatch, ui });
  return { dispatch, result, actions: dispatch.mock.calls.map(([action]) => action) };
};

describe('the command registry', () => {
  const bindingNames = KEY_BINDING_SECTIONS.flatMap((section) => Object.keys(section.bindings));

  it('gives every command a unique id', () => {
    const ids = COMMANDS.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('binds only shortcuts the key map defines', () => {
    const unknown = COMMANDS.flatMap((command) => command.keyBindings || []).filter((name) => !bindingNames.includes(name));
    expect(unknown).toEqual([]);
  });

  it('labels every palette command with a translated text', () => {
    const missing = PALETTE_COMMANDS.filter((command) => !command.label || !get(en, command.label));
    expect(missing.map((command) => command.id)).toEqual([]);
  });
});

describe('module commands', () => {
  it('returns to the last request tab of the active collection', () => {
    const { actions } = run('modules.requests', makeState({ tabs, activeTabUid: 'env' }));
    expect(actions).toEqual([{ type: 'tabs/focusTab', payload: { uid: 'r2' } }]);
  });

  it('opens the collection environments under the id the rest of the app uses', () => {
    const { actions } = run('modules.environments', makeState({ tabs, activeTabUid: 'r1' }));
    expect(actions[0].payload).toEqual({ uid: 'c1-environment-settings', collectionUid: 'c1', type: 'environment-settings' });
  });

  it('opens the Git page of the collection settings', () => {
    const { actions } = run('modules.git', makeState({ tabs, activeTabUid: 'r1' }));
    expect(actions.map((action) => action.payload)).toEqual([
      { collectionUid: 'c1', tab: 'git' },
      { uid: 'c1', collectionUid: 'c1', type: 'collection-settings' }
    ]);
  });

  it('does nothing without an active collection', () => {
    const { dispatch } = run('modules.runner', makeState({ tabs: [], activeTabUid: null }));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('tells which module the active tab belongs to', () => {
    expect(getActiveModule(makeState({ tabs, activeTabUid: 'r1' }))).toBe('requests');
    expect(getActiveModule(makeState({ tabs, activeTabUid: 'env' }))).toBe('environments');
    expect(getActiveModule(makeState({ tabs: [], activeTabUid: null }))).toBe(null);
  });
});

describe('tab commands', () => {
  it('cycles through the tabs of the active collection only', () => {
    expect(run('tabs.next', makeState({ tabs, activeTabUid: 'env' })).actions[0].payload).toEqual({ uid: 'r1' });
    expect(run('tabs.previous', makeState({ tabs, activeTabUid: 'r1' })).actions[0].payload).toEqual({ uid: 'env' });
  });

  it('asks before closing the tabs of the active collection', () => {
    const closeTabs = jest.fn();
    run('tabs.closeAll', makeState({ tabs, activeTabUid: 'r1' }), { closeTabs });
    expect(closeTabs).toHaveBeenCalledWith(['r1', 'r2', 'env']);
  });

  it('does not move the first tab further left', () => {
    expect(run('tabs.moveLeft', makeState({ tabs, activeTabUid: 'r1' })).dispatch).not.toHaveBeenCalled();
    expect(run('tabs.moveRight', makeState({ tabs, activeTabUid: 'r1' })).actions[0].payload).toEqual({ sourceUid: 'r1', targetUid: 'r2' });
  });
});

describe('other commands', () => {
  it('lets the key through when no autocomplete field has the focus', () => {
    expect(run('editor.triggerAutocomplete', makeState({ tabs, activeTabUid: 'r1' })).result).toBe(false);
  });

  it('opens the terminal in the focused folder, else in the workspace', () => {
    run('terminal.open', makeState({ tabs, activeTabUid: 'r1', app: { focusedSidebarPath: '/work/api/users' } }));
    expect(openDevtoolsAndSwitchToTerminal).toHaveBeenLastCalledWith(expect.any(Function), '/work/api/users');
    run('terminal.open', makeState({ tabs, activeTabUid: 'r1' }));
    expect(openDevtoolsAndSwitchToTerminal).toHaveBeenLastCalledWith(expect.any(Function), '/work');
  });

  it('flips the response pane orientation', () => {
    const { actions } = run('view.changeLayout', makeState({ tabs, activeTabUid: 'r1', app: { preferences: { layout: { responsePaneOrientation: 'horizontal' } } } }));
    expect(actions).toHaveLength(1);
  });
});
