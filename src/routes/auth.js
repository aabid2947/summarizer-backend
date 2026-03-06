/**
 * @module routes/auth
 * @description Authentication endpoints (signup, login)
 *
 * POST /auth/signup - Create new user account
 * POST /auth/login  - Authenticate user and return JWT
 */

const { Router } = require("express");
const rateLimiter = require("../middleware/rateLimiter");
const { hashPassword, verifyPassword } = require("../utils/password");
const { generateToken } = require("../utils/jwt");
const userService = require("../services/userService");

const router = Router();

/**
 * POST /auth/signup
 * Create a new user account
 */
router.post("/signup", rateLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    // Check if user already exists
    const existingUser = await userService.getUserByEmail(email.toLowerCase());
    if (existingUser) {
      return res.status(409).json({ error: "Email already registered" });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const user = await userService.createUser({
      email: email.toLowerCase(),
      passwordHash,
    });

    // Generate JWT token
    const token = generateToken({
      userId: user.id,
      email: user.email,
    });

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        plan: user.plan_id,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /auth/login
 * Authenticate user and return JWT
 */
router.post("/login", rateLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Find user
    const user = await userService.getUserByEmail(email.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Verify password
    const isValidPassword = await verifyPassword(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Generate JWT token
    const token = generateToken({
      userId: user.id,
      email: user.email,
    });

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        plan: user.plan_id,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
