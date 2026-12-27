export const getHealth = (req, res) =>
  res.json({
    success: true,
    message: "EcoCycle API is running",
    timestamp: new Date().toISOString(),
  });
