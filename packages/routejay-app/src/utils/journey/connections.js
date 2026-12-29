import { flattenItems, getAllVariables } from 'utils/collections';
import { uuid } from 'utils/common';
import { camel, comparePlaces, expressionOf, fieldOf, isDistinctive, isIdName, leavesOf, suggestName } from 'utils/value-origin';
import { originsOf, readJourney, stepsBefore } from './index';
import { placesOf, replacePlaces } from './request-places';

/**
 * The connections a collection could have and does not: a request sends a fixed value that the answer of another one
 * has. Answers are the ones received since the app was opened and the saved examples; nothing is sent to find them.
 */

const TOKEN_NAME = /token$|^jwt$/i;
const requestOf = (item) => item.draft?.request || item.request;
const isRead = (item) => ['GET', 'HEAD', 'OPTIONS'].includes(String(requestOf(item)?.method).toUpperCase());
const isFine = ({ status }) => Number(status) >= 200 && Number(status) < 300;

const placesByRequest = new WeakMap();
const placesIn = (item) => {
  const request = requestOf(item);
  if (!placesByRequest.has(request)) placesByRequest.set(request, placesOf(request));
  return placesByRequest.get(request);
};

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const answersOf = (item) => {
  const { response } = item;
  const examples = item.draft?.examples || item.examples || [];
  return [
    ...(response && !response.isError && isFine(response) ? [{ data: response.data, isReceived: true }] : []),
    ...examples.filter((example) => example.response?.body?.content && isFine(example.response))
      .map((example) => ({ data: parsed(example.response.body.content), isReceived: false }))
  ].filter(({ data }) => data && typeof data === 'object');
};

const leavesByAnswer = new WeakMap();
const leavesIn = (data) => {
  if (!leavesByAnswer.has(data)) {
    leavesByAnswer.set(data, leavesOf(data).filter(({ path, value }) => {
      const field = fieldOf(path);
      return value !== '' && (isDistinctive(String(value)) || isIdName(field) || TOKEN_NAME.test(field));
    }));
  }
  return leavesByAnswer.get(data);
};

const add = (index, key, value) => index.set(key, [...(index.get(key) || []), value]);

const readGifts = (items) => {
  const byText = new Map();
  const byName = new Map();
  items.forEach((item) => {
    const seen = new Set();
    answersOf(item).forEach(({ data, isReceived }) => leavesIn(data).forEach(({ path, value }) => {
      const expression = expressionOf(path);
      const text = String(value);
      // An example that says the same as the answer adds nothing.
      if (seen.has(`${expression} ${text}`)) return;
      seen.add(`${expression} ${text}`);
      const gift = { item, path, value, text, expression, isReceived, suggested: suggestName(path, requestOf(item).url) };
      if (isDistinctive(text)) add(byText, text, gift);
      const field = fieldOf(path);
      if (isIdName(field) || TOKEN_NAME.test(field)) add(byName, gift.suggested, gift);
    }));
  });
  return { byText, byName };
};

// The one that made the value rather than one that reads it.
const compareGifts = (a, b) => Number(isRead(a.item)) - Number(isRead(b.item)) || comparePlaces(a, b);

/** Which requests need which, with the connections found so far, so that none closes a circle. */
const createOrder = (index) => {
  const added = new Map();
  const needs = (uid, wanted, seen = new Set()) => {
    if (uid === wanted) return true;
    if (seen.has(uid)) return false;
    seen.add(uid);
    return [...stepsBefore(index, uid), ...(added.get(uid) || [])].some((before) => needs(before, wanted, seen));
  };
  return { needs, connect: (giver, uid) => add(added, uid, giver) };
};

/**
 * `{ id, giver, receiver, expression, name, value, exists, isReceived, isDoubtful, places }` for each connection. With no
 * `places`, the request already uses `{{name}}` and nothing gives it. A doubtful one matches by the name of the field, or
 * by a value as common as `1`; the others, by a value that can hardly be a coincidence.
 */
export const findConnections = (collection) => {
  const items = flattenItems(collection.items || []).filter((item) => ['http-request', 'graphql-request'].includes(item.type) && !item.isTransient);
  const { byText, byName } = readGifts(items);
  if (!byText.size && !byName.size) return [];

  const index = readJourney(collection);
  const order = createOrder(index);
  const connections = new Map();
  const names = new Map();
  const taken = new Set([...index.givers.keys(), ...Object.keys(getAllVariables(collection))]);
  index.nodes.forEach(({ uses }) => uses.forEach((name) => taken.add(name)));

  const nameFor = ({ item, expression, suggested }) => {
    const key = `${item.uid} ${expression}`;
    if (!names.has(key)) {
      const existing = (requestOf(item).vars?.res || []).find((variable) => variable.enabled && variable.name && variable.value?.trim() === expression);
      let name = existing?.name || suggested;
      for (let number = 2; !existing && taken.has(name); number += 1) name = `${suggested}${number}`;
      taken.add(name);
      names.set(key, { name, exists: Boolean(existing) });
    }
    return names.get(key);
  };

  const connect = (receiver, gift, { name, exists }, isDoubtful, place) => {
    const id = [gift.item.uid, gift.expression, receiver.uid, name, isDoubtful].join(' ');
    if (!connections.has(id)) {
      const { item: giver, expression, value, isReceived } = gift;
      connections.set(id, { id, giver, receiver, expression, name, exists, value, isReceived, isDoubtful, places: [] });
      order.connect(giver.uid, receiver.uid);
    }
    if (place) connections.get(id).places.push(place);
  };

  const usesOfItem = (item) => new Set([...placesIn(item).flatMap((place) => place.names), ...(index.nodes.get(item.uid)?.uses || [])]);
  const byItsName = (receiver, wanted, accepts) => wanted
    .flatMap((name) => byName.get(name) || [])
    .filter((gift) => gift.item.uid !== receiver.uid && accepts(gift))
    // One that takes it too only repeats what it was given.
    .filter((gift) => !usesOfItem(gift.item).has(gift.suggested) && !order.needs(gift.item.uid, receiver.uid));

  // Before the rest, so that a variable the collection already has a name for keeps it.
  items.forEach((receiver) => {
    const waiting = (index.nodes.get(receiver.uid)?.uses || []).filter((name) => !index.givers.has(name) && byName.has(camel(name)));
    if (!waiting.length) return;
    const missing = new Set(originsOf(collection, receiver.uid).filter(({ from }) => from === 'missing').map(({ name }) => name));
    waiting.filter((name) => missing.has(name)).forEach((name) => {
      const [gift] = byItsName(receiver, [camel(name)], () => true).sort(compareGifts);
      if (!gift) return;
      names.set(`${gift.item.uid} ${gift.expression}`, { name, exists: false });
      connect(receiver, gift, { name, exists: false }, true);
    });
  });

  const rest = [];
  items.forEach((receiver) => placesIn(receiver).forEach((place) => {
    if (place.text.includes('{{')) return;
    const [gift] = (isDistinctive(place.text) ? byText.get(place.text) || [] : [])
      .filter(({ item }) => item.uid !== receiver.uid && !placesIn(item).some(({ text }) => text === place.text) && !order.needs(item.uid, receiver.uid))
      .sort(compareGifts);
    if (gift) connect(receiver, gift, nameFor(gift), false, place);
    else rest.push([receiver, place]);
  }));

  rest.forEach(([receiver, place]) => {
    if (!place.text && place.where !== 'param') return;
    // A word of the address, such as the `search` of `/orders/search`, is part of the route.
    if (place.where === 'url' && !/\d/.test(place.text)) return;
    const [gift] = byItsName(receiver, place.names, ({ item, text, value }) =>
      (text === place.text || !isRead(item)) && (!place.isNumber || typeof value === 'number'))
      .sort((a, b) => Number(b.text === place.text) - Number(a.text === place.text) || compareGifts(a, b));
    if (gift) connect(receiver, gift, nameFor(gift), true, place);
  });

  return [...connections.values()];
};

/**
 * What accepting some connections changes: `requests`, the fields of each request by uid, and `values`, what the shared
 * variables are worth already. A value that has changed since the connection was found is left alone.
 */
export const changesToConnect = (collection, connections) => {
  const itemByUid = new Map(flattenItems(collection.items || []).map((item) => [item.uid, item]));
  const requests = {};
  const values = {};
  const change = (uid, fields) => {
    requests[uid] = { ...requests[uid], ...fields };
  };

  connections.forEach(({ giver, name, expression, value, isReceived }) => {
    const item = itemByUid.get(giver.uid);
    if (!item) return;
    const vars = requests[giver.uid]?.vars || requestOf(item).vars || {};
    const isThere = (vars.res || []).some((variable) => variable.enabled && variable.name === name && variable.value?.trim() === expression);
    if (!isThere) change(giver.uid, { vars: { ...vars, res: [...(vars.res || []), { uid: uuid(), name, value: expression, description: '', enabled: true, local: false }] } });
    if (isReceived) values[name] = value;
  });

  new Set(connections.map(({ receiver }) => receiver.uid)).forEach((uid) => {
    const item = itemByUid.get(uid);
    const wanted = new Map(connections.filter(({ receiver }) => receiver.uid === uid)
      .flatMap(({ places, name }) => places.map((place) => [place.id, { text: place.text, name }])));
    if (!item || !wanted.size) return;
    const { url, params, headers, auth, body } = replacePlaces(requestOf(item), ({ id, text }) =>
      (wanted.get(id)?.text === text ? `{{${wanted.get(id).name}}}` : undefined));
    change(uid, { url, params, headers, auth, body });
  });

  return { requests, values };
};
