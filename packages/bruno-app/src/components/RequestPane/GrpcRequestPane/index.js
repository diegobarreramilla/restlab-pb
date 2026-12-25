import React, { useMemo, useCallback, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { updateRequestPaneTab } from 'providers/ReduxStore/slices/tabs';
import { GRPC_SCRIPT_KEYS } from '@usebruno/common';
import RequestHeaders from 'components/RequestPane/RequestHeaders';
import GrpcBody from 'components/RequestPane/GrpcBody';
import GrpcScript from 'components/RequestPane/GrpcScript';
import GrpcAuth from './GrpcAuth/index';
import StatusDot from 'components/StatusDot/index';
import HeightBoundContainer from 'ui/HeightBoundContainer';
import find from 'lodash/find';
import Documentation from 'components/Documentation/index';
import DocsAction from 'components/Documentation/DocsAction';
import { getPropertyFromDraftOrRequest } from 'utils/collections/index';
import ResponsiveTabs from 'ui/ResponsiveTabs';
import StyledWrapper from './StyledWrapper';
import TabBarAiAssist from '../TabBarAiAssist';
import { hasEffectiveAuth } from 'utils/auth';
import { AUTH_MODES_GRPC } from 'utils/common/constants';
import StatusBadge from 'ui/StatusBadge';
import { usePaneTabUid } from 'hooks/usePaneTab';
import { useTranslation } from 'react-i18next';

const hasGrpcScriptError = (item) =>
  Boolean(
    item.beforeCallStartScriptErrorMessage
    || item.beforeMessageSendScriptErrorMessage
    || item.afterMessageReceiveScriptErrorMessage
    || item.afterCallEndScriptErrorMessage
  );

const GrpcRequestPane = ({ item, collection, handleRun }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const tabs = useSelector((state) => state.tabs.tabs);
  const activeTabUid = usePaneTabUid();
  const rightContentRef = useRef(null);
  const focusedTab = find(tabs, (t) => t.uid === activeTabUid);
  const requestPaneTab = focusedTab?.requestPaneTab;

  const selectTab = useCallback((tab) => {
    dispatch(
      updateRequestPaneTab({
        uid: item.uid,
        requestPaneTab: tab
      })
    );
  }, [dispatch, item.uid]);

  const tabPanel = useMemo(() => {
    switch (requestPaneTab) {
      case 'body': {
        return <GrpcBody item={item} collection={collection} hideModeSelector={true} hidePrettifyButton={true} handleRun={handleRun} />;
      }
      case 'headers': {
        return <RequestHeaders item={item} collection={collection} addHeaderText={t('REQUEST_PANE.ADD_METADATA')} />;
      }
      case 'auth': {
        return <GrpcAuth item={item} collection={collection} />;
      }
      case 'script': {
        return <GrpcScript item={item} collection={collection} handleRun={handleRun} />;
      }
      case 'docs': {
        return <Documentation item={item} collection={collection} />;
      }
      default: {
        return <div className="mt-4">{t('COMMON.NOT_FOUND_404')}</div>;
      }
    }
  }, [requestPaneTab, item, collection, handleRun, t]);

  const body = getPropertyFromDraftOrRequest(item, 'request.body');
  const headers = getPropertyFromDraftOrRequest(item, 'request.headers');
  const docs = getPropertyFromDraftOrRequest(item, 'request.docs');
  const script = getPropertyFromDraftOrRequest(item, 'request.script');
  const hasScript = GRPC_SCRIPT_KEYS.some((hook) => script?.[hook]?.trim().length > 0);
  const hasScriptError = hasGrpcScriptError(item);
  const itemAuthMode = item.draft?.request?.auth?.mode ?? item.request?.auth?.mode ?? item.root?.request?.auth?.mode;
  const hasAuth = useMemo(
    () => hasEffectiveAuth(collection, item, AUTH_MODES_GRPC),
    [item, itemAuthMode, collection]
  );
  const activeHeadersLength = headers.filter((header) => header.enabled).length;
  const grpcMessagesCount = body?.grpc?.length || 0;

  // Determine if this is a client streaming request
  const request = item.draft ? item.draft.request : item.request;
  const isClientStreaming = request.methodType === 'client-streaming' || request.methodType === 'bidi-streaming';

  const allTabs = useMemo(() => {
    const getMessageIndicator = () => {
      if (grpcMessagesCount > 0) {
        return isClientStreaming ? (
          <sup className="ml-[.125rem] font-medium">{grpcMessagesCount}</sup>
        ) : (
          <StatusDot />
        );
      }
      return null;
    };

    return [
      {
        key: 'body',
        label: t('COMMON.MESSAGE'),
        indicator: getMessageIndicator()
      },
      {
        key: 'headers',
        label: t('REQUEST_PANE.METADATA'),
        indicator: activeHeadersLength > 0 ? <sup className="ml-[.125rem] font-medium">{activeHeadersLength}</sup> : null
      },
      {
        key: 'auth',
        label: t('COMMON.AUTH'),
        indicator: hasAuth ? <StatusDot type="default" dataTestId="auth" /> : null
      },
      {
        key: 'script',
        label: (
          <span className="flex items-center gap-2">
            {t('COMMON.SCRIPT')}
            <StatusBadge status="info" size="xs">{t('COMMON.BETA')}</StatusBadge>
          </span>
        ),
        indicator: hasScript ? <StatusDot type={hasScriptError ? 'error' : 'default'} dataTestId="script" /> : null
      },
      {
        key: 'docs',
        label: t('COMMON.DOCS'),
        indicator: docs && docs.length > 0 ? <StatusDot type="default" /> : null
      }
    ];
  }, [grpcMessagesCount, isClientStreaming, activeHeadersLength, hasAuth, hasScript, hasScriptError, docs, t]);

  // Initialize tab to 'body' if no tab is currently set
  useEffect(() => {
    if (activeTabUid && focusedTab?.uid && !requestPaneTab) {
      selectTab('body');
    }
  }, [activeTabUid, focusedTab?.uid, requestPaneTab, selectTab]);

  // Return error for truly missing active/focused tabs
  if (!activeTabUid || !focusedTab?.uid) {
    return <div className="pb-4 px-4">{t('COMMON.AN_ERROR_OCCURRED')}</div>;
  }

  // Return null during initialization while requestPaneTab is being set by useEffect
  if (!requestPaneTab) {
    return null;
  }

  let rightContent = null;
  switch (requestPaneTab) {
    case 'docs':
      rightContent = (
        <div ref={rightContentRef} className="flex items-center gap-2">
          <DocsAction />
          <TabBarAiAssist item={item} collection={collection} activeTab={requestPaneTab} />
        </div>
      );
      break;
    default:
      rightContent = null;
  }

  return (
    <StyledWrapper className="flex flex-col h-full relative">
      <ResponsiveTabs
        tabs={allTabs}
        activeTab={requestPaneTab}
        onTabSelect={selectTab}
        rightContent={rightContent}
        rightContentRef={rightContent ? rightContentRef : null}
      />

      <section
        className="flex w-full flex-1 h-full mt-4"
      >
        <HeightBoundContainer>
          {tabPanel}
        </HeightBoundContainer>
      </section>
    </StyledWrapper>
  );
};

export default GrpcRequestPane;
