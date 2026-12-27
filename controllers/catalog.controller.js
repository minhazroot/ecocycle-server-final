import Category from "../models/category.model.js";
import Area from "../models/area.model.js";
import Center from "../models/center.model.js";
import Request from "../models/request.model.js";
import { category, area, center } from "../validations/schemas.js";
import { assert, paging, escapeRegex } from "../utils/errors.js";
export const resources = {
  categories: { Model: Category, schema: category, ref: "items.categoryId" },
  areas: { Model: Area, schema: area, ref: "areaId" },
  centers: { Model: Center, schema: center, ref: "items.centerId" },
};
const resource = (req) => {
  const r = resources[req.params.resource];
  assert(r, 404, "Unknown resource");
  return r;
};
export async function listPublic(req, res) {
  const { Model } = resource(req);
  res.json(await Model.find({ active: true }).sort({ name: 1 }));
}
export async function listAdmin(req, res) {
  const { Model } = resource(req);
  const { page, limit } = paging(req.query);
  const filter = {};
  if (req.query.search)
    filter.name = { $regex: escapeRegex(req.query.search), $options: "i" };
  if (["true", "false"].includes(req.query.active))
    filter.active = req.query.active === "true";
  const sort = req.query.sort === "name" ? { name: 1 } : { createdAt: -1 };
  const [items, total] = await Promise.all([
    Model.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    Model.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}
export async function create(req, res) {
  const { Model, schema } = resource(req);
  res.status(201).json(await Model.create(schema.parse(req.body)));
}
export async function update(req, res) {
  const { Model, schema } = resource(req);
  const doc = await Model.findByIdAndUpdate(
    req.params.id,
    schema.parse(req.body),
    { new: true, runValidators: true },
  );
  assert(doc, 404, "Record not found");
  res.json(doc);
}
export async function remove(req, res) {
  const { Model, ref } = resource(req);
  const doc = await Model.findById(req.params.id);
  assert(doc, 404, "Record not found");
  if (await Request.exists({ [ref]: doc._id })) {
    doc.active = false;
    await doc.save();
    res.json({ message: "Used record deactivated" });
  } else {
    await doc.deleteOne();
    res.json({ message: "Deleted" });
  }
}
