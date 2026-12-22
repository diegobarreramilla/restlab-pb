import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import Dropdown from 'components/Dropdown';
import ToggleSwitch from 'components/ToggleSwitch';
import AgentServerCommand from 'components/AgentServerCommand';
import SegmentedControl from 'ui/SegmentedControl';
import useAgentServerStatus from 'hooks/useAgentServerStatus';
import { useTheme } from 'providers/Theme';
import { updateActivePreferencesTab } from 'providers/ReduxStore/slices/app';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { selectActiveTab } from 'src/selectors/tab';
import { agentCommands, agentDisplayName, agentServerState, maskToken } from 'utils/agent-server';
import StyledWrapper, { PanelWrapper } from './StyledWrapper';

const CLIENTS = [
  { value: 'claudeCode', label: 'Claude Code', hintKey: 'AGENT_CONNECT.HINT_CLAUDE_CODE' },
  { value: 'codex', label: 'Codex', hintKey: 'AGENT_CONNECT.HINT_CODEX' },
  { value: 'mcpJson', labelKey: 'AGENT_CONNECT.OTHERS', hintKey: 'AGENT_CONNECT.HINT_MCP_JSON' }
];

// Escape closes the panel wherever the focus is, as it does the app's menus.
const hideOnEscape = {
  name: 'hideOnEscape',
  defaultValue: true,
  fn: (instance) => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') instance.hide();
    };
    return {
      onShow: () => document.addEventListener('keydown', onKeyDown),
      onHide: () => document.removeEventListener('keydown', onKeyDown)
    };
  }
};

const formatTime = (timestamp) => new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// What the title bar says next to «MCP», and the longer line inside the panel.
const describeState = (state, status, t) => {
  const agentName = agentDisplayName(status?.agent?.name) || t('AGENT_CONNECT.AN_AGENT');
  switch (state) {
    case 'connected':
      return {
        detail: agentName,
        line: t('AGENT_CONNECT.CONNECTED_LINE', { agent: agentName, time: formatTime(status.agent.lastCallAt) })
      };
    case 'waiting':
      return { detail: t('AGENT_CONNECT.WAITING'), line: t('AGENT_CONNECT.WAITING_LINE', { url: status.url }) };
    case 'error':
      return {
        detail: t('AGENT_CONNECT.NOT_RUNNING'),
        line: t(status.error === 'port-in-use' ? 'AGENT_SERVER.PORT_IN_USE' : 'AGENT_SERVER.START_FAILED', { port: status.port })
      };
    default:
      return { detail: null, line: t('AGENT_CONNECT.OFF_LINE') };
  }
};

/**
 * «MCP» in the title bar: where the local MCP server for the user's own coding agent stands, and a small
 * panel to turn it on and add it to the agent. Quiet while off; it names the agent while one is connected.
 */
const AgentConnect = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const dispatch = useDispatch();
  const activeTab = useSelector(selectActiveTab);
  const scratchCollectionUid = useSelector((state) => state.workspaces.workspaces
    .find((workspace) => workspace.uid === state.workspaces.activeWorkspaceUid)?.scratchCollectionUid);
  const { status, change } = useAgentServerStatus();
  const [client, setClient] = useState('claudeCode');
  const [tippy, setTippy] = useState(null);

  if (!status) return null;

  const state = agentServerState(status);
  const { detail, line } = describeState(state, status, t);
  const shownClient = CLIENTS.find((one) => one.value === client);

  const toggle = () => change('renderer:agent-server:set-enabled', { enabled: !status.enabled })
    .catch(() => toast.error(t('AGENT_SERVER.SAVE_FAILED')));

  const openPreferences = () => {
    tippy?.hide();
    const collectionUid = activeTab?.collectionUid || scratchCollectionUid;
    dispatch(updateActivePreferencesTab({ tab: 'agent' }));
    dispatch(addTab({ type: 'preferences', uid: collectionUid ? `${collectionUid}-preferences` : 'preferences', collectionUid }));
  };

  const commands = status.token ? agentCommands(status) : null;
  const shownCommands = status.token ? agentCommands({ ...status, token: maskToken(status.token) }) : null;

  const trigger = (
    <StyledWrapper
      as="button"
      type="button"
      data-testid="agent-connect"
      data-state={state}
      title={line}
      aria-label={detail ? `MCP: ${detail}` : t('AGENT_CONNECT.TITLE')}
    >
      <span className="mcp-label">MCP</span>
      {detail ? <span className="mcp-detail" data-testid="agent-connect-detail">{detail}</span> : null}
    </StyledWrapper>
  );

  return (
    <Dropdown onCreate={setTippy} icon={trigger} placement="bottom-end" noPadding plugins={[hideOnEscape]} appendTo={() => document.body}>
      <PanelWrapper data-testid="agent-connect-panel">
        <div className="panel-header">
          <span className="panel-title">{t('AGENT_CONNECT.TITLE')}</span>
          <ToggleSwitch
            data-testid="agent-connect-enabled"
            isOn={status.enabled}
            handleToggle={toggle}
            size="2xs"
            activeColor={theme.primary.solid}
          />
        </div>
        <p className="panel-text">{t('AGENT_CONNECT.WHAT')}</p>
        <p className="panel-state" data-state={state} data-testid="agent-connect-state">{line}</p>

        {state === 'off' ? (
          <p className="panel-text panel-muted">{t('AGENT_CONNECT.NOTHING_TO_INSTALL')}</p>
        ) : null}

        {status.enabled && commands ? (
          <div className="panel-setup">
            <SegmentedControl
              size="sm"
              fullWidth
              value={client}
              onChange={setClient}
              ariaLabel={t('AGENT_CONNECT.CLIENT')}
              items={CLIENTS.map(({ value, label, labelKey }) => ({ value, label: label || t(labelKey) }))}
              data-testid="agent-connect-client"
            />
            <AgentServerCommand
              label={t(shownClient.hintKey)}
              text={commands[client]}
              shownText={shownCommands[client]}
              testId="agent-connect-command"
            />
            <p className="panel-text panel-muted">{t('AGENT_CONNECT.TOKEN_NOTE')}</p>
          </div>
        ) : null}

        <button type="button" className="panel-link" onClick={openPreferences} data-testid="agent-connect-preferences">
          {t('AGENT_CONNECT.MORE')}
        </button>
      </PanelWrapper>
    </Dropdown>
  );
};

export default AgentConnect;
