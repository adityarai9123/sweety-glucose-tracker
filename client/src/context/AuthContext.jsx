import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { ErrorMessage, Loading } from '../components/ui';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [account, setAccount] = useState();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [checking, setChecking] = useState(true);
  const current = useRef();
  const check = useRef();
  const channel = useRef();

  const changeAccount = useCallback(user => {
    check.current?.abort();
    check.current = null;
    current.current?.controller.abort();
    current.current = user ? { user, controller: new AbortController() } : null;
    setAccount(user === undefined ? undefined : current.current);
    setError('');
    setChecking(false);
  }, []);

  const restore = useCallback(async () => {
    check.current?.abort();
    const controller = new AbortController();
    check.current = controller;
    setChecking(true);
    setError('');
    try {
      // Resolve the actual cookie identity independently of any previous account.
      const { user } = await api('/auth/me', { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (current.current?.user.id !== user.id) {
        setNotice('');
        changeAccount(user);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.status === 401) {
        if (current.current) setNotice('Your session expired. Please sign in again.');
        changeAccount(null);
      } else {
        setError(err.message);
      }
    } finally {
      if (check.current === controller) {
        check.current = null;
        setChecking(false);
      }
    }
  }, [changeAccount]);

  useEffect(() => {
    restore();
    function onFocus() {
      if (current.current && !document.hidden) restore();
    }
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('sweety-session');
      channel.current.onmessage = () => {
        // Drop the old workspace immediately. Only the server tells us who is signed in.
        changeAccount(undefined);
        restore();
      };
    }
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      check.current?.abort();
      current.current?.controller.abort();
      channel.current?.close();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [restore, changeAccount]);

  const request = useCallback(async (path, options = {}) => {
    const sessionSignal = account.controller.signal;
    sessionSignal.throwIfAborted();
    if (options.method && options.method !== 'GET' && (check.current || error)) {
      throw new Error('Wait for your account to be verified before making changes.');
    }
    const signal = options.signal ? AbortSignal.any([sessionSignal, options.signal]) : sessionSignal;
    try {
      const result = await api(path, { ...options, signal, expectedUser: account.user.id });
      signal.throwIfAborted();
      return result;
    } catch (err) {
      if (!signal.aborted && (err.status === 401 || err.status === 412)) {
        if (err.status === 412) {
          changeAccount(undefined);
          restore();
        } else {
          changeAccount(null);
          setNotice('Your session expired. Please sign in again.');
        }
      }
      throw err;
    }
  }, [account, changeAccount, restore, error]);

  async function login(body, signal) {
    const result = await api('/auth/login', { method: 'POST', body, signal });
    signal.throwIfAborted();
    setNotice('');
    changeAccount(result.user);
    channel.current?.postMessage('login');
  }

  async function logout() {
    await request('/auth/logout', { method: 'POST' });
    setNotice('');
    changeAccount(null);
    channel.current?.postMessage('logout');
  }

  if (account === undefined) return <main className="center">
    {error ? <ErrorMessage message={error} retry={restore} /> : <Loading />}
  </main>;
  return <AuthContext.Provider key={account?.user.id || 'guest'} value={{
    user: account?.user, login, logout, notice, setNotice, request,
    checking: checking || Boolean(error), sessionError: error, restore,
  }}>
    {children}
  </AuthContext.Provider>;
}
