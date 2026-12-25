import { useRef } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import ImportCollectionLocation from 'components/Sidebar/ImportCollectionLocation';
import { importCollection } from 'providers/ReduxStore/slices/collections/actions';
import { toastError } from 'utils/common/error';
import { isDirectory } from 'utils/filesystem';
import i18n from 'src/i18n';

// renderer:import-collection resolves even when it imported nothing, so a failure
// arrives here as an undefined item rather than a rejection.
const reportFailedImport = async (collectionLocation) => {
  const locationExists = await isDirectory(collectionLocation);
  toast.error(
    locationExists
      ? i18n.t('SIDEBAR.FAILED_TO_GENERATE_COLLECTION')
      : i18n.t('SIDEBAR.FAILED_TO_GENERATE_COLLECTION_IS_NOT', { collectionLocation })
  );
};

const GenerateCollectionFromSpec = ({ apiSpec, onClose }) => {
  const dispatch = useDispatch();
  const isGeneratingRef = useRef(false);

  const handleSubmit = (convertedCollection, collectionLocation, options = {}) => {
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;

    dispatch(importCollection(convertedCollection, collectionLocation, options))
      .then((importedItem) => {
        if (!importedItem) {
          return reportFailedImport(collectionLocation);
        }
        onClose();
      })
      .catch((error) => toastError(error, i18n.t('MESSAGES.GENERATE_COLLECTION_FAILED')))
      .finally(() => {
        isGeneratingRef.current = false;
      });
  };

  return (
    <ImportCollectionLocation
      rawData={apiSpec.resolvedJson || apiSpec.json}
      format="openapi"
      filePath={apiSpec.pathname}
      rawContent={apiSpec.raw}
      onClose={onClose}
      handleSubmit={handleSubmit}
    />
  );
};

export default GenerateCollectionFromSpec;
