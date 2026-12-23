import React from 'react';
import IconAlertTriangleFilled from '../Icons/IconAlertTriangleFilled';
import StyledWrapper from './StyledWrapper';
import Trans from 'src/i18n/Trans';

const DeprecationWarning = ({ featureName, learnMoreUrl }) => {
  return (
    <StyledWrapper>
      <div className="deprecation-warning">
        <IconAlertTriangleFilled className="warning-icon" size={16} />
        <span className="warning-text">
          <Trans i18nKey="APP.WILL_BE_REMOVED_IN_V3_0" values={{ featureName }} components={{ c0: <strong /> }} /> {learnMoreUrl && (
            <>
              <Trans i18nKey="APP.LEARN_MORE_IN_THIS_POST" components={{ c0: <a href={learnMoreUrl} target="_blank" rel="noreferrer" /> }} />
            </>
          )}
        </span>
      </div>
    </StyledWrapper>
  );
};

export default DeprecationWarning;
