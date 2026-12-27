import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Payment from "../models/payment.model.js";
import Request from "../models/request.model.js";
import { assert, HttpError } from "../utils/errors.js";
import { notify } from "./notification.service.js";
const base = () =>
  process.env.SSLCOMMERZ_SANDBOX === "false"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
function creds() {
  assert(
    process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWORD,
    503,
    "Payment gateway is not configured",
  );
  return {
    store_id: process.env.SSLCOMMERZ_STORE_ID,
    store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD,
  };
}
async function get(path, args) {
  const response = await fetch(
    base() +
      path +
      "?" +
      new URLSearchParams({ ...creds(), ...args, format: "json" }),
    { signal: AbortSignal.timeout(20000) },
  );
  if (!response.ok) throw new HttpError(502, "Gateway request failed");
  return response.json();
}
export async function initiate(doc) {
  const credentials = creds();

  assert(
  Number.isFinite(doc.finalFee) &&
    doc.finalFee >= 10 &&
    doc.finalFee <= 500000,
  400,
  "SSLCommerz payment amount must be between BDT 10 and 500000"
);
  assert(
    doc.status === "AWAITING_PAYMENT" && doc.paymentStatus !== "PAID",
    409,
    "Not payable",
  );
  if (doc.paymentStatus === "PENDING") {
    const p = await Payment.findOne({ transactionId: doc.paymentAttempt });
    if (p?.checkoutUrl) return p.checkoutUrl;
    throw new HttpError(409, "Payment is being initialized; retry later");
  }
  const tx = "ECO" + randomUUID().replaceAll("-", "").slice(0, 24);
  const locked = await Request.findOneAndUpdate(
    {
      _id: doc._id,
      status: "AWAITING_PAYMENT",
      paymentStatus: { $in: ["UNPAID", "FAILED"] },
    },
    { $set: { paymentStatus: "PENDING", paymentAttempt: tx } },
    { new: true },
  );
  assert(locked, 409, "Payment already initiated");
  let payment;
  try {
    payment = await Payment.create({
      requestId: doc._id,
      requestNumber: doc.requestNumber,
      customerId: doc.customerId,
      amount: doc.finalFee,
      transactionId: tx,
    });
    const callback =
      (process.env.PUBLIC_BACKEND_URL || "http://localhost:5000").replace(
        /\/$/,
        "",
      ) + "/api/payments/callback";
    const params = new URLSearchParams({
      ...credentials,
      total_amount: doc.finalFee.toFixed(2),
      currency: "BDT",
      tran_id: tx,
      success_url: callback + "/success",
      fail_url: callback + "/fail",
      cancel_url: callback + "/cancel",
      ipn_url: callback + "/ipn",
      cus_name: doc.customerName,
      cus_email: doc.customerEmail,
      cus_add1: doc.address,
      cus_city: doc.city,
      cus_state: doc.city,
      cus_postcode: "1000",
      cus_country: "Bangladesh",
      cus_phone: doc.customerPhone,
      shipping_method: "NO",
      num_of_item: String(doc.items.length),
      product_name: "Waste collection service",
      product_category: "Recycling",
      product_profile: "general",
    });
    const response = await fetch(base() + "/gwprocess/v4/api.php", {
      method: "POST",
      body: params,
      signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
console.log("SSLCommerz Response:", {
  httpStatus: response.status,
  status: result.status,
  failedreason: result.failedreason
});


  if (
  !response.ok ||
  result.status !== "SUCCESS" ||
  !result.GatewayPageURL
) {
  const reason = String(
    result.failedreason ||
    result.message ||
    result.error ||
    "Unknown gateway error"
  );

  console.error("SSLCommerz Error:", {
    httpStatus: response.status,
    gatewayStatus: result.status,
    amount: doc.finalFee,
    reason: reason.replaceAll(
      credentials.store_passwd,
      "[REDACTED]"
    ),
  });

  throw new HttpError(
    502,
    `SSLCommerz session failed. HTTP: ${response.status}, Amount: ${doc.finalFee}`
  );
}
    const url = new URL(result.GatewayPageURL);
    assert(
      url.protocol === "https:" && url.hostname.endsWith(".sslcommerz.com"),
      502,
      "Invalid gateway URL",
    );
    payment.checkoutUrl = url.href;
    await payment.save();
    return url.href;
  } catch (err) {
    if (payment)
      await Payment.updateOne(
        { _id: payment._id },
        { $set: { status: "FAILED", outcome: "INIT_FAILED" } },
      );
    await Request.updateOne(
      { _id: doc._id, paymentAttempt: tx, status: "AWAITING_PAYMENT" },
      { $set: { paymentStatus: "FAILED" } },
    );
    throw err;
  }
}
export async function settle(transactionId, valId, kind) {
  const payment = await Payment.findOne({ transactionId });
  assert(payment, 404, "Transaction not found");
  if (payment.status === "PAID") return payment;
  let verified;
  if (valId && !["fail", "cancel", "retry"].includes(kind))
    verified = await get("/validator/api/validationserverAPI.php", {
      val_id: valId,
    });
  else {
    const result = await get(
      "/validator/api/merchantTransIDvalidationAPI.php",
      { tran_id: transactionId },
    );
    const entries = Array.isArray(result.element)
      ? result.element
      : result.element
        ? [result.element]
        : [];
    verified =
      entries.find(
        (x) =>
          x.tran_id === transactionId &&
          ["VALID", "VALIDATED"].includes(x.status),
      ) || entries.find((x) => x.tran_id === transactionId);
  }
  if (verified && ["VALID", "VALIDATED"].includes(verified.status)) {
    assert(
      verified.tran_id === payment.transactionId &&
        String(verified.currency).toUpperCase() === "BDT" &&
        Math.round(Number(verified.amount) * 100) ===
          Math.round(payment.amount * 100) &&
        verified.val_id,
      409,
      "Payment verification mismatch",
    );
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const p = await Payment.findById(payment._id).session(session);
        if (p.status === "PAID") return;
        const request = await Request.findOneAndUpdate(
          {
            _id: p.requestId,
            status: "AWAITING_PAYMENT",
            paymentAttempt: transactionId,
            paymentStatus: "PENDING",
          },
          {
            $set: { status: "PAID", paymentStatus: "PAID" },
            $push: {
              history: {
                status: "PAID",
                at: new Date(),
                note: "Gateway verified",
              },
            },
          },
          { session, new: true },
        );
        assert(request, 409, "Request payment state changed");
        await Payment.updateOne(
          { _id: p._id },
          {
            $set: {
              status: "PAID",
              paidAt: new Date(),
              validationId: verified.val_id,
              method: verified.card_type || "SSLCommerz",
              outcome: "VERIFIED",
            },
          },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
    const doc = await Request.findById(payment.requestId);
    await notify(
      [payment.customerId, doc?.operatorId],
      "Payment verified: " + payment.requestNumber,
      payment.requestId,
    );
  } else if (
    verified &&
    verified.tran_id === transactionId &&
    ["FAILED", "CANCELLED", "CANCELED", "INVALID_TRANSACTION"].includes(
      verified.status,
    ) &&
    ["fail", "cancel", "retry"].includes(kind)
  ) {
    await Payment.updateOne(
      { _id: payment._id, status: "PENDING" },
      { $set: { status: "FAILED", outcome: verified.status } },
    );
    await Request.updateOne(
      {
        _id: payment.requestId,
        paymentAttempt: transactionId,
        status: "AWAITING_PAYMENT",
        paymentStatus: "PENDING",
      },
      { $set: { paymentStatus: "FAILED" } },
    );
  } else
    throw new HttpError(
      409,
      "Payment not verified yet; retry verification later",
    );
  return Payment.findById(payment._id);
}
