import Request from "../models/request.model.js";
import Payment from "../models/payment.model.js";
import { users } from "../config/auth.js";
export async function overview(req, res) {
  const filter =
    req.user.role === "admin"
      ? {}
      : req.user.role === "operator"
        ? { operatorId: req.user.id }
        : { customerId: req.user.id };
  const paymentFilter =
    req.user.role === "customer"
      ? { customerId: req.user.id }
      : req.user.role === "operator"
        ? { requestId: { $in: await Request.distinct("_id", filter) } }
        : {};
  const [result] = await Request.aggregate([
    { $match: filter },
    {
      $facet: {
        statuses: [{ $group: { _id: "$status", value: { $sum: 1 } } }],
        categories: [
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.name",
              value: { $sum: { $ifNull: ["$items.actualWeight", 0] } },
            },
          },
        ],
        weights: [
          { $unwind: "$items" },
          {
            $group: {
              _id: null,
              collected: { $sum: { $ifNull: ["$items.actualWeight", 0] } },
              recycled: { $sum: { $ifNull: ["$items.recyclableWeight", 0] } },
              nonRecycled: {
                $sum: { $ifNull: ["$items.nonRecyclableWeight", 0] },
              },
            },
          },
        ],
        monthly: [
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
              value: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        monthlyWaste: [
          { $match: { collectedAt: { $exists: true } } },
          { $unwind: "$items" },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$collectedAt" } },
              value: { $sum: "$items.actualWeight" },
            },
          },
          { $sort: { _id: 1 } },
        ],
        areas: [
          { $unwind: "$items" },
          {
            $group: {
              _id: "$areaName",
              value: { $sum: { $ifNull: ["$items.actualWeight", 0] } },
            },
          },
        ],
        centers: [
          { $unwind: "$items" },
          {
            $match: {
              "items.centerName": { $exists: true },
              "items.processingStatus": "PROCESSED",
            },
          },
          {
            $group: {
              _id: "$items.centerName",
              value: { $sum: "$items.recyclableWeight" },
            },
          },
        ],
        recent: [
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
          {
            $project: {
              requestNumber: 1,
              status: 1,
              createdAt: 1,
              customerName: 1,
              estimatedFee: 1,
              finalFee: 1,
            },
          },
        ],
      },
    },
  ]);
  const revenue = await Payment.aggregate([
    { $match: { ...paymentFilter, status: "PAID" } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
        value: { $sum: "$amount" },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  const count = Object.fromEntries(
    result.statuses.map((i) => [i._id, i.value]),
  );
  const stats = {
    total: Object.values(count).reduce((a, b) => a + b, 0),
    pending: count.REQUESTED || 0,
    approved: count.APPROVED || 0,
    scheduled: count.SCHEDULED || 0,
    collectedRequests: [
      "COLLECTED",
      "AWAITING_PAYMENT",
      "PAID",
      "COMPLETED",
    ].reduce((n, s) => n + (count[s] || 0), 0),
    completed: count.COMPLETED || 0,
    ...(result.weights[0] || { collected: 0, recycled: 0, nonRecycled: 0 }),
    revenue: revenue.reduce((n, x) => n + x.value, 0),
  };
  if (req.user.role === "admin") {
    stats.customers = await users().countDocuments({ role: "customer" });
    stats.operators = await users().countDocuments({ role: "operator" });
  }
  const charts = Object.fromEntries(
    Object.entries({ ...result, revenue })
      .filter(([k]) => !["weights", "recent"].includes(k))
      .map(([k, v]) => [
        k,
        v.map((x) => ({ name: x._id || "Unknown", value: x.value })),
      ]),
  );
  res.json({ stats, charts, recent: result.recent });
}
