import React, { useId, useState } from 'react';
import { IconChevronRight, IconListCheck, IconGitBranch, IconInfoCircle, IconSend, IconCode, IconWorld } from '@tabler/icons';
import { Tooltip } from 'react-tooltip';
import ToggleSwitch from 'components/ToggleSwitch';
import RadioButton from 'components/RadioButton';
import IncludeExcludeTags from 'components/IncludeExcludeTags';
import StyledWrapper from './StyledWrapper';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';

const OptionToggle = ({ icon: Icon, label, description, isOn, onToggle, dataTestId }) => {
  const { t } = useTranslation();
  return (
    <section className="adv-section" data-testid={dataTestId}>
      <div className="adv-row">
        <div className="adv-label mb-0">
          <Icon size={16} className="adv-label-icon" aria-hidden="true" />
          <span>{label}</span>
        </div>
        <label className="adv-toggle" data-testid={`${dataTestId}-toggle`}>
          <span className="toggle-label">{t('SIDEBAR.SHOW')}</span>
          <ToggleSwitch isOn={isOn} handleToggle={onToggle} size="xs" />
        </label>
      </div>
      <p className="adv-desc">{description}</p>
    </section>
  );
};

const Advanced = ({
  filterByTags,
  onFilterModeChange,
  tags,
  availableTags,
  onTagsChange,
  includeGitLink,
  onGitLinkToggle,
  hasGitUrl,
  tryIt,
  onTryItToggle,
  includeScripts,
  onScriptsToggle,
  globalEnvironmentName,
  includeGlobals,
  onGlobalsToggle
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const requestsLabelId = useId();
  const requestsModeName = useId();
  const allRequestsId = useId();
  const filterByTagsId = useId();

  return (
    <StyledWrapper className="advanced">
      <button
        type="button"
        className="advanced-toggle"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        data-testid="docs-advanced-toggle"
      >
        <IconChevronRight className="advanced-chevron" size={16} strokeWidth={1.36} aria-hidden="true" />
        <span className="advanced-label">{t('SIDEBAR.ADVANCED')}</span>
      </button>

      <div className={`advanced-collapse ${open ? 'open' : ''}`} aria-hidden={!open} inert={!open}>
        <div className="advanced-collapse-inner">
          <div className="advanced-body">
            <section className="adv-section">
              <div className="adv-label" id={requestsLabelId}>
                <IconListCheck size={14} className="adv-label-icon" aria-hidden="true" />
                <span>{t('SIDEBAR.REQUESTS_TO_INCLUDE')}</span>
              </div>

              <div className="adv-radio-group" role="radiogroup" aria-labelledby={requestsLabelId}>
                <div className="adv-radio">
                  <RadioButton
                    id={allRequestsId}
                    name={requestsModeName}
                    checked={!filterByTags}
                    onChange={() => onFilterModeChange(false)}
                    dataTestId="docs-requests-all"
                  />
                  <label htmlFor={allRequestsId} className="adv-radio-label">
                    {t('SIDEBAR.ALL_REQUESTS')}
                  </label>
                </div>
                <div className="adv-radio">
                  <RadioButton
                    id={filterByTagsId}
                    name={requestsModeName}
                    checked={filterByTags}
                    onChange={() => onFilterModeChange(true)}
                    dataTestId="docs-requests-filter"
                  />
                  <label htmlFor={filterByTagsId} className="adv-radio-label">
                    {t('SIDEBAR.FILTER_BY_TAGS')}
                  </label>
                  <span
                    className="adv-radio-hint"
                    data-tooltip-id="docs-tags-hint"
                    data-tooltip-content={t('SIDEBAR.DOCS_TAGS_HINT')}
                  >
                    <IconInfoCircle size={16} aria-hidden="true" />
                  </span>
                </div>
              </div>

              <Tooltip id="docs-tags-hint" className="adv-hint-tooltip" />

              {filterByTags && (
                <IncludeExcludeTags
                  dataTestId="docs-tags"
                  className="adv-tags"
                  tags={tags}
                  availableTags={availableTags}
                  onChange={onTagsChange}
                />
              )}
            </section>

            <OptionToggle
              icon={IconSend}
              label={t('SIDEBAR.DOCS_TRY_IT')}
              description={t('SIDEBAR.DOCS_TRY_IT_HINT')}
              isOn={tryIt}
              onToggle={onTryItToggle}
              dataTestId="docs-try-it"
            />

            <OptionToggle
              icon={IconCode}
              label={t('SIDEBAR.DOCS_SCRIPTS')}
              description={t('SIDEBAR.DOCS_SCRIPTS_HINT')}
              isOn={includeScripts}
              onToggle={onScriptsToggle}
              dataTestId="docs-scripts"
            />

            {globalEnvironmentName && (
              <OptionToggle
                icon={IconWorld}
                label={t('SIDEBAR.DOCS_GLOBALS')}
                description={t('SIDEBAR.DOCS_GLOBALS_HINT', { name: globalEnvironmentName })}
                isOn={includeGlobals}
                onToggle={onGlobalsToggle}
                dataTestId="docs-globals"
              />
            )}

            {hasGitUrl && (
              <OptionToggle
                icon={IconGitBranch}
                label={t('SIDEBAR.INCLUDE_GIT_REPO_URL')}
                description={t('SIDEBAR.ADDS_THE_REPOSITORY_LINK_SO_READERS', { APP_NAME })}
                isOn={includeGitLink}
                onToggle={onGitLinkToggle}
                dataTestId="docs-git-link"
              />
            )}
          </div>
        </div>
      </div>
    </StyledWrapper>
  );
};

export default Advanced;
