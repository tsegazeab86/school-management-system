const { Pool } = require("pg");

const REQUIRED_ENV = ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"];

function getMissingEnv() {
  return REQUIRED_ENV.filter((key) => {
    const value = process.env[key];
    return value === undefined || String(value).trim() === "";
  });
}

function getPoolConfig() {
  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: Number(process.env.DB_POOL_MAX) || 10,
    idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS) || 30000,
    connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS) || 5000,
    ssl:
      String(process.env.DB_SSL).toLowerCase() === "true"
        ? { rejectUnauthorized: false }
        : false,
    application_name: "school-management-system-api",
  };
}

const pool = new Pool(getPoolConfig());

// An idle client error must never crash the whole process.
pool.on("error", (error) => {
  console.error("[database] Unexpected idle client error:", error.message);
});

/**
 * Verifies that the PostgreSQL pool can acquire a client and run a query.
 * Resolves with timing info; rejects with the underlying (sanitised) error.
 */
async function testConnection() {
  const missing = getMissingEnv();
  if (missing.length > 0) {
    const error = new Error(
      `Missing required database environment variables: ${missing.join(", ")}`,
    );
    error.code = "DB_ENV_MISSING";
    throw error;
  }

  const startedAt = Date.now();
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      "SELECT 1 AS connected, NOW() AS server_time",
    );
    return {
      connected: rows[0]?.connected === 1,
      latencyMs: Date.now() - startedAt,
      serverTime: rows[0]?.server_time ?? null,
    };
  } finally {
    client.release();
  }
}

/**
 * Runs a single parameterised query using the shared pool.
 * `params` must always be passed as an array to keep queries injection-safe.
 */
async function query(text, params) {
  return pool.query(text, params);
}

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  testConnection,
  closePool,
  getMissingEnv,
};
