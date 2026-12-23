import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import get from 'lodash/get';
import Tippy from '@tippyjs/react';
import { IconX, IconArrowBackUp, IconPlayerStop } from '@tabler/icons';
import IconSparkles from 'components/Icons/IconSparkles';
import Button from 'ui/Button';
import AiContextPreview from 'components/AiContextPreview';
import useAiPreview from 'hooks/useAiPreview';
import useDebounce from 'hooks/useDebounce';
import { aiGenerateScript, previewAiGeneration, stopAiGeneration } from 'utils/ai';
import StyledWrapper, { PopupWrapper } from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const SUGGESTIONS = {
  'tests': [
    { labelKey: 'AI_ASSIST.STATUS_200', promptKey: 'AI_ASSIST.PROMPT_STATUS_200' },
    { labelKey: 'AI_ASSIST.JSON_BODY', promptKey: 'AI_ASSIST.PROMPT_JSON_BODY' },
    { labelKey: 'COMMON.HEADERS', promptKey: 'AI_ASSIST.PROMPT_HEADERS' },
    { labelKey: 'AI_ASSIST.RESPONSE_TIME', promptKey: 'AI_ASSIST.PROMPT_RESPONSE_TIME' }
  ],
  'pre-request': [
    { labelKey: 'AI_ASSIST.AUTH_HEADER', promptKey: 'AI_ASSIST.PROMPT_AUTH_HEADER' },
    { labelKey: 'COMMON.TIMESTAMP', promptKey: 'AI_ASSIST.PROMPT_TIMESTAMP' },
    { labelKey: 'AI_ASSIST.RANDOM_ID', promptKey: 'AI_ASSIST.PROMPT_RANDOM_ID' }
  ],
  'post-response': [
    { labelKey: 'AI_ASSIST.SAVE_TOKEN', promptKey: 'AI_ASSIST.PROMPT_SAVE_TOKEN' },
    { labelKey: 'AI_ASSIST.SAVE_ID', promptKey: 'AI_ASSIST.PROMPT_SAVE_ID' },
    { labelKey: 'AI_ASSIST.LOG_RESPONSE', promptKey: 'AI_ASSIST.PROMPT_LOG_RESPONSE' }
  ],
  'docs': [
    { labelKey: 'COMMON.OVERVIEW', promptKey: 'AI_ASSIST.PROMPT_OVERVIEW' },
    { labelKey: 'COMMON.REQUEST', promptKey: 'AI_ASSIST.PROMPT_REQUEST' },
    { labelKey: 'AI_ASSIST.EXAMPLES', promptKey: 'AI_ASSIST.PROMPT_EXAMPLES' },
    { labelKey: 'AI_ASSIST.ERRORS', promptKey: 'AI_ASSIST.PROMPT_ERRORS' }
  ],
  'app-request': [
    { labelKey: 'AI_ASSIST.SEND_BUTTON', promptKey: 'AI_ASSIST.PROMPT_SEND_BUTTON' },
    { labelKey: 'AI_ASSIST.FORM_FOR_BODY', promptKey: 'AI_ASSIST.PROMPT_FORM_FOR_BODY' },
    { labelKey: 'AI_ASSIST.RESPONSE_VIEWER', promptKey: 'AI_ASSIST.PROMPT_RESPONSE_VIEWER' },
    { labelKey: 'AI_ASSIST.TEST_RESULTS', promptKey: 'AI_ASSIST.PROMPT_TEST_RESULTS' }
  ],
  'app-collection': [
    { labelKey: 'AI_ASSIST.REQUEST_LIST', promptKey: 'AI_ASSIST.PROMPT_REQUEST_LIST' },
    { labelKey: 'AI_ASSIST.DASHBOARD', promptKey: 'AI_ASSIST.PROMPT_DASHBOARD' },
    { labelKey: 'AI_ASSIST.FORM_RUNNER', promptKey: 'AI_ASSIST.PROMPT_FORM_RUNNER' },
    { labelKey: 'AI_ASSIST.VARIABLES_PANEL', promptKey: 'AI_ASSIST.PROMPT_VARIABLES_PANEL' }
  ]
};

const TITLE_KEYS = {
  'tests': 'AI_ASSIST.GENERATE_TESTS',
  'pre-request': 'AI_ASSIST.GENERATE_PRE_REQUEST_SCRIPT',
  'post-response': 'AI_ASSIST.GENERATE_POST_RESPONSE_SCRIPT',
  'docs': 'AI_ASSIST.GENERATE_DOCUMENTATION',
  'app-request': 'AI_ASSIST.GENERATE_APP',
  'app-collection': 'AI_ASSIST.GENERATE_APP'
};

const PREVIEW_LABEL_KEYS = {
  'docs': 'AI_ASSIST.PREVIEW_REPLACES_CURRENT_DOCUMENTATION',
  'app-request': 'AI_ASSIST.PREVIEW_REPLACES_CURRENT_APP',
  'app-collection': 'AI_ASSIST.PREVIEW_REPLACES_CURRENT_APP'
};

const isValidType = (t) => SUGGESTIONS[t] !== undefined;

const AIAssist = ({ scriptType, currentScript, requestContext, docsContext, variables, onApply }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [generated, setGenerated] = useState(null);
  const streamIdRef = useRef(null);
  const tippyRef = useRef(null);

  const preferences = useSelector((state) => state.app.preferences);
  const isAiEnabled = get(preferences, 'ai.enabled', false);
  const reviewBeforeSend = get(preferences, 'ai.security.reviewBeforeSend', false);

  // The preview is built by the main process with the same code as the generation request.
  const fetchGenerationPreview = useCallback(
    (text) => previewAiGeneration({ scriptType, prompt: text, currentScript: currentScript || '', requestContext, docsContext, variables }),
    [scriptType, currentScript, requestContext, docsContext, variables]
  );
  const { state: previewState, open: openPreview, close: closePreview } = useAiPreview(fetchGenerationPreview);

  // An open read-only preview follows what the user is typing.
  const debouncedPrompt = useDebounce(prompt, 400);
  useEffect(() => {
    if (previewState?.mode === 'look') {
      openPreview('look', debouncedPrompt.trim());
    }
  }, [debouncedPrompt]);

  // Focus the prompt textarea when coming back from preview
  useEffect(() => {
    if (isOpen && generated == null && !previewState) {
      tippyRef.current?.popper?.querySelector('.popup-input')?.focus();
    }
  }, [isOpen, generated, previewState]);

  // handle Escape key: first close the request preview if it is open, then the popup
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (previewState) {
          closePreview();
        } else {
          tippyRef.current?.hide();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, previewState, closePreview]);

  const suggestions = useMemo(() => SUGGESTIONS[scriptType] || [], [scriptType]);
  const title = t(TITLE_KEYS[scriptType] ?? 'AI_ASSIST.GENERATE_WITH_AI');
  const previewLabel = t(PREVIEW_LABEL_KEYS[scriptType] ?? 'AI_ASSIST.PREVIEW_REPLACES_CURRENT_SCRIPT');

  const close = useCallback(() => {
    tippyRef.current?.hide();
  }, []);

  const handleGenerate = useCallback(
    async (overridePrompt, { reviewed = false } = {}) => {
      const text = (overridePrompt ?? prompt).trim();
      if (!text || isLoading) return;

      // With "Review before sending" on, the request waits for the user's approval of the preview.
      if (reviewBeforeSend && !reviewed) {
        openPreview('review', text);
        return;
      }

      closePreview();
      setIsLoading(true);
      setError(null);

      const streamId = `sparkle-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      streamIdRef.current = streamId;

      try {
        const result = await aiGenerateScript({
          scriptType,
          prompt: text,
          currentScript: currentScript || '',
          requestContext,
          docsContext,
          variables,
          streamId
        });
        if (result?.stopped) {
          return;
        }
        if (result?.error) {
          setError(result.error);
          return;
        }
        if (result?.content) {
          setGenerated(result.content);
        } else {
          setError('No content was generated. Try rephrasing your prompt.');
        }
      } catch (err) {
        setError(err?.message || 'Failed to generate script');
      } finally {
        streamIdRef.current = null;
        setIsLoading(false);
      }
    },
    [prompt, isLoading, scriptType, currentScript, requestContext, docsContext, variables, reviewBeforeSend, openPreview, closePreview]
  );

  const handleTogglePreview = useCallback(() => {
    if (previewState) {
      closePreview();
    } else {
      openPreview('look', prompt.trim());
    }
  }, [previewState, prompt, openPreview, closePreview]);

  const handleStop = useCallback(() => {
    if (streamIdRef.current) {
      stopAiGeneration(streamIdRef.current);
    }
  }, []);

  const handleApply = useCallback(() => {
    if (generated == null) return;
    onApply(generated);
    setGenerated(null);
    setPrompt('');
    close();
  }, [generated, onApply, close]);

  const handleBackToPrompt = useCallback(() => {
    setGenerated(null);
    setError(null);
  }, []);

  if (!isAiEnabled || !isValidType(scriptType)) return null;

  return (
    <StyledWrapper>
      <Tippy
        interactive
        trigger="click"
        placement="bottom-end"
        arrow={false}
        animation={false}
        maxWidth="none"
        appendTo={() => document.body}
        onCreate={(instance) => (tippyRef.current = instance)}
        onShow={(instance) => {
          setIsOpen(true);
          // rAF so the popup content is in the DOM
          requestAnimationFrame(() => instance.popper?.querySelector('.popup-input')?.focus());
        }}
        onHide={() => {
          setIsOpen(false);
          setError(null);
          closePreview();
        }}
        render={(attrs) => (
          <PopupWrapper className="ai-assist-popup" role="dialog" aria-label={title} tabIndex={-1} {...attrs}>
            <div className="popup-header">
              <span className="popup-title">
                <IconSparkles size={12} strokeWidth={1.75} />
                {title}
              </span>
              <button className="popup-close" onClick={close} type="button" aria-label={t('COMMON.CLOSE')}>
                <IconX size={14} />
              </button>
            </div>

            {previewState ? (
              <>
                <div className="popup-context-preview">
                  {/* The popup already has its own close button and, in the read-only look, a Back button. */}
                  <AiContextPreview
                    preview={previewState.preview}
                    error={previewState.error}
                    isLoading={previewState.status === 'loading' && !previewState.preview}
                    title={previewState.mode === 'review' ? t('AI_ASSIST.REVIEW_BEFORE_SENDING') : t('AI_ASSIST.WHAT_WILL_BE_SENT')}
                    confirmLabel={t('AI_ASSIST.GENERATE')}
                    showClose={false}
                    onConfirm={previewState.mode === 'review' ? () => handleGenerate(previewState.arg, { reviewed: true }) : undefined}
                    onClose={closePreview}
                  />
                </div>
                {previewState.mode === 'look' && (
                  <div className="popup-footer">
                    <button className="btn-secondary" type="button" onClick={closePreview} data-testid="ai-assist-preview-back">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <IconArrowBackUp size={12} /> {t('COMMON.BACK')}
                      </span>
                    </button>
                  </div>
                )}
              </>
            ) : generated == null ? (
              <>
                <div className="popup-body">
                  <textarea
                    className="popup-input"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleGenerate();
                      }
                    }}
                    placeholder={t('AI_ASSIST.DESCRIBE_WHAT_YOU_WANT_TO_GENERATE')}
                    rows={3}
                    disabled={isLoading}
                  />

                  {!isLoading && !prompt && suggestions.length > 0 && (
                    <div className="popup-suggestions">
                      {suggestions.map((s) => (
                        <button
                          key={s.labelKey}
                          className="suggestion-chip"
                          type="button"
                          onClick={() => handleGenerate(t(s.promptKey))}
                          disabled={isLoading}
                        >
                          {t(s.labelKey)}
                        </button>
                      ))}
                    </div>
                  )}

                  {error && <div className="popup-error">{error}</div>}
                </div>

                <div className="popup-footer">
                  {isLoading ? (
                    <span className="popup-loading">
                      <span className="loading-spinner" />
                      Generating...
                    </span>
                  ) : (
                    <span className="popup-hint-group">
                      <span className="popup-hint">{t('AI_ASSIST.ENTER_TO_GENERATE_SHIFT_ENTER_FOR')}</span>
                      <button
                        type="button"
                        className="popup-link"
                        onClick={handleTogglePreview}
                        title={t('AI_ASSIST.SEE_EXACTLY_WHAT_WILL_BE_SENT')}
                        data-testid="ai-assist-preview-toggle"
                      >
                        {t('AI_ASSIST.WHAT_S_SENT')}
                      </button>
                    </span>
                  )}
                  {isLoading ? (
                    <Button
                      variant="filled"
                      color="danger"
                      size="sm"
                      rounded="sm"
                      icon={<IconPlayerStop size={12} />}
                      onClick={handleStop}
                      title={t('AI_ASSIST.STOP_GENERATING')}
                    >
                      {t('AI_ASSIST.STOP')}
                    </Button>
                  ) : (
                    <button
                      className="btn-generate"
                      type="button"
                      onClick={() => handleGenerate()}
                      disabled={!prompt.trim()}
                    >
                      {t('AI_ASSIST.GENERATE')}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="popup-body">
                  <div className="preview-section">
                    <span className="preview-label">{previewLabel}</span>
                    <div className="preview-code">
                      <pre>{generated}</pre>
                    </div>
                  </div>
                </div>

                <div className="popup-footer">
                  <button className="btn-secondary" type="button" onClick={handleBackToPrompt}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <IconArrowBackUp size={12} /> {t('COMMON.BACK')}
                    </span>
                  </button>
                  <button className="btn-generate" type="button" onClick={handleApply}>
                    {t('AI_ASSIST.APPLY')}
                  </button>
                </div>
              </>
            )}
          </PopupWrapper>
        )}
      >
        <button
          className={`ai-assist-trigger ${isOpen ? 'open' : ''}`}
          title={title}
          type="button"
          aria-label={title}
          data-testid={`ai-assist-trigger-${scriptType}`}
        >
          <IconSparkles size={14} strokeWidth={1.75} />
        </button>
      </Tippy>
    </StyledWrapper>
  );
};

export default AIAssist;
