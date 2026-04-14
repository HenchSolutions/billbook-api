import { createApp } from "./app.js";
import { config, validateConfig } from "./config.js";
import { pool } from "./db/client.js";

const startServer = async () => {
  validateConfig();

  const app = createApp();
  const PORT = config.port || 8000;

  try {
    const client = await pool.connect();
    client.release();
    console.log("✅ Database connected successfully");
  } catch (err) {
    console.error("❌ Database connection failed:", err);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`🚀 Server running in ${config.nodeEnv} mode on port ${PORT}`);
    console.log(`📚 API Documentation: http://localhost:${PORT}/api/docs`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\n⏹️  ${signal} received. Shutting down gracefully...`);

    server.close(async () => {
      try {
        await pool.end();
        console.log("✅ Server and database pool closed successfully");
      } catch (err) {
        console.error("Error closing database pool:", err);
      }
      process.exit(0);
    });

    setTimeout(() => {
      console.error("❌ Forced shutdown after timeout");
      process.exit(1);
    }, 10000);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  process.on("uncaughtException", (error) => {
    console.error("❌ Uncaught Exception:", error);
    process.exit(1);
  });

  process.on("unhandledRejection", (reason, promise) => {
    console.error("❌ Unhandled Rejection at:", promise, "reason:", reason);
    process.exit(1);
  });
};

if (import.meta.main) {
  startServer();
}

export { startServer };
