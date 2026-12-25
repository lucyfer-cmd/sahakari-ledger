import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./db/prisma";

/** How long open requests get to finish after a shutdown signal. */
const SHUTDOWN_GRACE_MS = 10_000;

const app = createApp();

const server = app.listen(env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`API running at http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

/** Stop taking new requests, let open ones finish, then close the database pool. */
function shutdown(signal: NodeJS.Signals) {
  console.warn(`${signal} received, shutting down`);

  server.close(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  });

  setTimeout(() => {
    console.error("Requests did not finish in time, exiting anyway");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
