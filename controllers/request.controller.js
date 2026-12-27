import { randomUUID } from "node:crypto";
import { z } from "zod";
import Request from "../models/request.model.js";
import Category from "../models/category.model.js";
import Area from "../models/area.model.js";
import Center from "../models/center.model.js";
import { users, userFilter, safeUser } from "../config/auth.js";
import {
  BEFORE_COLLECTION,
  REQUEST_STATUSES,
  PAYMENT_STATUSES,
} from "../constants/status.js";
import {
  pickup,
  id,
  weight,
  text,
  optionalText,
  image,
} from "../validations/schemas.js";
import { assert, paging, escapeRegex } from "../utils/errors.js";
import { fee, splitValid } from "../utils/calculation.js";
import { notify, notifyAdmins } from "../services/notification.service.js";
function scope(user) {
  return user.role === "admin"
    ? {}
    : user.role === "operator"
      ? { operatorId: user.id }
      : { customerId: user.id };
}
export async function owned(req) {
  const doc = await Request.findOne({ _id: req.params.id, ...scope(req.user) });
  assert(doc, 404, "Collection request not found");
  return doc;
}
async function move(doc, status, note = "") {
  doc.status = status;
  doc.history.push({ status, note, at: new Date() });
  await doc.save();
  await notify(
    [doc.customerId, doc.operatorId],
    doc.requestNumber + ": " + status.replaceAll("_", " "),
    doc._id,
  );
  return doc;
}
function dateValue(str) {
  const d = new Date(str + "T00:00:00+06:00");
  assert(Number.isFinite(+d), 400, "Invalid pickup date");
  return d;
}
export async function create(req, res) {
  const data = pickup.parse(req.body);
  assert(req.user.phone, 400, "Complete your phone number in Profile first");
  const preferred = dateValue(data.preferredDate);
  assert(
    +preferred >= Date.now() - 86400000,
    400,
    "Pickup date cannot be in the past",
  );
  const area = await Area.findOne({ _id: data.areaId, active: true });
  assert(area, 400, "Select an active area");
  assert(
    new Set(data.items.map((i) => i.categoryId)).size === data.items.length,
    400,
    "Duplicate category",
  );
  const cats = await Category.find({
    _id: { $in: data.items.map((x) => x.categoryId) },
    active: true,
  });
  assert(cats.length === data.items.length, 400, "Category unavailable");
  const items = data.items.map((i) => {
    const c = cats.find((x) => String(x._id) === i.categoryId);
    return { ...i, name: c.name, unitPrice: c.pricePerKg };
  });
  const doc = await Request.create({
    requestNumber: "ECO-" + randomUUID().slice(0, 12).toUpperCase(),
    customerId: req.user.id,
    customerName: req.user.name,
    customerEmail: req.user.email,
    customerPhone: req.user.phone,
    items,
    areaId: area._id,
    areaName: area.name,
    city: area.city,
    address: data.address,
    preferredDate: preferred,
    preferredSlot: data.preferredSlot,
    instructions: data.instructions,
    estimatedFee: fee(items, "estimatedWeight"),
    history: [{ status: "REQUESTED" }],
  });
  await notifyAdmins("New collection request " + doc.requestNumber, doc._id);
  res.status(201).json(doc);
}
export async function list(req, res) {
  const q = scope(req.user);
  if (req.query.search)
    q.$or = ["requestNumber", "customerName", "areaName"].map((k) => ({
      [k]: { $regex: escapeRegex(req.query.search), $options: "i" },
    }));
  if (REQUEST_STATUSES.includes(req.query.status)) q.status = req.query.status;
  if (PAYMENT_STATUSES.includes(req.query.paymentStatus))
    q.paymentStatus = req.query.paymentStatus;
  const { page, limit } = paging(req.query);
  const [items, total] = await Promise.all([
    Request.find(q)
      .sort({ createdAt: req.query.sort === "oldest" ? 1 : -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Request.countDocuments(q),
  ]);
  res.json({ items, total, page, limit });
}
export async function detail(req, res) {
  res.json(await owned(req));
}
export async function approve(req, res) {
  const doc = await owned(req);
  assert(
    BEFORE_COLLECTION.includes(doc.status),
    409,
    "Collection already started or closed",
  );
  const op = await users().findOne({
    $and: [
      userFilter(text().parse(req.body.operatorId)),
      { role: "operator", active: { $ne: false } },
    ],
  });
  assert(op, 400, "Select active operator");
  const old = doc.operatorId;
  const u = safeUser(op);
  doc.operatorId = u.id;
  doc.operatorName = u.name;
  doc.operatorPhone = u.phone;
  doc.scheduledDate = undefined;
  doc.scheduledSlot = undefined;
  await move(doc, "APPROVED");
  if (old && old !== u.id)
    await notify([old], "Request reassigned: " + doc.requestNumber, doc._id);
  res.json(doc);
}
export async function reject(req, res) {
  const doc = await owned(req);
  assert(
    BEFORE_COLLECTION.includes(doc.status),
    409,
    "Request cannot be rejected",
  );
  doc.rejectionReason = text(500).parse(req.body.reason);
  res.json(await move(doc, "REJECTED", doc.rejectionReason));
}
export async function cancel(req, res) {
  const doc = await owned(req);
  assert(
    BEFORE_COLLECTION.includes(doc.status),
    409,
    "Request cannot be cancelled",
  );
  res.json(await move(doc, "CANCELLED"));
}
export async function schedule(req, res) {
  const doc = await owned(req);
  assert(
    ["APPROVED", "SCHEDULED"].includes(doc.status),
    409,
    "Request is not available for scheduling",
  );
  const data = z
    .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: text(100) })
    .parse(req.body);
  doc.scheduledDate = dateValue(data.date);
  assert(
    +doc.scheduledDate >= Date.now() - 86400000,
    400,
    "Schedule cannot be in the past",
  );
  doc.scheduledSlot = data.slot;
  res.json(await move(doc, "SCHEDULED"));
}
export async function collect(req, res) {
  const doc = await owned(req);
  assert(doc.status === "SCHEDULED", 409, "Schedule pickup first");
  const data = z
    .object({
      items: z.array(z.object({ categoryId: id, actualWeight: weight })),
      proofImage: image.optional(),
      notes: optionalText(),
    })
    .parse(req.body);
  assert(
    data.items.length === doc.items.length &&
      new Set(data.items.map((x) => x.categoryId)).size === doc.items.length,
    400,
    "Record every category once",
  );
  for (const i of doc.items) {
    const entry = data.items.find((x) => x.categoryId === String(i.categoryId));
    assert(entry, 400, "Missing actual weight");
    i.actualWeight = entry.actualWeight;
  }
  assert(
    fee(doc.items, "actualWeight") > 0,
    400,
    "Total collection fee must be positive",
  );
  doc.proofImage = data.proofImage;
  doc.collectionNotes = data.notes;
  doc.collectedAt = new Date();
  res.json(await move(doc, "COLLECTED"));
}
export async function finalize(req, res) {
  const doc = await owned(req);
  assert(doc.status === "COLLECTED", 409, "Record collection first");
  doc.finalFee = fee(doc.items, "actualWeight");
  res.json(await move(doc, "AWAITING_PAYMENT"));
}
export async function recycle(req, res) {
  const doc = await owned(req);
  assert(
    doc.status === "PAID" && doc.paymentStatus === "PAID",
    409,
    "Verified payment required",
  );
  const data = z
    .object({
      categoryId: id,
      recyclableWeight: weight,
      nonRecyclableWeight: weight,
      centerId: id.optional().or(z.literal("")),
      notes: optionalText(),
    })
    .parse(req.body);
  const item = doc.items.find((i) => String(i.categoryId) === data.categoryId);
  assert(
    item &&
      splitValid(
        item.actualWeight,
        data.recyclableWeight,
        data.nonRecyclableWeight,
      ),
    400,
    "Recycling quantities must equal collected weight",
  );
  assert(
    item.processingStatus !== "PROCESSED",
    409,
    "Category already processed",
  );
  if (data.centerId) {
    const c = await Center.findOne({ _id: data.centerId, active: true });
    assert(c, 400, "Recycling center unavailable");
    item.centerId = c._id;
    item.centerName = c.name;
  }
  item.recyclableWeight = data.recyclableWeight;
  item.nonRecyclableWeight = data.nonRecyclableWeight;
  item.processingNotes = data.notes;
  item.processingStatus = "PROCESSED";
  await doc.save();
  await notify(
    [doc.customerId],
    doc.requestNumber + ": " + item.name + " processed",
    doc._id,
  );
  res.json(doc);
}
export async function complete(req, res) {
  const doc = await owned(req);
  assert(
    doc.status === "PAID" &&
      doc.paymentStatus === "PAID" &&
      doc.items.every((x) => x.processingStatus === "PROCESSED"),
    409,
    "Process every category before completion",
  );
  res.json(await move(doc, "COMPLETED"));
}
