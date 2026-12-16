import {useCallback, useEffect, useRef} from 'react';

/** Returns a setTimeout whose pending callbacks are cleared on unmount. */
export function useTimeouts() {
  const pendingRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const ids = pendingRef.current;
    return () => {
      ids.forEach(clearTimeout);
      ids.clear();
    };
  }, []);

  return useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      pendingRef.current.delete(id);
      fn();
    }, ms);
    pendingRef.current.add(id);
  }, []);
}
