import React from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import Markdown from 'components/MarkDown';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { updateActivePreferencesTab } from 'providers/ReduxStore/slices/app';
import englishContent from './CHANGELOG.md';
import spanishContent from './CHANGELOG_es.md';
import StyledWrapper from './StyledWrapper';

const PREFERENCE_LINKS = {
  // Preferences links mapping
};

const CONTENT = { en: englishContent, es: spanishContent };

const ChangelogTab = ({ collectionUid }) => {
  const dispatch = useDispatch();
  const { i18n } = useTranslation();

  const handleClick = (event) => {
    const anchor = event.target;
    if (!anchor) return;

    const preferencesTab = PREFERENCE_LINKS[anchor.getAttribute('href')];
    if (!preferencesTab) return;

    event.preventDefault();
    dispatch(updateActivePreferencesTab({ tab: preferencesTab }));
    dispatch(
      addTab({
        type: 'preferences',
        uid: collectionUid ? `${collectionUid}-preferences` : 'preferences',
        collectionUid
      })
    );
  };

  return (
    <StyledWrapper>
      <div className="changelog-body" onClick={handleClick}>
        <Markdown content={CONTENT[i18n.resolvedLanguage] ?? englishContent} hideLinkPopover={true} />
      </div>
    </StyledWrapper>
  );
};

export default ChangelogTab;
