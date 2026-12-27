import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import Button from 'ui/Button';
import { connectRequests, saveMultipleRequests } from 'providers/ReduxStore/slices/collections/actions';
import { findItemInCollection } from 'utils/collections';
import { findConnections } from 'utils/journey/connections';
import ReviewModal from './ReviewModal';

/**
 * In the header of the Journey module: how many connections the collection could have, to review and accept them
 * together. What is accepted stays as unsaved changes until the user saves it.
 */
const Connections = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [isReviewing, setIsReviewing] = useState(false);
  const [changedUids, setChangedUids] = useState([]);
  const found = useMemo(() => findConnections(collection), [collection]);
  const unsaved = changedUids.map((uid) => findItemInCollection(collection, uid)).filter((item) => item?.draft);

  const connect = (chosen) => {
    setIsReviewing(false);
    const uids = dispatch(connectRequests(collection.uid, chosen));
    setChangedUids([...new Set([...changedUids, ...uids])]);
    toast.success(t('JOURNEY.CONNECTED', { count: chosen.length }));
  };

  const save = async () => {
    try {
      await dispatch(saveMultipleRequests(unsaved.map((item) => ({ ...item, collectionUid: collection.uid }))));
      setChangedUids([]);
    } catch {
      // The action shows why, and the changes are still there to try again.
    }
  };

  return (
    <>
      {unsaved.length > 0 && (
        <Button size="sm" onClick={save} data-testid="journey-save-connected">{t('JOURNEY.SAVE_CONNECTED', { count: unsaved.length })}</Button>
      )}
      {found.length > 0 && (
        <Button size="sm" variant="outline" color="secondary" onClick={() => setIsReviewing(true)} data-testid="journey-connections">
          {t('JOURNEY.CONNECTIONS_FOUND', { count: found.length })}
        </Button>
      )}
      {isReviewing && <ReviewModal connections={found} onConnect={connect} onClose={() => setIsReviewing(false)} />}
    </>
  );
};

export default Connections;
