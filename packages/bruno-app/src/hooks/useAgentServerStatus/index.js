import { useEffect, useRef, useState } from 'react';
import { callIpc } from 'utils/common/ipc';

/**
 * The local MCP server's settings and state, which live in the main process. Read once when the caller
 * mounts; `change(channel, params)` runs one change at a time (a second while one is running is dropped)
 * and resolves to the new state, or rejects with the main process's error.
 */
const useAgentServerStatus = () => {
  const [status, setStatus] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const isChanging = useRef(false);

  useEffect(() => {
    let isCurrent = true;
    callIpc('renderer:agent-server:status')
      .then((next) => isCurrent && setStatus(next))
      .catch(() => isCurrent && setLoadFailed(true));
    return () => {
      isCurrent = false;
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
