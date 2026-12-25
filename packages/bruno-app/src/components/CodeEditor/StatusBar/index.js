import React from 'react';
import { formatSize } from 'utils/common';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

// Format names read the same in every language; only plain text and form are words
const MODE_NAMES = {
  gfm: 'markdown',
  htmlmixed: 'html'
};

const getModeLabel = (mode, t) => {
  if (!mode || mode === 'text/plain') return t('CODE_EDITOR.PLAIN_TEXT');
  if (mode === 'application/x-www-form-urlencoded') return t('CODE_EDITOR.FORM_MODE');
  if (MODE_NAMES[mode]) return MODE_NAMES[mode];
  return mode.split('/').pop().split('+').pop();
};

const encoder = new TextEncoder();

const StatusBar = ({ value, mode, longLineDetected, longLineMode, onToggle }) => {
  const { t } = useTranslation();
  const sizeText = formatSize(encoder.encode(value ?? '').length);
  const modeLabel = longLineMode ? t('CODE_EDITOR.PLAIN_TEXT') : getModeLabel(mode, t);

  return (
    <StyledWrapper data-testid="editor-status-bar">
      <span className="status-left">
        {t(longLineMode ? 'CODE_EDITOR.STATUS_DEGRADED' : 'CODE_EDITOR.STATUS', { size: sizeText, mode: modeLabel })}
      </span>
      {longLineDetected && (
        <button type="button" className="status-toggle" data-testid="editor-status-bar-toggle" onClick={onToggle}>
          {longLineMode ? t('CODE_EDITOR.ENABLE_FULL_EDITOR') : t('CODE_EDITOR.DISABLE_FULL_EDITOR')}
        </button>
      )}
    </StyledWrapper>
  );
};

export default StatusBar;
