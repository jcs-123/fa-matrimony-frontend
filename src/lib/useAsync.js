import { useCallback, useEffect, useRef, useState } from 'react';

/* const { data, loading, error, reload, setData } = useAsync(() => api.something(), [deps], { initialData }) */
export function useAsync(fn, deps = [], options = {}) {
  const initOpt = options?.initialData;
  const initRef = useRef(initOpt);
  initRef.current = initOpt;

  const [s, set] = useState(() => {
    const init = typeof initOpt === 'function' ? initOpt() : initOpt;
    return { data: init, loading: init === undefined, error: null };
  });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    let alive = true;
    const cached = typeof initRef.current === 'function' ? initRef.current() : undefined;
    set((p) => ({
      data: cached !== undefined ? cached : p.data,
      loading: true,
      error: null
    }));
    Promise.resolve()
      .then(fn)
      .then((data) => alive && set({ data, loading: false, error: null }))
      .catch((error) => alive && set((p) => ({ data: p.data, loading: false, error })));
    return () => { alive = false; };
  }, deps);

  useEffect(run, [run]);

  useEffect(() => {
    const isLookupQuery = String(fn).includes('getLookups');
    if (!isLookupQuery) return undefined;
    const onChanged = () => { run(); };
    window.addEventListener('fa:lookups-changed', onChanged);
    return () => window.removeEventListener('fa:lookups-changed', onChanged);
  }, [fn, run]);

  return { ...s, reload: run, setData: (d) => set((p) => ({ ...p, data: typeof d === 'function' ? d(p.data) : d })) };
}
