import { slots } from '../utils/readings.js';

const scope = 'WHERE user_id = $1 AND reading_date BETWEEN $2::date AND $3::date';
const dailyReport = `
  SELECT MAX(glucose_value) AS highest, MIN(glucose_value) AS lowest,
  ROUND(AVG(glucose_value), 1)::float8 AS average, COUNT(*)::int AS count,
  COALESCE(json_agg(json_build_object(
    'id', id::text,
    'date', to_char(reading_date, 'YYYY-MM-DD'),
    'timeSlot', time_slot,
    'glucoseValue', glucose_value
  ) ORDER BY array_position($4::text[], time_slot)), '[]'::json) AS readings
  FROM glucose_readings ${scope}`;

// Keep the unrounded daily totals for the overall average. Only the chart
// uses rounded daily means, and both views share the same statement snapshot.
const periodReport = `
  WITH days AS (
    SELECT reading_date, SUM(glucose_value) AS total, COUNT(*) AS n,
           MAX(glucose_value) AS highest, MIN(glucose_value) AS lowest,
           ROUND(AVG(glucose_value), 1) AS average
    FROM glucose_readings ${scope}
    GROUP BY reading_date
  )
  SELECT MAX(highest) AS highest, MIN(lowest) AS lowest,
         ROUND(SUM(total) / NULLIF(SUM(n), 0), 1)::float8 AS average,
         COALESCE(SUM(n), 0)::int AS count,
         COALESCE(json_agg(json_build_object(
           'date', to_char(reading_date, 'YYYY-MM-DD'), 'average', average,
           'highest', highest, 'lowest', lowest, 'count', n
         ) ORDER BY reading_date), '[]'::json) AS trend
  FROM days`;

export function reportRepository(db) {
  return {
    async aggregate(userId, { startDate, endDate }, daily) {
      const values = [userId, startDate, endDate];
      if (daily) values.push(slots);
      const { rows } = await db.query(daily ? dailyReport : periodReport, values);
      return rows[0];
    },
  };
}
