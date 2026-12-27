import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import useSilentSend from 'hooks/useSilentSend';
import { sendFingerprint } from 'utils/agent-server';
import { getGlobalEnvironmentVariables } from 'utils/collections';
import { requestMethod } from 'utils/security-probes';

/**
 * The answers to look at: the one on screen and, for a GET, the ones of sending it again. With the request
 * changed since that answer, the two compared are new ones.
 */
const useAnswers = ({ item, collection }) => {
  const globalEnvironments = useSelector((state) => state.globalEnvironments);
  const send = useSilentSend({ item, collection });
  const method = requestMethod(item);
  const isRepeatable = method === 'GET' && item.type === 'http-request';
  const [state, setState] = useState({ answers: isRepeatable ? null : [item.response] });

  // Only once, when the dialog opens: the user asked for it with that click.
  useEffect(() => {
    if (!isRepeatable) return;
    let isOpen = true;

    const repeat = async () => {
      const isSameRequest = item.sentFingerprint === sendFingerprint(collection, item, getGlobalEnvironmentVariables(globalEnvironments));
      const answers = isSameRequest ? [item.response] : [];
      while (answers.length < 2) {
        const answer = await send();
        if (answer.error) throw new Error(answer.error);
        answers.push(answer);
      }
      return { answers };
    };

    // A tick later, so a dialog that mounts twice (React's strict mode) sends only once.
    const start = setTimeout(() => repeat()
      .catch((error) => ({ answers: [item.response], error: error?.message || String(error) }))
      .then((result) => isOpen && setState(result)));
    return () => {
      isOpen = false;
      clearTimeout(start);
    };
  }, []);

  return { ...state, method, isRepeatable };
};

export default useAnswers;
