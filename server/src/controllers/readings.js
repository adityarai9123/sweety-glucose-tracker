const missing = { error: 'Reading not found' };

export function readingController(service) {
  return {
    async create(req, res) {
      const result = await service.create(req.user.id, res.locals.body);
      res.status(result.error ? 409 : 201).json(result);
    },
    async list(req, res) {
      const readings = await service.list(req.user.id, res.locals.query.date);
      res.json({ readings });
    },
    async find(req, res) {
      const reading = await service.find(req.user.id, res.locals.params.id);
      if (!reading) return res.status(404).json(missing);
      res.json({ reading });
    },
    async update(req, res) {
      const result = await service.update(req.user.id, res.locals.params.id, res.locals.body);
      if (!result) return res.status(404).json(missing);
      res.status(result.error ? 409 : 200).json(result);
    },
    async remove(req, res) {
      const deleted = await service.remove(req.user.id, res.locals.params.id);
      if (!deleted) return res.status(404).json(missing);
      res.status(204).end();
    },
  };
}
