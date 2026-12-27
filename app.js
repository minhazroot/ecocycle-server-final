import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { initAuth } from "./config/auth.js";
import health from "./routes/health.route.js";
import catalog from "./routes/catalog.route.js";
import users from "./routes/user.route.js";
import requests from "./routes/request.route.js";
import payments from "./routes/payment.route.js";
import extras from "./routes/extras.route.js";
import { notFound, errorHandler } from "./middlewares/error.middleware.js";
export default function createApp() {
  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CLIENT_URL || "http://localhost:3000",
      credentials: true,
    }),
  );
  app.all("/api/auth/*splat", toNodeHandler(initAuth()));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false }));
  app.get("/", (req, res) =>
    res.json({ success: true, message: "Welcome to EcoCycle API" }),
  );
  app.use("/api/health", health);
  app.use("/api/catalog", catalog);
  app.use("/api/users", users);
  app.use("/api/requests", requests);
  app.use("/api/payments", payments);
  app.use("/api", extras);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
