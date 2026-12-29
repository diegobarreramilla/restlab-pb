import React, { useEffect, useRef } from 'react';
import { get } from 'lodash';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from 'providers/Theme';
import { updateRequestBody } from 'providers/ReduxStore/slices/collections';
import { saveRequest } from 'providers/ReduxStore/slices/collections/actions';
import { sendGrpcMessage, generateGrpcSampleMessage } from 'utils/network/index';
import useLocalStorage from 'hooks/useLocalStorage';

import CodeEditor from 'components/CodeEditor/index';
import Button from 'ui/Button';
import StyledWrapper from './StyledWrapper';
import { usePersistedState } from 'hooks/usePersistedState';
import { IconSend, IconRefresh, IconWand, IconPlus, IconTrash } from '@tabler/icons';
import ToolHint from 'components/ToolHint/index';
import { toastError } from 'utils/common/error';
import toast from 'react-hot-toast';
import { getAbsoluteFilePath } from 'utils/common/path';
import { prettifyJsonString } from 'utils/common/index';
import useKeybinding from 'hooks/useKeybinding';
import { REQUEST_BODY_EDITOR_CLASS } from 'utils/common/constants';
import { useTranslation } from 'react-i18next';

const MessageToolbar = ({
  index,
  canClientStream,
  isConnectionActive,
  onSend,
  onRegenerateMessage,
  onPrettify,
  onDeleteMessage,
  showDelete
}) => {
  const { t } = useTranslation();
  return (
    <div className="message-toolbar">
      <span className="message-label">{t('REQUEST_PANE.MESSAGE_NUMBER', { number: index + 1 })}</span>
      <div className="toolbar-actions mr-2">
        <ToolHint text={t('REQUEST_PANE.FORMAT_JSON')} toolhintId={`prettify-msg-${index}`}>
          <button onClick={onPrettify} className="toolbar-btn">
            <IconWand size={16} strokeWidth={1.5} />
          </button>
        </ToolHint>

        <ToolHint text={t('REQUEST_PANE.GENERATE_SAMPLE')} toolhintId={`regenerate-msg-${index}`}>
          <button onClick={onRegenerateMessage} className="toolbar-btn" data-testid={`grpc-regenerate-message-${index}`}>
            <IconRefresh size={16} strokeWidth={1.5} />
          </button>
        </ToolHint>

        {canClientStream && (
          <ToolHint text={isConnectionActive ? t('REQUEST_PANE.SEND_MESSAGE') : t('REQUEST_PANE.CONNECTION_NOT_ACTIVE')} toolhintId={`send-msg-${index}`}>
            <button
              onClick={onSend}
              disabled={!isConnectionActive}
              className={`toolbar-btn ${!isConnectionActive ? 'disabled' : ''}`}
              data-testid={`grpc-send-message-${index}`}
            >
              <IconSend size={16} strokeWidth={1.5} />
            </button>
          </ToolHint>
        )}

        {showDelete && (
          <ToolHint text={t('REQUEST_PANE.DELETE_MESSAGE')} toolhintId={`delete-msg-${index}`}>
            <button onClick={onDeleteMessage} className="toolbar-btn delete">
              <IconTrash size={16} strokeWidth={1.5} />
            </button>
          </ToolHint>
        )}
      </div>
    </div>
  );
};

const SingleGrpcMessage = ({ message, item, collection, index, methodType, handleRun, canClientSendMultipleMessages, isLast, onPrettify }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const editorRef = useRef(null);
  const { displayedTheme } = useTheme();
  const preferences = useSelector((state) => state.app.preferences);
  const [grpcScroll, setGrpcScroll] = usePersistedState({ key: `request-grpc-msg-scroll-${item.uid}-${index}`, default: 0 });
  const body = item.draft ? get(item, 'draft.request.body') : get(item, 'request.body');
  const isConnectionActive = useSelector((state) => state.collections.activeConnections.includes(item.uid));

  const [reflectionCache] = useLocalStorage('routejay.grpc.reflectionCache', {});
  const [protofileCache] = useLocalStorage('routejay.grpc.protofileCache', {});

  const canClientStream = methodType === 'client-streaming' || methodType === 'bidi-streaming';
  const { name, content } = message;

  const onEdit = (value) => {
    const currentMessages = [...(body.grpc || [])];
    currentMessages[index] = {
      name: name ? name : `message ${index + 1}`,
      content: value
    };
    dispatch(updateRequestBody({
      content: currentMessages,
      itemUid: item.uid,
      collectionUid: collection.uid
    }));
  };

  const onSend = async () => {
    try {
      const { success, error } = await sendGrpcMessage(item, collection.uid, content);
      if (!success) {
        toastError(new Error(error), t('MESSAGES.MESSAGE_NOT_SENT'));
      }
    } catch (error) {
      console.error('Error sending message:', error);
      toastError(error, t('MESSAGES.MESSAGE_NOT_SENT'));
    }
  };

  const onSave = () => dispatch(saveRequest(item.uid, collection.uid));

  const onRegenerateMessage = async () => {
    try {
      const methodPath = item.draft?.request?.method || item.request?.method;
      if (!methodPath) {
        toastError(new Error(t('ERRORS.METHOD_PATH_NOT_FOUND_IN_REQUEST')));
        return;
      }

      const url = item.draft?.request?.url || item.request?.url;
      const protoPath = item.draft?.request?.protoPath || item.request?.protoPath;

      let methodMetadata = null;
      if (protoPath) {
        const absolutePath = getAbsoluteFilePath(collection.pathname, protoPath);
        const cachedMethods = protofileCache[absolutePath];
        if (cachedMethods) {
          methodMetadata = cachedMethods.find((method) => method.path === methodPath);
        }
      } else if (url) {
        const cachedMethods = reflectionCache[url];
        if (cachedMethods) {
          methodMetadata = cachedMethods.find((method) => method.path === methodPath);
        }
      }

      const result = await generateGrpcSampleMessage(methodPath, content, {
        arraySize: 2,
        methodMetadata
      });

      if (result.success) {
        const currentMessages = [...(body.grpc || [])];
        currentMessages[index] = {
          name: name ? name : `message ${index + 1}`,
          content: result.message
        };
        dispatch(updateRequestBody({
          content: currentMessages,
          itemUid: item.uid,
          collectionUid: collection.uid
        }));
        toast.success(t('REQUEST_PANE.SAMPLE_MESSAGE_GENERATED'));
      } else {
        toastError(new Error(result.error || t('ERRORS.FAILED_TO_GENERATE_SAMPLE_MESSAGE')));
      }
    } catch (error) {
      console.error('Error generating sample message:', error);
      toastError(error);
    }
  };

  const onDeleteMessage = () => {
    const currentMessages = [...(body.grpc || [])];
    currentMessages.splice(index, 1);
    dispatch(updateRequestBody({
      content: currentMessages,
      itemUid: item.uid,
      collectionUid: collection.uid
    }));
  };

  const isSingleMessage = !canClientSendMultipleMessages || body.grpc.length === 1;

  return (
    <div className={`message-container ${isSingleMessage ? 'single' : ''} ${isLast ? 'last' : ''}`}>
      <MessageToolbar
        index={index}
        canClientStream={canClientStream}
        isConnectionActive={isConnectionActive}
        onSend={onSend}
        onRegenerateMessage={onRegenerateMessage}
        onPrettify={onPrettify}
        onDeleteMessage={onDeleteMessage}
        showDelete={index > 0}
      />
      <div className={`editor-container ${REQUEST_BODY_EDITOR_CLASS}`}>
        <CodeEditor
          ref={editorRef}
          collection={collection}
          item={item}
          theme={displayedTheme}
          font={get(preferences, 'font.codeFont', 'default')}
          fontSize={get(preferences, 'font.codeFontSize')}
          value={content}
          onEdit={onEdit}
          onRun={handleRun}
          onSave={onSave}
          mode="application/ld+json"
          enableVariableHighlighting={true}
          initialScroll={grpcScroll}
          onScroll={setGrpcScroll}
        />
      </div>
    </div>
  );
};

const GrpcBody = ({ item, collection, handleRun }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const messagesContainerRef = useRef(null);
  const body = item.draft ? get(item, 'draft.request.body') : get(item, 'request.body');
  const methodType = item.draft ? get(item, 'draft.request.methodType') : get(item, 'request.methodType');
  const canClientSendMultipleMessages = methodType === 'client-streaming' || methodType === 'bidi-streaming';

  useEffect(() => {
    if (messagesContainerRef.current && body?.grpc?.length > 0) {
      const container = messagesContainerRef.current;
      container.scrollTop = container.scrollHeight;
    }
  }, [body?.grpc?.length]);

  const addNewMessage = () => {
    const currentMessages = Array.isArray(body.grpc) ? [...body.grpc] : [];
    currentMessages.push({
      name: `message ${currentMessages.length + 1}`,
      content: '{}'
    });
    dispatch(updateRequestBody({
      content: currentMessages,
      itemUid: item.uid,
      collectionUid: collection.uid
    }));
  };

  const onPrettifyMessage = (index) => {
    const message = body?.grpc?.[index];
    if (!message) return;
    try {
      const prettyBodyJson = prettifyJsonString(message.content);
      const currentMessages = [...body.grpc];
      currentMessages[index] = {
        name: message.name ? message.name : `message ${index + 1}`,
        content: prettyBodyJson
      };
      dispatch(updateRequestBody({
        content: currentMessages,
        itemUid: item.uid,
        collectionUid: collection.uid
      }));
    } catch (e) {
      toastError(new Error(t('ERRORS.UNABLE_TO_PRETTIFY_INVALID_JSON_FORMAT')));
    }
  };

  useKeybinding('prettify', (e) => {
    if (!e.target.closest(`.${REQUEST_BODY_EDITOR_CLASS}`)) return;
    const message = e.target.closest('.message-container');
    onPrettifyMessage([...message.parentElement.children].indexOf(message));
    return false;
  });

  if (!body?.grpc || !Array.isArray(body.grpc)) {
    return (
      <StyledWrapper>
        <div className="empty-state">
          <p>{t('REQUEST_PANE.NO_GRPC_MESSAGES_AVAILABLE')}</p>
          <Button
            onClick={addNewMessage}
            variant="filled"
            color="secondary"
            size="sm"
            icon={<IconPlus size={14} strokeWidth={1.5} />}
          >
            {t('REQUEST_PANE.ADD_MESSAGE')}
          </Button>
        </div>
      </StyledWrapper>
    );
  }

  const messagesToShow = body.grpc.filter((_, index) => canClientSendMultipleMessages || index === 0);

  return (
    <StyledWrapper>
      <div
        ref={messagesContainerRef}
        data-testid="grpc-messages-container"
        className={`messages-container ${canClientSendMultipleMessages && messagesToShow.length > 1 ? 'multi' : 'single'}`}
      >
        {messagesToShow.map((message, index) => (
          <SingleGrpcMessage
            key={index}
            message={message}
            item={item}
            collection={collection}
            index={index}
            methodType={methodType}
            handleRun={handleRun}
            canClientSendMultipleMessages={canClientSendMultipleMessages}
            isLast={index === messagesToShow.length - 1}
            onPrettify={() => onPrettifyMessage(index)}
          />
        ))}
      </div>

      {canClientSendMultipleMessages && (
        <div className="add-message-footer">
          <Button
            onClick={addNewMessage}
            variant="filled"
            color="secondary"
            size="sm"
            fullWidth
            icon={<IconPlus size={14} strokeWidth={1.5} />}
            data-testid="grpc-add-message-button"
          >
            {t('REQUEST_PANE.ADD_MESSAGE')}
          </Button>
        </div>
      )}
    </StyledWrapper>
  );
};

export default GrpcBody;
