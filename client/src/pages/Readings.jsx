import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useReadings } from '../hooks/useReadings';
import { Button, DateControl, Empty, ErrorMessage, Loading } from '../components/ui';
import { ReadingTable } from '../components/ReadingViews';

function Pagination({ pagination, setPage }) {
  const { page, totalPages, total, limit } = pagination;
  const start = (page - 1) * limit + 1;
  function go(next) {
    setPage(next);
    document.querySelector('.workspace h1')?.focus();
  }
  return <div className="pagination row" role="navigation" aria-label="Reading pages">
    <span role="status">Showing {start}–{Math.min(page * limit, total)} of {total} readings</span>
    <div className="actions">
      <Button className="secondary" disabled={page === 1} onClick={() => go(page - 1)}>
        <ChevronLeft />Previous
      </Button>
      <span>Page {page} of {totalPages}</span>
      <Button className="secondary" disabled={page >= totalPages} onClick={() => go(page + 1)}>
        Next<ChevronRight />
      </Button>
    </div>
  </div>;
}

export default function Readings() {
  const { date, today, setDate, resource, open, feedback, setPage } = useReadings(true);
  const { readings, pagination } = resource.data || {};
  const correctingPage = pagination && pagination.page > Math.max(1, pagination.totalPages);
  return <>
    <header className="row title"><h1 tabIndex={-1}>Readings</h1>
      <Button onClick={() => open()}><Plus />Add reading</Button>
    </header>
    <section className="row tools">
      <h2>{date ? 'Filtered readings' : 'All readings'}</h2>
      <DateControl filter value={date} today={today} onChange={setDate} />
    </section>
    {(resource.loading || correctingPage) && <Loading />}
    <ErrorMessage message={resource.error} retry={resource.reload} />
    {readings && !correctingPage && (readings.length ? <>
      <ReadingTable readings={readings} open={open} />
      <Pagination pagination={pagination} setPage={setPage} />
    </>
      : <Empty>{date ? 'No readings on this date. Try another day.' : 'Add a reading to start your history.'}</Empty>)}
    {feedback}
  </>;
}
