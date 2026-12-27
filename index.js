import "dotenv/config";
import connectDB from "./config/db.js";
import createApp from "./app.js";
import mongoose from "mongoose";
try {
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  createApp().listen(process.env.PORT || 5000, () =>
    console.log(
      "EcoCycle server running on port " + (process.env.PORT || 5000),
    ),
  );
} catch (e) {
  console.error("Server startup failed:", e.message);
  process.exit(1);
}
