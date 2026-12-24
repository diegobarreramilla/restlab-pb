import { useState, useEffect } from 'react';
import Modal from 'components/Modal';
import Portal from 'components/Portal';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const CreateExampleModal = ({ isOpen, onClose, onSave, title, initialName = '', confirmText }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState('');

  const handleNameChange = (e) => {
    setName(e.target.value);
    // Clear error when user starts typing
    if (nameError) {
      setNameError('');
    }
  };

  const handleConfirm = () => {
    if (name.trim()) {
      onSave(name.trim(), description.trim());
      // Reset form
      setName('');
      setDescription('');
      setNameError('');
    } else {
      setNameError(t('MESSAGES.EXAMPLE_NAME_REQUIRED'));
    }
  };

  const handleClose = () => {
    // Reset form when closing
    setName('');
    setDescription('');
    setNameError('');
    onClose();
  };

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setDescription('');
      setNameError('');
    }
  }, [isOpen, initialName]);

  if (!isOpen) {
    return null;
  }

  return (
    <Portal>
      <Modal
        size="md"
        title={title ?? t('RESPONSE_EXAMPLE.CREATE_RESPONSE_EXAMPLE')}
        handleCancel={handleClose}
        handleConfirm={handleConfirm}
        confirmText={confirmText ?? t('RESPONSE_EXAMPLE.CREATE_EXAMPLE')}
        cancelText={t('COMMON.CANCEL')}
        isOpen={isOpen}
        dataTestId="create-example-modal"
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="exampleName" className="block font-medium">
              <Trans i18nKey="RESPONSE_EXAMPLE.EXAMPLE_NAME" components={{ c0: <span className="text-red-600" /> }} />
            </label>
            <input
              id="exampleName"
              type="text"
              className="textbox mt-2 w-full"
              value={name}
              onChange={handleNameChange}
              autoFocus
              required
              data-testid="create-example-name-input"
            />
            {nameError && (
              <div className="text-red-500 mt-1" data-testid="name-error">
                {nameError}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="exampleDescription" className="block font-medium">
              {t('COMMON.DESCRIPTION')}
            </label>
            <textarea
              id="exampleDescription"
              className="textbox mt-2 w-full"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              data-testid="create-example-description-input"
            />
          </div>
        </div>
      </Modal>
    </Portal>
  );
};

export default CreateExampleModal;
