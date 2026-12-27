import Notification from "../models/notification.model.js";
import Category from "../models/category.model.js";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";
import { assert, HttpError } from "../utils/errors.js";
export async function notifications(req, res) {
  res.json(
    await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(100),
  );
}
export async function read(req, res) {
  await Notification.updateMany(
    { userId: req.user.id, ...(req.params.id ? { _id: req.params.id } : {}) },
    { $set: { read: true } },
  );
  res.json({ message: "Marked read" });
}
export async function upload(req, res) {
  assert(req.file, 400, "Image required");
  assert(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
    503,
    "Image hosting is not configured",
  );
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  const b = req.file.buffer;
  const isImage =
    b.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP");
  assert(isImage, 400, "Only JPG, PNG and WebP images allowed");
  const result = await new Promise((resolve, reject) =>
    cloudinary.uploader
      .upload_stream({ folder: "ecocycle", resource_type: "image" }, (e, r) =>
        e ? reject(e) : resolve(r),
      )
      .end(b),
  );
  res.json({ url: result.secure_url });
}
export async function chat(req, res) {
  assert(process.env.GEMINI_API_KEY, 503, "AI assistant is not configured");
  const messages = z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().min(1).max(2000),
      }),
    )
    .min(1)
    .max(20)
    .parse(req.body.messages);
  assert(messages.at(-1).role === "user", 400, "User message required");
  const categories = await Category.find({ active: true })
    .select("name examples description")
    .lean();
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  assert(/^[a-zA-Z0-9.-]+$/.test(model), 500, "Invalid AI model");
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      model +
      ":generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text:
                "You are EcoCycle recycling assistant. Explain safe waste sorting, collection request steps, waste reduction and accepted active categories: " +
                JSON.stringify(categories) +
                ". Do not invent user records, payments, platform statistics or acceptance outside this list. Refer account-specific questions to their dashboard.",
            },
          ],
        },
        contents: messages.map((m) => ({
          role: m.role,
          parts: [{ text: m.text }],
        })),
        generationConfig: { maxOutputTokens: 1024 },
      }),
      signal: AbortSignal.timeout(30000),
    },
  );


  if (!response.ok) {
  const errorData = await response.json().catch(() => ({}));

  console.error("Gemini API Error:", {
    httpStatus: response.status,
    model: model,
    errorCode: errorData.error?.status,
    message: String(
      errorData.error?.message || "Unknown error"
    ).replaceAll(process.env.GEMINI_API_KEY, "[REDACTED]")
  });

  throw new HttpError(
    502,
    "AI service is temporarily unavailable"
  );
}
  const result = await response.json();
  const answer = result.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || "")
    .join("");
  assert(answer, 502, "No AI response");
  res.json({ answer });
}
