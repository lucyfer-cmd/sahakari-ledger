import { existsSync } from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { authenticate, requireRole } from "./auth/middleware";
import { MANAGER_ROLES, STAFF_ROLES } from "./auth/roles";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { noStore } from "./middleware/no-store";
import { createAuthRouter } from "./routes/auth";
import { healthRouter } from "./routes/health";
import { ledgerRouter } from "./routes/ledger";
import { loansRouter } from "./routes/loans";
import { membersRouter } from "./routes/members";
import { dashboardRouter, reportsRouter } from "./routes/reports";
import { savingsRouter } from "./routes/savings";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api", noStore);

  app.use("/api/health", healthRouter);
  app.use("/api/auth", createAuthRouter());

  // Everything below needs a signed-in staff member.
  const staff = [authenticate, requireRole(...STAFF_ROLES)];
  const managers = [authenticate, requireRole(...MANAGER_ROLES)];

  app.use("/api/dashboard", ...staff, dashboardRouter);
  app.use("/api/members", ...staff, membersRouter);
  app.use("/api/savings", ...staff, savingsRouter);
  app.use("/api/loans", ...staff, loansRouter);
  app.use("/api/ledger", ...managers, ledgerRouter);
  app.use("/api/reports", ...managers, reportsRouter);

  // If the web app has been built, serve it too, so one process runs the whole system.
  const webDist = process.env.WEB_DIST ?? path.resolve(__dirname, "../../web/dist");
  if (existsSync(path.join(webDist, "index.html"))) {
    app.use(express.static(webDist));
    app.get(/^\/(?!api(\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(webDist, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
