import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { Brand, Button, ErrorMessage, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

function validate({ name, email, password }) {
  if (name !== undefined && (!name || name.length > 100 || name.includes('\0'))) {
    return { field: 'name', message: 'Enter a name with 1 to 100 characters.' };
  }
  if (email.length > 254 || !/^(?!\.)(?!.*\.\.)[a-z0-9_'+.\-]*[a-z0-9_+\-]@([a-z0-9][a-z0-9\-]*\.)+[a-z]{2,}$/i.test(email)) {
    return { field: 'email', message: 'Enter a valid email address.' };
  }
  if ([...password].length < 8 || !password.isWellFormed()) {
    return { field: 'password', message: 'Use at least 8 characters for your password.' };
  }
  if (new TextEncoder().encode(password).length > 72) {
    return { field: 'password', message: 'Password must be at most 72 UTF-8 bytes.' };
  }
}

export default function AuthPage({ register = false }) {
  const { login, notice, setNotice } = useAuth();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const formRef = useRef(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (error?.field) formRef.current.elements.namedItem(error.field)?.focus();
  }, [error]);
  const fieldError = field => error?.field === field ? error.message : undefined;

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    const data = { email: form.get('email').trim().toLowerCase(), password: form.get('password') };
    if (register) data.name = form.get('name').trim();
    const problem = validate(data);
    setNotice('');
    setError(problem);
    if (problem) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setBusy(true);
    try {
      if (register) {
        await api('/auth/register', { method: 'POST', body: data, signal });
        if (signal.aborted) return;
        setNotice('Account created. Sign in to get started.');
        navigate('/login', { replace: true });
      } else {
        await login(data, signal);
      }
    } catch (err) {
      if (!signal.aborted) {
        const field = err.status === 409 ? 'email' : err.fields?.[0];
        setError({ field, message: err.message });
      }
    } finally {
      pending.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }

  return <main className="auth-page">
    <section className="scenery">
      <Brand />
      <div className="intro">
        <h2>One day at a time.</h2>
        <p>Track your glucose readings and see your daily and monthly summaries in one place.</p>
      </div>
    </section>
    <section className="auth-form">
      <form ref={formRef} onSubmit={submit} noValidate onChange={() => setError(null)}>
        <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
        <p>{import.meta.env.PROD ? 'Public demo. Enter fictional health data only.'
          : register ? 'Get started with Sweety.' : 'Sign in to your Sweety account.'}</p>
        {notice && <div role="status" className="notice">{notice}</div>}
        <ErrorMessage message={!error?.field && error?.message} />
        {register && <Field label="Full name" error={fieldError('name')}>{(id, attrs) => <div className="input-wrap"><UserRound />
          <input id={id} {...attrs} readOnly={busy} name="name" autoComplete="name" required placeholder="Your full name" />
        </div>}</Field>}
        <Field label="Email address" error={fieldError('email')}>{(id, attrs) => <div className="input-wrap"><Mail />
          <input id={id} {...attrs} readOnly={busy} name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
        </div>}</Field>
        <Field label="Password" error={fieldError('password')} hint={register ? 'At least 8 characters, up to 72 UTF-8 bytes.' : ''}>
          {(id, attrs) => <div className="input-wrap"><LockKeyhole />
            <input id={id} {...attrs} readOnly={busy} name="password" type={visible ? 'text' : 'password'} required
              autoComplete={register ? 'new-password' : 'current-password'} placeholder="Enter your password" />
            <Button className="icon" aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</Button>
          </div>}
        </Field>
        <Button type="submit" busy={busy}>{register ? 'Create account' : 'Sign in'}<ArrowRight size={18} /></Button>
        <p className="switch">{register ? 'Already have an account?' : 'New to Sweety?'}{' '}
          {busy ? <span aria-disabled="true">{register ? 'Sign in' : 'Create an account'}</span>
            : <Link to={register ? '/login' : '/register'} onClick={() => setNotice('')}>
            {register ? 'Sign in' : 'Create an account'}
          </Link>}
        </p>
      </form>
    </section>
  </main>;
}
