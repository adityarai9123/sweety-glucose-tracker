import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ClipboardList, FileText, LayoutDashboard, LogOut } from 'lucide-react';
import { Brand, Button, Dialog, ErrorMessage, Loading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useResource } from '../hooks/useResource';

export default function AppLayout() {
  const { user, logout, request, checking, sessionError, restore } = useAuth();
  const [profile, setProfile] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const calendar = useResource('/calendar');
  const [today, setToday] = useState('');
  useEffect(() => {
    if (!calendar.data) return;
    const { today } = calendar.data;
    setToday(today);
    let controller;
    async function tick() {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const updated = await request('/calendar', { signal });
        if (!signal.aborted) setToday(updated.today);
      } catch {
        // Keep the last server date while offline and retry on focus or next tick.
      }
    }
    const timer = setInterval(tick, 60000);
    window.addEventListener('focus', tick);
    return () => {
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [calendar.data, request]);

  async function signOut() {
    setBusy(true);
    setError('');
    try { await logout(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="shell">
    <aside>
      <Brand />
      <nav aria-label="Main">
        <NavLink to="/dashboard"><LayoutDashboard /> Dashboard</NavLink>
        <NavLink to="/readings"><ClipboardList /> Readings</NavLink>
        <NavLink to="/reports"><FileText /> Reports</NavLink>
      </nav>
      <div className="account">
        <button type="button" className="identity" onClick={() => setProfile(true)}
          aria-label="View profile" aria-haspopup="dialog">
          <b>{[...user.name][0].toUpperCase()}</b>
          <span><strong>{user.name}</strong><small>{user.email}</small></span>
        </button>
        <Button busy={busy} disabled={checking} onClick={signOut} className="logout" aria-label="Log out">
          <LogOut /><span>Log out</span>
        </Button>
      </div>
    </aside>
    {profile && <Dialog title="Your profile" close={() => setProfile(false)}>
      <div className="profile"><strong>{user.name}</strong><p>{user.email}</p></div>
    </Dialog>}
    <main className="workspace">
      <ErrorMessage message={sessionError} retry={restore} />
      <ErrorMessage message={error} />
      {calendar.error ? <ErrorMessage message={calendar.error} retry={calendar.reload} />
        : today ? <Outlet context={{ today }} /> : <Loading />}
    </main>
  </div>;
}
