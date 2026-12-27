import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    city: { type: String, required: true },
    description: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
schema.index({ name: 1, city: 1 }, { unique: true });
export default mongoose.model("ServiceArea", schema);
