import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function useResource(path) {
  const { request } = useAuth();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState({});
  const key = path + ':' + revision;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    request(path, { signal }).then(
      data => { if (!signal.aborted) setResult({ key, data }); },
      error => { if (!signal.aborted) setResult({ key, error: error.message }); },
    );
    return () => controller.abort();
  }, [path, key, request]);

  return {
    ...(result.key === key ? result : { loading: Boolean(path) }),
    reload: () => setRevision(value => value + 1),
  };
}
