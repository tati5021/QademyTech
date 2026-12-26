import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Something read from Qademy each time its screen is shown: what was there stays while it is read again. */
export function useLoaded<T>(load: () => Promise<T>) {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const asked = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++asked.current;
    setLoading(true);
    try {
      const got = await load();
      if (mine !== asked.current) return;
      setValue(got);
      setError(null);
    } catch (err) {
      if (mine === asked.current) setError(err);
    }
    if (mine === asked.current) setLoading(false);
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => void asked.current++;
    }, [reload]),
  );
  return { value, setValue, error, loading, reload };
}
