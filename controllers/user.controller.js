import { authDb } from "../config/db.js";
import { users, userFilter, safeUser, createStaff } from "../config/auth.js";
import { staff, profile } from "../validations/schemas.js";
import { assert, paging, escapeRegex } from "../utils/errors.js";
import Request from "../models/request.model.js";
export function me(req, res) {
  res.json(req.user);
}
export async function updateProfile(req, res) {
  const data = profile.parse(req.body);
  await users().updateOne(userFilter(req.user.id), {
    $set: { ...data, updatedAt: new Date() },
  });
  res.json(safeUser(await users().findOne(userFilter(req.user.id))));
}
export async function listOperators(req, res) {
  const { page, limit } = paging(req.query);
  const q = { role: "operator" };
  if (req.query.search)
    q.$or = ["name", "email"].map((k) => ({
      [k]: { $regex: escapeRegex(req.query.search), $options: "i" },
    }));
  if (["true", "false"].includes(req.query.active))
    q.active = req.query.active === "true";
  const [docs, total] = await Promise.all([
    users()
      .find(q)
      .sort(req.query.sort === "name" ? { name: 1 } : { createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users().countDocuments(q),
  ]);
  res.json({ items: docs.map(safeUser), total, page, limit });
}
export async function addOperator(req, res) {
  res
    .status(201)
    .json(await createStaff({ ...staff.parse(req.body), role: "operator" }));
}
async function getOperator(id) {
  const u = await users().findOne({
    $and: [userFilter(id), { role: "operator" }],
  });
  assert(u, 404, "Operator not found");
  return u;
}
export async function details(req, res) {
  const u = await getOperator(req.params.id);
  const requests = await Request.find({ operatorId: String(u._id) }).sort({
    createdAt: -1,
  });
  res.json({
    ...safeUser(u),
    requests,
    completed: requests.filter((x) => x.status === "COMPLETED").length,
  });
}
export async function editOperator(req, res) {
  const u = await getOperator(req.params.id);
  const data = profile.parse(req.body);
  assert(typeof req.body.active === "boolean", 400, "Active status required");
  await users().updateOne(
    { _id: u._id },
    { $set: { ...data, active: req.body.active, updatedAt: new Date() } },
  );
  res.json(safeUser(await users().findOne({ _id: u._id })));
}
export async function removeOperator(req, res) {
  const u = await getOperator(req.params.id);
  const id = String(u._id);
  if (await Request.exists({ operatorId: id })) {
    await users().updateOne({ _id: u._id }, { $set: { active: false } });
    return res.json({ message: "Operator deactivated" });
  } // retain identity for auth audit, disable account and delete credentials
  const db = authDb;
  const ref = { $in: [u._id, id] };
  await db.collection("session").deleteMany({ userId: ref });
  await db.collection("account").deleteMany({ userId: ref });
  await users().deleteOne({ _id: u._id });
  res.json({ message: "Operator deleted" });
}
