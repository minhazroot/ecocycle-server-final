import Payment from "../models/payment.model.js";
import Request from "../models/request.model.js";
import { assert, paging } from "../utils/errors.js";
import { initiate, settle } from "../services/payment.service.js";
export async function start(req, res) {
  const doc = await Request.findOne({
    _id: req.params.id,
    customerId: req.user.id,
  });
  assert(doc, 404, "Request not found");
  res.json({ url: await initiate(doc) });
}
export async function retry(req, res) {
  const doc = await Request.findOne({
    _id: req.params.id,
    customerId: req.user.id,
  });
  assert(doc?.paymentAttempt, 404, "Transaction not found");
  res.json(await settle(doc.paymentAttempt, null, "retry"));
}
export async function callback(req, res) {
  const { kind } = req.params;
  const trans = req.body.tran_id;
  assert(typeof trans === "string", 400, "Transaction ID required");
  let result = "pending";
  try {
    const payment = await settle(trans, req.body.val_id, kind);
    result = payment.status.toLowerCase();
  } catch (e) {
    console.error("Payment verification:", e.message);
  }
  if (kind === "ipn")
    return res
      .status(result === "pending" ? 409 : 200)
      .json({ status: result });
  res.redirect(
    303,
    (process.env.CLIENT_URL || "http://localhost:3000") +
      "/dashboard/payments?result=" +
      result,
  );
}
export async function list(req, res) {
  const filter = req.user.role === "admin" ? {} : { customerId: req.user.id };
  const { page, limit } = paging(req.query);
  const [items, total] = await Promise.all([
    Payment.find(filter)
      .select("-checkoutUrl")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Payment.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}
