import { useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useResource } from '../hooks/useResource';
import { displayDate, labels, validDay } from '../utils/calendar';
import { Button, Dialog, ErrorMessage, Field, Loading } from './ui';

function ReadingForm({ initial, today, close, save, busy, error, setError, checking }) {
  const [invalid, setInvalid] = useState(null);
  const form = useRef(null);
  const slotErrorId = useId();
  useEffect(() => {
    if (invalid) form.current.querySelector('[aria-invalid="true"]:not(:disabled)')?.focus();
  }, [invalid]);
  const fail = (field, message) => setInvalid({ field, message });
  const fieldError = field => invalid?.field === field ? invalid.message : undefined;
  const [date, setDate] = useState(initial.date);
  const [timeSlot, setSlot] = useState(initial.timeSlot || '');
  const [value, setValue] = useState(String(initial.glucoseValue ?? ''));
  const day = useResource(validDay(date, today) ? '/readings?date=' + date : null);
  const occupied = new Set(day.data?.readings.filter(r => r.id !== initial.id).map(r => r.timeSlot));
  const full = occupied.size === 4;

  async function submit(event) {
    event.preventDefault();
    if (busy || checking || day.loading || day.error) return;
    if (!validDay(date, today)) return fail('date', date > today ? 'Date cannot be in the future.' : 'Enter a valid date.');
    if (full) return setError('You can add only 4 readings per day.');
    if (!timeSlot || occupied.has(timeSlot)) return fail('slot', 'Choose an available time slot.');
    const input = value.trim();
    if (!input) return fail('glucose', 'Please enter a glucose value.');
    if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(input)) {
      return fail('glucose', 'Please enter a valid glucose value.');
    }
    const glucoseValue = Number(input);
    if (glucoseValue < 40 || glucoseValue > 600) {
      return fail('glucose', 'Value must be between 40 and 600 mg/dl.');
    }
    // Check the original digits too, in case Number loses a tiny fractional part.
    if (!Number.isInteger(glucoseValue) || /\.\d*[1-9]/.test(input)) {
      return fail('glucose', 'Value must be a whole number.');
    }
    const body = { date, timeSlot, glucoseValue };
    if (initial.id) {
      for (const key of Object.keys(body)) {
        if (initial[key] === body[key]) delete body[key];
      }
      if (!Object.keys(body).length) return close();
    }
    const status = await save(body);
    if (status === 409) day.reload();
  }

  return <form ref={form} onSubmit={submit} noValidate onChange={() => { setError(''); setInvalid(null); }}>
    <Field label="Date" error={fieldError('date')}>{(id, attrs) => <input {...attrs} type="date" id={id} value={date} min="0001-01-01"
      max={today} disabled={busy} required onChange={event => setDate(event.target.value)} />}</Field>
    <fieldset disabled={busy}>
      <legend>Time slot</legend>
      {day.loading && <Loading />}
      <ErrorMessage message={day.error} retry={day.reload} />
      <div className="choices">{Object.entries(labels).map(([key, label]) =>
        <label key={key} className="choice">
          <input type="radio" name="slot" disabled={!day.data || occupied.has(key)}
            aria-invalid={fieldError('slot') ? true : undefined}
            aria-describedby={fieldError('slot') ? slotErrorId : undefined}
            checked={timeSlot === key && !occupied.has(key)} onChange={() => setSlot(key)} />
          <span>{label}{occupied.has(key) && <small>Recorded</small>}</span>
        </label>)}</div>
      {fieldError('slot') && <small id={slotErrorId} className="field-error" role="alert">{fieldError('slot')}</small>}
    </fieldset>
    <Field label="Glucose value" error={fieldError('glucose')}>{(id, attrs) => <div className="input-wrap">
      <input id={id} {...attrs} inputMode="numeric" placeholder="40–600" value={value}
        disabled={busy} onChange={event => setValue(event.target.value)} required />
      <span className="suffix">mg/dl</span>
    </div>}</Field>
    <ErrorMessage message={error || (full && 'You can add only 4 readings per day.')} />
    <footer><Button className="secondary" disabled={busy} onClick={close}>Cancel</Button>
      <Button type="submit" busy={busy} disabled={checking || full || day.loading || !!day.error}>
        <Check size={17} />{initial.id ? 'Save changes' : 'Save reading'}
      </Button>
    </footer>
  </form>;
}

export function ReadingDialog({ action, today, close, onSaved }) {
  const { request, checking, sessionError, restore } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { reading, remove } = action;
  const title = remove ? 'Delete reading?' : reading.id ? 'Edit reading' : 'Add reading';

  async function save(body) {
    if (busy || checking) return;
    setBusy(true);
    setError('');
    try {
      const result = await request('/readings' + (reading.id ? '/' + reading.id : ''), {
        method: remove ? 'DELETE' : reading.id ? 'PATCH' : 'POST', body,
      });
      onSaved(result?.reading, remove ? 'Reading deleted.' : reading.id ? 'Reading updated.' : 'Reading added.');
    } catch (err) {
      setError(err.message);
      return err.status;
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={title} busy={busy} close={close}>
    <ErrorMessage message={sessionError} retry={restore} />
    {remove ? <>
      <p>Delete the {labels[reading.timeSlot]} reading of <strong>{reading.glucoseValue} mg/dl</strong> from {displayDate(reading.date)}? This cannot be undone.</p>
      <ErrorMessage message={error} />
      <footer><Button className="secondary" disabled={busy} onClick={close}>Cancel</Button>
        <Button className="danger" busy={busy} disabled={checking} onClick={() => save()}>Delete reading</Button>
      </footer>
    </> : <ReadingForm initial={reading} {...{ today, busy, close, save, error, setError, checking }} />}
  </Dialog>;
}
