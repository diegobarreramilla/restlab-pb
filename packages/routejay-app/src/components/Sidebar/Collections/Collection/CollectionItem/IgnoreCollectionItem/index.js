import React from 'react';
import Modal from 'components/Modal';
import { useSelector, useDispatch } from 'react-redux';
import { ignoreFolder, closeTabs } from 'providers/ReduxStore/slices/collections/actions';
import { recursivelyGetAllItemUids } from 'utils/collections';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const IgnoreCollectionItem = ({ onClose, item, collectionUid }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const collection = useSelector((state) => state.collections.collections?.find((c) => c.uid === collectionUid));
  const isYamlCollection = collection?.format === 'yml' || Boolean(collection?.routejayConfig?.opencollection);
  const configFileName = isYamlCollection ? 'opencollection.yml' : 'bruno.json';

  const onConfirm = () => {
    dispatch(ignoreFolder(item.uid, collectionUid))
      .then(() => {
        const tabUids = [...recursivelyGetAllItemUids(item.items), item.uid];
        dispatch(closeTabs({ tabUids }));
        toast.success(t('SIDEBAR.FOLDER_IGNORED'));
      })
      .catch((error) => {
        console.error('Error ignoring folder', error);
        toast.error(error?.message || t('SIDEBAR.ERROR_IGNORING_FOLDER'));
      });
    onClose();
  };

  return (
    <Modal
      size="md"
      title={t('SIDEBAR.IGNORE_FOLDER')}
      confirmText={t('SIDEBAR.IGNORE')}
      handleConfirm={onConfirm}
      handleCancel={onClose}
    >
      <Trans
        i18nKey="SIDEBAR.IGNORE_FOLDER_EXPLAINED"
        values={{ name: item.name, format: isYamlCollection ? 'opencollection (YAML)' : 'Routejay (JSON)', file: configFileName }}
        components={{ strong: <span className="font-medium" /> }}
      />
    </Modal>
  );
};

export default IgnoreCollectionItem;
