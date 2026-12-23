import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { IconFileCode, IconCopy, IconClock, IconFolder, IconTrash } from '@tabler/icons';
import toast from 'react-hot-toast';
import { showMigrateToYmlModal } from 'providers/ReduxStore/slices/collection-migration';
import { showInFolder } from 'providers/ReduxStore/slices/collections/actions';
import { getRevealInFolderLabel } from 'utils/common/platform';
import useYmlMigrationBackup from 'hooks/useYmlMigrationBackup';
import Button from 'ui/Button';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const Migration = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const revealInFolderLabel = getRevealInFolderLabel();
  const { rootPath, retentionDays, backup, deleteBackup } = useYmlMigrationBackup(collection.pathname);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Only bru collections can migrate; a yml collection shows the section only while
  // it still has the .bru copy its migration left behind.
  if (collection.format !== 'bru' && !backup) {
    return null;
  }

  const handleMigrateClick = () => {
    dispatch(
      showMigrateToYmlModal({
        collectionUid: collection.uid,
        collectionPathname: collection.pathname,
        collectionName: collection.name
      })
    );
  };

  if (collection.format === 'bru') {
    return (
      <StyledWrapper>
        <div className="migration-section">
          <div className="migration-card">
            <div className="card-head">
              <div className="icon-box migration flex-shrink-0 p-3 rounded-lg">
                <IconFileCode className="w-5 h-5" stroke={1.5} />
              </div>
              <div className="card-title-block">
                <div className="card-title">
                  {t('MIGRATION.MIGRATE_TITLE')}
                  <span className="format-badge">BRU</span>
                </div>
                <div className="card-description">
                  {t('MIGRATION.MIGRATE_DESCRIPTION')}
                </div>
              </div>
            </div>

            <div className="backup-details" data-testid="migration-backup-notice">
              <div>
                <div className="field-label">{t('MIGRATION.BACKUP_LOCATION')}</div>
                <code className="path-box" title={rootPath}>
                  {rootPath || '…'}
                </code>
              </div>
              <div className="meta-row">
                <IconClock size={14} stroke={1.5} aria-hidden="true" />
                <span>
                  {retentionDays ? (
                    <Trans i18nKey="MIGRATION.BACKUP_KEPT_DAYS" values={{ count: retentionDays }} components={{ code: <code /> }} />
                  ) : (
                    <Trans i18nKey="MIGRATION.BACKUP_KEPT" components={{ code: <code /> }} />
                  )}
                </span>
              </div>
            </div>

            <div className="card-actions">
              <Button
                data-testid="migrate-collection-to-yml-button"
                size="sm"
                color="primary"
                onClick={handleMigrateClick}
              >
                {t('MIGRATION.CONVERT')}
              </Button>
            </div>
          </div>
        </div>
      </StyledWrapper>
    );
  }

  const copyBackupPath = () => {
    navigator.clipboard
      .writeText(backup.backupPath)
      .then(() => toast.success(t('PRIVACY.COPIED')))
      .catch(() => toast.error(t('PRIVACY.COPY_FAILED')));
  };

  const revealBackupPath = () => {
    dispatch(showInFolder(backup.backupPath)).catch(() => {
      toast.error(t('PRIVACY.OPEN_FOLDER_FAILED'));
    });
  };

  const handleDeleteBackup = () => {
    deleteBackup()
      .catch(() => toast.error(t('MIGRATION.DELETE_FAILED')))
      .finally(() => setConfirmingDelete(false));
  };

  return (
    <StyledWrapper>
      <div className="migration-section">
        <div className="migration-card">
          <div className="card-head">
            <div className="icon-box migration flex-shrink-0 p-3 rounded-lg">
              <IconFileCode className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="card-title-block">
              <div className="card-title">
                {t('MIGRATION.MIGRATED_TITLE')}
                <span className="format-badge done">YML</span>
              </div>
              <div className="card-description" data-testid="migration-completed-notice">
                <Trans i18nKey="MIGRATION.MIGRATED_DESCRIPTION" components={{ code: <code /> }} />
              </div>
            </div>
          </div>

          <div className="backup-details">
            <div>
              <div className="field-label">{t('MIGRATION.BACKUP_LOCATION')}</div>
              <code className="path-box" title={backup.backupPath} data-testid="migration-backup-path">
                {backup.backupPath}
              </code>
            </div>
            <div className="meta-row" data-testid="migration-backup-expiry">
              <IconClock size={14} stroke={1.5} aria-hidden="true" />
              <span>
                {t('MIGRATION.DELETED_ON', { date: new Date(backup.expiresAt).toLocaleDateString(), count: backup.retentionDays })}
              </span>
            </div>
          </div>

          <div className="card-actions" data-testid="migration-backup-actions">
            <button
              type="button"
              className="ghost-action"
              data-testid="migration-copy-backup-path"
              onClick={copyBackupPath}
            >
              <IconCopy strokeWidth={1.5} size={14} aria-hidden="true" />
              {t('MIGRATION.COPY_PATH')}
            </button>
            <button
              type="button"
              className="ghost-action"
              data-testid="migration-reveal-backup"
              onClick={revealBackupPath}
            >
              <IconFolder strokeWidth={1.5} size={14} aria-hidden="true" />
              {revealInFolderLabel}
            </button>
            <span className="spacer" />
            {confirmingDelete ? (
              <>
                <span className="confirm-text">{t('MIGRATION.DELETE_CONFIRM')}</span>
                <button
                  type="button"
                  className="ghost-action danger"
                  data-testid="migration-confirm-delete-backup"
                  onClick={handleDeleteBackup}
                >
                  {t('MIGRATION.DELETE')}
                </button>
                <button
                  type="button"
                  className="ghost-action"
                  data-testid="migration-cancel-delete-backup"
                  onClick={() => setConfirmingDelete(false)}
                >
                  {t('GIT.CANCEL')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="ghost-action danger"
                data-testid="migration-delete-backup"
                onClick={() => setConfirmingDelete(true)}
              >
                <IconTrash strokeWidth={1.5} size={14} aria-hidden="true" />
                {t('MIGRATION.DELETE_BACKUP')}
              </button>
            )}
          </div>
        </div>
      </div>
    </StyledWrapper>
  );
};

export default Migration;
