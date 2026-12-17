import express from "express";
import { registerAdmin, loginAdmin, getMe } from "../controllers/adminController.js";
import authMiddleware, { adminAuthMiddleware } from "../middleware/authMiddleware.js";
import {
  validateAdminLogin,
  validateAdminRegistration
} from "../middleware/validation.js";

const router = express.Router();

router.post("/register", adminAuthMiddleware, validateAdminRegistration, registerAdmin);
router.post("/login", validateAdminLogin, loginAdmin);
router.get("/me", authMiddleware, getMe);

export default router;
