import React from 'react';
import { useTranslation } from 'react-i18next';

// Confirm and cancel for an inline name field. The words say what happens; Enter and Escape do the same.
const InlineNameActions = ({ confirmLabel, onConfirm, onCancel, confirmTestId }) => {
  const { t } = useTranslation();
  return (
    <div className="inline-actions">
      <button
        type="button"
        className="inline-confirm"
        onClick={onConfirm}
        onMouseDown={(e) => e.preventDefault()}
        title={t('ENVIRONMENTS.ENTER', { confirmLabel })}
        data-testid={confirmTestId}
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        className="inline-cancel"
        onClick={onCancel}
        onMouseDown={(e) => e.preventDefault()}
        title={t('ENVIRONMENTS.CANCEL_ESC')}
      >
        Esc
      </button>
    </div>
  );
};

export default InlineNameActions;
