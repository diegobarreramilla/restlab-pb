import { getRelativePath } from 'utils/common/path';

// Relative, so it survives moving the collection, and without extension, so it survives the move from .bru to .yml.
const keyOf = (collection, item) => getRelativePath(collection.pathname, item.pathname).replace(/\.(bru|ya?ml)$/i, '');

/**
 * What the user chose for the next runs, by the path of each request: ids do not outlive the window.
 * A request that cannot be chosen now, such as one hidden by a tag filter, keeps the choice it had.
 */
export const readRunnerChoice = ({ collection, requests, selectedUids, isDisabled }) => {
  const selected = new Set(selectedUids);
  const leftOutBefore = new Set(collection.runnerChoice?.leftOut);

  return {
    order: requests.map((item) => keyOf(collection, item)),
    leftOut: requests
      .filter((item) => (isDisabled(item) ? leftOutBefore.has(keyOf(collection, item)) : !selected.has(item.uid)))
      .map((item) => keyOf(collection, item))
  };
};

/**
 * The requests in the order the user left them, and which of them are in the run. One the choice does not know
 * goes last, and joins only a run that leaves nothing out.
 */
export const applyRunnerChoice = (collection, requests) => {
  const { order, leftOut } = collection.runnerChoice;
  const positions = new Map(order.map((key, index) => [key, index]));
  const left = new Set(leftOut);
  const entries = requests.map((item) => ({ item, key: keyOf(collection, item) }));
  const positionOf = ({ key }) => positions.get(key) ?? positions.size;

  return {
    requests: [...entries].sort((a, b) => positionOf(a) - positionOf(b)).map(({ item }) => item),
    chosenUids: new Set(
      entries.filter(({ key }) => (positions.has(key) ? !left.has(key) : left.size === 0)).map(({ item }) => item.uid)
    )
  };
};
