import React, { lazy, Suspense, useMemo, useRef } from 'react';
import CodeEditor from 'components/CodeEditor/index';
import { get } from 'lodash';
import { useDispatch, useSelector } from 'react-redux';
import { sendRequest, saveRequest } from 'providers/ReduxStore/slices/collections/actions';
import { usePersistedState } from 'hooks/usePersistedState';
import XmlPreview from './XmlPreview/index';
import TextPreview from './TextPreview';
import HtmlPreview from './HtmlPreview';
import VideoPreview from './VideoPreview';
import JsonPreview from './JsonPreview';
import { resolveLinkClickHandler } from 'utils/codemirror/linkClickHandler';
import { useTranslation } from 'react-i18next';

const PdfPreview = lazy(() => import('./PdfPreview'));

const QueryResultPreview = ({
  selectedTab,
  data,
  dataBuffer,
  formattedData,
  item,
  contentType,
  collection,
  codeMirrorMode,
  previewMode,
  disableRunEventListener,
  displayedTheme,
  docKey
}) => {
  const { t } = useTranslation();
  const preferences = useSelector((state) => state.app.preferences);
  const dispatch = useDispatch();
  const editorRef = useRef(null);
  const [responseScroll, setResponseScroll] = usePersistedState({ key: `response-body-scroll-${item.uid}`, default: 0 });

  const onRun = () => {
    if (disableRunEventListener) {
      return;
    }

    dispatch(sendRequest(item, collection.uid));
  };

  const onSave = () => dispatch(saveRequest(item.uid, collection.uid));

  // Same type as the request this response belongs to (HTTP -> HTTP, GraphQL -> GraphQL).
  const handleResponseLinkClick = useMemo(
    () => resolveLinkClickHandler(item, collection),
    [item, collection]
  );

  if (selectedTab === 'editor') {
    return (
      <CodeEditor
        ref={editorRef}
        collection={collection}
        docKey={docKey || 'response:editor'}
        font={get(preferences, 'font.codeFont', 'default')}
        fontSize={get(preferences, 'font.codeFontSize')}
        theme={displayedTheme}
        onRun={onRun}
        onSave={onSave}
        value={formattedData}
        mode={codeMirrorMode}
        initialScroll={responseScroll}
        onScroll={setResponseScroll}
        onLinkClick={handleResponseLinkClick}
        readOnly
      />
    );
  }

  switch (previewMode) {
    case 'preview-web': {
      const baseUrl = item.requestSent?.url || '';
      return <HtmlPreview data={data} baseUrl={baseUrl} />;
    }
    case 'preview-image': {
      return <img src={`data:${contentType.replace(/\;(.*)/, '')};base64,${dataBuffer}`} />;
    }
    case 'preview-pdf': {
      return (
        <Suspense fallback={null}>
          <PdfPreview dataBuffer={dataBuffer} />
        </Suspense>
      );
    }
    case 'preview-audio': {
      return (
        <audio controls src={`data:${contentType.replace(/\;(.*)/, '')};base64,${dataBuffer}`} className="mx-auto" />
      );
    }
    case 'preview-video': {
      return <VideoPreview contentType={contentType} dataBuffer={dataBuffer} />;
    }
    case 'preview-json': {
      return <JsonPreview data={data} displayedTheme={displayedTheme} onLinkClick={handleResponseLinkClick} />;
    }

    case 'preview-text': {
      return <TextPreview data={data} onLinkClick={handleResponseLinkClick} />;
    }

    case 'preview-xml': {
      return <XmlPreview data={data} onLinkClick={handleResponseLinkClick} />;
    }

    default:
      return (
        <div className="p-4 flex flex-col items-center justify-center h-full text-center">
          <div className="text-lg font-semibold text-gray-700 dark:text-gray-200 mb-2">
            {t('RESPONSE_PANE.NO_PREVIEW_AVAILABLE')}
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            {t('RESPONSE_PANE.SORRY_NO_PREVIEW_IS_AVAILABLE_FOR')}
          </div>
        </div>
      );
  }
};

export default QueryResultPreview;
