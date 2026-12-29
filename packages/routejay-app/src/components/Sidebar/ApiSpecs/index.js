import React from 'react';
import styled from 'styled-components';
import { useDispatch } from 'react-redux';
import { useTheme } from 'providers/Theme';
import { openApiSpec } from 'providers/ReduxStore/slices/apiSpec';
import ApiSpecItem from './ApiSpecItem';
import StyledWrapper from './StyledWrapper';
import useWorkspaceApiSpecs from 'hooks/useWorkspaceApiSpecs';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

const LinkStyle = styled.span`
  color: ${(props) => props.theme['text-link']};
`;

const ApiSpecs = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { theme } = useTheme();
  const apiSpecs = useWorkspaceApiSpecs();

  const handleOpenApiSpec = () => {
    dispatch(openApiSpec()).catch(
      (err) => console.log(err) && toast.error(t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_OPENING_THE'))
    );
  };

  const OpenLink = () => (
    <LinkStyle className="underline text-link cursor-pointer" theme={theme} onClick={() => handleOpenApiSpec()}>
      {t('COMMON.OPEN')}
    </LinkStyle>
  );

  if (!apiSpecs || !apiSpecs.length) {
    return (
      <StyledWrapper>
        <div className="text-xs text-center placeholder py-4">
          <div>{t('SIDEBAR.NO_API_SPECS_FOUND')}</div>
          <div className="mt-2">
            <OpenLink /> {' '}{t('SIDEBAR.API_SPEC')}
          </div>
        </div>
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper>
      <div className="api-specs-list">
        {apiSpecs && apiSpecs.length
          ? apiSpecs.map((apiSpec) => {
              return <ApiSpecItem apiSpec={apiSpec} key={apiSpec.uid} />;
            })
          : null}
      </div>
    </StyledWrapper>
  );
};

export default ApiSpecs;
