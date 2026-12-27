import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import Checkbox from 'ui/Checkbox';
import StyledWrapper from './StyledWrapper';

/**
 * Confirms what `useConnectProject` found in the folder the user chose. The first choice is the folder as a whole;
 * the others, the backends inside it.
 */
const ConnectProject = ({ choices, onConnect, onClose }) => {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(0);
  const [withLogs, setWithLogs] = useState(true);
  const { projectPath, container } = choices[selected];
  const root = choices[0].projectPath.split(/[\\/]/).filter(Boolean).pop();

  return (
    <Modal
      size="md"
      title={t('PROJECT_ROUTES.CONNECT_TITLE', { folder: root })}
      confirmText={t('PROJECT_ROUTES.CONNECT_CONFIRM')}
      dataTestId="connect-project-modal"
      handleConfirm={() => onConnect({ projectPath, container: withLogs ? container : null })}
      handleCancel={onClose}
    >
      <StyledWrapper>
        {choices.length > 1 && (
          <fieldset className="mb-4">
            <legend className="mb-2">{t('PROJECT_ROUTES.CONNECT_WHICH')}</legend>
            <div className="part-list">
              {choices.map((choice, index) => (
                <label key={choice.projectPath} className="flex items-baseline gap-2 py-1 cursor-pointer" data-testid="connect-project-part">
                  <input type="radio" name="connect-project-part" checked={index === selected} onChange={() => setSelected(index)} />
                  <span className="part-name">{index === 0 ? t('PROJECT_ROUTES.CONNECT_WHOLE', { folder: root }) : `${choice.folder}/`}</span>
                  {index > 0 && (
                    <span className="hint">
                      {t('PROJECT_ROUTES.FROM_CODE', { count: choice.routeCount, frameworks: choice.frameworks.join(', ') })}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {container && (
          <div data-testid="connect-project-container">
            <Checkbox
              checked={withLogs}
              onChange={() => setWithLogs(!withLogs)}
              label={t('PROJECT_ROUTES.CONNECT_LOGS', { container: container.name })}
            />
            <p className="hint mt-1">{t('PROJECT_ROUTES.CONNECT_LOGS_HINT', { url: container.url })}</p>
          </div>
        )}
      </StyledWrapper>
    </Modal>
  );
};

export default ConnectProject;
