import { ArrowUpRight, ArrowDownRight, Activity, ListChecks, Sunrise, Coffee, Sun, Moon, Pencil, Trash2, Plus } from 'lucide-react';
import { Button } from './ui';
import { displayDate, labels } from '../utils/calendar';

const metrics = [
  ['highest', 'Highest', ArrowUpRight, 'apricot'],
  ['lowest', 'Lowest', ArrowDownRight, 'blue'],
  ['average', 'Average', Activity, 'mint'],
  ['count', 'Readings', ListChecks, 'violet'],
];
const icons = {
  morning_fasting: [Sunrise, 'apricot'], after_breakfast: [Coffee, 'mint'],
  after_lunch: [Sun, 'gold'], after_dinner: [Moon, 'violet'],
};

export function Stats({ report }) {
  return <section aria-label="Statistics" className="stats">
    {metrics.map(([key, label, Icon, tone]) => <article className="card metric" key={key}>
      <div><span className={'badge ' + tone}><Icon /></span>{label}</div>
      <strong>{report[key] == null ? '—' : key === 'average' ? report.average.toFixed(1) : report[key]}</strong>
      <span>{key === 'count' ? report.type === 'daily' && ' / 4' : ' mg/dl'}</span>
    </article>)}
  </section>;
}

function Slot({ name }) {
  const [Icon, tone] = icons[name];
  return <div className="slot"><span className={'badge ' + tone}><Icon /></span>{labels[name]}</div>;
}

function Actions({ reading, open }) {
  const detail = labels[reading.timeSlot] + ' on ' + displayDate(reading.date);
  return <div className="actions">
    <Button className="icon" aria-label={'Edit ' + detail} title="Edit reading"
      onClick={() => open(reading)}><Pencil /></Button>
    <Button className="icon remove" aria-label={'Delete ' + detail} title="Delete reading"
      onClick={() => open(reading, true)}><Trash2 /></Button>
  </div>;
}

export function DailySlots({ report, open }) {
  return <section className="card panel">
    <header className="row">
      <h2>Daily readings</h2>
      <div className="progress" aria-label={report.count + ' of 4 recorded'}>
        {Array.from({ length: 4 }, (_, i) => <span key={i} className={i < report.count ? 'filled' : ''} />)}
      </div>
    </header>
    {!report.count && <p className="hint">No readings yet for this day. Choose a time slot to get started.</p>}
    {Object.keys(labels).map(timeSlot => {
      const reading = report.readings.find(r => r.timeSlot === timeSlot);
      return <div className="slot-row" key={timeSlot}>
        <Slot name={timeSlot} />
        {reading ? <>
          <div className="value">{reading.glucoseValue} <small>mg/dl</small></div>
          <Actions reading={reading} open={open} />
        </> : <>
          <span className="unrecorded">Not recorded</span>
          <Button className="soft" aria-label={'Add ' + labels[timeSlot]}
            onClick={() => open({ date: report.selectedDate, timeSlot })}><Plus />Add</Button>
        </>}
      </div>;
    })}
  </section>;
}

export function ReadingTable({ readings, open }) {
  return <div className="card table-wrap">
    <table aria-label="Glucose readings">
      <thead><tr><th>Date</th><th>Time slot</th><th>Glucose</th>{open && <th>Actions</th>}</tr></thead>
      <tbody>{readings.map(r => <tr key={r.id}>
        <td>{displayDate(r.date)}</td><td><Slot name={r.timeSlot} /></td>
        <td className="value">{r.glucoseValue} <small>mg/dl</small></td>
        {open && <td><Actions reading={r} open={open} /></td>}
      </tr>)}</tbody>
    </table>
  </div>;
}
