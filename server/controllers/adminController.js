import mongoose from "mongoose";
import Admin from "../models/Admin.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const toSafeUser = (adminDoc) => ({
  _id: adminDoc._id,
  id: String(adminDoc._id),
  fullName: adminDoc.fullName,
  email: adminDoc.email,
  role: adminDoc.role,
  isActive: adminDoc.isActive !== false,
  createdAt: adminDoc.createdAt,
});

export const registerAdmin = async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    const existingAdmin = await Admin.findOne({ email });
    if (existingAdmin) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const newAdmin = new Admin({ fullName, email, password });
    await newAdmin.save();

    return res.status(201).json({
      message: "Admin registered successfully",
      user: toSafeUser(newAdmin),
    });
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
};

export const loginAdmin = async (req, res) => {
  try {
    const { email, identifier, password } = req.body || {};
    const loginId = String(email || identifier || "").trim().toLowerCase();
    const plainPassword = typeof password === "string" ? password : "";

    if (!loginId || !plainPassword) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const admin = await Admin.findOne({ email: loginId });
    if (!admin || admin.isActive === false) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(plainPassword, admin.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ message: "Server authentication is not configured" });
    }

    const token = jwt.sign({ id: admin._id, role: admin.role }, jwtSecret, {
      expiresIn: "7d",
    });

    return res.status(200).json({ token, user: toSafeUser(admin) });
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
};

export const getMe = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const admin = await Admin.findById(userId).select("-password");
    if (!admin || admin.isActive === false) {
      return res.status(401).json({ message: "Account is inactive or no longer exists" });
    }

    return res.status(200).json({ user: toSafeUser(admin) });
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
};

export const listAdmins = async (req, res) => {
  try {
    const admins = await Admin.find({})
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      success: true,
      admins: admins.map(toSafeUser),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load admins" });
  }
};

export const updateAdminStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid admin ID" });
    }
    if (typeof req.body?.isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "isActive must be a boolean" });
    }

    const nextActive = req.body.isActive;
    if (String(req.user?.id) === String(id) && !nextActive) {
      return res.status(400).json({
        success: false,
        message: "You cannot deactivate your own account",
      });
    }

    if (!nextActive) {
      const activeCount = await Admin.countDocuments({ isActive: { $ne: false } });
      if (activeCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "At least one active admin account is required",
        });
      }
    }

    const updated = await Admin.findByIdAndUpdate(
      id,
      { $set: { isActive: nextActive } },
      { new: true }
    ).select("-password");

    if (!updated) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    return res.json({ success: true, user: toSafeUser(updated) });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to update admin status" });
  }
};

export const deleteAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid admin ID" });
    }

    if (String(req.user?.id) === String(id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot delete your own account",
      });
    }

    const target = await Admin.findById(id).select("isActive");
    if (!target) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    if (target.isActive !== false) {
      const activeCount = await Admin.countDocuments({ isActive: { $ne: false } });
      if (activeCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "At least one active admin account is required",
        });
      }
    }

    await Admin.findByIdAndDelete(id);
    return res.json({ success: true, deletedId: id });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to delete admin" });
  }
};

export default {
  registerAdmin,
  loginAdmin,
  getMe,
  listAdmins,
  updateAdminStatus,
  deleteAdmin,
};
