import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';

const cost = 12;
// Do comparable work for unknown accounts without storing a usable password.
const dummyHash = bcrypt.hash(randomBytes(32), cost);

function profile({ id, name, email }) {
  return { id, name, email };
}

export function authService(users) {
  return {
    async register({ name, email, password }) {
      const passwordHash = await bcrypt.hash(password, cost);
      const user = await users.create({ name, email, passwordHash });
      return user && profile(user);
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);
      const valid = await bcrypt.compare(password, user?.password_hash ?? await dummyHash);
      return valid && user ? profile(user) : null;
    },

    async currentUser(id) {
      const user = await users.findById(id);
      return user && profile(user);
    },
  };
}
