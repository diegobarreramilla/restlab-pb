import React, { useEffect, useRef, useState } from 'react';
import { usePersistedState } from 'hooks/usePersistedState';
import { useSelector, useDispatch } from 'react-redux';
import ReactJson from 'react-json-view';
import { useTheme } from 'providers/Theme';
import {
  IconX,
  IconTrash,
  IconBug,
  IconTerminal2,
  IconNetwork,
  IconDashboard
} from '@tabler/icons';
import {
  closeConsole,
  clearLogs,
  updateFilter,
  toggleAllFilters,
  setActiveTab,
  clearDebugErrors,
  updateNetworkFilter,
  toggleAllNetworkFilters
} from 'providers/ReduxStore/slices/logs';

import { DevToolsFilterDropdown } from './FilterDropdown';
import LogIcon from './LogIcon';
import NetworkTab from './NetworkTab';
import TerminalTab from './TerminalTab';
import RequestDetailsPanel from './RequestDetailsPanel';
// import DebugTab from './DebugTab';
import ErrorDetailsPanel from './ErrorDetailsPanel';
import Performance from '../Performance';
import StyledWrapper from './StyledWrapper';
import { useResizablePanel } from 'hooks/useResizablePanel';
import { useTranslation } from 'react-i18next';

const MIN_DETAILS_PANEL_WIDTH = 280;
const DETAILS_PANEL_MAX_RATIO = 0.7;

const LogTimestamp = ({ timestamp }) => {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3
  });

  return <span className="log-timestamp">{time}</span>;
};

// Helper function to check if an object is a plain object (not a class instance)
const isPlainObject = (obj) => {
  if (typeof obj !== 'object' || obj === null) return false;
  const proto = Object.getPrototypeOf(obj);
  return proto === null || proto === Object.prototype;
};

// Helper function to transform Routejay special types back to readable format
// Extracted outside component to avoid recreation on every render
const transformRoutejayTypes = (obj, seen = new WeakSet()) => {
  if (typeof obj !== 'object' || obj === null) {
    return obj;
  }

  // Guard against circular references
  if (seen.has(obj)) {
    return '[Circular]';
  }
  seen.add(obj);

  // Handle Routejay special types
  if (obj.__routejayType) {
    switch (obj.__routejayType) {
      case 'Set':
        // Transform Set to display values at top level with numeric indices
        if (Array.isArray(obj.__routejayValue)) {
          return Object.fromEntries(
            obj.__routejayValue.map((value, index) => [index, transformRoutejayTypes(value, seen)])
          );
        }
        return {};
      case 'Map':
        // Transform Map to display entries at top level with => notation
        if (Array.isArray(obj.__routejayValue)) {
          const mapEntries = {};
          for (const entry of obj.__routejayValue) {
            // Defensive check: ensure entry is a valid [key, value] pair
            if (Array.isArray(entry) && entry.length >= 2) {
              const [key, value] = entry;
              mapEntries[`${String(key)} =>`] = transformRoutejayTypes(value, seen);
            }
          }
          return mapEntries;
        }
        return {};
      case 'Function':
        return `[Function: ${obj.__routejayValue?.split?.('\n')?.[0]?.substring(0, 50) ?? 'anonymous'}...]`;
      case 'undefined':
        return 'undefined';
      default:
        return obj;
    }
  }

  // Handle arrays - recurse into elements
  if (Array.isArray(obj)) {
    return obj.map((item) => transformRoutejayTypes(item, seen));
  }

  // Preserve non-plain objects (Date, Error, RegExp, class instances, etc.)
  if (!isPlainObject(obj)) {
    return obj;
  }

  // Only deep-clone plain objects
  const transformed = {};
  for (const [key, value] of Object.entries(obj)) {
    transformed[key] = transformRoutejayTypes(value, seen);
  }
  return transformed;
};

// Helper to get metadata about Routejay types for display purposes
const getRoutejayTypeMetadata = (obj) => {
  if (typeof obj !== 'object' || obj === null) {
    return {};
  }
  if (obj.__routejayType === 'Set' || obj.__routejayType === 'Map') {
    return { type: obj.__routejayType };
  }
  return {};
};

const LogMessage = ({ message, args }) => {
  const { displayedTheme } = useTheme();

  const formatMessage = (msg, originalArgs) => {
    if (originalArgs && originalArgs.length > 0) {
      return originalArgs.map((arg, index) => {
        if (typeof arg === 'object' && arg !== null) {
          const metadata = getRoutejayTypeMetadata(arg);
          const transformedArg = transformRoutejayTypes(arg);

          // Determine the name to display based on the type
          let displayName = false;
          let shouldCollapse = 1; // Default: collapse at depth 1 for regular objects

          if (metadata.type === 'Map' || metadata.type === 'Set') {
            displayName = metadata.type;
            shouldCollapse = true; // Fully collapse Maps/Sets by default
          }

          return (
            <div key={index} className="log-object">
              <ReactJson
                src={transformedArg}
                theme={displayedTheme === 'light' ? 'rjv-default' : 'monokai'}
                iconStyle="triangle"
                indentWidth={2}
                collapsed={shouldCollapse}
                displayDataTypes={false}
                displayObjectSize={false}
                enableClipboard={false}
                name={displayName}
                style={{
                  backgroundColor: 'transparent',
                  fontSize: '${(props) => props.theme.font.size.sm}',
                  fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace'
                }}
              />
            </div>
          );
        }
        return String(arg);
      });
    }
    return msg;
  };

  const formattedMessage = formatMessage(message, args);

  return (
    <span className="log-message">
      {Array.isArray(formattedMessage) ? formattedMessage.map((item, index) => (
        <span key={index}>{item} </span>
      )) : formattedMessage}
    </span>
  );
};

const ConsoleTab = ({ logs, filters, logCounts, onFilterToggle, onToggleAll, onClearLogs }) => {
  const { t } = useTranslation();
  const logsEndRef = useRef(null);
  const prevLogsCountRef = useRef(0);

  useEffect(() => {
    // Only scroll when new logs are added, not when switching tabs
    if (logsEndRef.current && logs.length > prevLogsCountRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'auto' });
    }
    prevLogsCountRef.current = logs.length;
  }, [logs]);

  const filteredLogs = logs.filter((log) => filters[log.type]);

  return (
    <div className="tab-content">
      <div className="tab-content-area">
        {filteredLogs.length === 0 ? (
          <div className="console-empty">
            <IconTerminal2 size={48} strokeWidth={1} />
            <p>{t('DEVTOOLS.NO_LOGS_TO_DISPLAY')}</p>
            <span>{t('DEVTOOLS.LOGS_WILL_APPEAR_HERE_AS_YOUR')}</span>
          </div>
        ) : (
          <div className="logs-container">
            {filteredLogs.map((log) => (
              <div key={log.id} className={`log-entry ${log.type}`}>
                <div className="log-meta">
                  <LogTimestamp timestamp={log.timestamp} />
                  <LogIcon type={log.type} />
                </div>
                <LogMessage message={log.message} args={log.args} />
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        )}
      </div>
    </div>
  );
};

const Console = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { logs, filters, activeTab, selectedRequest, selectedError, networkFilters, debugErrors } = useSelector((state) => state.logs);
  const collections = useSelector((state) => state.collections.collections);
  const [savedDetailsPanelWidth, setSavedDetailsPanelWidth] = usePersistedState({ key: 'devtools-details-panel-width', default: 400 });
  const consoleRef = useRef(null);
  const [consoleWidth, setConsoleWidth] = useState(0);

  useEffect(() => {
    const node = consoleRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setConsoleWidth(entry.contentRect.width);
    });
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const detailsPanelMaxWidth = consoleWidth
    ? Math.max(MIN_DETAILS_PANEL_WIDTH, consoleWidth * DETAILS_PANEL_MAX_RATIO)
    : Number.POSITIVE_INFINITY;

  const { width: detailsPanelWidth, handleDragStart: handleDetailsPanelDragStart } = useResizablePanel({
    initialWidth: savedDetailsPanelWidth,
    minWidth: MIN_DETAILS_PANEL_WIDTH,
    maxWidth: detailsPanelMaxWidth,
    direction: 'right',
    onResizeEnd: (newWidth) => setSavedDetailsPanelWidth(newWidth)
  });

  const logCounts = logs.reduce((counts, log) => {
    counts[log.type] = (counts[log.type] || 0) + 1;
    return counts;
  }, {});

  const allRequests = React.useMemo(() => {
    const requests = [];

    collections.forEach((collection) => {
      if (collection.timeline) {
        collection.timeline
          .filter((entry) => entry.type === 'request')
          .forEach((entry) => {
            requests.push({
              ...entry,
              collectionName: collection.name,
              collectionUid: collection.uid
            });
          });
      }
    });

    return requests.sort((a, b) => a.timestamp - b.timestamp);
  }, [collections]);

  const filteredLogs = logs.filter((log) => filters[log.type]);
  const filteredRequests = allRequests.filter((request) => {
    const method = request.data?.request?.method?.toUpperCase() || 'GET';
    return networkFilters[method];
  });

  const requestCounts = allRequests.reduce((counts, request) => {
    const method = request.data?.request?.method?.toUpperCase() || 'GET';
    counts[method] = (counts[method] || 0) + 1;
    return counts;
  }, {});

  const handleFilterToggle = (filterType, enabled) => {
    dispatch(updateFilter({ filterType, enabled }));
  };

  const handleNetworkFilterToggle = (method, enabled) => {
    dispatch(updateNetworkFilter({ method, enabled }));
  };

  const handleClearLogs = () => {
    dispatch(clearLogs());
  };

  const handleClearDebugErrors = () => {
    dispatch(clearDebugErrors());
  };

  const handlecloseConsole = () => {
    dispatch(closeConsole());
  };

  const handleToggleAllFilters = (enabled) => {
    dispatch(toggleAllFilters(enabled));
  };

  const handleToggleAllNetworkFilters = (enabled) => {
    dispatch(toggleAllNetworkFilters(enabled));
  };

  const handleTabChange = (tab) => {
    dispatch(setActiveTab(tab));
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'console':
        return (
          <ConsoleTab
            logs={logs}
            filters={filters}
            logCounts={logCounts}
            onFilterToggle={handleFilterToggle}
            onToggleAll={handleToggleAllFilters}
            onClearLogs={handleClearLogs}
          />
        );
      case 'network':
        return <NetworkTab />;
      case 'performance':
        return <Performance />;
      case 'terminal':
        return <TerminalTab />;
      // case 'debug':
      //   return <DebugTab />;
      default:
        return (
          <ConsoleTab
            logs={logs}
            filters={filters}
            logCounts={logCounts}
            onFilterToggle={handleFilterToggle}
            onToggleAll={handleToggleAllFilters}
            onClearLogs={handleClearLogs}
          />
        );
    }
  };

  const renderTabControls = () => {
    switch (activeTab) {
      case 'console':
        return (
          <div className="tab-controls">
            <div className="filter-controls">
              <DevToolsFilterDropdown
                filters={filters}
                counts={logCounts}
                onFilterToggle={handleFilterToggle}
                onToggleAll={handleToggleAllFilters}
                headerLabel={t('DEVTOOLS.FILTER_BY_TYPE')}
                title={t('DEVTOOLS.FILTER_LOGS_BY_TYPE')}
                renderIcon={(type) => <LogIcon type={type} />}
              />
            </div>
            <div className="action-controls">
              <button
                className="control-button"
                onClick={handleClearLogs}
                title={t('DEVTOOLS.CLEAR_ALL_LOGS')}
              >
                <IconTrash size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        );
      case 'network':
        return (
          <div className="tab-controls">
            <div className="filter-controls">
              <DevToolsFilterDropdown
                filters={networkFilters}
                counts={requestCounts}
                onFilterToggle={handleNetworkFilterToggle}
                onToggleAll={handleToggleAllNetworkFilters}
                headerLabel={t('DEVTOOLS.FILTER_BY_METHOD')}
                title={t('DEVTOOLS.FILTER_REQUESTS_BY_METHOD')}
              />
            </div>
          </div>
        );
      case 'terminal':
        return null; // No controls needed for terminal
      // case 'debug':
      //   return (
      //     <div className="tab-controls">
      //       <div className="action-controls">
      //         {debugErrors.length > 0 && (
      //           <button
      //             className="control-button"
      //             onClick={handleClearDebugErrors}
      //             title="Clear all errors"
      //           >
      //             <IconTrash size={16} strokeWidth={1.5} />
      //           </button>
      //         )}
      //       </div>
      //     </div>
      //   );
      default:
        return null;
    }
  };

  return (
    <StyledWrapper ref={consoleRef}>
      <div
        className="console-resize-handle"
      />

      <div className="console-header" data-testid="console-header">
        <div className="console-tabs">
          <button
            className={`console-tab ${activeTab === 'console' ? 'active' : ''}`}
            onClick={() => handleTabChange('console')}
          >
            <IconTerminal2 size={16} strokeWidth={1.5} />
            <span>{t('DEVTOOLS.CONSOLE')}</span>
          </button>

          <button
            className={`console-tab ${activeTab === 'network' ? 'active' : ''}`}
            data-testid="network-tab"
            onClick={() => handleTabChange('network')}
          >
            <IconNetwork size={16} strokeWidth={1.5} />
            <span>{t('DEVTOOLS.NETWORK')}</span>
          </button>

          <button
            className={`console-tab ${activeTab === 'performance' ? 'active' : ''}`}
            onClick={() => handleTabChange('performance')}
          >
            <IconDashboard size={16} strokeWidth={1.5} />
            <span>{t('DEVTOOLS.PERFORMANCE')}</span>
          </button>

          <button
            className={`console-tab ${activeTab === 'terminal' ? 'active' : ''}`}
            onClick={() => handleTabChange('terminal')}
          >
            <IconTerminal2 size={16} strokeWidth={1.5} />
            <span>{t('DEVTOOLS.TERMINAL')}</span>
          </button>

          {/* <button
            className={`console-tab ${activeTab === 'debug' ? 'active' : ''}`}
            onClick={() => handleTabChange('debug')}
          >
            <IconBug size={16} strokeWidth={1.5} />
            <span>Debug</span>
          </button> */}
        </div>

        <div className="console-controls">
          {renderTabControls()}
          <button
            className="control-button close-button"
            onClick={handlecloseConsole}
            title={t('DEVTOOLS.CLOSE_CONSOLE')}
          >
            <IconX size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div className="console-content">
        {activeTab === 'network' && selectedRequest ? (
          <div className="network-with-details">
            <div className="network-main">
              {renderTabContent()}
            </div>
            <div className="details-panel-wrapper" data-testid="details-panel" style={{ width: detailsPanelWidth }}>
              <div
                className="details-drag-handle"
                onMouseDown={handleDetailsPanelDragStart}
                data-testid="details-panel-drag-handle"
              >
                <div className="drag-request-border" />
              </div>
              <RequestDetailsPanel />
            </div>
          </div>
        ) : activeTab === 'debug' && selectedError ? (
          <div className="debug-with-details">
            <div className="debug-main">
              {renderTabContent()}
            </div>
            <ErrorDetailsPanel />
          </div>
        ) : (
          renderTabContent()
        )}
      </div>
    </StyledWrapper>
  );
};

export default Console;
