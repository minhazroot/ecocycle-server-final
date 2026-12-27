import "dotenv/config";
import connectDB, { disconnectDB } from "../config/db.js";
import { initAuth, users, createStaff } from "../config/auth.js";
import { staff } from "../validations/schemas.js";
try {
  await connectDB();
  initAuth();
  const data = staff.parse({
    name: process.env.ADMIN_NAME,
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    phone: process.env.ADMIN_PHONE,
  });
  const existing = await users().findOne({ email: data.email.toLowerCase() });
  if (existing) {
    if (existing.role !== "admin")
      throw new Error(
        "Email belongs to an existing non-admin account. Choose a different email.",
      );
    console.log("Admin already exists");
  } else {
    await createStaff({ ...data, role: "admin" });
    console.log("Admin account created");
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
