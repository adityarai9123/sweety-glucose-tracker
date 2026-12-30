import { useEffect, useId, useRef, useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, ClipboardList, LoaderCircle, X } from 'lucide-react';
import { shiftDay, validDay } from '../utils/calendar';

export function Brand() {
  return <div className="brand"><span><Activity size={26} strokeWidth={2.6} /></span>Sweety</div>;
}

export function Button({ busy, disabled, children, className = '', type = 'button', ...props }) {
  return <button type={type} className={'btn ' + className} disabled={disabled || busy}
    aria-busy={busy || undefined} {...props}>
    {busy && <LoaderCircle className="spin" size={18} />}{children}
  </button>;
}

export function Field({ label, children, hint, error }) {
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {children(id, {
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error || hint ? id + '-description' : undefined,
    })}
    {error ? <small id={id + '-description'} role="alert" className="field-error">{error}</small>
      : hint && <small id={id + '-description'}>{hint}</small>}
  </div>;
}

export function ErrorMessage({ message, retry }) {
  if (!message) return null;
  return <div role="alert" className="error">{message}
    {retry && <button className="link" type="button" onClick={retry}>Try again</button>}
  </div>;
}

export function Loading() {
  return <div className="loading" role="status"><LoaderCircle className="spin" />Loading…</div>;
}

export function Empty({ children }) {
  return <div className="empty"><ClipboardList size={26} /><p>{children}</p></div>;
}

export function Dialog({ title, children, close, busy }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous?.isConnected && !previous.disabled) previous.focus();
      else document.querySelector('.workspace h1')?.focus();
    };
  }, []);
  return <dialog ref={ref} aria-labelledby={id} onCancel={event => {
    event.preventDefault();
    if (!busy) close();
  }}>
    <header className="row"><h2 id={id}>{title}</h2>
      <Button className="icon" aria-label="Close" onClick={close} disabled={busy}><X /></Button>
    </header>
    {children}
  </dialog>;
}

export function DateControl({ value, onChange, today, filter = false }) {
  const [error, setError] = useState('');
  const id = useId();
  return <div className="date-group" onClick={event => {
    if (event.target.closest('button')) setError('');
  }}>
    <div className="date-control">
    {!filter && <Button className="icon" aria-label="Previous day" disabled={value === '0001-01-01'}
      onClick={() => onChange(shiftDay(value, -1))}><ChevronLeft /></Button>}
    <div className="picker">
      <input type="date" aria-label={filter ? 'Filter by date' : 'Selected date'}
        min="0001-01-01" max={today} value={value}
        aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined}
        onBlur={event => {
          if (event.target.validity.badInput) setError('Enter a valid date.');
        }}
        onChange={event => {
          const next = event.target.value;
          if (validDay(next, today) || (filter && !next && !event.target.validity.badInput)) {
            setError('');
            onChange(next);
          } else setError(next > today ? 'Date cannot be in the future.' : 'Enter a valid date.');
        }} />
    </div>
    {!filter && <Button className="icon" aria-label="Next day" disabled={value >= today}
      onClick={() => onChange(shiftDay(value, 1))}><ChevronRight /></Button>}
    {filter && value && <Button className="link" onClick={() => onChange('')}>Clear filter</Button>}
    </div>
    {error && <div id={id} role="alert" className="field-error">{error}</div>}
  </div>;
}
