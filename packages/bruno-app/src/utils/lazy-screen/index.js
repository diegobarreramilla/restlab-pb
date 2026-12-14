import React, { useState, useEffect } from 'react';

// A screen whose code loads on first use. Unlike React.lazy it never suspends: React holds a Suspense
// boundary's content for up to 300 ms after showing its fallback, which made every first open of a
// screen take that long even when its code was already there. Once loaded, the screen renders at once.
// `preload()` fetches the code ahead of time; a failed load is thrown during render, so the nearest
// error boundary shows it.
export const lazyScreen = (load) => {
  let result = null;
  let pending = null;

  const preload = () => {
    if (!pending) {
      pending = load().then(
        (module) => (result = { Screen: module.default }),
        (error) => (result = { error })
      );
    }
    return pending;
  };

  const LazyScreen = (props) => {
    // The result is set outside React, which the React Compiler assumes never changes.
    'use no memo';
    const [loaded, setLoaded] = useState(result);

    useEffect(() => {
      if (!loaded) preload().then(setLoaded);
    }, [loaded]);

    if (loaded?.error) throw loaded.error;
    const Screen = loaded?.Screen;
    return Screen ? <Screen {...props} /> : null;
  };

  LazyScreen.preload = preload;
  return LazyScreen;
};
