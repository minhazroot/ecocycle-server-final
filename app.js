import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";

import { toNodeHandler } from "better-auth/node";
import connectDB from "./config/db.js";
import { initAuth } from "./config/auth.js";

// Routes
import health from "./routes/health.route.js";
import catalog from "./routes/catalog.route.js";
import users from "./routes/user.route.js";
import requests from "./routes/request.route.js";
import payments from "./routes/payment.route.js";
import extras from "./routes/extras.route.js";

// Middlewares
import {
  notFound,
  errorHandler,
} from "./middlewares/error.middleware.js";

// Connect database before initializing Better Auth
await connectDB();

// Initialize MongoDB indexes
await Promise.all(
  Object.values(mongoose.models).map((model) =>
    model.init()
  )
);

// Initialize Express
const app = express();

// Security middleware
app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);

// Better Auth routes
app.all(
  "/api/auth/*splat",
  toNodeHandler(initAuth())
);

// Body parsers
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

// Root route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to EcoCycle API",
  });
});

// API routes
app.use("/api/health", health);
app.use("/api/catalog", catalog);
app.use("/api/users", users);
app.use("/api/requests", requests);
app.use("/api/payments", payments);
app.use("/api", extras);

// Error handling
app.use(notFound);
app.use(errorHandler);

// Export Express app for Vercel
export default app;