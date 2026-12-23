import React, { useMemo, useCallback } from 'react';
import get from 'lodash/get';
import { IconCaretDown } from '@tabler/icons';
import MenuDropdown from 'ui/MenuDropdown';
import StatusBadge from 'ui/StatusBadge/index';
import { useDispatch } from 'react-redux';
import { updateCollectionAuthMode } from 'providers/ReduxStore/slices/collections';
import { humanizeRequestAuthMode } from 'utils/collections';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const AuthMode = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const authMode = collection.draft?.root ? get(collection, 'draft.root.request.auth.mode') : get(collection, 'root.request.auth.mode');

  const onModeChange = useCallback((value) => {
    dispatch(
      updateCollectionAuthMode({
        collectionUid: collection.uid,
        mode: value
      })
    );
  }, [dispatch, collection.uid]);

  const menuItems = useMemo(() => [
    {
      id: 'awsv4',
      label: 'AWS Sig v4',
      onClick: () => onModeChange('awsv4')
    },
    {
      id: 'basic',
      label: t('COMMON.BASIC_AUTH'),
      onClick: () => onModeChange('basic')
    },
    {
      id: 'wsse',
      label: t('COMMON.WSSE_AUTH'),
      onClick: () => onModeChange('wsse')
    },
    {
      id: 'bearer',
      label: t('COMMON.BEARER_TOKEN'),
      onClick: () => onModeChange('bearer')
    },
    {
      id: 'digest',
      label: t('COMMON.DIGEST_AUTH'),
      onClick: () => onModeChange('digest')
    },
    {
      id: 'ntlm',
      label: t('COMMON.NTLM_AUTH'),
      onClick: () => onModeChange('ntlm')
    },
    {
      id: 'oauth1',
      label: 'OAuth 1.0',
      onClick: () => onModeChange('oauth1')
    },
    {
      id: 'oauth2',
      label: 'OAuth 2.0',
      onClick: () => onModeChange('oauth2')
    },
    {
      id: 'apikey',
      label: t('COMMON.API_KEY'),
      onClick: () => onModeChange('apikey')
    },
    {
      id: 'akamai-edgegrid',
      label: (
        <span className="flex items-center gap-2">
          Akamai EdgeGrid
          <StatusBadge status="info" size="xs">{t('COMMON.BETA')}</StatusBadge>
        </span>
      ),
      ariaLabel: t('REQUEST_PANE.AKAMAI_EDGEGRID_BETA'),
      onClick: () => onModeChange('akamai-edgegrid')
    },
    {
      id: 'none',
      label: t('COMMON.NO_AUTH'),
      onClick: () => onModeChange('none')
    }
  ], [onModeChange, t]);

  return (
    <StyledWrapper>
      <div className="inline-flex items-center cursor-pointer auth-mode-selector" data-testid="auth-mode-selector">
        <MenuDropdown
          items={menuItems}
          placement="bottom-start"
          appendTo={() => document.body}
          hideOnReferenceClip={true}
          selectedItemId={authMode}
        >
          <div className="flex items-center justify-center auth-mode-label select-none" data-testid="auth-mode-label">
            {humanizeRequestAuthMode(authMode)} <IconCaretDown className="caret ml-1" size={14} strokeWidth={2} />
          </div>
        </MenuDropdown>
      </div>
    </StyledWrapper>
  );
};
export default AuthMode;
