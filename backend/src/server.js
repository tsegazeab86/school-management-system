const dotenv = require("dotenv");

dotenv.config();

const app = require("./app");
const { testConnection, closePool } = require("./config/database");

const PORT = Number(process.env.PORT) || 5000;

let server;

async function startServer() {
  try {
    const dbStatus = await testConnection();
    console.log(
      `[database] Connected to PostgreSQL (${dbStatus.latencyMs}ms)`,
    );

    server = app.listen(PORT, () => {
      console.log(`[server] Listening on port ${PORT}`);
    });

    server.on("error", (error) => {
      console.error("[server] Failed to start:", error.message);
      process.exit(1);
    });
  } catch (error) {
    console.error("[startup] Unable to start server:", error.message);
    if (error.code === "DB_ENV_MISSING") {
      console.error(
        "[startup] Check your environment variables before starting the server.",
      );
    }
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`[server] Received ${signal}, shutting down gracefully...`);

  const forceExit = setTimeout(() => {
    console.error("[server] Forced shutdown after timeout");
    process.exit(1);
  }, 10000);
  forceExit.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      console.log("[server] HTTP server closed");
    }
    await closePool();
    console.log("[database] Connection pool closed");
    process.exit(0);
  } catch (error) {
    console.error("[server] Error during shutdown:", error.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error(
    "[process] Unhandled promise rejection:",
    reason instanceof Error ? reason.message : reason,
  );
  shutdown("unhandledRejection");
});

process.on("uncaughtException", (error) => {
  console.error("[process] Uncaught exception:", error.message);
  process.exit(1);
});

startServer();
