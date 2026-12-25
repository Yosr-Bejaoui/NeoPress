import express from "express";
import {
  registerAdmin,
  loginAdmin,
  getMe,
  listAdmins,
  updateAdminStatus,
  deleteAdmin,
} from "../controllers/adminController.js";
import { adminAuthMiddleware } from "../middleware/authMiddleware.js";
import { loginLimiter } from "../middleware/rateLimiter.js";
import {
  validateAdminLogin,
  validateAdminRegistration,
} from "../middleware/validation.js";

const router = express.Router();

router.post("/login", loginLimiter, validateAdminLogin, loginAdmin);
router.get("/me", adminAuthMiddleware, getMe);
router.post("/register", adminAuthMiddleware, validateAdminRegistration, registerAdmin);
router.get("/admins", adminAuthMiddleware, listAdmins);
router.patch("/admins/:id/status", adminAuthMiddleware, updateAdminStatus);
router.delete("/admins/:id", adminAuthMiddleware, deleteAdmin);

export default router;
