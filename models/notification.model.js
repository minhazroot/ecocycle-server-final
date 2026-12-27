import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: { type: String, index: true, required: true },
    message: String,
    requestId: mongoose.Schema.Types.ObjectId,
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export default mongoose.model("Notification", schema);
