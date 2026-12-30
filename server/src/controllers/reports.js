export function reportController(generate, type) {
  return async (req, res) => {
    const report = await generate(req.user.id, type, res.locals.selectedDate);
    res.json({ report });
  };
}
