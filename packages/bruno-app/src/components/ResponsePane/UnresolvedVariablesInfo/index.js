import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Tooltip } from 'react-tooltip';
import { IconCheck, IconCopy, IconInfoCircle, IconX } from '@tabler/icons';
import { dismissUnresolvedVariables } from 'providers/ReduxStore/slices/collections';
import useCopyToClipboard from 'hooks/useCopyToClipboard';
import ActionIcon from 'ui/ActionIcon';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const MAX_INLINE_NAMES_LENGTH = 40;

const UnresolvedVariableCount = ({ names, popoverId }) => {
  const { t } = useTranslation();
  const { copied, copyToClipboard } = useCopyToClipboard(1500);
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);
  const isPopoverOpen = isHovered || hasFocusWithin;

  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setHasFocusWithin(false);
    }
  };

  return (
    <span
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setHasFocusWithin(true)}
      onBlur={handleBlur}
    >
      <button
        type="button"
        className="variable-count"
        data-tooltip-id={popoverId}
        aria-expanded={isPopoverOpen}
        aria-controls={popoverId}
        data-testid="unresolved-variables-count"
      >
        {t('RESPONSE_PANE.VARIABLE_COUNT', { count: names.length })}
      </button>
      <Tooltip
        id={popoverId}
        className="variable-popover"
        place="bottom-start"
        positionStrategy="fixed"
        offset={0}
        clickable
        noArrow
        opacity={1}
        isOpen={isPopoverOpen}
      >
        <div className="popover-header">
          <span>{t('RESPONSE_PANE.UNRESOLVED_VARIABLES')}</span>
          <ActionIcon
            size="xs"
            data-testid="unresolved-variables-copy"
            onClick={() => copyToClipboard(names.join('\n'))}
            aria-label={t('RESPONSE_PANE.COPY_UNRESOLVED_VARIABLE_NAMES')}
            label={copied ? t('RESPONSE_PANE.COPIED') : t('RESPONSE_PANE.COPY_VARIABLE_NAMES')}
          >
            {copied ? <IconCheck size={14} strokeWidth={1.5} /> : <IconCopy size={14} strokeWidth={1.5} />}
          </ActionIcon>
        </div>
        <ul className="variable-list scrollbar-hover" data-testid="unresolved-variables-popover">
          {names.map((name) => (
            <li key={name}><code>{name}</code></li>
          ))}
        </ul>
      </Tooltip>
    </span>
  );
};

const UnresolvedVariablesInfo = ({ item, collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const names = item.unresolvedVariables;
  if (!names?.length) return null;

  const joinedNamesLength = names.join(', ').length;

  const handleClose = () => {
    dispatch(dismissUnresolvedVariables({ collectionUid: collection.uid, itemUid: item.uid }));
  };

  return (
    <StyledWrapper role="status" data-testid="unresolved-variables-info">
      <IconInfoCircle size={16} strokeWidth={1.5} className="info-icon" />
      <div className="info-message">
        {joinedNamesLength <= MAX_INLINE_NAMES_LENGTH ? (
          <>
            <Trans
              i18nKey="RESPONSE_PANE.UNRESOLVED_VARIABLES_INLINE"
              components={{
                names: (
                  <span className="variable-names" data-testid="unresolved-variables-names">
                    {names.map((name, index) => (
                      <React.Fragment key={name}>
                        {index > 0 && ', '}
                        <code>{name}</code>
                      </React.Fragment>
                    ))}
                  </span>
                )
              }}
            />
          </>
        ) : (
          <>
            <Trans
              i18nKey="RESPONSE_PANE.UNRESOLVED_VARIABLES_COUNTED"
              components={{ count: <UnresolvedVariableCount names={names} popoverId={`unresolved-variables-${item.uid}`} /> }}
            />
          </>
        )}
      </div>
      <ActionIcon
        size="xs"
        className="close-button"
        data-testid="unresolved-variables-info-close"
        onClick={handleClose}
        aria-label={t('RESPONSE_PANE.DISMISS_UNRESOLVED_VARIABLES_INFO')}
      >
        <IconX size={16} strokeWidth={1.5} />
      </ActionIcon>
    </StyledWrapper>
  );
};

export default UnresolvedVariablesInfo;
