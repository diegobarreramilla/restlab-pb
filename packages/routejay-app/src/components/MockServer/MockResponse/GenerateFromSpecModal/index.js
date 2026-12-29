import { useState } from 'react';
import MockConfirmModal from 'components/MockServer/MockConfirmModal';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const GenerateFromSpecModal = ({ specName, onClose, onConfirm, isGenerating }) => {
  const { t } = useTranslation();
  const [generateFromSchema, setGenerateFromSchema] = useState(true);

  return (
    <MockConfirmModal
      size="md"
      title={t('MOCK_SERVER.GENERATE_FROM_API_SPEC')}
      confirmText={isGenerating ? t('MOCK_SERVER.GENERATING') : t('MOCK_SERVER.GENERATE')}
      onConfirm={() => onConfirm({ generateFromSchema })}
      onClose={onClose}
      confirmDisabled={isGenerating}
      dataTestId="mock-response-generate-from-spec-modal"
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed">
          <Trans
            i18nKey="MOCK_SERVER.GENERATE_FROM_SPEC_CONFIRM"
            values={{ specName: specName || t('MOCK_SERVER.THIS_API_SPEC') }}
            components={{ name: <span className="font-medium" /> }}
          />
        </p>

        <label className="flex items-start gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={generateFromSchema}
            onChange={(event) => setGenerateFromSchema(event.target.checked)}
            data-testid="mock-response-generate-from-schema-checkbox"
          />
          <span>
            <Trans i18nKey="MOCK_SERVER.GENERATE_RESPONSE_BODIES_FROM_SCHEMA_USES" components={{ c0: <span className="block text-xs opacity-70 mt-1" /> }} />
          </span>
        </label>
      </div>
    </MockConfirmModal>
  );
};

export default GenerateFromSpecModal;
