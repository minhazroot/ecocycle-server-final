import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middlewares/auth.middleware.js";
import * as c from "../controllers/extras.controller.js";
import { overview } from "../controllers/analytics.controller.js";
const router = Router();
router.use(authenticate);
router.get("/overview", overview);
router.get("/notifications", c.notifications);
router.patch("/notifications/read", c.read);
router.patch("/notifications/:id/read", c.read);
router.post(
  "/upload",
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  }).single("image"),
  c.upload,
);
router.post("/chat", rateLimit({ windowMs: 60000, limit: 10 }), c.chat);
export default router;
