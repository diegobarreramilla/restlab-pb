import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'providers/Theme';
import ToggleSwitch from 'components/ToggleSwitch';
import AgentServerCommand from 'components/AgentServerCommand';
import useAgentServerStatus from 'hooks/useAgentServerStatus';
import { agentCommands, describeAgentServer, maskToken } from 'utils/agent-server';
import StyledWrapper from './StyledWrapper';

// The tools createTools gives in routejay-electron/src/ipc/agent-server.js.
const TOOLS = [
  { name: 'get_last_failure', labelKey: 'AGENT_SERVER.TOOL_GET_LAST_FAILURE' },
  { name: 'get_drift', labelKey: 'AGENT_SERVER.TOOL_GET_DRIFT' },
  { name: 'check_collections', labelKey: 'AGENT_SERVER.TOOL_CHECK_COLLECTIONS' },
  { name: 'get_request_journey', labelKey: 'AGENT_SERVER.TOOL_GET_REQUEST_JOURNEY' },
  { name: 'rerun_request', labelKey: 'AGENT_SERVER.TOOL_RERUN_REQUEST' },
  { name: 'propose_request_change', labelKey: 'AGENT_SERVER.TOOL_PROPOSE_REQUEST_CHANGE' },
  { name: 'propose_response_test', labelKey: 'AGENT_SERVER.TOOL_PROPOSE_RESPONSE_TEST' },
  { name: 'propose_missing_requests', labelKey: 'AGENT_SERVER.TOOL_PROPOSE_MISSING_REQUESTS' }
];

// The local MCP server the user's own coding agent calls: off until turned on here.
const AgentServer = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { status, loadFailed, change } = useAgentServerStatus();
  // What the user is typing in the port field; null shows the saved port.
  const [typedPort, setTypedPort] = useState(null);

  if (loadFailed) return <p className="text-muted">{t('AGENT_SERVER.LOAD_FAILED')}</p>;
  if (!status) return null;

  const toggle = () => change('renderer:agent-server:set-enabled', { enabled: !status.enabled })
    .catch(() => toast.error(t('AGENT_SERVER.SAVE_FAILED')));

  const savePort = () => {
    const port = Number(typedPort);
    setTypedPort(null);
    if (typedPort === null || port === status.port) return;
    change('renderer:agent-server:set-port', { port }).catch(() => toast.error(t('AGENT_SERVER.INVALID_PORT')));
  };

  const regenerate = () => change('renderer:agent-server:regenerate-token')
    .then((next) => next && toast.success(t('AGENT_SERVER.TOKEN_REPLACED')))
    .catch(() => toast.error(t('AGENT_SERVER.SAVE_FAILED')));

  const commands = agentCommands(status);
  const shownCommands = agentCommands({ ...status, token: maskToken(status.token) });

  return (
    <StyledWrapper className="w-full" data-testid="agent-server">
      <div className="agent-section-title">{t('AGENT_SERVER.TITLE')}</div>

      <div className="agent-item">
        <div className="agent-item-header">
          <span className="agent-item-title">{t('AGENT_SERVER.SWITCH')}</span>
          <ToggleSwitch
            data-testid="agent-server-enabled"
            isOn={status.enabled}
            handleToggle={toggle}
            size="2xs"
            activeColor={theme.primary.solid}
          />
        </div>
        <div className="agent-item-body">
          <p className="agent-description">{t('AGENT_SERVER.DESCRIPTION')}</p>
          <p className="agent-description">{t('AGENT_SERVER.TOOLS')}</p>
          <ul className="agent-description agent-tools" data-testid="agent-server-tools">
            {TOOLS.map(({ name, labelKey }) => (
              <li key={name}>
                <code>{name}</code>
                {' '}
                {t(labelKey)}
              </li>
            ))}
          </ul>
          <p className="agent-description">{t('AGENT_SERVER.TOOLS_PERMISSION')}</p>
          {status.error ? (
            <p className="agent-error" data-testid="agent-server-error">
              {t(status.error === 'port-in-use' ? 'AGENT_SERVER.PORT_IN_USE' : 'AGENT_SERVER.START_FAILED', { port: status.port })}
            </p>
          ) : null}
        </div>
      </div>

      {status.enabled ? (
        <div className="agent-item" data-testid="agent-server-connection">
          <div className="agent-item-body">
            <label className="agent-field">
              <span>{t('AGENT_SERVER.PORT')}</span>
              <input
                type="number"
                className="textbox agent-port"
                value={typedPort ?? String(status.port)}
                onChange={(event) => setTypedPort(event.target.value)}
                onBlur={savePort}
                onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                data-testid="agent-server-port"
              />
            </label>
            <p className="agent-description">
              {status.running ? t('AGENT_SERVER.LISTENING', { url: status.url }) : t('AGENT_SERVER.NOT_LISTENING')}
            </p>
            {status.agent ? (
              <p className="agent-description" data-testid="agent-server-agent">{describeAgentServer(status, t).line}</p>
            ) : null}
            <AgentServerCommand label={t('AGENT_SERVER.CLAUDE_CODE')} text={commands.claudeCode} shownText={shownCommands.claudeCode} testId="agent-server-claude-code" />
            <AgentServerCommand label={t('AGENT_SERVER.CODEX')} text={commands.codex} shownText={shownCommands.codex} testId="agent-server-codex" />
            <AgentServerCommand label={t('AGENT_SERVER.MCP_JSON')} text={commands.mcpJson} shownText={shownCommands.mcpJson} testId="agent-server-mcp-json" />
            <p className="agent-description">{t('AGENT_SERVER.TOKEN_NOTE')}</p>
            <button type="button" className="agent-link" onClick={regenerate} data-testid="agent-server-regenerate">
              {t('AGENT_SERVER.REGENERATE')}
            </button>
          </div>
        </div>
      ) : null}
    </StyledWrapper>
  );
};

export default AgentServer;
