import { slots } from '../utils/readings.js';

// Aggregate the list in the same statement as the statistics for one snapshot.
const dailyList = `,
  COALESCE(json_agg(json_build_object(
    'id', id::text,
    'date', to_char(reading_date, 'YYYY-MM-DD'),
    'timeSlot', time_slot,
    'glucoseValue', glucose_value
  ) ORDER BY array_position($4::text[], time_slot)), '[]'::json) AS readings`;

export function reportRepository(db) {
  return {
    async aggregate(userId, { startDate, endDate }, daily) {
      const values = [userId, startDate, endDate];
      if (daily) values.push(slots);
      const { rows } = await db.query(
        `SELECT MAX(glucose_value) AS highest, MIN(glucose_value) AS lowest,
                ROUND(AVG(glucose_value), 1)::float8 AS average,
                COUNT(*)::int AS count${daily ? dailyList : ''}
         FROM glucose_readings
         WHERE user_id = $1 AND reading_date BETWEEN $2::date AND $3::date`,
        values,
      );
      return rows[0];
    },
  };
}
