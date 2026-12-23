import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { IconAlertTriangle } from '@tabler/icons';
import Portal from 'components/Portal/index';
import Modal from 'components/Modal/index';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const DELETE_ENVIRONMENT_TYPE_CONFIG = {
  collection: {
    testIdPrefix: 'delete-environments',
    scopeLabelKey: 'ENVIRONMENTS.COLLECTION',
    getDescription: (environments, t) =>
      environments.length === 1 ? (
        <><Trans i18nKey="ENVIRONMENTS.THIS_PERMANENTLY_DELETES_AND_ITS_FILE" values={{ name: environments[0].name }} components={{ c0: <span className="env-name" /> }} /></>
      ) : (
        t('ENVIRONMENTS.DELETES_ENVIRONMENT_FILES_FROM_DISK')
      )
  },
  global: {
    testIdPrefix: 'delete-global-environments',
    scopeLabelKey: 'ENVIRONMENTS.WORKSPACE',
    getDescription: (environments, t) =>
      environments.length === 1 ? (
        <><Trans i18nKey="ENVIRONMENTS.THIS_PERMANENTLY_DELETES_FROM_THIS_WORKSPACE" values={{ name: environments[0].name }} components={{ c0: <span className="env-name" /> }} /></>
      ) : (
        t('ENVIRONMENTS.DELETES_ENVIRONMENTS_FROM_WORKSPACE')
      )
  }
};

/**
 * Confirmation modal for deleting one or more environments.
 *
 * @param {Object} props
 * @param {'collection'|'global'} props.environmentType
 * @param {Object[]} props.environments
 * @param {string} [props.activeEnvironmentUid]
 * @param {(env: Object) => Promise} props.onDeleteEnvironment
 * @param {() => void} props.onClose
 */
const DeleteEnvironmentsModal = ({
  environmentType,
  environments,
  activeEnvironmentUid,
  onDeleteEnvironment,
  onClose
}) => {
  const { t } = useTranslation();
  const [isDeleting, setIsDeleting] = useState(false);

  if (!environments?.length) {
    return null;
  }

  const { testIdPrefix, scopeLabelKey, getDescription } = DELETE_ENVIRONMENT_TYPE_CONFIG[environmentType];
  const isSingleEnv = environments.length === 1;
  const activeEnv = environments.find((env) => env.uid === activeEnvironmentUid);

  const onConfirm = async () => {
    setIsDeleting(true);
    let failedCount = 0;

    for (const env of environments) {
      try {
        await onDeleteEnvironment(env);
      } catch (error) {
        failedCount += 1;
        toast.error(t('ENVIRONMENTS.FAILED_TO_DELETE', { name: env.name }));
      }
    }

    setIsDeleting(false);

    const succeededCount = environments.length - failedCount;
    if (succeededCount > 0) {
      toast.success(t('ENVIRONMENTS.ENVIRONMENTS_DELETED', { count: succeededCount }));
    }

    onClose();
  };

  return (
    <Portal>
      <StyledWrapper>
        <Modal
          size="md"
          title={isSingleEnv ? t('ENVIRONMENTS.DELETE_ENVIRONMENT') : t('ENVIRONMENTS.DELETE_ENVIRONMENTS', { length: environments.length })}
          confirmText={isSingleEnv ? t('COMMON.DELETE') : t('ENVIRONMENTS.DELETE', { length: environments.length })}
          handleConfirm={onConfirm}
          handleCancel={onClose}
          confirmButtonColor="danger"
          confirmDisabled={isDeleting}
          dataTestId={`${testIdPrefix}-modal`}
        >
          <p>{getDescription(environments, t)}</p>

          {activeEnv && (
            <div className="env-delete-warning" data-testid={`${testIdPrefix}-active-warning`}>
              <IconAlertTriangle size={16} strokeWidth={1.5} className="warning-icon" />
              <span>
                <Trans i18nKey="ENVIRONMENTS.IS_YOUR_ACTIVE_ENVIRONMENT_DELETING_IT" values={{ name: activeEnv.name, scopeLabel: t(scopeLabelKey) }} components={{ c0: <span className="font-medium" /> }} />
              </span>
            </div>
          )}
        </Modal>
      </StyledWrapper>
    </Portal>
  );
};

export default DeleteEnvironmentsModal;
