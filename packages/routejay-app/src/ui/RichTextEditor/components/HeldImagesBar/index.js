import React from 'react';
import { useTranslation } from 'react-i18next';
import StyledWrapper from './StyledWrapper';

const hostsOf = (urls) => [...new Set(urls.map((url) => new URL(url).host))].join(', ');

const HeldImagesBar = ({ urls, isStrict, onLoad }) => {
  const { t } = useTranslation();
  if (!urls.length) return null;

  return (
    <StyledWrapper data-testid="held-images">
      <span title={hostsOf(urls)}>{t('RICH_TEXT_EDITOR.HELD_IMAGES', { count: urls.length })}</span>
      {isStrict ? (
        <span data-testid="held-images-strict">{t('RICH_TEXT_EDITOR.HELD_IMAGES_STRICT')}</span>
      ) : (
        <button type="button" onClick={onLoad} data-testid="held-images-load">{t('RICH_TEXT_EDITOR.LOAD_IMAGES')}</button>
      )}
    </StyledWrapper>
  );
};

export default HeldImagesBar;
