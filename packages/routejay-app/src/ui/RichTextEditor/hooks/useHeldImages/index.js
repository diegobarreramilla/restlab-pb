import { useCallback, useEffect, useRef, useState } from 'react';

const MEDIA_SELECTOR = 'img, video, audio, source';

const remoteUrlOf = (element) => {
  const url = element.currentSrc || element.src || '';
  return /^https?:/i.test(url) && !url.startsWith(`${window.location.origin}/`) ? url : null;
};

const reload = (element) => {
  if (element.tagName === 'IMG') {
    element.setAttribute('src', element.getAttribute('src'));
    return;
  }
  (element.tagName === 'SOURCE' ? element.closest('video, audio') : element)?.load?.();
};

/**
 * The images and videos of other servers that the main process held back in this document
 * (`routejay-electron/src/app/remote-images.js`), and how to load them. A held image fails like a broken one, so
 * failures are what is listened to; an address already asked for is not offered again.
 */
const useHeldImages = (editor, containerEl) => {
  const [urls, setUrls] = useState([]);
  const [isStrict, setIsStrict] = useState(false);
  const requestedRef = useRef(new Set());

  useEffect(() => {
    if (!containerEl) return undefined;
    const held = new Map();

    const publish = () => {
      held.forEach((url, element) => {
        if (!containerEl.contains(element) || remoteUrlOf(element) !== url || requestedRef.current.has(url)) held.delete(element);
      });
      const next = [...new Set(held.values())];
      setUrls((current) => (current.join('\n') === next.join('\n') ? current : next));
    };
    const add = (element) => {
      const url = element.matches?.(MEDIA_SELECTOR) ? remoteUrlOf(element) : null;
      if (url) held.set(element, url);
    };
    const handleError = (event) => {
      add(event.target);
      publish();
    };

    // One may have failed before this effect ran.
    containerEl.querySelectorAll('img').forEach((image) => {
      if (image.complete && image.naturalWidth === 0) add(image);
    });
    publish();

    containerEl.addEventListener('error', handleError, true);
    editor?.on('transaction', publish);
    return () => {
      containerEl.removeEventListener('error', handleError, true);
      editor?.off('transaction', publish);
    };
  }, [editor, containerEl]);

  const load = useCallback(async () => {
    const { strict } = await window.ipcRenderer.invoke('renderer:allow-remote-images', urls);
    setIsStrict(strict);
    if (strict || !containerEl) return;

    urls.forEach((url) => requestedRef.current.add(url));
    containerEl.querySelectorAll(MEDIA_SELECTOR).forEach((element) => {
      if (urls.includes(remoteUrlOf(element))) reload(element);
    });
    setUrls([]);
  }, [urls, containerEl]);

  return { urls, isStrict, load };
};

export default useHeldImages;
