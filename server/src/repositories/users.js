export function userRepository(db) {
  return {
    async create({ name, email, passwordHash }) {
      const result = await db.query(
        `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
         ON CONFLICT (email) DO NOTHING RETURNING id, name, email`,
        [name, email, passwordHash],
      );
      return result.rows[0];
    },

    async findByEmail(email) {
      const result = await db.query(
        'SELECT id, name, email, password_hash FROM users WHERE email = $1', [email],
      );
      return result.rows[0];
    },

    async findById(id) {
      const result = await db.query('SELECT id, name, email FROM users WHERE id = $1', [id]);
      return result.rows[0];
    },
  };
}
