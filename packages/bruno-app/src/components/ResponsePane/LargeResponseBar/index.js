import { useTranslation } from 'react-i18next';
import { formatSize } from 'utils/common';
import { canShowWholeResponse } from 'utils/large-response';
import ResponseDownload from '../ResponseDownload';
import StyledWrapper from './StyledWrapper';

/**
 * Says which part of a big response is on screen, with the ways to get the rest. `shownBytes` is null when
 * none of it is: the body stayed in the main process and can only be saved to a file.
 */
const LargeResponseBar = ({ item, responseSize, shownBytes, onShowAll }) => {
  const { t } = useTranslation();
  const size = formatSize(responseSize);
  const response = item.response || {};

  return (
    <StyledWrapper role="status" data-testid="large-response-bar">
      <span>
        {shownBytes === null
          ? t('RESPONSE_PANE.LARGE_NOT_SHOWN', { size })
          : t('RESPONSE_PANE.LARGE_SHOWING_START', { size, shown: formatSize(shownBytes, 0) })}
      </span>
      {shownBytes !== null && canShowWholeResponse(responseSize) && (
        <button type="button" onClick={onShowAll} data-testid="large-response-show-all">{t('RESPONSE_PANE.LARGE_SHOW_ALL')}</button>
      )}
      {(response.dataBuffer || response.storedRequestUid) && (
        <ResponseDownload item={item}>
          <button type="button" data-testid="large-response-download">{t('RESPONSE_PANE.LARGE_SAVE')}</button>
        </ResponseDownload>
      )}
    </StyledWrapper>
  );
};

export default LargeResponseBar;
