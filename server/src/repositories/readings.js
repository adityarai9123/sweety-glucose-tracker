import { slots } from '../utils/readings.js';

// PostgreSQL's name for the composite UNIQUE constraint in migration 001.
const readingSlotConstraint = 'glucose_readings_user_id_reading_date_time_slot_key';

const fields = `id, to_char(reading_date, 'YYYY-MM-DD') AS date,
  time_slot AS "timeSlot", glucose_value AS "glucoseValue"`;

export function readingRepository(db) {
  return {
    async list(userId, date) {
      const result = await db.query(
        `SELECT ${fields} FROM glucose_readings
         WHERE user_id = $1 AND ($2::date IS NULL OR reading_date = $2)
         ORDER BY reading_date DESC, array_position($3::text[], time_slot)`,
        [userId, date, slots],
      );
      return result.rows;
    },

    async find(userId, id) {
      const result = await db.query(
        `SELECT ${fields} FROM glucose_readings WHERE user_id = $1 AND id = $2`,
        [userId, id],
      );
      return result.rows[0];
    },

    async create(userId, { date, timeSlot, glucoseValue }) {
      const result = await db.query(
        `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_value)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING
         RETURNING ${fields}`,
        [userId, date, timeSlot, glucoseValue],
      );
      return result.rows[0];
    },

    async update(userId, id, { date, timeSlot, glucoseValue }) {
      // Resolve omitted fields against the row PostgreSQL actually locks.
      try {
        const result = await db.query(
          `UPDATE glucose_readings SET
             reading_date = COALESCE($3, reading_date),
             time_slot = COALESCE($4, time_slot),
             glucose_value = COALESCE($5, glucose_value),
             updated_at = clock_timestamp()
           WHERE user_id = $1 AND id = $2 RETURNING ${fields}`,
          [userId, id, date, timeSlot, glucoseValue],
        );
        return result.rows[0];
      } catch (error) {
        if (error.code === '23505' && error.constraint === readingSlotConstraint) {
          return null; // Distinguish a slot conflict from a missing row (undefined).
        }
        throw error;
      }
    },

    async remove(userId, id) {
      const result = await db.query(
        'DELETE FROM glucose_readings WHERE user_id = $1 AND id = $2', [userId, id],
      );
      return result.rowCount === 1;
    },
  };
}
