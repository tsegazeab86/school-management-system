const { testConnection } = require("../config/database");

async function getHealth(req, res) {
  const timestamp = new Date().toISOString();
  let database = { status: "disconnected" };
  let healthy = true;

  try {
    const result = await testConnection();
    database = {
      status: result.connected ? "connected" : "disconnected",
      latencyMs: result.latencyMs,
      serverTime: result.serverTime,
    };
  } catch (error) {
    healthy = false;
    database = {
      status: "disconnected",
      message: "Database connection failed",
    };
    console.error("[health] Database check failed:", error.message);
  }

  res.status(healthy ? 200 : 503).json({
    success: healthy,
    status: healthy ? "ok" : "degraded",
    service: "school-management-system-api",
    api: "running",
    database,
    timestamp,
  });
}

module.exports = { getHealth };
