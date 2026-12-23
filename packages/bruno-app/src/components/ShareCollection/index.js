import React, { useState, useMemo } from 'react';
import Modal from 'components/Modal';
import Button from 'ui/Button';
import { IconCheck, IconAlertTriangle, IconFileExport } from '@tabler/icons';
import StyledWrapper from './StyledWrapper';
import ExportToPostman from 'components/Sidebar/Collections/Collection/ExportCollection/ExportToPostman';
import exportOpenCollection from 'utils/exporters/opencollection';
import { cloneDeep } from 'lodash';
import { transformCollectionToSaveToExportAsFile } from 'utils/collections/index';
import { useSelector } from 'react-redux';
import { findCollectionByUid, areItemsLoading } from 'utils/collections/index';
import toast from 'react-hot-toast';
import { APP_NAME } from 'utils/branding';
import useSecretFindings from 'hooks/useSecretFindings';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const EXPORT_FORMATS = {
  ZIP: 'zip',
  YAML: 'yaml',
  POSTMAN: 'postman'
};

const ShareCollection = ({ onClose, collectionUid }) => {
  const { t } = useTranslation();
  const collection = useSelector((state) => findCollectionByUid(state.collections.collections, collectionUid));
  const isCollectionLoading = areItemsLoading(collection);
  const [selectedFormat, setSelectedFormat] = useState(EXPORT_FORMATS.ZIP);
  const [isExporting, setIsExporting] = useState(false);
  const [showPostmanExportModal, setShowPostmanExportModal] = useState(false);
  const secretFindings = useSecretFindings(collection);

  const hasNonExportableRequestTypes = useMemo(() => {
    let types = new Set();
    const checkItem = (item) => {
      if (item.type === 'grpc-request') {
        types.add('gRPC');
        return true;
      }
      if (item.type === 'ws-request') {
        types.add('WebSocket');
        return true;
      }
      if (item.items) {
        return item.items.some(checkItem);
      }
      return false;
    };
    return {
      has: collection?.items?.filter(checkItem).length || false,
      types: [...types]
    };
  }, [collection]);

  const handleExportZip = async () => {
    try {
      const { ipcRenderer } = window;
      const result = await ipcRenderer.invoke('renderer:export-collection-zip', collection.pathname, collection.name);
      if (result.success) {
        toast.success(t('SHARE_COLLECTION.COLLECTION_EXPORTED_SUCCESSFULLY'));
      }
    } catch (error) {
      toast.error('Failed to export collection: ' + error.message);
    }
  };

  const handleExportYaml = () => {
    try {
      const collectionCopy = cloneDeep(collection);
      exportOpenCollection(transformCollectionToSaveToExportAsFile(collectionCopy));
      toast.success(t('SHARE_COLLECTION.COLLECTION_EXPORTED_SUCCESSFULLY'));
    } catch (error) {
      toast.error('Failed to export collection: ' + error.message);
      throw error;
    }
  };

  const handlePostmanModalClose = () => {
    setShowPostmanExportModal(false);
    onClose();
  };

  const handleProceed = async () => {
    if (isCollectionLoading || isExporting) return;

    if (selectedFormat === EXPORT_FORMATS.POSTMAN) {
      setShowPostmanExportModal(true);
      return;
    }

    setIsExporting(true);
    try {
      switch (selectedFormat) {
        case EXPORT_FORMATS.ZIP:
          await handleExportZip();
          break;
        case EXPORT_FORMATS.YAML:
          handleExportYaml();
          break;
      }
      onClose();
    } catch (error) {
      console.error('Export error:', error);
    } finally {
      setIsExporting(false);
    }
  };

  const isDisabled = isCollectionLoading || isExporting;

  if (showPostmanExportModal) {
    return (
      <ExportToPostman
        collection={collection}
        onClose={handlePostmanModalClose}
        onExported={handlePostmanModalClose}
      />
    );
  }

  return (
    <>
      <Modal size="lg" title={t('SHARE_COLLECTION.SHARE_COLLECTION')} handleCancel={onClose} hideFooter>
        <StyledWrapper className="flex flex-col">
          <p className="text-sm mb-4">
            <Trans
              i18nKey="SHARE_COLLECTION.USES_OPENCOLLECTION_AN_OPEN_FORMAT_FOR"
              values={{ APP_NAME }}
              components={{ c0: (
                <a
                  href="https://opencollection.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="opencollection-link"
                />
              ) }}
            />
          </p>

          {/* Bruno Format Section */}
          <div className="section-title">{t('SHARE_COLLECTION.BRUNO_FORMAT')}</div>
          <div className="bruno-format-grid mb-6">
            {/* ZIP Option */}
            <div
              className={`format-card ${selectedFormat === EXPORT_FORMATS.ZIP ? 'selected' : ''} ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              onClick={() => !isDisabled && setSelectedFormat(EXPORT_FORMATS.ZIP)}
            >
              <div className="card-header">
                <span className="card-title">{t('SHARE_COLLECTION.BRUNO_COLLECTION_ZIP')}</span>
                <span className="recommended-badge">{t('SHARE_COLLECTION.RECOMMENDED')}</span>
              </div>
              <p className="card-description">{t('SHARE_COLLECTION.OPENCOLLECTION_FORMAT_ORGANIZED_AS_FOLDERS_AND')}</p>
              <div className="feature-list">
                <div className="feature-item">
                  <IconCheck size={14} className="checkmark" />
                  <span>{t('SHARE_COLLECTION.FOLDER_STRUCTURE_WITH_INDIVIDUAL_YML_FILES')}</span>
                </div>
                <div className="feature-item">
                  <IconCheck size={14} className="checkmark" />
                  <span>{t('SHARE_COLLECTION.COLLABORATE_WITH_YOUR_TEAM_VIA_PULL')}</span>
                </div>
                <div className="feature-item">
                  <IconCheck size={14} className="checkmark" />
                  <span>{t('SHARE_COLLECTION.EXTRACT_AND_OPEN_DIRECTLY_IN', { APP_NAME })}</span>
                </div>
              </div>
              <p className="best-for">{t('SHARE_COLLECTION.BEST_FOR_TEAM_COLLABORATION_VERSION_CONTROL')}</p>
            </div>

            {/* Single File YAML Option */}
            <div
              className={`format-card ${selectedFormat === EXPORT_FORMATS.YAML ? 'selected' : ''} ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              onClick={() => !isDisabled && setSelectedFormat(EXPORT_FORMATS.YAML)}
              data-testid="export-format-yaml"
            >
              <div className="card-header">
                <span className="card-title">{t('SHARE_COLLECTION.SINGLE_FILE_YAML')}</span>
              </div>
              <p className="card-description">{t('SHARE_COLLECTION.OPENCOLLECTION_FORMAT_BUNDLED_INTO_ONE_YML')}</p>
              <div className="feature-list">
                <div className="feature-item">
                  <IconCheck size={14} className="checkmark" />
                  <span>{t('SHARE_COLLECTION.EVERYTHING_IN_A_SINGLE_YAML_FILE')}</span>
                </div>
                <div className="feature-item">
                  <IconCheck size={14} className="checkmark" />
                  <span>{t('SHARE_COLLECTION.PASTE_IN_A_GIST_OR_ATTACH')}</span>
                </div>
              </div>
              <p className="best-for">{t('SHARE_COLLECTION.BEST_FOR_QUICK_SHARING_AS_A')}</p>
            </div>
          </div>

          <div className="section-title">{t('SHARE_COLLECTION.OTHER_FORMAT')}</div>
          <div className="other-format-grid">
            <div
              className={`other-format-card ${selectedFormat === EXPORT_FORMATS.POSTMAN ? 'selected' : ''} ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              onClick={() => !isDisabled && setSelectedFormat(EXPORT_FORMATS.POSTMAN)}
              data-testid="export-format-postman"
            >
              <div className="format-icon">
                <IconFileExport size={28} strokeWidth={1.5} />
              </div>
              <div className="format-info">
                <div className="format-name">Postman</div>
                <div className="format-description">{t('SHARE_COLLECTION.EXPORT_FOR_POSTMAN')}</div>
              </div>
            </div>
          </div>

          {selectedFormat === EXPORT_FORMATS.POSTMAN && hasNonExportableRequestTypes.has && (
            <div className="flex items-center mt-4 p-3 rounded" style={{ backgroundColor: 'rgba(251, 191, 36, 0.1)' }}>
              <IconAlertTriangle size={16} className="mr-2 flex-shrink-0" style={{ color: '#f59e0b' }} />
              <span className="text-sm" style={{ color: '#f59e0b' }}>
                {t('SHARE_COLLECTION.REQUEST_TYPES_NOT_EXPORTED', { types: hasNonExportableRequestTypes.types })}
              </span>
            </div>
          )}

          {secretFindings.length > 0 && (
            <div className="flex items-center mt-4 p-3 rounded" style={{ backgroundColor: 'rgba(251, 191, 36, 0.1)' }} data-testid="export-secrets-notice">
              <IconAlertTriangle size={16} className="mr-2 flex-shrink-0" style={{ color: '#f59e0b' }} />
              <span className="text-sm" style={{ color: '#f59e0b' }}>
                {secretFindings.length === 1 ? '1 value looks' : `${secretFindings.length} values look`} like a secret stored in plain text and will be included. You can review {secretFindings.length === 1 ? 'it' : 'them'} in the collection overview.
              </span>
            </div>
          )}

          <div className="modal-footer">
            <Button
              onClick={handleProceed}
              disabled={isDisabled}
              loading={isExporting}
            >
              {isExporting ? 'Exporting...' : t('SHARE_COLLECTION.PROCEED')}
            </Button>
          </div>
        </StyledWrapper>
      </Modal>
    </>
  );
};

export default ShareCollection;
