import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    description: { type: String, required: true },
    image: { type: String, required: true },
    examples: [String],
    pricePerKg: { type: Number, required: true, min: 0.01 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export default mongoose.model("WasteCategory", schema);
