import { Router } from "express";
import bcrypt from "bcrypt";
import User from "../models/User.js";
import jwt from "jsonwebtoken";
import jwtSecret from "../config/jwt.js";

const router = Router();

router.post("/register", async (req, res) => {
  const { name, password } = req.body ?? {};
  const email = typeof req.body?.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";

  if (typeof name !== "string" || !name.trim() || !email || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Name, email, and password are required." });
  }
  if (password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters." });
  }

  try {
    const existingUser = await User.findOne({ email }).select("_id").lean();
    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists. Please log in instead.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email, passwordHash });

    return res.status(201).json({
      message: "Account created.",
      user: { _id: user._id, name: user.name, email: user.email },
    });
  } catch (error) {
    if (error.code === 11000 || error.keyPattern?.email) {
      return res.status(409).json({
        message: "An account with this email already exists. Please log in instead.",
      });
    }
    console.error("Could not register account:", error.message);
    return res.status(500).json({ message: "Unable to create account." });
  }
});

router.post("/login", async (req, res) => {
  const { password } = req.body ?? {};
  const email = typeof req.body?.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";

  if (!email || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  try {
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const token = jwt.sign(
      { userId: user._id, role: user.role },
      jwtSecret,
      { expiresIn: "1d" }
    );

    return res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error("Could not log in:", error.message);
    return res.status(500).json({ message: "Unable to log in right now." });
  }
});

export default router;
