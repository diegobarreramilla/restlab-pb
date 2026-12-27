import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { HotkeysContext } from 'providers/Hotkeys';
import { findItemInCollection, getAllVariables } from 'utils/collections';

const PLACES = {
  environment: 'JOURNEY.FROM_ENVIRONMENT',
  global: 'JOURNEY.FROM_GLOBAL',
  collection: 'JOURNEY.FROM_COLLECTION',
  folder: 'JOURNEY.FROM_FOLDER',
  runtime: 'JOURNEY.FROM_RUNTIME'
};

/** Every value the request takes, what it is now and where it comes from. */
const Values = ({ item, collection, origins, onOpen }) => {
  const { t } = useTranslation();
  const { runCommand } = useContext(HotkeysContext);
  const variables = getAllVariables(collection, item);
  const masked = new Set(variables.maskedEnvVariables || []);

  const textOf = ({ name, hasValue }) => {
    if (!hasValue) return t('JOURNEY.NO_VALUE');
    if (masked.has(name)) return '••••••••';
    const value = collection.runtimeVariables?.[name] ?? variables[name];
    return typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
  };

  const placeOf = (origin) => {
    const giver = origin.from === 'answer' && findItemInCollection(collection, origin.giver);
    if (giver) {
      return <button type="button" className="origin-link" onClick={() => onOpen(giver)}>{t('JOURNEY.FROM_ANSWER', { request: giver.name, interpolation: { escapeValue: false } })}</button>;
    }
    if (origin.from === 'missing') {
      return <button type="button" className="origin-link missing" onClick={() => runCommand('modules.environments')}>{t('JOURNEY.FROM_NOWHERE')}</button>;
    }
    return t(PLACES[origin.from] || 'JOURNEY.FROM_COLLECTION', { name: origin.holder, interpolation: { escapeValue: false } });
  };

  return (
    <div className="values" data-testid="thread-values-table">
      <table>
        <thead>
          <tr>
            <th>{t('JOURNEY.COLUMN_NAME')}</th>
            <th>{t('JOURNEY.COLUMN_VALUE')}</th>
            <th>{t('JOURNEY.COLUMN_ORIGIN')}</th>
          </tr>
        </thead>
        <tbody>
          {origins.map((origin) => (
            <tr key={origin.name} className={origin.hasValue ? '' : 'empty'}>
              <td className="value-name">{origin.name}</td>
              <td className="value-text"><span title={textOf(origin)}>{textOf(origin)}</span></td>
              <td>{placeOf(origin)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default Values;
