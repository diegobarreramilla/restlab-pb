import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useOpenRequest from 'hooks/useOpenRequest';
import useSendSteps from 'hooks/useSendSteps';
import { mapOf, outcomeOf, readJourney, stepsAfter, stepsBefore, stepsToSend, originsOf } from 'utils/journey';
import { findItemInCollection } from 'utils/collections';
import Button from 'ui/Button';
import Connections from '../Connections';
import PathRun from '../PathRun';
import { placeCards, curveBetween, CARD_HEIGHT, CARD_WIDTH } from './layout';
import StyledWrapper from './StyledWrapper';

// Cards outside the window (and this much around it) are not drawn: a collection can have thousands.
const AROUND = 400;
const LOOSE_SHOWN = 40;
const LABELS_UP_TO = 40;

const Outcome = ({ item, isSending }) => {
  const { t } = useTranslation();
  const { state, status } = isSending ? { state: 'sending' } : outcomeOf(item);
  if (state === 'idle') return null;
  return <span className={`outcome ${state}`}>{status || t(state === 'sending' ? 'JOURNEY.SENDING' : 'JOURNEY.NO_ANSWER')}</span>;
};

const Details = ({ node, collection, onOpen, onSelect, onSend, isBusy }) => {
  const { t } = useTranslation();
  const index = readJourney(collection);
  const followers = stepsAfter(index, node.uid);
  const steps = stepsToSend(collection, node.uid, { all: true });
  const nameOf = (uid) => index.nodes.get(uid)?.item.name;

  return (
    <aside className="details" data-testid="journey-details">
      <h2>{node.item.name}</h2>
      <p className="details-url"><span>{node.method}</span> {node.url}</p>
      <div className="details-actions">
        <Button size="sm" onClick={() => onSend(steps)} disabled={isBusy} data-testid="journey-send">{t('JOURNEY.SEND_UP_TO', { count: steps.length })}</Button>
        <Button size="sm" variant="outline" color="secondary" onClick={() => onOpen(node.item)} data-testid="journey-open">{t('JOURNEY.OPEN_REQUEST')}</Button>
        {steps.length > 1 && <PathRun collection={collection} items={steps.map((uid) => index.nodes.get(uid).item)} />}
      </div>

      <h3>{t('JOURNEY.TAKES')}</h3>
      {!node.uses.length && <p className="nothing">{t('JOURNEY.TAKES_NOTHING')}</p>}
      <ul>
        {originsOf(collection, node.uid).map(({ name, from, giver, holder, hasValue }) => (
          <li key={name}>
            <code className={hasValue ? 'there' : ''}>{name}</code>
            {giver
              ? <button type="button" onClick={() => onSelect(giver)}>{nameOf(giver)}</button>
              : <span className={from === 'missing' ? 'missing' : ''}>{from === 'missing' ? t('JOURNEY.NO_VALUE') : holder || t('COMMON.COLLECTION')}</span>}
          </li>
        ))}
      </ul>

      <h3>{t('JOURNEY.GIVES')}</h3>
      {!followers.length && <p className="nothing">{t('JOURNEY.GIVES_NOTHING')}</p>}
      <ul>
        {followers.map(({ to, names }) => (
          <li key={to}>
            <code>{names.join(', ')}</code>
            <button type="button" onClick={() => onSelect(to)}>{nameOf(to)}</button>
          </li>
        ))}
      </ul>
    </aside>
  );
};

/** The Journey module: every request that passes values to another, by columns in the order they have to be sent. */
const JourneyMap = ({ collection }) => {
  const { t } = useTranslation();
  const openRequest = useOpenRequest(collection.uid);
  const { send, sendingUid } = useSendSteps(collection.uid);
  const [selectedUid, setSelectedUid] = useState(null);
  const [search, setSearch] = useState('');
  const [showsAllLoose, setShowsAllLoose] = useState(false);
  const [view, setView] = useState({ left: 0, top: 0, width: 2400, height: 1400 });

  const index = readJourney(collection);
  const { columns, shown: links, loose, total } = mapOf(collection);
  const { cards, width, height } = placeCards({ columns, links });
  const selected = index.nodes.get(selectedUid) || null;

  const wanted = search.trim().toLowerCase();
  const matches = ({ item, url }) => !wanted || item.name.toLowerCase().includes(wanted) || url.toLowerCase().includes(wanted);

  const onPath = selected
    ? new Set([...stepsBefore(index, selected.uid), selected.uid, ...stepsAfter(index, selected.uid).map(({ to }) => to)])
    : null;
  const isDimmed = (node) => (onPath && !onPath.has(node.uid)) || !matches(node);

  const inView = ({ x, y }) => x + CARD_WIDTH > view.left - AROUND && x < view.left + view.width + AROUND
    && y + CARD_HEIGHT > view.top - AROUND && y < view.top + view.height + AROUND;
  const lookAt = ({ currentTarget: board }) => {
    const next = { left: board.scrollLeft, top: board.scrollTop, width: board.clientWidth, height: board.clientHeight };
    // Redrawn only once the scroll has used up half of what is drawn around.
    if (Math.abs(next.left - view.left) > AROUND / 2 || Math.abs(next.top - view.top) > AROUND / 2) setView(next);
  };

  const drawnLinks = links
    .map((link) => ({ ...link, start: cards.get(link.from), end: cards.get(link.to) }))
    .filter(({ start, end }) => inView(start) || inView(end));
  const drawnCards = [...cards.values()].filter(inView);
  const looseFound = loose.filter(matches);
  const looseDrawn = showsAllLoose ? looseFound : looseFound.slice(0, LOOSE_SHOWN);

  return (
    <StyledWrapper data-testid="journey-map">
      <header>
        <div>
          <h1>{t('JOURNEY.MAP_TITLE')}</h1>
          <p>{t('JOURNEY.MAP_SUMMARY', { count: total - loose.length })}. {cards.size > 0 && t('JOURNEY.PICK_ONE')}</p>
        </div>
        <div className="header-actions">
          <Connections collection={collection} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('JOURNEY.MAP_FIND')}
            aria-label={t('JOURNEY.MAP_FIND')}
            data-testid="journey-find"
          />
        </div>
      </header>

      <div className="content">
        <div className="board" onScroll={lookAt} tabIndex={-1}>
          {cards.size === 0 ? (
            <div className="empty">
              <h2>{t('JOURNEY.MAP_EMPTY_TITLE')}</h2>
              <p>{t('JOURNEY.MAP_EMPTY_TEXT')}</p>
            </div>
          ) : (
            <div className="canvas" style={{ width, height }} onClick={(event) => event.target === event.currentTarget && setSelectedUid(null)}>
              <svg width={width} height={height} aria-hidden="true">
                {drawnLinks.map(({ from, to, names, start, end }) => {
                  const { path, label } = curveBetween(start, end);
                  const isLit = onPath?.has(from) && onPath.has(to);
                  const isFull = outcomeOf(findItemInCollection(collection, from)).state === 'ok';
                  return (
                    <g key={`${from}-${to}`} className={`thread ${isFull ? 'full' : ''} ${onPath && !isLit ? 'dimmed' : ''}`}>
                      <path d={path} />
                      {(isLit || (!onPath && links.length <= LABELS_UP_TO)) && <text x={label.x} y={label.y} textAnchor="end">{names.join(', ')}</text>}
                    </g>
                  );
                })}
              </svg>
              {drawnCards.map(({ node, x, y }) => (
                <button
                  key={node.uid}
                  type="button"
                  className={`card ${outcomeOf(node.item).state} ${node.uid === selectedUid ? 'selected' : ''} ${isDimmed(node) ? 'dimmed' : ''}`}
                  style={{ transform: `translate(${x}px, ${y}px)`, width: CARD_WIDTH, height: CARD_HEIGHT }}
                  aria-pressed={node.uid === selectedUid}
                  title={node.item.name}
                  onClick={() => setSelectedUid(node.uid === selectedUid ? null : node.uid)}
                  onDoubleClick={() => openRequest(node.item)}
                  data-testid="journey-card"
                >
                  <span className="card-name">{node.item.name}</span>
                  <span className="card-detail">
                    <span className="method">{node.method}</span>
                    <span className="card-folder">{node.folder?.name}</span>
                    <Outcome item={node.item} isSending={sendingUid === node.uid} />
                  </span>
                </button>
              ))}
            </div>
          )}

          {looseFound.length > 0 && (
            <section className="loose">
              <h3>{t('JOURNEY.MAP_LOOSE', { count: loose.length })}</h3>
              <ul>
                {looseDrawn.map(({ uid, item, method }) => (
                  <li key={uid}>
                    <button type="button" onClick={() => openRequest(item)} title={item.name}><span className="method">{method}</span>{item.name}</button>
                  </li>
                ))}
              </ul>
              {looseFound.length > LOOSE_SHOWN && (
                <button type="button" className="all" onClick={() => setShowsAllLoose(!showsAllLoose)}>
                  {t(showsAllLoose ? 'JOURNEY.MAP_FEWER' : 'JOURNEY.MAP_SHOW_ALL')}
                </button>
              )}
            </section>
          )}
          {wanted && ![...index.nodes.values()].some(matches) && <p className="no-match">{t('JOURNEY.MAP_NO_MATCH')}</p>}
        </div>

        {selected && (
          <Details node={selected} collection={collection} onOpen={openRequest} onSelect={setSelectedUid} onSend={send} isBusy={Boolean(sendingUid)} />
        )}
      </div>
    </StyledWrapper>
  );
};

export default JourneyMap;
