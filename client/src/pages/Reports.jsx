import { Component, lazy, Suspense, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useResource } from '../hooks/useResource';
import { Button, DateControl, Empty, ErrorMessage, Loading } from '../components/ui';
import { ReadingTable, Stats } from '../components/ReadingViews';
import { displayDate } from '../utils/calendar';

const types = { daily: 'Daily', mtd: 'Month to date', monthly: 'Monthly' };
const TrendChart = lazy(() => import('../components/TrendChart'));

class ChartBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <ErrorMessage message="The chart could not be loaded. Your report statistics are still available above." />;
    }
    return this.props.children;
  }
}

export default function Reports() {
  const { today } = useOutletContext();
  const [selected, setDate] = useState('');
  const [type, setType] = useState('daily');
  const date = selected || today;
  const { data, error, loading, reload } = useResource('/reports/' + type + '?date=' + date);
  const report = data?.report;

  return <>
    <header className="row title"><h1>Reports</h1>
      <DateControl value={date} today={today} onChange={setDate} />
    </header>
    <div className="tabs" role="group" aria-label="Report period">
      {Object.entries(types).map(([key, label]) =>
        <Button key={key} aria-pressed={type === key} onClick={() => setType(key)}>{label}</Button>)}
    </div>
    <p className="hint">Monthly covers the previous calendar month.</p>
    {loading && <Loading />}
    <ErrorMessage message={error} retry={reload} />
    {report && <section aria-live="polite">
      <div className="report-range">
        <h2>{types[type]} summary</h2>
        <p><time dateTime={report.startDate}>{displayDate(report.startDate)}</time>
          {type !== 'daily' && <> – <time dateTime={report.endDate}>{displayDate(report.endDate)}</time></>}
        </p>
      </div>
      <Stats report={report} />
      {!report.count ? <Empty>No readings in this period. Try a different date.</Empty>
        : type === 'daily' ? <ReadingTable readings={report.readings} />
          : <ChartBoundary key={type + date}>
            <Suspense fallback={<Loading />}><TrendChart report={report} /></Suspense>
          </ChartBoundary>}
    </section>}
  </>;
}
