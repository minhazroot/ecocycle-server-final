import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CollectionRequest",
      required: true,
    },
    requestNumber: String,
    customerId: { type: String, index: true },
    transactionId: { type: String, unique: true, required: true },
    amount: Number,
    currency: { type: String, default: "BDT" },
    method: { type: String, default: "SSLCommerz" },
    status: {
      type: String,
      enum: ["PENDING", "PAID", "FAILED"],
      default: "PENDING",
    },
    outcome: String,
    validationId: String,
    paidAt: Date,
    checkoutUrl: String,
  },
  { timestamps: true },
);
schema.index(
  { requestId: 1 },
  { unique: true, partialFilterExpression: { status: "PAID" } },
);
schema.index({ validationId: 1 }, { unique: true, sparse: true });
export default mongoose.model("Payment", schema);
