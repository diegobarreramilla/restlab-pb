import { useTranslation } from 'react-i18next';
import { openServerLogLocation } from 'hooks/useServerLogSource';
import { shortFileName } from 'utils/diagnosis';

/** A line of the linked server, to open. `withCode` shows what it says too. */
const CodePlace = ({ place: { file, line, code }, collection, withCode = false }) => {
  const { t } = useTranslation();
  return (
    <>
      <button type="button" className="place" title={`${t('DIAGNOSIS.OPEN')}\n${file}:${line}`} onClick={() => openServerLogLocation(collection, { path: file, line })} data-testid="diagnosis-place">
        {shortFileName(file)}:{line}
      </button>
      {withCode && code && <code className="place-code" title={code}>{code}</code>}
    </>
  );
};

export default CodePlace;
