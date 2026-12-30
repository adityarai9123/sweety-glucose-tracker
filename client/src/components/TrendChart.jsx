import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { displayDate, shiftDay } from '../utils/calendar';

// Keep every calendar day on the axis. A null average breaks the line.
export function calendarPoints({ startDate, endDate, trend }) {
  const readings = new Map(trend.map(point => [point.date, point]));
  const points = [];
  for (let date = startDate; date <= endDate; date = shiftDay(date, 1)) {
    points.push(readings.get(date) ?? { date, average: null });
  }
  return points;
}

function DayTooltip({ active, payload }) {
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return <div className="trend-tooltip">
    <b>{displayDate(day.date)}</b>
    {day.average === null ? <div>No readings</div> : <>
      <strong>Average {day.average.toFixed(1)} mg/dl</strong>
      <div>Highest {day.highest} mg/dl</div>
      <div>Lowest {day.lowest} mg/dl</div>
      <div>Readings: {day.count}</div>
    </>}
  </div>;
}

export default function TrendChart({ report }) {
  const points = calendarPoints(report);
  const axis = { fontSize: 12, fill: 'var(--muted)' };
  return <section className="card trend" aria-labelledby="trend-title">
    <h2 id="trend-title">Daily average glucose</h2>
    <p>Each point shows one day. Gaps indicate days without readings.</p>
    <div className="plot">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 12, right: 14, bottom: 12, left: 0 }}
          aria-label="Daily average glucose in mg/dl by date">
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
          <XAxis dataKey="date" tickFormatter={date => date.slice(-2)} minTickGap={14}
            padding={{ left: 9, right: 9 }}
            tick={axis} axisLine={false} tickLine={false} height={46} tickMargin={9}
            label={{ value: 'Date', position: 'insideBottom', ...axis }} />
          <YAxis domain={['auto', 'auto']} padding={{ top: 6, bottom: 6 }}
            tick={axis} tickLine={false} axisLine={false} width={61}
            label={{ value: 'mg/dl', angle: -90, position: 'insideLeft', ...axis }} />
          <Tooltip content={<DayTooltip />} filterNull={false} isAnimationActive={false}
            cursor={{ stroke: 'var(--accent)', strokeDasharray: '4 4' }} />
          <Line type="linear" dataKey="average" stroke="var(--primary)" strokeWidth={2.5}
            connectNulls={false} dot={{ r: 3, fill: 'var(--paper)', strokeWidth: 2 }}
            activeDot={{ r: 5, fill: 'var(--primary)' }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </section>;
}
