import { useState, useEffect } from 'react';
import { setLocalStorageValue } from 'utils/common/localStorage';

export default function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) {
        return JSON.parse(saved);
      }
      return defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    const rawValue = JSON.stringify(value);
    setLocalStorageValue(key, rawValue);
  }, [key, value]);

  return [value, setValue];
}
