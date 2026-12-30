import React, { useState, useMemo, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { IconCopy, IconCheck } from '@tabler/icons';
import toast from 'react-hot-toast';
import { updateTableColumnWidths } from 'providers/ReduxStore/slices/tabs';
import EditableTable from 'components/EditableTable';
import FilterDropdown from 'components/FilterDropdown';
import MockSearchInput from 'components/MockServer/MockSearchInput';
import MethodBadge from 'ui/MethodBadge';
import { buildMockRouteTable, countMatchedRouteHits } from 'utils/mock-server/mock-responses';
import StyledWrapper from './StyledWrapper';
import { usePaneTabUid } from 'hooks/usePaneTab';
import { useTranslation } from 'react-i18next';

const RouteTable = ({ mockServerUid }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const responses = useSelector((state) => state.mockServer.mockResponses[mockServerUid]) || [];
  const requestLogs = useSelector((state) => state.mockServer.requestLogs[mockServerUid]) || [];
  const tabs = useSelector((state) => state.tabs.tabs);
  const activeTabUid = usePaneTabUid();
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState(null);
  const [copiedRouteUid, setCopiedRouteUid] = useState(null);
  const copyResetTimeoutRef = useRef(null);

  const serverState = useSelector((state) => state.mockServer.servers[mockServerUid]) || {};
  const isRunning = serverState.status === 'running';
  const baseUrl = isRunning ? serverState.baseUrl : null;

  const routes = useMemo(() => buildMockRouteTable(responses), [responses]);
  const hitCounts = useMemo(() => countMatchedRouteHits(requestLogs), [requestLogs]);

  const filteredRoutes = useMemo(() => {
    return routes
      .filter((route) => {
        if (methodFilter && route.method !== methodFilter) return false;
        if (searchQuery && !route.path.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
      })
      .map((route) => ({
        ...route,
        uid: `${route.method} ${route.path}`,
        hits: hitCounts[`${route.method} ${route.path}`] || 0,
        source: route.responses?.[0]?.sourceFile || '-'
      }));
  }, [routes, searchQuery, methodFilter, hitCounts]);

  const methodOptions = useMemo(() => {
    const unique = new Set(routes.map((r) => r.method));
    return Array.from(unique).sort().map((m) => ({ value: m, label: m }));
  }, [routes]);

  const focusedTab = tabs?.find((tab) => tab.uid === activeTabUid);
  const routeWidths = focusedTab?.tableColumnWidths?.['mock-server-routes'] || {};

  const handleColumnWidthsChange = (widths) => {
    dispatch(updateTableColumnWidths({ uid: activeTabUid, tableId: 'mock-server-routes', widths }));
  };

  const handleCopyRouteUrl = async (routeUid, path) => {
    if (!baseUrl) return;

    const routePath = path.startsWith('/') ? path : `/${path}`;

    try {
      await navigator.clipboard.writeText(`${baseUrl}${routePath}`);
      setCopiedRouteUid(routeUid);
      clearTimeout(copyResetTimeoutRef.current);
      copyResetTimeoutRef.current = setTimeout(() => setCopiedRouteUid(null), 1500);
    } catch {
      toast.error(t('COMMON.FAILED_TO_COPY_URL'));
    }
  };

  const columns = [
    {
      key: 'method',
      name: t('COMMON.METHOD'),
      width: '80px',
      render: ({ value }) => (
        <MethodBadge method={value} className="method-badge" />
      )
    },
    {
      key: 'path',
      name: t('COMMON.PATH'),
      render: ({ value, row }) => (
        <div className="path-cell">
          <span className="route-path">{value}</span>
          {baseUrl && (
            <button
              type="button"
              className="copy-path-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleCopyRouteUrl(row.uid, value);
              }}
              title={t('MOCK_SERVER.COPY_ROUTE_URL')}
              aria-label={t('MOCK_SERVER.COPY_ROUTE_URL')}
            >
              {copiedRouteUid === row.uid
                ? <IconCheck size={13} strokeWidth={2} />
                : <IconCopy size={13} strokeWidth={1.5} />}
            </button>
          )}
        </div>
      )
    },
    {
      key: 'responseCount',
      name: t('MOCK_SERVER.RESPONSES_2'),
      width: '100px',
      render: ({ row }) => <span>{row.responseCount}</span>
    },
    {
      key: 'defaultResponse',
      name: t('MOCK_SERVER.DEFAULT'),
      width: '140px',
      render: ({ row }) => <span>{row.defaultResponse || '-'}</span>
    },
    {
      key: 'source',
      name: t('COMMON.SOURCE'),
      width: '120px',
      render: ({ value }) => <span className="text-muted source-file" title={value}>{value}</span>
    },
    {
      key: 'hits',
      name: t('MOCK_SERVER.HITS'),
      width: '80px',
      render: ({ value }) => <span>{value}</span>
    }
  ];

  if (routes.length === 0) {
    return (
      <StyledWrapper className="h-full w-full">
        <div className="text-xs text-muted empty-state">
          {t('MOCK_SERVER.NO_ROUTES_REGISTERED_YET_CREATE_MOCK')}
        </div>
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper className="h-full w-full">
      <div className="flex items-center gap-2 mb-4">
        <MockSearchInput
          className="flex-1"
          placeholder={t('MOCK_SERVER.SEARCH_ROUTES')}
          value={searchQuery}
          onChange={setSearchQuery}
          data-testid="mock-server-route-search"
        />
        <FilterDropdown
          label={t('MOCK_SERVER.METHOD')}
          options={methodOptions}
          value={methodFilter}
          onChange={setMethodFilter}
          allLabel={t('MOCK_SERVER.ALL_METHODS')}
          placement="right"
          testId="mock-server-method-filter"
        />
      </div>

      <EditableTable
        tableId="mock-server-routes"
        columns={columns}
        rows={filteredRoutes}
        onChange={() => {}}
        showCheckbox={false}
        showDelete={false}
        showAddRow={false}
        columnWidths={routeWidths}
        onColumnWidthsChange={handleColumnWidthsChange}
        testId="mock-server-routes-table"
      />

      {filteredRoutes.length === 0 && routes.length > 0 && (
        <div className="text-xs text-muted mt-4 empty-state">{t('MOCK_SERVER.NO_ROUTES_MATCH_YOUR_FILTER')}</div>
      )}
    </StyledWrapper>
  );
};

export default RouteTable;
