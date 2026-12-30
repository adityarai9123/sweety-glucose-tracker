import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useResource } from './useResource';
import { ReadingDialog } from '../components/ReadingDialog';

export function useReadings(history = false) {
  const { today } = useOutletContext();
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(null);
  const [notice, setNotice] = useState('');
  const date = history ? selected : selected || today;
  const path = history
    ? `/readings?page=${page}&limit=20` + (date ? '&date=' + date : '')
    : '/reports/daily?date=' + date;
  const resource = useResource(path);
  const lastPage = resource.data?.pagination?.totalPages;

  function setDate(value) {
    setSelected(value);
    setPage(1);
  }

  useEffect(() => {
    if (lastPage !== undefined && page > Math.max(1, lastPage)) {
      setPage(Math.max(1, lastPage));
    }
  }, [page, lastPage]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  function onSaved(reading, message) {
    if (reading && date && date !== reading.date) setDate(reading.date);
    setAction(null);
    setNotice(message);
    resource.reload();
  }
  function open(reading = { date: date || today }, remove = false) {
    setNotice('');
    setAction({ reading, remove });
  }
  return {
    today, date, setDate, resource, open, setPage,
    feedback: <>
      {notice && <div role="status" className="toast">{notice}</div>}
      {action && <ReadingDialog {...{ today, action, onSaved }} close={() => setAction(null)} />}
    </>,
  };
}
