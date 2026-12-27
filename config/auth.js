import { ObjectId } from "mongodb";
import { authClient, authDb } from "./db.js";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { createAuthMiddleware, APIError } from "better-auth/api";
export let auth;
export const authUrl = () =>
  (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
export function initAuth() {
  if (
    !process.env.BETTER_AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET.length < 32
  )
    throw new Error("BETTER_AUTH_SECRET must have at least 32 characters");
  auth = betterAuth({
    baseURL: authUrl(),
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: [process.env.CLIENT_URL || "http://localhost:3000"],
    database: mongodbAdapter(authDb, { client: authClient }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "customer",
        },
        active: {
          type: "boolean",
          required: false,
          input: false,
          defaultValue: true,
        },
        phone: { type: "string", required: false },
      },
    },
    socialProviders:
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            },
          }
        : {},
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (
          ctx.path === "/sign-up/email" &&
          (!ctx.body?.name?.trim() ||
            !/^\+?[\d\s-]{7,20}$/.test(ctx.body?.phone || ""))
        )
          throw new APIError("BAD_REQUEST", {
            message: "A valid phone number is required",
          });
        if (
          ctx.path === "/update-user" &&
          ("role" in (ctx.body || {}) || "active" in (ctx.body || {}))
        )
          throw new APIError("FORBIDDEN", {
            message: "Role and account status cannot be changed",
          });
      }),
    },
    plugins: [
      jwt({
        jwt: { issuer: authUrl(), audience: authUrl(), expirationTime: "5m" },
      }),
    ],
  });
  return auth;
}
export const users = () => authDb.collection("user");
export function userFilter(id) {
  return {
    $or: [
      { _id: String(id) },
      ...(ObjectId.isValid(id) ? [{ _id: new ObjectId(id) }] : []),
    ],
  };
}
export function safeUser(u) {
  return {
    id: String(u._id ?? u.id),
    name: u.name,
    email: u.email,
    phone: u.phone || "",
    image: u.image || "",
    role: u.role || "customer",
    active: u.active !== false,
  };
}
export async function createStaff({ name, email, password, phone, role }) {
  const result = await auth.api.signUpEmail({
    body: { name, email, password, phone },
  });
  const id = result.user.id;
  await users().updateOne(userFilter(id), { $set: { role, active: true } });
  return safeUser(await users().findOne(userFilter(id)));
}
