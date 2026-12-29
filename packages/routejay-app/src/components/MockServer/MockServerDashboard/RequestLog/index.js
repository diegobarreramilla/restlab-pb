import i18n from 'src/i18n';
import React, { useEffect, useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { IconTrash } from '@tabler/icons';
import { clearMockLog, syncMockServerState } from 'providers/ReduxStore/slices/mock-server/index';
import { updateTableColumnWidths } from 'providers/ReduxStore/slices/tabs';
import { subscribeMockServerLog } from 'utils/mock-server/mock-server-log-subscription';
import EditableTable from 'components/EditableTable';
import FilterDropdown from 'components/FilterDropdown';
import Button from 'ui/Button';
import MethodBadge from 'ui/MethodBadge';
import StatusBadge from 'ui/StatusBadge';
import StyledWrapper from './StyledWrapper';
import { usePaneTabUid } from 'hooks/usePaneTab';
import { useTranslation } from 'react-i18next';

const getStatusBucket = (statusCode) => {
  if (statusCode >= 200 && statusCode < 300) return '2xx';
  if (statusCode >= 300 && statusCode < 400) return '3xx';
  if (statusCode >= 400 && statusCode < 500) return '4xx';
  if (statusCode >= 500 && statusCode < 600) return '5xx';
  return null;
};

const getStatusClass = (statusCode, matched) => {
  if (!matched) return 'status-unmatched';

  const bucket = getStatusBucket(statusCode);
  return bucket ? `status-${bucket}` : '';
};

const formatTimestamp = (iso) => {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      + '.' + String(d.getMilliseconds()).padStart(3, '0');
  } catch {
    return iso;
  }
};

const formatConditionValue = (value) => {
  if (value === null || value === undefined) {
    return '(missing)';
  }

  if (typeof value === 'string') {
    return `"${value}"`;
  }

  return String(value);
};

const formatCondition = (condition) => {
  if (!condition?.target) {
    return i18n.t('MESSAGES.NO_RULES_FALLBACK');
  }

  const key = condition.key ? ` ${condition.key}` : '';
  return `${condition.target}${key} ${condition.operator} ${formatConditionValue(condition.expected)}`;
};

const getMatchedMockResponseName = (entry) => (
  entry?.matchedMockResponseName
  || entry?.matchedExampleName
  || entry?.matchTrace?.selectedResponseName
  || null
);

const FAILURE_LABEL_KEYS = {
  no_route: 'MOCK_SERVER.NO_ROUTE_MATCHED',
  no_rule_match: 'MOCK_SERVER.NO_RESPONSE_RULE_PASSED'
};

const MatchTracePanel = ({ entry }) => {
  const { t } = useTranslation();
  const trace = entry?.matchTrace;
  const failureLabelKey = trace && FAILURE_LABEL_KEYS[trace.failureReason];
  const routeLabel = trace ? (trace.routeKey || `${entry.method} ${entry.path}`) : null;

  return (
    <div className="match-trace-panel" data-testid="mock-server-match-trace">
      {entry?.error ? (
        <div className="match-trace-error" data-testid="mock-server-log-error">{entry.error}</div>
      ) : null}

      {!trace && !entry?.error ? (
        <div className="match-trace-empty">{t('MOCK_SERVER.NO_MATCH_TRACE_FOR_THIS_ENTRY')}</div>
      ) : null}

      {trace ? (
        <div className="match-trace-header">
          <span className="match-trace-route">{routeLabel}</span>
          {entry.matched
            ? (
                <span className="match-trace-result match-trace-result-success">
                  {t('MOCK_SERVER.MATCHED')}: {trace.selectedResponseName || getMatchedMockResponseName(entry)}
                </span>
              )
            : <span className="match-trace-result match-trace-result-fail">{t(failureLabelKey || 'MOCK_SERVER.NO_MATCH')}</span>}
        </div>
      ) : null}

      {trace?.availableRoutes?.length ? (
        <div className="match-trace-section">
          <div className="match-trace-section-title">{t('MOCK_SERVER.AVAILABLE_ROUTES')}</div>
          <ul className="match-trace-list">
            {trace.availableRoutes.map((route) => (
              <li key={route} title={route}>{route}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {trace?.candidates?.length ? (
        <div className="match-trace-section">
          <div className="match-trace-section-title">{t('MOCK_SERVER.RESPONSES_CONSIDERED')}</div>
          {trace.candidates.map((candidate) => {
            const candidateKey = candidate.responseUid || candidate.responseName;

            return (
              <div
                key={candidateKey}
                className={`match-trace-candidate ${candidate.selected ? 'is-selected' : ''}`}
              >
                <div className="match-trace-candidate-header">
                  <span className="match-trace-candidate-name">{candidate.responseName}</span>
                  {candidate.isFallback ? <StatusBadge size="sm">{t('MOCK_SERVER.FALLBACK')}</StatusBadge> : null}
                  {candidate.selected ? <StatusBadge status="success" size="sm">{t('MOCK_SERVER.SELECTED')}</StatusBadge> : null}
                  {candidate.matched && !candidate.selected ? (
                    <StatusBadge status="warning" size="sm">{t('MOCK_SERVER.MATCHED_NOT_SELECTED')}</StatusBadge>
                  ) : null}
                </div>

                {candidate.conditions?.length ? (
                  <ul className="match-trace-conditions">
                    {candidate.conditions.map((condition, index) => {
                      const conditionText = formatCondition(condition);
                      const actualValue = formatConditionValue(condition.actual);

                      return (
                        <li key={`${candidateKey}-${index}`}>
                          <StatusBadge
                            className="match-trace-condition-status"
                            status={condition.pass ? 'success' : 'danger'}
                            size="xs"
                          >
                            {condition.pass ? t('MOCK_SERVER.PASS') : t('MOCK_SERVER.FAIL')}
                          </StatusBadge>
                          <span className="match-trace-condition-text" title={conditionText}>{conditionText}</span>
                          {!condition.pass ? (
                            <span className="match-trace-actual" title={actualValue}>{t('MOCK_SERVER.GOT', { actualValue })}</span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                {!candidate.matched && candidate.ruleOperator && candidate.conditions?.length ? (
                  <div className="match-trace-operator">
                    {t('MOCK_SERVER.RULE_GROUP', { ruleOperator: candidate.ruleOperator })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

const LOG_ROW_TESTID_PREFIX = 'mock-server-log-row-';

const MATCH_FILTER_OPTIONS = [
  { value: 'matched', labelKey: 'MOCK_SERVER.MATCHED' },
  { value: 'unmatched', labelKey: 'MOCK_SERVER.UNMATCHED' }
];

const STATUS_FILTER_OPTIONS = [
  { value: '2xx', labelKey: 'MOCK_SERVER.N2XX_SUCCESS' },
  { value: '3xx', labelKey: 'MOCK_SERVER.N3XX_REDIRECT' },
  { value: '4xx', labelKey: 'MOCK_SERVER.N4XX_CLIENT_ERROR' },
  { value: '5xx', labelKey: 'MOCK_SERVER.N5XX_SERVER_ERROR' }
];

const RequestLog = ({ mockServerUid, location }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const logs = useSelector((state) => state.mockServer.requestLogs[mockServerUid]) || [];
  const tabs = useSelector((state) => state.tabs.tabs);
  const activeTabUid = usePaneTabUid();
  const [matchFilter, setMatchFilter] = useState(null);
  const [statusFilter, setStatusFilter] = useState(null);
  const [selectedLogUid, setSelectedLogUid] = useState(null);
  const [collapsedLogUid, setCollapsedLogUid] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeMockServerLog(mockServerUid);
    dispatch(syncMockServerState(location));

    return unsubscribe;
  }, [dispatch, mockServerUid, location.workspacePath]);

  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      if (matchFilter === 'matched' && !entry.matched) return false;
      if (matchFilter === 'unmatched' && entry.matched) return false;

      if (statusFilter && getStatusBucket(entry.statusCode) !== statusFilter) return false;

      return true;
    });
  }, [logs, matchFilter, statusFilter]);

  const displayedLogs = useMemo(() => [...filteredLogs].reverse(), [filteredLogs]);

  const autoExpandUid = displayedLogs[0]?.matchTrace ? displayedLogs[0].uid : null;
  const isSelectionVisible = selectedLogUid && displayedLogs.some((entry) => entry.uid === selectedLogUid);
  const expandedLogUid = isSelectionVisible
    ? selectedLogUid
    : (collapsedLogUid === autoExpandUid ? null : autoExpandUid);

  const handleClear = () => {
    dispatch(clearMockLog({ mockServerUid }));
    setSelectedLogUid(null);
    setCollapsedLogUid(null);
  };

  const toggleTrace = (uid) => {
    const isExpanded = expandedLogUid === uid;
    setSelectedLogUid(isExpanded ? null : uid);
    setCollapsedLogUid(isExpanded ? uid : null);
  };

  const focusedTab = tabs?.find((tab) => tab.uid === activeTabUid);
  const logWidths = focusedTab?.tableColumnWidths?.['mock-server-log'] || {};

  const handleColumnWidthsChange = (widths) => {
    dispatch(updateTableColumnWidths({ uid: activeTabUid, tableId: 'mock-server-log', widths }));
  };

  const tableRows = useMemo(() => displayedLogs.flatMap((entry) => (
    entry.uid === expandedLogUid
      ? [entry, { uid: `${entry.uid}::trace`, entry, isTraceRow: true }]
      : [entry]
  )), [displayedLogs, expandedLogUid]);

  const rowConfig = useMemo(() => ({
    renderFullWidth: (row) => (row.isTraceRow ? <MatchTracePanel entry={row.entry} /> : null),
    className: (row) => {
      if (row.isTraceRow) return 'log-trace-row';
      return row.uid === expandedLogUid ? 'log-row-expanded' : '';
    },
    testId: (row) => (row.isTraceRow ? undefined : `${LOG_ROW_TESTID_PREFIX}${row.uid}`)
  }), [expandedLogUid]);

  const handleRowClick = (event) => {
    const row = event.target.closest(`tr[data-testid^="${LOG_ROW_TESTID_PREFIX}"]`);
    if (!row) return;

    if (event.detail > 1 || window.getSelection()?.toString()) return;

    toggleTrace(row.dataset.testid.slice(LOG_ROW_TESTID_PREFIX.length));
  };

  const columns = [
    {
      key: 'timestamp',
      name: t('MOCK_SERVER.TIME'),
      width: '15%',
      render: ({ value }) => {
        const label = formatTimestamp(value);

        return <span className="log-timestamp truncate-cell" title={label}>{label}</span>;
      }
    },
    {
      key: 'method',
      name: t('COMMON.METHOD'),
      width: '10%',
      render: ({ value }) => <MethodBadge method={value} className="method-badge" />
    },
    {
      key: 'path',
      name: t('COMMON.PATH'),
      render: ({ value }) => <span className="log-path truncate-cell" title={value}>{value}</span>
    },
    {
      key: 'mockResponse',
      name: t('MOCK_SERVER.MOCK_RESPONSE'),
      width: '20%',
      getValue: getMatchedMockResponseName,
      render: ({ value, row }) => (
        row.matched
          ? <span className="truncate-cell" title={value || undefined}>{value || '-'}</span>
          : <span className="no-match-label truncate-cell" title={row.error || undefined}>{row.error || t('MOCK_SERVER.NO_MATCH_2')}</span>
      )
    },
    {
      key: 'statusCode',
      name: t('COMMON.STATUS'),
      width: '10%',
      render: ({ value, row }) => (
        <span className={`status-code truncate-cell ${getStatusClass(value, row.matched)}`} title={String(value)}>{value}</span>
      )
    },
    {
      key: 'delay',
      name: t('MOCK_SERVER.DELAY'),
      width: '11%',
      render: ({ value }) => {
        const label = value > 0 ? `${value}ms` : '-';

        return <span className="truncate-cell" title={label}>{label}</span>;
      }
    },
    {
      key: 'duration',
      name: t('MOCK_SERVER.DURATION'),
      width: '13%',
      render: ({ value }) => <span className="truncate-cell" title={`${value}ms`}>{`${value}ms`}</span>
    }
  ];

  if (logs.length === 0) {
    return (
      <StyledWrapper className="h-full w-full">
        <div className="text-xs text-muted empty-state">
          {t('MOCK_SERVER.NO_REQUESTS_LOGGED_YET_SEND_REQUESTS')}
        </div>
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper className="h-full w-full">
      <div className="flex items-center gap-2 mb-4">
        <FilterDropdown
          label={t('MOCK_SERVER.MATCH')}
          options={MATCH_FILTER_OPTIONS.map((option) => ({ ...option, label: t(option.labelKey) }))}
          value={matchFilter}
          onChange={setMatchFilter}
          allLabel={t('MOCK_SERVER.ALL_REQUESTS')}
          testId="mock-server-match-filter"
        />
        <FilterDropdown
          label={t('MOCK_SERVER.STATUS')}
          options={STATUS_FILTER_OPTIONS.map((option) => ({ ...option, label: t(option.labelKey) }))}
          value={statusFilter}
          onChange={setStatusFilter}
          allLabel={t('MOCK_SERVER.ALL_STATUSES')}
          testId="mock-server-status-filter"
        />
        <div className="flex-grow" />
        <span className="text-xs text-muted" data-testid="mock-server-log-count">{t('MOCK_SERVER.REQUESTS', { count: logs.length })}</span>
        <Button
          variant="ghost"
          color="secondary"
          size="xs"
          icon={<IconTrash size={14} stroke={1.5} />}
          onClick={handleClear}
          data-testid="mock-server-log-clear"
        >
          {t('MOCK_SERVER.CLEAR')}
        </Button>
      </div>

      <div onClick={handleRowClick}>
        <EditableTable
          tableId="mock-server-log"
          columns={columns}
          rows={tableRows}
          onChange={() => {}}
          rowConfig={rowConfig}
          showCheckbox={false}
          showDelete={false}
          showAddRow={false}
          columnWidths={logWidths}
          onColumnWidthsChange={handleColumnWidthsChange}
          testId="mock-server-log-table"
        />
      </div>
    </StyledWrapper>
  );
};

export default RequestLog;
