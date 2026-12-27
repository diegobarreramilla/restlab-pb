import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HotkeysContext } from 'providers/Hotkeys';
import useOpenRequest from 'hooks/useOpenRequest';
import useSendSteps from 'hooks/useSendSteps';
import { findItemInCollection } from 'utils/collections';
import { outcomeOf, stepsToSend, threadOf } from 'utils/journey';
import Values from './Values';
import StyledWrapper from './StyledWrapper';

// With more steps than this, the ones in the middle stay behind a button until asked for.
const STEPS_SHOWN = 4;

const Outcome = ({ item, isSending }) => {
  const { t } = useTranslation();
  const { state, status } = isSending ? { state: 'sending' } : outcomeOf(item);
  if (state === 'idle') return null;
  return <span className={`outcome ${state}`}>{status || t(state === 'sending' ? 'JOURNEY.SENDING' : 'JOURNEY.NO_ANSWER')}</span>;
};

/** A stretch of the thread, with the values that travel along it. Solid once they are there. */
const Link = ({ names, hasValues }) => (
  <li className={`link ${hasValues ? 'full' : ''}`}>
    <span className="link-names" title={names.join(', ')}>{names[0]}{names.length > 1 && ` +${names.length - 1}`}</span>
  </li>
);

const showWhole = (element) => element?.scrollIntoView?.({ block: 'nearest', inline: 'center' });

const Station = ({ item, method, isCurrent, isSending, onOpen }) => (
  <li ref={isCurrent ? showWhole : undefined} className={`station ${isSending ? 'sending' : outcomeOf(item).state} ${isCurrent ? 'current' : ''}`}>
    <button type="button" onClick={() => onOpen(item)} aria-current={isCurrent ? 'step' : undefined} title={item.name} data-testid="thread-station">
      <span className="station-name">{item.name}</span>
      <span className="station-detail">
        <span className="method">{method}</span>
        <Outcome item={item} isSending={isSending} />
      </span>
    </button>
  </li>
);

/**
 * The thread over a request: the environment it starts from, the requests that give it values, itself, and the ones
 * that go on with its answer. Reads the collection as it is, so there is nothing to set up.
 */
const Thread = ({ item, collection }) => {
  const { t } = useTranslation();
  const { runCommand } = useContext(HotkeysContext);
  const openRequest = useOpenRequest(collection.uid);
  const { send, sendingUid } = useSendSteps(collection.uid);
  const [showsAll, setShowsAll] = useState(false);
  const [showsValues, setShowsValues] = useState(false);

  const thread = threadOf(collection, item.uid);
  if (!thread || !(thread.origins.length || thread.after.length)) return null;

  const { steps, origins, missing, after } = thread;
  const environment = origins.find(({ from }) => from === 'environment')?.holder;
  const hidden = !showsAll && steps.length > STEPS_SHOWN ? steps.slice(1, steps.length - 2) : [];
  const valueOf = new Map(steps.flatMap(({ uid }) => threadOf(collection, uid)?.origins || []).map(({ name, hasValue }) => [name, hasValue]));

  const pending = stepsToSend(collection, item.uid);
  const toSend = pending.length > 1 ? pending : stepsToSend(collection, item.uid, { all: true });
  const namesToSend = toSend.map((uid) => findItemInCollection(collection, uid)?.name).join(' → ');
  const followers = after.map(({ to, names }) => ({ item: findItemInCollection(collection, to), names })).filter((one) => one.item);

  return (
    <StyledWrapper data-testid="thread">
      <div className="thread-row">
        <ol className="thread-line" aria-label={t('JOURNEY.THREAD')}>
          <li className="source">
            <button type="button" onClick={() => runCommand('modules.environments')} title={t('JOURNEY.OPEN_ENVIRONMENTS')} data-testid="thread-source">
              <span className="station-name">{environment || t('JOURNEY.NO_ENVIRONMENT')}</span>
              <span className="station-detail">{t('JOURNEY.STARTS_HERE')}</span>
            </button>
          </li>
          {steps.map((step, position) => {
            if (hidden.includes(step)) {
              return step === hidden[0] ? (
                <li key="hidden" className="more">
                  <button type="button" onClick={() => setShowsAll(true)} data-testid="thread-show-all">{t('JOURNEY.MORE_STEPS', { count: hidden.length })}</button>
                </li>
              ) : null;
            }
            const names = step.takes.length ? step.takes : threadOf(collection, step.uid).held.map(({ name }) => name);
            return [
              names.length > 0 || position > 0
                ? <Link key={`${step.uid}-link`} names={names} hasValues={names.every((name) => valueOf.get(name))} />
                : null,
              <Station
                key={step.uid}
                item={step.item}
                method={step.method}
                isCurrent={step.uid === item.uid}
                isSending={sendingUid === step.uid}
                onOpen={openRequest}
              />
            ];
          })}
          {followers.length > 0 && (
            <>
              <Link names={followers[0].names} hasValues={followers[0].names.every((name) => Boolean(collection.runtimeVariables?.[name]))} />
              <li className="station follower">
                <button type="button" onClick={() => openRequest(followers[0].item)} title={followers[0].item.name} data-testid="thread-follower">
                  <span className="station-name">{followers[0].item.name}</span>
                  <span className="station-detail">{t('JOURNEY.GOES_ON')}</span>
                </button>
              </li>
              {followers.length > 1 && (
                <li className="more">
                  <button type="button" onClick={() => runCommand('modules.journey')} title={followers.slice(1).map((one) => one.item.name).join(', ')}>
                    {t('JOURNEY.MORE_FOLLOWERS', { count: followers.length - 1 })}
                  </button>
                </li>
              )}
            </>
          )}
        </ol>

        <div className="thread-actions">
          <button
            type="button"
            className={`thread-values ${missing.length ? 'missing' : ''}`}
            aria-expanded={showsValues}
            onClick={() => setShowsValues(!showsValues)}
            data-testid="thread-values"
          >
            {missing.length ? t('JOURNEY.MISSING_VALUES', { count: missing.length }) : t('JOURNEY.VALUES', { count: origins.length })}
          </button>
          {toSend.length > 1 && (
            <button type="button" className="thread-send" disabled={Boolean(sendingUid)} title={namesToSend} onClick={() => send(toSend)} data-testid="thread-send">
              {sendingUid
                ? t('JOURNEY.SENDING_STEPS')
                : pending.length > 1 ? t('JOURNEY.SEND_MISSING', { count: toSend.length }) : t('JOURNEY.SEND_AGAIN', { count: toSend.length })}
            </button>
          )}
        </div>
      </div>
      {showsValues && <Values item={item} collection={collection} origins={origins} onOpen={openRequest} />}
    </StyledWrapper>
  );
};

export default Thread;
