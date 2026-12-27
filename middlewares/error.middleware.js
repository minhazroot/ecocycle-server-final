export const notFound = (req, res) =>
  res.status(404).json({ success: false, message: "API route not found" });
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status =
    err.name === "ZodError"
      ? 400
      : err.code === 11000
        ? 409
        : err.name === "VersionError"
          ? 409
          : ["ValidationError", "CastError", "MulterError"].includes(err.name)
            ? 400
            : err.statusCode || err.status || 500;
  if (status >= 500) console.error(err);
  res
    .status(status)
    .json({
      success: false,
      message:
        status >= 500
          ? "Internal server error"
          : err.name === "ZodError"
            ? err.issues.map((i) => i.message).join("; ")
            : err.code === 11000
              ? "Record already exists"
              : err.message,
    });
};
