import { useTranslation } from 'react-i18next';
import useSendSteps from 'hooks/useSendSteps';
import { findItemInCollection } from 'utils/collections';
import { stepsToRenew } from 'utils/journey';

/**
 * After an answer that rejects the credentials: one button that sends the requests that give new ones, which it
 * names, and then this one again. Nothing when no request of the collection gives them.
 */
const RenewCredentials = ({ item, collection }) => {
  const { t } = useTranslation();
  const { send, sendingUid } = useSendSteps(collection.uid);
  const steps = stepsToRenew(collection, item.uid);
  if (!steps.length) return null;

  const names = steps.slice(0, -1).map((uid) => `“${findItemInCollection(collection, uid).name}”`);

  return (
    <button type="button" className="explanation-action" disabled={Boolean(sendingUid)} onClick={() => send(steps)} data-testid="renew-credentials">
      {sendingUid ? t('FAILURE.RENEWING') : t('FAILURE.RENEW', { names, interpolation: { escapeValue: false } })}
    </button>
  );
};

export default RenewCredentials;
