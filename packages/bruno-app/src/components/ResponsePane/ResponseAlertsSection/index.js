import React, { useMemo } from 'react';
import { useDispatch } from 'react-redux';
import classnames from 'classnames';
import ResponseErrorsCard from '../ResponseErrorsCard';
import UnresolvedVariablesInfo from '../UnresolvedVariablesInfo';
import FailureExplanation from '../FailureExplanation';
import ServerErrorDetails from '../ServerErrorDetails';
import RenewCredentials from '../RenewCredentials';
import SecurityFindings from '../SecurityFindings';
import { dismissFailureExplanation, dismissSecurityFindings } from 'providers/ReduxStore/slices/collections';
import { explainRequestFailure } from 'utils/request-failures';
import { findPassiveSecurityFindings } from 'utils/security-findings';
import StyledWrapper from './StyledWrapper';

const HTTP_REQUEST_TYPES = ['http-request', 'graphql-request'];

// A request that got an answer shows its body as usual, so the reason for a failing status goes in a card
// above it. A request that got no answer explains itself next to its error message instead.
const explainFailingStatus = (item) => {
  const response = item.response;
  if (!HTTP_REQUEST_TYPES.includes(item.type)) return null;
  if (!response || response.error || item.failureExplanationDismissed) return null;
  return explainRequestFailure({ status: response.status, headers: response.headers, method: item.requestSent?.method });
};

const ResponseAlertsSection = ({ item, collection, responsePaneErrors, explainsFailingStatus = false }) => {
  const dispatch = useDispatch();
  const { errors, isCardClosed, closeCard, isCardFullPane, toggleCardFullPane } = responsePaneErrors;
  const showsErrorsCard = errors.length > 0 && !isCardClosed;
  const showsUnresolvedVariables = !isCardFullPane && item.unresolvedVariables?.length > 0;

  const failureExplanation = explainsFailingStatus && !isCardFullPane ? explainFailingStatus(item) : null;
  // Read once per response, since the body can be long. Only the request's own pane shows it.
  const response = explainsFailingStatus && HTTP_REQUEST_TYPES.includes(item.type) && !item.response?.error ? item.response : null;
  const allSecurityFindings = useMemo(() => (response ? findPassiveSecurityFindings({ headers: response.headers, body: response.data }) : []), [response]);
  const securityFindings = isCardFullPane || item.securityFindingsDismissed ? [] : allSecurityFindings;

  if (!showsErrorsCard && !showsUnresolvedVariables && !failureExplanation && !securityFindings.length) return null;

  return (
    <StyledWrapper className={classnames({ 'full-pane': isCardFullPane })}>
      {showsErrorsCard && (
        <ResponseErrorsCard
          key={`${item.uid}-${item.requestUid}`}
          errors={errors}
          item={item}
          collection={collection}
          isCardFullPane={isCardFullPane}
          onToggleCardFullPane={toggleCardFullPane}
          onClose={closeCard}
        />
      )}
      {showsUnresolvedVariables && <UnresolvedVariablesInfo item={item} collection={collection} />}
      {securityFindings.length > 0 && (
        <SecurityFindings
          findings={securityFindings}
          onDismiss={() => dispatch(dismissSecurityFindings({ collectionUid: collection.uid, itemUid: item.uid }))}
        />
      )}
      {failureExplanation && (
        <FailureExplanation
          explanation={failureExplanation}
          item={item}
          collection={collection}
          onDismiss={() => dispatch(dismissFailureExplanation({ collectionUid: collection.uid, itemUid: item.uid }))}
          offerAgentReport
        >
          {item.response.status === 401 && <RenewCredentials item={item} collection={collection} />}
          {item.response.status >= 500 && <ServerErrorDetails key={item.requestUid} item={item} collection={collection} />}
        </FailureExplanation>
      )}
    </StyledWrapper>
  );
};

export default ResponseAlertsSection;
