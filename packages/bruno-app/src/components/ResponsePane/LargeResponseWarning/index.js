import React from 'react';
import { IconDownload, IconCopy, IconEye, IconAlertTriangle } from '@tabler/icons';
import toast from 'react-hot-toast';
import get from 'lodash/get';
import StyledWrapper from './StyledWrapper';
import { formatSize } from 'utils/common/index';
import Button from 'ui/Button/index';
import { MAX_RENDERABLE_RESPONSE_BYTES } from 'utils/common/constants';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const LargeResponseWarning = ({ item, responseSize, onRevealResponse }) => {
  const { t } = useTranslation();
  const { ipcRenderer } = window;
  const response = item.response || {};
  const isDownloadOnly = responseSize > MAX_RENDERABLE_RESPONSE_BYTES;

  const downloadResponseToFile = () => {
    return new Promise((resolve) => {
      ipcRenderer
        .invoke('renderer:save-response-to-file', response, item.requestSent.url, item.pathname)
        .then((result) => {
          if (result && result.success) {
            toast.success(t('RESPONSE_PANE.RESPONSE_DOWNLOADED_TO_FILE'));
          }
          resolve();
        })
        .catch((err) => {
          toast.error(get(err, 'error.message') || t('RESPONSE_PANE.SOMETHING_WENT_WRONG'));
          resolve();
        });
    });
  };

  const copyResponse = () => {
    try {
      const textToCopy = typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data, null, 2);

      navigator.clipboard.writeText(textToCopy).then(() => {
        toast.success(t('RESPONSE_PANE.RESPONSE_COPIED_TO_CLIPBOARD'));
      }).catch(() => {
        toast.error(t('RESPONSE_PANE.FAILED_TO_COPY_RESPONSE'));
      });
    } catch (error) {
      toast.error(t('RESPONSE_PANE.FAILED_TO_COPY_RESPONSE'));
    }
  };

  return (
    <StyledWrapper>
      <div className="warning-container">
        <div className="warning-icon">
          <IconAlertTriangle size={45} strokeWidth={2} />
        </div>
        <div className="warning-content">
          <div className="warning-title">
            {t('RESPONSE_PANE.LARGE_RESPONSE_WARNING')}
          </div>
          <div className="warning-description">
            <Trans i18nKey="RESPONSE_PANE.HANDLING_RESPONSES_OVER_COULD_DEGRADE_PERFORMANCE" values={{ size: formatSize(10 * 1024 * 1024) }} components={{ c0: <span className="size-highlight supported-size" /> }} />
            <br />
            <Trans i18nKey="RESPONSE_PANE.SIZE_OF_CURRENT_RESPONSE" values={{ size: formatSize(responseSize) }} components={{ c0: <span className="size-highlight current-size" /> }} />
            {isDownloadOnly ? (
              <>
                <br />
                <span data-testid="large-response-download-only">
                  <Trans i18nKey="RESPONSE_PANE.RESPONSES_OVER_CAN_ONLY_BE_DOWNLOADED" values={{ size: formatSize(MAX_RENDERABLE_RESPONSE_BYTES) }} components={{ c0: <span className="size-highlight" /> }} />
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>
      <div className="warning-actions">
        <Button
          icon={<IconEye size={18} strokeWidth={1.5} />}
          iconPosition="left"
          onClick={onRevealResponse}
          disabled={isDownloadOnly}
          data-testid="large-response-view"
          title={t('RESPONSE_PANE.SHOW_RESPONSE_CONTENT')}
          color="secondary"
          size="sm"
        >
          {t('COMMON.VIEW')}
        </Button>
        <Button
          icon={<IconDownload size={18} strokeWidth={1.5} />}
          iconPosition="left"
          onClick={downloadResponseToFile}
          disabled={!response.dataBuffer && !response.storedRequestUid}
          data-testid="large-response-download"
          title={t('RESPONSE_PANE.DOWNLOAD_RESPONSE_TO_FILE')}
          color="secondary"
          size="sm"
        >
          {t('RESPONSE_PANE.DOWNLOAD')}
        </Button>
        <Button
          icon={<IconCopy size={18} strokeWidth={1.5} />}
          iconPosition="left"
          onClick={copyResponse}
          disabled={isDownloadOnly || !response.data}
          data-testid="large-response-copy"
          title={t('RESPONSE_PANE.COPY_RESPONSE_TO_CLIPBOARD')}
          color="secondary"
          size="sm"
        >
          {t('COMMON.COPY')}
        </Button>
      </div>
    </StyledWrapper>
  );
};

export default LargeResponseWarning;
