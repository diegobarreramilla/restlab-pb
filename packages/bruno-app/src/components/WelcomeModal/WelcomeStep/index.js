import React from 'react';
import {
  IconFolder as IconFolderTabler,
  IconGitFork,
  IconLock,
  IconRocket
} from '@tabler/icons';
import { useTranslation } from 'react-i18next';
import StyledWrapper from './StyledWrapper';

const highlights = [
  {
    icon: IconFolderTabler,
    titleKey: 'WELCOME.FILESYSTEM_ONLY',
    descKey: 'WELCOME.FILESYSTEM_ONLY_DESC'
  },
  {
    icon: IconGitFork,
    titleKey: 'WELCOME.GIT_FRIENDLY',
    descKey: 'WELCOME.GIT_FRIENDLY_DESC'
  },
  {
    icon: IconLock,
    titleKey: 'WELCOME.PRIVACY_FOCUSED',
    descKey: 'WELCOME.PRIVACY_FOCUSED_DESC'
  },
  {
    icon: IconRocket,
    titleKey: 'WELCOME.FAST_AND_LIGHTWEIGHT',
    descKey: 'WELCOME.FAST_AND_LIGHTWEIGHT_DESC'
  }
];

const WelcomeStep = () => {
  const { t } = useTranslation();
  return (
    <StyledWrapper className="step-body">
      <div className="highlights">
        {highlights.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.titleKey} className="highlight-item">
              <div className="highlight-icon">
                <Icon size={18} stroke={1.5} />
              </div>
              <div>
                <div className="highlight-title">{t(item.titleKey)}</div>
                <div className="highlight-desc">{t(item.descKey)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </StyledWrapper>
  );
};

export default WelcomeStep;
