import { useEffect, useRef, useState } from 'react';
import { callIpc } from 'utils/common/ipc';

/**
 * The local MCP server's settings and state, which live in the main process. Read once when the caller
 * mounts and kept up to date by what the main process says on every change (the switch, the port, the token,
 * and each call of the user's agent). `change(channel, params)` runs one change at a time (a second while one
 * is running is dropped) and resolves to the new state, or rejects with the main process's error.
 */
const useAgentServerStatus = () => {
  const [status, setStatus] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const isChanging = useRef(false);

  useEffect(() => {
    let isCurrent = true;
    // A change told before the first read answers is newer than that answer.
    let wasTold = false;
    const stopListening = window.ipcRenderer?.on('main:agent-server:status', (next) => {
      if (!isCurrent) return;
      wasTold = true;
      setStatus(next);
      setLoadFailed(false);
    });
    callIpc('renderer:agent-server:status')
      .then((next) => isCurrent && !wasTold && setStatus(next))
      .catch(() => isCurrent && !wasTold && setLoadFailed(true));
    return () => {
      isCurrent = false;
      if (stopListening) stopListening();
    };
  }, []);

  const change = async (channel, params) => {
    if (isChanging.current) return null;
    isChanging.current = true;
    try {
      const next = await callIpc(channel, params);
      setStatus(next);
      return next;
    } finally {
      isChanging.current = false;
    }
  };

  return { status, loadFailed, change };
};

export default useAgentServerStatus;
