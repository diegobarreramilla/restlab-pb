import React, { useEffect, useMemo, useRef, useCallback } from 'react';
import find from 'lodash/find';
import classnames from 'classnames';
import { useDispatch, useSelector } from 'react-redux';
import { updateResponsePaneTab, updateResponseFormat, updateResponseViewTab, updateResponseFilter, updateResponseFilterExpanded } from 'providers/ReduxStore/slices/tabs';
import QueryResult from './QueryResult';
import Overlay from './Overlay';
import Placeholder from './Placeholder';
import ResponseHeaders from './ResponseHeaders';
import StatusCode from './StatusCode';
import ResponseTimings from './ResponseTimings';
import ResponseTime from './ResponseTime';
import ResponseSize from './ResponseSize';
import Timeline from './Timeline';
import TestResults from './TestResults';
import TestResultsLabel from './TestResultsLabel';
import ResponseAlertsSection from './ResponseAlertsSection';
import { listComparableSends } from 'utils/response-compare';
import ResponseErrorsIcon from './ResponseErrorsIcon';
import StyledWrapper from './StyledWrapper';
import ResponsePaneActions from './ResponsePaneActions';
import useDiagnosis from 'hooks/useDiagnosis';
import QueryResultTypeSelector from './QueryResult/QueryResultTypeSelector/index';
import { useInitialResponseFormat, useResponsePreviewFormatOptions } from './QueryResult/index';
import SkippedRequest from './SkippedRequest';
import ClearTimeline from './ClearTimeline/index';
import HeightBoundContainer from 'ui/HeightBoundContainer';
import ResponseStopWatch from 'components/ResponsePane/ResponseStopWatch';
import WSMessagesList from './WsResponsePane/WSMessagesList';
import ResponsiveTabs from 'ui/ResponsiveTabs';
import { useSetAsVariable } from 'providers/SetAsVariable/context';
import useResponsePaneErrors from 'hooks/useResponsePaneErrors';
import { lazyScreen } from 'utils/lazy-screen';
import { usePaneTabUid } from 'hooks/usePaneTab';
import useServerLogSource from 'hooks/useServerLogSource';
import { isErrorLine } from 'utils/server-logs';
import { useTranslation } from 'react-i18next';

const ResponseCompare = lazyScreen(() => import('./ResponseCompare'));
const ServerLogs = lazyScreen(() => import('./ServerLogs'));
const Diagnosis = lazyScreen(() => import('./Diagnosis'));

// Width threshold for expanded right-side action buttons
const RIGHT_CONTENT_EXPANDED_WIDTH = 135;

const ResponsePane = ({ item, collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const serverLogSource = useServerLogSource(collection);
  const tabs = useSelector((state) => state.tabs.tabs);
  const activeTabUid = usePaneTabUid();
  const isLoading = ['queued', 'sending'].includes(item.requestState);
  const rightContentRef = useRef(null);
  const setAsVariable = useSetAsVariable();

  const response = item.response || {};

  // Get the focused tab for reading persisted format/view state
  const focusedTab = find(tabs, (t) => t.uid === activeTabUid);

  // Initialize format and tab only once when data loads.
  const { initialFormat, initialTab, contentType } = useInitialResponseFormat(response?.dataBuffer, response?.headers);
  const previewFormatOptions = useResponsePreviewFormatOptions(response?.dataBuffer, response?.headers);

  // Track previous response headers to detect when content-type changes
  const previousContentRef = useRef(contentType);

  const persistedFormat = focusedTab?.responseFormat;
  const persistedViewTab = focusedTab?.responseViewTab;

  // Use persisted values from Redux, falling back to initial values or defaults
  const selectedFormat = persistedFormat ?? initialFormat ?? 'raw';
  const selectedViewTab = persistedViewTab ?? initialTab ?? 'editor';

  useEffect(() => {
    if (!focusedTab || initialFormat === null || initialTab === null) {
      return;
    }

    // Check if response headers (content-type) changed using deep comparison
    const contentTypeChanged = contentType !== previousContentRef.current;
    if (contentTypeChanged) {
      previousContentRef.current = contentType;
    }
    if (contentTypeChanged || persistedFormat === null) {
      dispatch(updateResponseFormat({ uid: item.uid, responseFormat: initialFormat }));
    }
    if (contentTypeChanged || persistedViewTab === null) {
      dispatch(updateResponseViewTab({ uid: item.uid, responseViewTab: initialTab }));
    }
  }, [contentType, initialFormat, initialTab, persistedFormat, persistedViewTab, focusedTab, item.uid, dispatch]);

  const { isAvailable: hasDiagnosis } = useDiagnosis({ item, collection });

  const handleFormatChange = useCallback((newFormat) => {
    dispatch(updateResponseFormat({ uid: item.uid, responseFormat: newFormat }));
  }, [dispatch, item.uid]);

  const handleViewTabChange = useCallback((newViewTab) => {
    dispatch(updateResponseViewTab({ uid: item.uid, responseViewTab: newViewTab }));
  }, [dispatch, item.uid]);

  const requestTimeline = ([...(collection.timeline || [])]).filter((obj) => {
    if (obj.itemUid === item.uid) return true;
  });

  const selectTab = (tab) => {
    dispatch(
      updateResponsePaneTab({
        uid: item.uid,
        responsePaneTab: tab
      })
    );
  };

  const isResponseTabActive = focusedTab?.responsePaneTab === 'response';
  const responsePaneErrors = useResponsePaneErrors(item, collection, {
    isResponseTabActive,
    showResponseTab: () => selectTab('response')
  });
  const responseSize = useMemo(() => {
    if (typeof response.size === 'number') {
      return response.size;
    }

    if (!response.dataBuffer) return 0;

    try {
      // dataBuffer is base64 encoded, so we need to calculate the actual size
      const buffer = Buffer.from(response.dataBuffer, 'base64');
      return buffer.length;
    } catch (error) {
      return 0;
    }
  }, [response.size, response.dataBuffer]);
  const responseHeadersCount = typeof response.headers === 'object' ? Object.entries(response.headers).length : 0;

  // The Server tab exists while the collection has a log source and this request was sent with it.
  const hasServerLogs = Boolean(item.serverLogs) && Boolean(serverLogSource);
  const serverLogErrors = useMemo(() => (item.serverLogs?.lines || []).filter((line) => isErrorLine(line.text)).length, [item.serverLogs]);

  // Comparing needs two answers, so the tab only exists once this request has been answered twice.
  const canCompare = useMemo(() => listComparableSends(collection.timeline, item.uid).length > 1, [collection.timeline, item.uid]);

  const allTabs = useMemo(() => {
    return [
      {
        key: 'response',
        label: t('COMMON.RESPONSE'),
        indicator: null
      },
      // Next to the response, so a narrow pane does not hide it in the overflow menu.
      ...(hasServerLogs ? [{ key: 'server', label: t('SERVER_LOGS.TAB'), indicator: serverLogErrors > 0 ? <sup className="ml-1 font-medium">{serverLogErrors}</sup> : null }] : []),
      ...(hasDiagnosis ? [{ key: 'diagnosis', label: t('DIAGNOSIS.TAB'), indicator: null }] : []),
      {
        key: 'headers',
        label: t('COMMON.HEADERS'),
        indicator: responseHeadersCount > 0 ? <sup className="ml-1 font-medium">{responseHeadersCount}</sup> : null
      },
      {
        key: 'timeline',
        label: t('RESPONSE_PANE.TIMELINE'),
        indicator: null
      },
      {
        key: 'tests',
        label: (
          <TestResultsLabel
            results={item.testResults}
            assertionResults={item.assertionResults}
            preRequestTestResults={item.preRequestTestResults}
            postResponseTestResults={item.postResponseTestResults}
          />
        ),
        indicator: null
      },
      ...(canCompare ? [{ key: 'compare', label: t('RESPONSE_PANE.COMPARE'), indicator: null }] : [])
    ];
  }, [canCompare, hasDiagnosis, hasServerLogs, serverLogErrors, t, responseHeadersCount, item.testResults, item.assertionResults, item.preRequestTestResults, item.postResponseTestResults]);

  const getTabPanel = (tab) => {
    switch (tab) {
      case 'response': {
        const isStream = item.response?.stream ?? false;
        if (isStream) {
          return <WSMessagesList order={-1} messages={item.response.data} item={item} collection={collection} />;
        }
        return (
          <QueryResult
            item={item}
            collection={collection}
            data={response.data}
            dataBuffer={response.dataBuffer}
            headers={response.headers}
            error={response.error}
            key={item.filename}
            selectedFormat={selectedFormat}
            selectedTab={selectedViewTab}
            filter={focusedTab?.responseFilter}
            filterExpanded={focusedTab?.responseFilterExpanded}
            onFilterChange={(value) => dispatch(updateResponseFilter({ uid: activeTabUid, responseFilter: value }))}
            onFilterExpandChange={(expanded) => dispatch(updateResponseFilterExpanded({ uid: activeTabUid, responseFilterExpanded: expanded }))}
            offerAgentReport
          />
        );
      }
      case 'headers': {
        return <ResponseHeaders headers={response.headers} />;
      }
      case 'timeline': {
        return <Timeline collection={collection} item={item} activeTabUid={activeTabUid} />;
      }
      case 'compare': {
        return (
          <ResponseCompare collection={collection} item={item} />
        );
      }
      case 'server': {
        // The source can be removed while this tab is open; the response is what is left to show.
        return hasServerLogs ? <ServerLogs collection={collection} item={item} /> : getTabPanel('response');
      }
      case 'diagnosis': {
        // The project can be unlinked while this tab is open.
        return hasDiagnosis ? <Diagnosis item={item} collection={collection} /> : getTabPanel('response');
      }
      case 'tests': {
        return (
          <TestResults
            item={item}
            collection={collection}
            results={item.testResults}
            assertionResults={item.assertionResults}
            preRequestTestResults={item.preRequestTestResults}
            postResponseTestResults={item.postResponseTestResults}
          />
        );
      }

      default: {
        return <div>{t('COMMON.NOT_FOUND_404')}</div>;
      }
    }
  };

  if (item.response && item.status === 'skipped') {
    return (
      <StyledWrapper className="flex h-full relative">
        <SkippedRequest />
      </StyledWrapper>
    );
  }

  if (isLoading && !item.response) {
    return (
      <StyledWrapper className="flex flex-col h-full relative">
        <Overlay item={item} collection={collection} />
      </StyledWrapper>
    );
  }

  if (!item.response && !requestTimeline?.length) {
    return (
      <HeightBoundContainer>
        <Placeholder />
      </HeightBoundContainer>
    );
  }

  if (!activeTabUid) {
    return <div>{t('COMMON.SOMETHING_WENT_WRONG')}</div>;
  }

  if (!focusedTab || !focusedTab.uid || !focusedTab.responsePaneTab) {
    return <div className="pb-4 px-4">{t('COMMON.AN_ERROR_OCCURRED')}</div>;
  }

  const alertsSection = !isLoading && isResponseTabActive ? (
    <ResponseAlertsSection item={item} collection={collection} responsePaneErrors={responsePaneErrors} explainsFailingStatus />
  ) : null;

  const errorsIcon = responsePaneErrors.isCardClosed ? (
    <ResponseErrorsIcon count={responsePaneErrors.errors.length} onClick={responsePaneErrors.reopenCard} />
  ) : null;

  const rightContent = !isLoading ? (
    <div ref={rightContentRef} className="flex justify-end items-center right-side-container gap-3">
      {errorsIcon}
      {isResponseTabActive && item?.response && !(item.response?.stream ?? false) ? (
        <>
          {/* Result View Tabs (Visualizations + Response Format) */}
          <div className="result-view-tabs">

            {/* Response Format */}
            <QueryResultTypeSelector
              formatOptions={previewFormatOptions}
              formatValue={selectedFormat}
              onFormatChange={handleFormatChange}
              onPreviewTabSelect={handleViewTabChange}
              selectedTab={selectedViewTab}
              isActiveTab={selectedViewTab === 'editor' || selectedViewTab === 'preview'}
              onTabSelect={() => {
                handleViewTabChange('editor');
              }}
            />
          </div>
        </>
      ) : null}
      <div className="flex items-center response-pane-status" data-testid="response-pane-status">
        <StatusCode status={response.status} isStreaming={item.response?.stream?.running} />
        {item.response?.stream?.running
          ? <ResponseStopWatch startTimestamp={item.requestSent?.timestamp} />
          : <ResponseTime duration={response.duration} />}
        <ResponseSize size={responseSize} />
      </div>

      <div className="flex items-center response-pane-actions">
        {focusedTab?.responsePaneTab === 'timeline' ? (
          <ClearTimeline item={item} collection={collection} />
        ) : item?.response && !item?.response?.error ? (
          <ResponsePaneActions
            item={item}
            collection={collection}
            responseSize={responseSize}
            selectedFormat={selectedFormat}
            selectedTab={selectedViewTab}
            data={response.data}
            dataBuffer={response.dataBuffer}
          />
        ) : null}
      </div>
    </div>
  ) : null;

  return (
    <StyledWrapper className="flex flex-col h-full relative">
      <div className="px-4">
        <ResponsiveTabs
          tabs={allTabs}
          activeTab={focusedTab.responsePaneTab}
          onTabSelect={selectTab}
          rightContent={rightContent}
          rightContentRef={rightContentRef}
          rightContentExpandedWidth={RIGHT_CONTENT_EXPANDED_WIDTH}
        />
      </div>
      <section className="response-pane-content">
        {isLoading ? <Overlay item={item} collection={collection} /> : null}
        {alertsSection}
        {isResponseTabActive && !isLoading ? <ResponseTimings timeline={item.response?.timeline} /> : null}
        <div
          className={classnames('response-tab-content', { hidden: responsePaneErrors.isCardFullPane })}
          data-testid="response-tab-content"
          onContextMenu={(event) => setAsVariable.openFromDomSelection(event, { collection, item })}
        >
          {!item?.response ? (
            focusedTab?.responsePaneTab === 'timeline' && requestTimeline?.length ? (
              <Timeline
                collection={collection}
                item={item}
                activeTabUid={activeTabUid}
              />
            ) : null
          ) : (
            <>{getTabPanel(focusedTab.responsePaneTab)}</>
          )}
        </div>
      </section>
    </StyledWrapper>
  );
};

export default ResponsePane;
