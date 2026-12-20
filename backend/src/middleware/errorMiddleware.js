function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  const statusCode = Number(error.statusCode || error.status) || 500;

  // Log details server-side only. Response never includes stack traces,
  // SQL text, credentials or connection strings.
  console.error(
    `[error] ${req.method} ${req.originalUrl} -> ${statusCode}: ${error.message}`,
  );

  const isServerError = statusCode >= 500;
  res.status(statusCode).json({
    success: false,
    status: "error",
    message: isServerError ? "Internal server error" : error.message,
    ...(isServerError ? {} : { code: error.code }),
  });
}

module.exports = { notFoundHandler, errorHandler };
