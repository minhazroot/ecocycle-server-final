import Notification from "../models/notification.model.js";
import { users } from "../config/auth.js";
export async function notify(ids, message, requestId) {
  const targets = [...new Set(ids.filter(Boolean).map(String))];
  if (targets.length)
    await Notification.insertMany(
      targets.map((userId) => ({ userId, message, requestId })),
    ).catch((e) => console.error("Notification error:", e.message));
}
export async function notifyAdmins(message, requestId) {
  const admins = await users()
    .find({ role: "admin", active: { $ne: false } })
    .toArray();
  await notify(
    admins.map((x) => String(x._id)),
    message,
    requestId,
  );
}
