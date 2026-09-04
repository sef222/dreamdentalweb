import sql from "../../utils/sql.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { logAudit } from "../../utils/auth-helper.js";

function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

// Rate limiting tracking map
const loginAttempts = new Map();
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_FAILED_ATTEMPTS = 5;

function isRateLimited(key) {
  const now = Date.now();
  const record = loginAttempts.get(key);
  if (!record) return false;
  if (now - record.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    loginAttempts.delete(key);
    return false;
  }
  return record.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(key) {
  const now = Date.now();
  const record = loginAttempts.get(key);
  if (!record || now - record.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAttempt: now });
  } else {
    record.count += 1;
  }
}

function clearFailedAttempts(key) {
  loginAttempts.delete(key);
}

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "unknown";
    const { email, password } = await request.json();
    if (!email || !password)
      return Response.json(
        { error: "Email and password required" },
        { status: 400 },
      );

    const rateKey = `${ip}:${email.toLowerCase()}`;
    if (isRateLimited(rateKey) || isRateLimited(ip)) {
      return Response.json(
        { error: "Too many failed login attempts. Please wait 5 minutes." },
        { status: 429 },
      );
    }

    const users = await sql`
      SELECT u.*, r.name as role_name FROM dental_users u
      LEFT JOIN dental_roles r ON u.role_id = r.id
      WHERE u.email = ${email.toLowerCase()} AND u.is_active = true
    `;
    if (!users.length) {
      recordFailedAttempt(rateKey);
      recordFailedAttempt(ip);
      return Response.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }

    const user = users[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      recordFailedAttempt(rateKey);
      recordFailedAttempt(ip);
      return Response.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }

    clearFailedAttempts(rateKey);
    clearFailedAttempts(ip);

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000 * 30); // 30 days
    const ua = request.headers.get("user-agent") || "";

    await sql`
      INSERT INTO dental_sessions (user_id, token, expires_at, ip_address, user_agent)
      VALUES (${user.id}, ${token}, ${expiresAt}, ${ip}, ${ua})
    `;
    await sql`UPDATE dental_users SET last_login = NOW() WHERE id = ${user.id}`;

    const permissions = await sql`
      SELECT p.key FROM dental_role_permissions rp
      JOIN dental_permissions p ON rp.permission_id = p.id
      WHERE rp.role_id = ${user.role_id}
    `;

    await logAudit(user.id, "LOGIN", "user", user.id, null, null, request);

    const response = Response.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role_name: user.role_name,
        role_id: user.role_id,
        permissions: permissions.map((p) => p.key),
      },
    });

    response.headers.set(
      "Set-Cookie",
      `dental_session=${token}; HttpOnly; Path=/; Max-Age=2592000; SameSite=Strict`
    );

    return response;
  } catch (e) {
    console.error("Login error:", e);
    return Response.json({ error: "Login failed" }, { status: 500 });
  }
}
