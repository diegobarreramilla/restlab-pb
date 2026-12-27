import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import Checkbox from 'ui/Checkbox';
import MethodBadge from 'ui/MethodBadge';
import StyledWrapper from './StyledWrapper';

const WHERE_KEYS = {
  url: 'JOURNEY.IN_URL',
  query: 'JOURNEY.IN_QUERY',
  param: 'JOURNEY.IN_PARAM',
  header: 'JOURNEY.IN_HEADER',
  auth: 'JOURNEY.IN_AUTH',
  body: 'JOURNEY.IN_BODY'
};

const MAX_SHOWN = 40;
const shorten = (text) => (text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}…` : text);

const Side = ({ item }) => (
  <span className="side flex items-center gap-2">
    <MethodBadge method={(item.draft?.request || item.request).method} size="sm" />
    <span className="request-name">{item.name}</span>
  </span>
);

/**
 * The connections found, to choose which ones to make. They are the ones there were when it opened: an answer that
 * arrives meanwhile must not move what the user is choosing. The doubtful ones start unchosen.
 */
const ReviewModal = ({ connections: found, onConnect, onClose }) => {
  const { t } = useTranslation();
  const [connections] = useState(() => [...found].sort((a, b) => Number(a.isDoubtful) - Number(b.isDoubtful)));
  const [chosen, setChosen] = useState(() => new Set(connections.filter(({ isDoubtful }) => !isDoubtful).map(({ id }) => id)));

  const toggle = (id) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  const toggleAll = () => setChosen(new Set(chosen.size < connections.length ? connections.map(({ id }) => id) : []));

  return (
    <Modal
      size="lg"
      title={t('JOURNEY.CONNECT_TITLE')}
      confirmText={t('JOURNEY.CONNECT_CONFIRM', { count: chosen.size })}
      confirmDisabled={!chosen.size}
      dataTestId="journey-connections-modal"
      handleConfirm={() => onConnect(connections.filter(({ id }) => chosen.has(id)))}
      handleCancel={onClose}
    >
      <StyledWrapper>
        <p className="hint">{t('JOURNEY.CONNECT_HINT')}</p>
        <div className="mt-4 mb-2">
          <Checkbox
            checked={chosen.size === connections.length}
            indeterminate={chosen.size > 0 && chosen.size < connections.length}
            onChange={toggleAll}
            label={t('UI.SELECT_ALL')}
            data-testid="journey-connections-all"
          />
        </div>
        <ul className="connection-list">
          {connections.map(({ id, giver, receiver, expression, name, isDoubtful, places }) => (
            <li key={id} className="connection flex gap-3" data-testid="journey-connection">
              <Checkbox
                checked={chosen.has(id)}
                onChange={() => toggle(id)}
                ariaLabel={t('JOURNEY.CONNECT_ONE', { giver: giver.name, receiver: receiver.name, name })}
                data-testid="journey-connection-choice"
              />
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-2">
                  <Side item={giver} />
                  <span className="hint" aria-hidden="true">→</span>
                  <Side item={receiver} />
                  {isDoubtful && <span className="doubtful">{t('JOURNEY.DOUBTFUL')}</span>}
                </div>
                <div className="hint mt-1"><code>{expression}</code> → <code>{`{{${name}}}`}</code></div>
                {places.length === 0 && <div className="hint">{t('JOURNEY.ALREADY_USES')}</div>}
                {places.map((place) => (
                  <div key={place.id} className="hint">
                    {t(WHERE_KEYS[place.where], { field: place.field })}
                    {place.text && <>: <code>{place.isSecret ? '••••••' : shorten(place.text)}</code></>}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </StyledWrapper>
    </Modal>
  );
};

export default ReviewModal;
