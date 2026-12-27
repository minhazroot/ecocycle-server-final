import mongoose from "mongoose";
import { REQUEST_STATUSES, PAYMENT_STATUSES } from "../constants/status.js";
const item = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WasteCategory",
      required: true,
    },
    name: String,
    unitPrice: Number,
    estimatedWeight: Number,
    description: String,
    image: String,
    actualWeight: Number,
    recyclableWeight: Number,
    nonRecyclableWeight: Number,
    centerId: { type: mongoose.Schema.Types.ObjectId, ref: "RecyclingCenter" },
    centerName: String,
    processingNotes: String,
    processingStatus: {
      type: String,
      enum: ["PENDING", "PROCESSED"],
      default: "PENDING",
    },
  },
  { _id: false },
);
const schema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    customerName: String,
    customerEmail: String,
    customerPhone: String,
    operatorId: { type: String, index: true },
    operatorName: String,
    operatorPhone: String,
    items: [item],
    areaId: { type: mongoose.Schema.Types.ObjectId, ref: "ServiceArea" },
    areaName: String,
    city: String,
    address: String,
    preferredDate: Date,
    preferredSlot: String,
    instructions: String,
    scheduledDate: Date,
    scheduledSlot: String,
    collectedAt: Date,
    proofImage: String,
    collectionNotes: String,
    estimatedFee: Number,
    finalFee: Number,
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: "REQUESTED",
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "UNPAID",
      index: true,
    },
    paymentAttempt: String,
    rejectionReason: String,
    history: [
      { status: String, at: { type: Date, default: Date.now }, note: String },
    ],
  },
  { timestamps: true, optimisticConcurrency: true },
);
schema.index({ customerId: 1, createdAt: -1 });
schema.index({ operatorId: 1, createdAt: -1 });
export default mongoose.model("CollectionRequest", schema);
