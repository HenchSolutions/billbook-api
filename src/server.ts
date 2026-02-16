import { createApp } from "./app.js";
import { config, validateConfig } from "./config.js";
import { pool } from "./db/client.js";

const startServer = async () => {
  validateConfig();

  const app = createApp();
  const PORT = config.port || 3000;

  // Verify database connection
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

  // Graceful shutdown handlers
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

    // Force shutdown after 10 seconds
    setTimeout(() => {
      console.error("❌ Forced shutdown after timeout");
      process.exit(1);
    }, 10000);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  // Handle uncaught errors
  process.on("uncaughtException", (error) => {
    console.error("❌ Uncaught Exception:", error);
    process.exit(1);
  });

  process.on("unhandledRejection", (reason, promise) => {
    console.error("❌ Unhandled Rejection at:", promise, "reason:", reason);
    process.exit(1);
  });
};

// Only start server if this is the main module
if (import.meta.main) {
  startServer();
}

export { startServer };
