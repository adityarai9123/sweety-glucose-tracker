export function authController(auth, session) {
  return {
    async register(req, res) {
      const user = await auth.register(req.body);
      if (!user) return res.status(409).json({ error: 'Email already registered' });
      res.status(201).json({ user });
    },

    async login(req, res) {
      const user = await auth.login(req.body);
      if (!user) return res.status(401).json({ error: 'Invalid email or password' });
      session.issue(res, user.id);
      res.json({ user });
    },

    async me(req, res) {
      const user = await auth.currentUser(req.user.id);
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      res.json({ user });
    },

    logout(req, res) {
      session.clear(res);
      res.status(204).end();
    },
  };
}
