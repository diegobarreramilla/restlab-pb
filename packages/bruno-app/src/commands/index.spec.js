import { COMMANDS, PALETTE_COMMANDS, findCommand, getActiveModule, runCommand } from './index';
import { KEY_BINDING_SECTIONS } from 'providers/Hotkeys/keyMappings';
import en from 'i18n/translation/en.json';
import get from 'lodash/get';

jest.mock('utils/terminal', () => ({ openDevtoolsAndSwitchToTerminal: jest.fn() }));

const { openDevtoolsAndSwitchToTerminal } = require('utils/terminal');

const collection = { uid: 'c1', pathname: '/work/api', items: [], settingsSelectedTab: 'overview' };

const makeState = ({ tabs, activeTabUid, app = {}, items = [], mockServer = {} }) => ({
  tabs: { tabs, activeTabUid },
  collections: { collections: [{ ...collection, items }] },
  mockServer,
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

describe('the simulator module', () => {
  const withMockServer = { app: { preferences: { beta: { 'mock-server': true } } } };
  const instance = { uid: 'm1', name: 'Users mock', sourceType: 'collection', collectionUid: 'c1' };

  it('opens the mock server of the active collection', () => {
    const state = makeState({ tabs, activeTabUid: 'r1', ...withMockServer, mockServer: { instancesByWorkspace: { w1: [instance] } } });
    const { actions } = run('modules.simulator', state);
    const opened = jest.fn();
    actions[0](opened);
    expect(opened.mock.calls[0][0].payload).toEqual({ uid: 'm1', collectionUid: 'c1', mockServerUid: 'm1', tabName: 'Users mock', type: 'mock-server' });
  });

  it('offers to create one when the collection has none', () => {
    const createMockServer = jest.fn();
    const { dispatch } = run('modules.simulator', makeState({ tabs, activeTabUid: 'r1', ...withMockServer }), { createMockServer });
    expect(createMockServer).toHaveBeenCalledWith('c1');
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('is not offered, and lets its keys through, while the mock server feature is off', () => {
    const dispatch = jest.fn();
    const result = runCommand(findCommand('modules.simulator'), { getState: () => makeState({ tabs, activeTabUid: 'r1' }), dispatch, ui: {} });
    expect(result).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('the apps module', () => {
  const items = [{ uid: 'f1', type: 'folder', items: [{ uid: 'a1', type: 'app', pathname: '/work/api/f1/board.yml' }] }];

  it('is offered only when the collection has an app', () => {
    const command = findCommand('modules.apps');
    expect(command.isAvailable(makeState({ tabs, activeTabUid: 'r1', items }))).toBe(true);
    expect(command.isAvailable(makeState({ tabs, activeTabUid: 'r1' }))).toBe(false);
  });

  it('opens the first app of the collection', () => {
    const { actions } = run('modules.apps', makeState({ tabs, activeTabUid: 'r1', items }));
    expect(actions[0].payload).toEqual({ uid: 'a1', collectionUid: 'c1', type: 'app', pathname: '/work/api/f1/board.yml' });
  });

  it('returns to the app tab already open', () => {
    const withAppTab = [...tabs, { uid: 'a1', collectionUid: 'c1', type: 'app' }];
    const { actions } = run('modules.apps', makeState({ tabs: withAppTab, activeTabUid: 'r1', items }));
    expect(actions).toEqual([{ type: 'tabs/focusTab', payload: { uid: 'a1' } }]);
    expect(getActiveModule(makeState({ tabs: withAppTab, activeTabUid: 'a1', items }))).toBe('apps');
  });
});

describe('collection commands', () => {
  it('open the collection variables and settings, and switch file mode', () => {
    const state = makeState({ tabs, activeTabUid: 'r1' });
    expect(run('collection.variables', state).actions[0].payload).toEqual({ uid: expect.any(String), collectionUid: 'c1', type: 'variables' });
    expect(run('collection.settings', state).actions[0].payload).toEqual({ uid: 'c1', collectionUid: 'c1', type: 'collection-settings' });
    expect(run('collection.toggleFileMode', state).actions[0]).toEqual({ type: 'collections/toggleCollectionFileMode', payload: { collectionUid: 'c1' } });
  });
});

describe('pane commands', () => {
  const splitState = (split) => ({ ...makeState({ tabs, activeTabUid: 'r1' }), tabs: { tabs, activeTabUid: 'r1', split } });

  it('moves the focus to the pane in the direction of the key', () => {
    const state = splitState({ orientation: 'vertical', otherTabUid: 'r2', otherFirst: true });
    expect(run('view.focusPaneLeft', state).actions).toEqual([{ type: 'tabs/focusOtherPane', payload: undefined }]);
  });

  it('lets the key through when no pane lies that way', () => {
    const state = splitState({ orientation: 'vertical', otherTabUid: 'r2', otherFirst: true });
    expect(run('view.focusPaneRight', state).result).toBe(false);
    expect(run('view.focusPaneDown', state).result).toBe(false);
    expect(run('view.focusPaneLeft', splitState(null)).result).toBe(false);
  });

  it('offers to close the split only while there is one', () => {
    const command = findCommand('view.closeSplit');
    expect(command.isAvailable(splitState({ orientation: 'vertical', otherTabUid: 'r2', otherFirst: true }))).toBe(true);
    expect(command.isAvailable(splitState(null))).toBe(false);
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
