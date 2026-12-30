import { Plus } from 'lucide-react';
import { useReadings } from '../hooks/useReadings';
import { Button, DateControl, Empty, ErrorMessage, Loading } from '../components/ui';
import { ReadingTable } from '../components/ReadingViews';

export default function Readings() {
  const { date, today, setDate, resource, open, feedback } = useReadings(true);
  const readings = resource.data?.readings;
  return <>
    <header className="row title"><h1 tabIndex={-1}>Readings</h1>
      <Button onClick={() => open()}><Plus />Add reading</Button>
    </header>
    <section className="row tools">
      <h2>{date ? 'Filtered readings' : 'All readings'}</h2>
      <DateControl filter value={date} today={today} onChange={setDate} />
    </section>
    {resource.loading && <Loading />}
    <ErrorMessage message={resource.error} retry={resource.reload} />
    {readings && (readings.length ? <ReadingTable readings={readings} open={open} />
      : <Empty>{date ? 'No readings on this date. Try another day.' : 'Add a reading to start your history.'}</Empty>)}
    {feedback}
  </>;
}
