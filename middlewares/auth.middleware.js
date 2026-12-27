import { createRemoteJWKSet, jwtVerify } from "jose";
import { authUrl, users, userFilter, safeUser } from "../config/auth.js";
import { HttpError } from "../utils/errors.js";
let keyset;
export async function authenticate(req, res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new HttpError(401, "Login required");
    keyset ||= createRemoteJWKSet(
      new URL(
        "http://127.0.0.1:" + (process.env.PORT || 5000) + "/api/auth/jwks",
      ),
    );
    const { payload } = await jwtVerify(token, keyset, {
      issuer: authUrl(),
      audience: authUrl(),
    });
    if (!payload.sub) throw new Error("Missing user");
    const user = await users().findOne(userFilter(payload.sub));
    if (!user || user.active === false)
      throw new HttpError(403, "Account unavailable");
    req.user = safeUser(user);
    next();
  } catch (e) {
    next(
      new HttpError(
        e.statusCode || 401,
        e.statusCode === 403 ? e.message : "Invalid or expired authentication",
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
