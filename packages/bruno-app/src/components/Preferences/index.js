import classnames from 'classnames';
import React, { useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { updateActivePreferencesTab } from 'providers/ReduxStore/slices/app';
import Support from './Support';
import General from './General';
import Themes from './Themes';
import Proxy from './ProxySettings';
import Display from './Display';
import Keybindings from './Keybindings';
import Beta, { visibleBetaFeatures } from './Beta';
import AI from './AI';
import AgentServer from './AgentServer';
import Updates from './Updates';

import ClientCertSettings from './ClientCertSettings';

import StyledWrapper from './StyledWrapper';
import Cache from './Cache/index';

const PREFERENCE_TABS = [
  { key: 'general', labelKey: 'PREFERENCES.GENERAL' },
  { key: 'themes', labelKey: 'PREFERENCES.THEMES' },
  { key: 'display', labelKey: 'PREFERENCES.DISPLAY' },
  { key: 'proxy', labelKey: 'COMMON.PROXY' },
  { key: 'clientCert', labelKey: 'PREFERENCES.CLIENT_CERTIFICATES' },
  { key: 'keybindings', labelKey: 'PREFERENCES.KEYBINDINGS' },
  { key: 'ai', labelKey: 'PREFERENCES.AI' },
  { key: 'agent', labelKey: 'AGENT_SERVER.TAB' },
  { key: 'cache', labelKey: 'PREFERENCES.CACHE' },
  { key: 'updates', labelKey: 'UPDATES.TAB' },
  { key: 'support', labelKey: 'PREFERENCES.SUPPORT' },
  { key: 'beta', labelKey: 'COMMON.BETA' }
];

const NEXT_TAB_KEYS = { ArrowDown: 1, ArrowUp: -1 };

const Preferences = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const tab = useSelector((state) => state.app.activePreferencesTab);
  // The Beta section only appears while it has something to offer.
  const tabs = useMemo(() => PREFERENCE_TABS.filter(({ key }) => key !== 'beta' || visibleBetaFeatures().length > 0), []);

  const setTab = (tab) => {
    dispatch(updateActivePreferencesTab({ tab }));
  };

  const getTabClassname = (tabName) => {
    return classnames(`tab select-none ${tabName}`, {
      active: tabName === tab
    });
  };

  const moveFocus = (event) => {
    const step = NEXT_TAB_KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    const index = tabs.findIndex(({ key }) => key === tab);
    const next = tabs[(index + step + tabs.length) % tabs.length].key;
    setTab(next);
    event.currentTarget.querySelector(`#${next}-tab`)?.focus();
  };

  const getTabPanel = (tab) => {
    switch (tab) {
      case 'general': {
        return <General />;
      }

      case 'themes': {
        return <Themes />;
      }

      case 'proxy': {
        return <Proxy />;
      }

      case 'display': {
        return <Display />;
      }

      case 'keybindings': {
        return <Keybindings />;
      }

      case 'beta': {
        return <Beta />;
      }

      case 'ai': {
        return <AI />;
      }

      case 'agent': {
        return <AgentServer />;
      }

      case 'support': {
        return <Support />;
      }

      case 'cache': {
        return <Cache />;
      }

      case 'updates': {
        return <Updates />;
      }

      case 'clientCert': {
        return <ClientCertSettings />;
      }
    }
  };

  return (
    <StyledWrapper className="h-full">
      <div className="flex flex-row gap-2 h-full">
        <div className="flex flex-col items-center tabs tablist" role="tablist" aria-orientation="vertical" onKeyDown={moveFocus}>
          {tabs.map(({ key, label, labelKey }) => (
            <div
              key={key}
              id={`${key}-tab`}
              className={getTabClassname(key)}
              role="tab"
              aria-selected={key === tab}
              aria-controls={`${key}-panel`}
              tabIndex={key === tab ? 0 : -1}
              onClick={() => setTab(key)}
            >
              {labelKey ? t(labelKey) : label}
            </div>
          ))}
        </div>
        <section
          className="flex flex-grow ps-2 pe-4 pt-2 pb-6 p-[12px] tab-panel"
          role="tabpanel"
          id={`${tab}-panel`}
          aria-labelledby={`${tab}-tab`}
        >
          {getTabPanel(tab)}
        </section>
      </div>
    </StyledWrapper>
  );
};

export default Preferences;
