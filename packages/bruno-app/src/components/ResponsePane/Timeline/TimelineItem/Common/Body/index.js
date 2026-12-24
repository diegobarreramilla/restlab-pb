import { useState } from 'react';
import { IconChevronDown, IconChevronRight } from '@tabler/icons';
import QueryResponse from 'components/ResponsePane/QueryResponse/index';
import { useTranslation } from 'react-i18next';

// A response body arrives in base64, but the body of a sent request crosses from the main process as bytes
const toBase64 = (dataBuffer) => (dataBuffer && typeof dataBuffer !== 'string' ? Buffer.from(dataBuffer).toString('base64') : dataBuffer);

const BodyBlock = ({ collection, data, dataBuffer, headers, error, item, type, isLoaded }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(true);
  const base64 = toBase64(dataBuffer);
  const hasBody = Boolean(data || dataBuffer) || isLoaded;

  return (
    <div className="tl-block">
      <button
        type="button"
        className="tl-block-h"
        aria-expanded={isOpen}
        data-testid="response-body-toggle"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="tl-block-chev">
          {isOpen ? <IconChevronDown size={12} strokeWidth={2} /> : <IconChevronRight size={12} strokeWidth={2} />}
        </span>
        {t('COMMON.BODY')}
      </button>
      {isOpen && (
        hasBody ? (
          <div className="h-96 overflow-auto">
            <QueryResponse
              item={item}
              collection={collection}
              data={data}
              dataBuffer={base64}
              headers={headers}
              error={error}
              key={item?.uid}
              hideResultTypeSelector={type === 'request'}
              docKey={`timeline-body:${type}:${item?.uid}`}
            />
          </div>
        ) : (
          <div className="tl-empty">{t('COMMON.NO_BODY')}</div>
        )
      )}
    </div>
  );
};

export default BodyBlock;
