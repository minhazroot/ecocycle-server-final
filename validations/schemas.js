import { z } from "zod";
export const id = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid record ID");
export const text = (max = 200) => z.string().trim().min(1).max(max);
export const optionalText = (max = 1000) =>
  z.string().trim().max(max).optional().default("");
export const image = z.union([
  z.url().refine((x) => x.startsWith("https://"), "HTTPS image URL required"),
  z.literal(""),
]);
export const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d\s-]{7,20}$/, "Valid phone required");
export const weight = z.coerce
  .number()
  .finite()
  .min(0)
  .max(100000)
  .refine(
    (x) => Math.abs(x * 1000 - Math.round(x * 1000)) < 0.00001,
    "Use at most 3 decimal places",
  );
export const category = z.object({
  name: text(),
  description: text(2000),
  image: image.refine(Boolean, "Category image required"),
  examples: z.array(text()).max(20),
  pricePerKg: z.coerce.number().positive().max(100000),
  active: z.boolean(),
});
export const area = z.object({
  name: text(),
  city: text(),
  description: text(1000),
  active: z.boolean(),
});
export const center = z.object({
  name: text(),
  address: text(500),
  description: optionalText(),
  active: z.boolean(),
});
export const staff = z.object({
  name: text(),
  email: z.email(),
  phone,
  password: z.string().min(8).max(128),
});
export const profile = z.object({
  name: text(),
  phone,
  image: image.optional(),
});
export const pickup = z.object({
  items: z
    .array(
      z.object({
        categoryId: id,
        estimatedWeight: weight.refine((x) => x > 0, "Weight required"),
        description: optionalText(),
        image: image.optional(),
      }),
    )
    .min(1)
    .max(25),
  areaId: id,
  address: text(500),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredSlot: text(100),
  instructions: optionalText(),
});
