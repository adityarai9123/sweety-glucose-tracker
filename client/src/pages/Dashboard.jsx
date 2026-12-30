import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReadings } from '../hooks/useReadings';
import { Button, DateControl, ErrorMessage, Loading } from '../components/ui';
import { DailySlots, Stats } from '../components/ReadingViews';
import { displayDate } from '../utils/calendar';

export default function Dashboard() {
  const { user } = useAuth();
  const { date, today, setDate, resource, open, feedback } = useReadings();
  const report = resource.data?.report;
  return <>
    <header className="row title">
      <h1 tabIndex={-1}>Dashboard</h1>
      <Button onClick={() => open()} disabled={report?.count === 4}><Plus />Add reading</Button>
    </header>
    <section className="banner">
      <h2>Hello, {user.name.split(/\s/)[0]}</h2>
      <p>{displayDate(date, true)}</p>
      <DateControl value={date} today={today} onChange={setDate} />
    </section>
    {resource.loading && <Loading />}
    <ErrorMessage message={resource.error} retry={resource.reload} />
    {report && <>
      <Stats report={report} />
      <DailySlots report={report} open={open} />
      {report.count === 4 && <p className="hint">All four time slots are recorded for this date.</p>}
    </>}
    {feedback}
  </>;
}
