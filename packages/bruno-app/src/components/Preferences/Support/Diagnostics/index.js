import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import Button from 'ui/Button';
import { callIpc } from 'utils/common/ipc';
import StyledWrapper from './StyledWrapper';

// The text is built in the main process from a fixed list of fields; the user reads all of it before copying.
const Diagnostics = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(null);

  const show = () => {
    callIpc('renderer:diagnostics:get')
      .then(setText)
      .catch(() => toast.error(t('SUPPORT.DIAGNOSTICS_FAILED')));
  };

  const copy = () => {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(t('SUPPORT.DIAGNOSTICS_COPIED')))
      .catch(() => toast.error(t('SUPPORT.DIAGNOSTICS_COPY_FAILED')));
  };

  return (
    <StyledWrapper className="support-group" aria-labelledby="support-diagnostics-label">
      <h3 className="support-group-label select-none" id="support-diagnostics-label">{t('SUPPORT.DIAGNOSTICS')}</h3>
      <p className="diagnostics-description">{t('SUPPORT.DIAGNOSTICS_DESCRIPTION')}</p>
      {text === null ? (
        <div>
          <Button size="sm" variant="outline" onClick={show} data-testid="support-diagnostics-show">
            {t('SUPPORT.DIAGNOSTICS_SHOW')}
          </Button>
        </div>
      ) : (
        <>
          <pre className="diagnostics-text" data-testid="support-diagnostics-text">{text}</pre>
          <div>
            <Button size="sm" onClick={copy} data-testid="support-diagnostics-copy">
              {t('SUPPORT.DIAGNOSTICS_COPY')}
            </Button>
          </div>
        </>
      )}
    </StyledWrapper>
  );
};

export default Diagnostics;
