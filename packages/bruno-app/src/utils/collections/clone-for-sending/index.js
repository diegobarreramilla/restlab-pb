import cloneDeep from 'lodash/cloneDeep';
import omit from 'lodash/omit';

const RESULT_KEYS = ['response', 'requestSent', 'timeline', 'runnerResult'];

const withoutResults = (node) => {
  const copy = omit(node, RESULT_KEYS);
  if (Array.isArray(node.items)) {
    copy.items = node.items.map(withoutResults);
  }
  return copy;
};

/**
 * A copy of a collection or an item to send a request with, less the results of earlier requests.
 * The main process never reads them, and copying every stored response made each send slower than the last.
 */
export const cloneForSending = (node) => (node ? cloneDeep(withoutResults(node)) : node);
