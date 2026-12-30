import { useEffect, useState } from 'react';

/**
 * The git branch of a collection's folder, or null outside a repository (and for a repository that runs
 * commands from its own configuration until it is trusted). Asked again whenever the window gets the
 * focus, which is when a branch changed from a terminal shows up.
 */
const useGitCurrentBranch = (collectionPath) => {
  const [answer, setAnswer] = useState({ collectionPath: null, branch: null });

  useEffect(() => {
    if (!collectionPath) {
      return undefined;
    }
    let current = true;
    const ask = () => {
      window.ipcRenderer
        .invoke('renderer:git-current-branch', { collectionPath })
        .then((branch) => current && setAnswer({ collectionPath, branch }))
        .catch(() => current && setAnswer({ collectionPath, branch: null }));
    };

    ask();
    window.addEventListener('focus', ask);
    return () => {
      current = false;
      window.removeEventListener('focus', ask);
    };
  }, [collectionPath]);

  // An answer about another collection is not shown while the new one is asked.
  return answer.collectionPath === collectionPath ? answer.branch : null;
};

export default useGitCurrentBranch;
