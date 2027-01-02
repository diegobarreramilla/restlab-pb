import { useEffect, useState } from 'react';

/**
 * What a command on this computer answers for `question` (text, or null to ask nothing), asked again when
 * the question changes. `ask(question)` resolves to an object; while it runs the hook gives `isLoading`, and
 * an answer to an earlier question is dropped.
 */
const useToolAnswer = (ask, question) => {
  const [answer, setAnswer] = useState({ question: null, value: null });

  useEffect(() => {
    if (question === null) return undefined;
    let isCurrent = true;
    ask(question).catch(() => ({ error: 'collect-failed' })).then((value) => {
      if (isCurrent) setAnswer({ question, value: value || { error: 'collect-failed' } });
    });
    return () => {
      isCurrent = false;
    };
    // `ask` is a new function on every render; the question alone says what to ask.
  }, [question]);

  const isAnswered = question !== null && answer.question === question;
  return { isLoading: question !== null && !isAnswered, ...(isAnswered ? answer.value : {}) };
};

export default useToolAnswer;
