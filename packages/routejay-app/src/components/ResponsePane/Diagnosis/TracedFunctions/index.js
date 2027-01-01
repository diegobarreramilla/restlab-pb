import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import classnames from 'classnames';
import { IconChevronDown, IconChevronRight } from '@tabler/icons';
import CodePlace from '../CodePlace';

const SHOWN = 3;

const TracedFunction = ({ fn, end, collection }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? IconChevronDown : IconChevronRight;

  return (
    <li data-testid="diagnosis-function">
      <div className="function-head">
        <button type="button" className="function-toggle" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} disabled={!fn.lines.length} data-testid="diagnosis-function-toggle">
          <Chevron size={12} strokeWidth={1.5} /> {fn.name || fn.file.split('/').pop()}
        </button>
        <CodePlace place={fn.last} collection={collection} />
      </div>
      {isOpen && (
        <>
          <pre className="function-code" tabIndex={0}>
            {fn.lines.map(({ number, text, state }) => (
              <div key={number} className={classnames('code-line', { 'is-skipped': state === 'skipped', 'is-end': end?.file === fn.file && end.line === number })} data-state={state || 'none'}>
                <span className="line-number">{number}</span>{text}
              </div>
            ))}
          </pre>
          {fn.lines.some(({ state }) => state === 'skipped') && <p className="muted">{t('DIAGNOSIS.SKIPPED_NOTE')}</p>}
        </>
      )}
    </li>
  );
};

/** The functions of the server a request went through, in order; the one that decided the answer is always among the first shown. */
const TracedFunctions = ({ functions, hiddenCount, end, collection }) => {
  const { t } = useTranslation();
  const [isWhole, setIsWhole] = useState(false);
  const isOfEnd = ({ file, lines }) => end?.file === file && lines.some(({ number }) => number === end.line);
  const shown = isWhole ? functions : functions.filter((fn, index) => index < SHOWN || isOfEnd(fn));
  const hidden = functions.length - shown.length;

  return (
    <>
      <p>{t('DIAGNOSIS.PASSED', { count: functions.length + hiddenCount })}</p>
      <ul className="functions">
        {shown.map((fn) => <TracedFunction key={`${fn.file}:${fn.line} ${fn.name}`} fn={fn} end={end} collection={collection} />)}
      </ul>
      {(hidden > 0 || isWhole) && (
        <button type="button" className="action" onClick={() => setIsWhole(!isWhole)} aria-expanded={isWhole} data-testid="diagnosis-more">
          {isWhole ? t('DIAGNOSIS.LESS') : t('DIAGNOSIS.MORE', { count: hidden })}
        </button>
      )}
    </>
  );
};

export default TracedFunctions;
