import { createLocalJWKSet, jwtVerify } from "jose";
import {
  auth,
  authUrl,
  users,
  userFilter,
  safeUser,
} from "../config/auth.js";
import { HttpError } from "../utils/errors.js";

export async function authenticate(req, res, next) {
  try {
    const token =
      req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];

    if (!token) {
      throw new HttpError(401, "Login required");
    }

    const jwks = await auth.api.getJwks();
    const keyset = createLocalJWKSet(jwks);

    const { payload } = await jwtVerify(token, keyset, {
      issuer: authUrl(),
      audience: authUrl(),
    });

    if (!payload.sub) {
      throw new Error("Missing user");
    }

    const user = await users().findOne(
      userFilter(payload.sub)
    );

    if (!user || user.active === false) {
      throw new HttpError(403, "Account unavailable");
    }

    req.user = safeUser(user);
    next();
  } catch (e) {
    console.error("Authentication error:", e.code, e.message);

    next(
      new HttpError(
        e.statusCode || 401,
        e.statusCode === 403
          ? e.message
          : "Invalid or expired authentication",
      ),
    );
  }
}

export const roles =
  (...allowed) =>
  (req, res, next) =>
    allowed.includes(req.user?.role)
      ? next()
      : next(new HttpError(403, "Access denied"));