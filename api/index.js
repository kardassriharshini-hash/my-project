var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// scripts/.vercel-entry.temp.ts
var vercel_entry_temp_exports = {};
__export(vercel_entry_temp_exports, {
  default: () => vercel_entry_temp_default
});
module.exports = __toCommonJS(vercel_entry_temp_exports);

// server/src/app.ts
var import_express12 = __toESM(require("express"));
var import_cors = __toESM(require("cors"));
var import_helmet = __toESM(require("helmet"));
var import_cookie_parser = __toESM(require("cookie-parser"));
var import_express_rate_limit = __toESM(require("express-rate-limit"));
var import_path = __toESM(require("path"));
var import_fs = __toESM(require("fs"));

// server/src/config/env.ts
var import_dotenv = __toESM(require("dotenv"));
import_dotenv.default.config();
var jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set and at least 16 characters long in production.");
  }
}
var env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT || "4000", 10),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret: jwtSecret || "dev-insecure-change-me-call-reminder-secret-key",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  telephonyWebhookSecret: process.env.TELEPHONY_WEBHOOK_SECRET || "",
  isProd: process.env.NODE_ENV === "production"
};

// server/src/middleware/errorHandler.ts
var import_client = require("@prisma/client");
var AppError = class extends Error {
  statusCode;
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
};
function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message });
    return;
  }
  if (err instanceof import_client.Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : "field";
      res.status(409).json({ message: `A record with this ${target} already exists.` });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({ message: "Requested record was not found." });
      return;
    }
    if (err.code === "P2003") {
      res.status(400).json({ message: "Invalid related record reference." });
      return;
    }
  }
  if (err.message === "Invalid file type") {
    res.status(400).json({ message: "Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed." });
    return;
  }
  console.error("[API Error]", err);
  res.status(err.statusCode || 500).json({
    message: err.statusCode && err.statusCode < 500 ? err.message : "An unexpected server error occurred."
  });
}

// server/src/routes/auth.routes.ts
var import_express = require("express");
var import_bcryptjs = __toESM(require("bcryptjs"));
var import_zod = require("zod");
var import_client4 = require("@prisma/client");

// server/src/config/prisma.ts
var import_client2 = require("@prisma/client");
var globalForPrisma = globalThis;
var prisma = globalForPrisma.prisma ?? new import_client2.PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]
});
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// server/src/middleware/auth.ts
var import_jsonwebtoken = __toESM(require("jsonwebtoken"));
var import_client3 = require("@prisma/client");
function signAuthToken(user) {
  return import_jsonwebtoken.default.sign(
    { sub: user.id, role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}
async function authenticate(req, res, next) {
  try {
    let token;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.cr_token) {
      token = req.cookies.cr_token;
    }
    if (!token) {
      res.status(401).json({ message: "Authentication required. Please log in." });
      return;
    }
    const decoded = import_jsonwebtoken.default.verify(token, env.jwtSecret);
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        employee: {
          select: { id: true, employeeCode: true, isActive: true }
        }
      }
    });
    if (!user || !user.isActive) {
      res.status(401).json({ message: "Account is inactive or no longer exists." });
      return;
    }
    if (user.role === import_client3.UserRole.EMPLOYEE && user.employee && !user.employee.isActive) {
      res.status(403).json({ message: "Your employee account has been deactivated. Contact Admin." });
      return;
    }
    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      employeeId: user.employee?.id ?? null,
      employeeCode: user.employee?.employeeCode ?? null
    };
    next();
  } catch (err) {
    res.status(401).json({ message: "Invalid or expired session. Please log in again." });
  }
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ message: "You do not have permission to access this resource." });
      return;
    }
    next();
  };
}

// server/src/middleware/validate.ts
function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        message: "Validation failed.",
        errors: result.error.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message
        }))
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

// server/src/utils/phone.ts
function normalizeMobile(raw) {
  if (raw === null || raw === void 0) return null;
  const str = String(raw).trim();
  if (!str) return null;
  let cleaned = str;
  if (/^\d+(\.\d+)?[eE]\+?\d+$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) {
      cleaned = Math.round(num).toString();
    }
  }
  const hasPlus = cleaned.startsWith("+");
  const digits = cleaned.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return hasPlus && digits.length > 10 ? `+${digits}` : digits;
}
function isValidMobile(normalized) {
  if (!normalized) return false;
  const digits = normalized.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

// server/src/routes/auth.routes.ts
var router = (0, import_express.Router)();
var loginSchema = import_zod.z.object({
  email: import_zod.z.string().email("Please enter a valid email address."),
  password: import_zod.z.string().min(1, "Password is required.")
});
var registerSchema = import_zod.z.object({
  fullName: import_zod.z.string().trim().min(2, "Full name is required.").max(120),
  email: import_zod.z.string().trim().email("Please enter a valid email address."),
  phone: import_zod.z.string().trim().min(10, "Enter a valid mobile number.").max(20),
  department: import_zod.z.string().trim().max(80).optional(),
  designation: import_zod.z.string().trim().max(80).optional(),
  password: import_zod.z.string().min(8, "Password must be at least 8 characters long.").max(128)
});
var changePasswordSchema = import_zod.z.object({
  currentPassword: import_zod.z.string().min(1, "Current password is required."),
  newPassword: import_zod.z.string().min(8, "New password must be at least 8 characters long.").max(128)
});
function setAuthCookie(res, token) {
  res.cookie("cr_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1e3,
    path: "/"
  });
}
router.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const { password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        employee: { select: { id: true, employeeCode: true, department: true, designation: true, isActive: true } }
      }
    });
    if (!user) {
      const reg = await prisma.employeeRegistration.findUnique({ where: { email } });
      if (reg?.status === import_client4.RegistrationStatus.PENDING) {
        throw new AppError(403, "Your registration is pending Admin approval. Please wait for Abhi to approve your account.");
      }
      if (reg?.status === import_client4.RegistrationStatus.REJECTED) {
        throw new AppError(403, `Your registration was rejected.${reg.rejectionReason ? ` Reason: ${reg.rejectionReason}` : ""}`);
      }
      throw new AppError(401, "Invalid email or password.");
    }
    const match = await import_bcryptjs.default.compare(password, user.passwordHash);
    if (!match) {
      throw new AppError(401, "Invalid email or password.");
    }
    if (!user.isActive || user.employee && !user.employee.isActive) {
      throw new AppError(403, "Your account is currently deactivated. Please contact Admin.");
    }
    const token = signAuthToken(user);
    setAuthCookie(res, token);
    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        employeeId: user.employee?.id ?? null,
        employeeCode: user.employee?.employeeCode ?? null,
        department: user.employee?.department ?? null,
        designation: user.employee?.designation ?? null
      }
    });
  } catch (err) {
    next(err);
  }
});
router.post("/register", validateBody(registerSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const normalizedPhone = normalizeMobile(req.body.phone);
    if (!isValidMobile(normalizedPhone)) {
      throw new AppError(400, "Please enter a valid 10 to 15 digit mobile number.");
    }
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new AppError(409, "An account with this email already exists.");
    }
    const existingReg = await prisma.employeeRegistration.findUnique({ where: { email } });
    if (existingReg) {
      if (existingReg.status === import_client4.RegistrationStatus.PENDING) {
        throw new AppError(409, "A registration request with this email is already pending Admin approval.");
      }
      if (existingReg.status === import_client4.RegistrationStatus.APPROVED) {
        throw new AppError(409, "This email has already been approved. Please log in.");
      }
      const passwordHash2 = await import_bcryptjs.default.hash(req.body.password, 12);
      const updated = await prisma.employeeRegistration.update({
        where: { id: existingReg.id },
        data: {
          fullName: req.body.fullName,
          phone: normalizedPhone,
          department: req.body.department || "Sales",
          designation: req.body.designation || "Property Advisor",
          passwordHash: passwordHash2,
          status: import_client4.RegistrationStatus.PENDING,
          rejectionReason: null,
          reviewedAt: null,
          reviewedById: null
        },
        select: { id: true, fullName: true, email: true, status: true, createdAt: true }
      });
      res.status(201).json({
        message: "Registration resubmitted and is pending Admin approval.",
        registration: updated
      });
      return;
    }
    const passwordHash = await import_bcryptjs.default.hash(req.body.password, 12);
    const registration = await prisma.employeeRegistration.create({
      data: {
        fullName: req.body.fullName,
        email,
        phone: normalizedPhone,
        department: req.body.department || "Sales",
        designation: req.body.designation || "Property Advisor",
        passwordHash,
        status: import_client4.RegistrationStatus.PENDING
      },
      select: { id: true, fullName: true, email: true, phone: true, status: true, createdAt: true }
    });
    const admins = await prisma.user.findMany({
      where: { role: import_client4.UserRole.ADMIN, isActive: true },
      select: { id: true }
    });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: import_client4.NotificationType.REGISTRATION_REQUEST,
          title: "New Employee Registration",
          message: `${registration.fullName} (${registration.email}) requested access and is awaiting approval.`,
          linkUrl: "/admin/approvals",
          entityType: "REGISTRATION",
          entityId: registration.id
        }))
      });
    }
    res.status(201).json({
      message: "Registration submitted successfully. Your account will be active once Admin approves it.",
      registration
    });
  } catch (err) {
    next(err);
  }
});
router.post("/logout", (_req, res) => {
  res.clearCookie("cr_token", { path: "/" });
  res.json({ message: "Logged out successfully." });
});
router.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        employee: {
          select: { id: true, employeeCode: true, department: true, designation: true, isActive: true, joinedAt: true }
        }
      }
    });
    if (!user) throw new AppError(404, "User not found.");
    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        employeeId: user.employee?.id ?? null,
        employeeCode: user.employee?.employeeCode ?? null,
        department: user.employee?.department ?? null,
        designation: user.employee?.designation ?? null
      }
    });
  } catch (err) {
    next(err);
  }
});
router.patch("/profile", authenticate, async (req, res, next) => {
  try {
    const schema = import_zod.z.object({
      fullName: import_zod.z.string().trim().min(2).max(120).optional(),
      phone: import_zod.z.string().trim().max(20).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "Invalid profile data.");
    let phone = parsed.data.phone;
    if (phone !== void 0 && phone.length > 0) {
      const normalized = normalizeMobile(phone);
      if (!isValidMobile(normalized)) throw new AppError(400, "Please enter a valid phone number.");
      phone = normalized;
    }
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...parsed.data.fullName ? { fullName: parsed.data.fullName } : {},
        ...phone !== void 0 ? { phone } : {}
      },
      select: { id: true, fullName: true, email: true, phone: true, role: true }
    });
    res.json({ message: "Profile updated.", user: updated });
  } catch (err) {
    next(err);
  }
});
router.post("/change-password", authenticate, validateBody(changePasswordSchema), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw new AppError(404, "User not found.");
    const ok = await import_bcryptjs.default.compare(req.body.currentPassword, user.passwordHash);
    if (!ok) throw new AppError(400, "Current password is incorrect.");
    const passwordHash = await import_bcryptjs.default.hash(req.body.newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash }
    });
    res.json({ message: "Password updated successfully." });
  } catch (err) {
    next(err);
  }
});
var auth_routes_default = router;

// server/src/routes/admin.routes.ts
var import_express2 = require("express");
var import_bcryptjs2 = __toESM(require("bcryptjs"));
var import_zod2 = require("zod");
var import_client5 = require("@prisma/client");

// server/src/utils/idGenerator.ts
async function generateNextCustomerCode(db) {
  const latest = await db.customer.findFirst({
    orderBy: { createdAt: "desc" },
    select: { customerCode: true }
  });
  let maxNum = 0;
  if (latest?.customerCode) {
    const match = latest.customerCode.match(/(\d+)$/);
    if (match) maxNum = parseInt(match[1], 10);
  }
  const total = await db.customer.count();
  const next = Math.max(maxNum, total) + 1;
  return `CUST-${String(next).padStart(5, "0")}`;
}
async function getNextCustomerSequence(db) {
  const rows = await db.customer.findMany({
    select: { customerCode: true }
  });
  let maxNum = 0;
  for (const r of rows) {
    const match = r.customerCode.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}
function formatCustomerCode(seq) {
  return `CUST-${String(seq).padStart(5, "0")}`;
}
async function generateNextEmployeeCode(db) {
  const rows = await db.employee.findMany({
    select: { employeeCode: true }
  });
  let maxNum = 0;
  for (const r of rows) {
    const match = r.employeeCode.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `EMP-${String(maxNum + 1).padStart(4, "0")}`;
}

// server/src/routes/admin.routes.ts
var router2 = (0, import_express2.Router)();
router2.use(authenticate, requireRole(import_client5.UserRole.ADMIN));
var createEmployeeSchema = import_zod2.z.object({
  fullName: import_zod2.z.string().trim().min(2).max(120),
  email: import_zod2.z.string().trim().email(),
  phone: import_zod2.z.string().trim().min(10).max(20),
  department: import_zod2.z.string().trim().max(80).default("Sales"),
  designation: import_zod2.z.string().trim().max(80).default("Property Advisor"),
  password: import_zod2.z.string().min(8).max(128)
});
var updateEmployeeSchema = import_zod2.z.object({
  fullName: import_zod2.z.string().trim().min(2).max(120).optional(),
  phone: import_zod2.z.string().trim().max(20).optional(),
  department: import_zod2.z.string().trim().max(80).optional(),
  designation: import_zod2.z.string().trim().max(80).optional(),
  isActive: import_zod2.z.boolean().optional(),
  newPassword: import_zod2.z.string().min(8).max(128).optional()
});
var rejectSchema = import_zod2.z.object({
  reason: import_zod2.z.string().trim().max(300).optional()
});
router2.get("/registrations", async (req, res, next) => {
  try {
    const statusParam = String(req.query.status || "ALL").toUpperCase();
    const where = statusParam === "PENDING" || statusParam === "APPROVED" || statusParam === "REJECTED" ? { status: statusParam } : {};
    const registrations = await prisma.employeeRegistration.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        department: true,
        designation: true,
        status: true,
        rejectionReason: true,
        reviewedAt: true,
        createdAt: true,
        reviewedBy: { select: { fullName: true } }
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });
    res.json({ registrations });
  } catch (err) {
    next(err);
  }
});
router2.post("/registrations/:id/approve", async (req, res, next) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const reg = await tx.employeeRegistration.findUnique({ where: { id: req.params.id } });
      if (!reg) throw new AppError(404, "Registration request not found.");
      if (reg.status !== import_client5.RegistrationStatus.PENDING) {
        throw new AppError(400, `Registration is already ${reg.status}.`);
      }
      const existingUser = await tx.user.findUnique({ where: { email: reg.email } });
      if (existingUser) {
        throw new AppError(409, "A user with this email already exists.");
      }
      const employeeCode = await generateNextEmployeeCode(tx);
      const user = await tx.user.create({
        data: {
          fullName: reg.fullName,
          email: reg.email,
          phone: reg.phone,
          passwordHash: reg.passwordHash,
          role: import_client5.UserRole.EMPLOYEE,
          isActive: true
        }
      });
      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          employeeCode,
          department: reg.department,
          designation: reg.designation,
          isActive: true
        }
      });
      await tx.employeeRegistration.update({
        where: { id: reg.id },
        data: {
          status: import_client5.RegistrationStatus.APPROVED,
          reviewedById: req.user.id,
          reviewedAt: /* @__PURE__ */ new Date()
        }
      });
      await tx.notification.create({
        data: {
          userId: user.id,
          type: import_client5.NotificationType.REGISTRATION_APPROVED,
          title: "Account Approved",
          message: `Welcome to CALL REMINDER, ${user.fullName}! Your account (${employeeCode}) is now active.`,
          linkUrl: "/dashboard"
        }
      });
      return { user: { id: user.id, fullName: user.fullName, email: user.email }, employee };
    });
    res.json({
      message: `${result.user.fullName} approved and activated as ${result.employee.employeeCode}.`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});
router2.post("/registrations/:id/reject", validateBody(rejectSchema), async (req, res, next) => {
  try {
    const reg = await prisma.employeeRegistration.findUnique({ where: { id: req.params.id } });
    if (!reg) throw new AppError(404, "Registration request not found.");
    if (reg.status !== import_client5.RegistrationStatus.PENDING) {
      throw new AppError(400, `Registration is already ${reg.status}.`);
    }
    const updated = await prisma.employeeRegistration.update({
      where: { id: reg.id },
      data: {
        status: import_client5.RegistrationStatus.REJECTED,
        rejectionReason: req.body.reason || "Not approved by Admin",
        reviewedById: req.user.id,
        reviewedAt: /* @__PURE__ */ new Date()
      },
      select: { id: true, fullName: true, email: true, status: true, rejectionReason: true }
    });
    res.json({ message: "Registration rejected.", registration: updated });
  } catch (err) {
    next(err);
  }
});
router2.get("/employees", async (req, res, next) => {
  try {
    const search = String(req.query.search || "").trim();
    const employees = await prisma.employee.findMany({
      where: search ? {
        OR: [
          { employeeCode: { contains: search, mode: "insensitive" } },
          { department: { contains: search, mode: "insensitive" } },
          { user: { fullName: { contains: search, mode: "insensitive" } } },
          { user: { email: { contains: search, mode: "insensitive" } } }
        ]
      } : void 0,
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true, createdAt: true } },
        _count: {
          select: {
            customers: true,
            calls: true,
            reminders: { where: { status: { in: ["PENDING", "OVERDUE"] } } }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    });
    res.json({
      employees: employees.map((e) => ({
        id: e.id,
        userId: e.userId,
        employeeCode: e.employeeCode,
        fullName: e.user.fullName,
        email: e.user.email,
        phone: e.user.phone,
        department: e.department,
        designation: e.designation,
        isActive: e.isActive && e.user.isActive,
        joinedAt: e.joinedAt,
        customerCount: e._count.customers,
        callCount: e._count.calls,
        openReminderCount: e._count.reminders
      }))
    });
  } catch (err) {
    next(err);
  }
});
router2.post("/employees", validateBody(createEmployeeSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const phone = normalizeMobile(req.body.phone);
    if (!isValidMobile(phone)) throw new AppError(400, "Please enter a valid mobile number.");
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new AppError(409, "A user with this email already exists.");
    const passwordHash = await import_bcryptjs2.default.hash(req.body.password, 12);
    const created = await prisma.$transaction(async (tx) => {
      const employeeCode = await generateNextEmployeeCode(tx);
      const user = await tx.user.create({
        data: {
          fullName: req.body.fullName,
          email,
          phone,
          passwordHash,
          role: import_client5.UserRole.EMPLOYEE,
          isActive: true
        }
      });
      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          employeeCode,
          department: req.body.department,
          designation: req.body.designation,
          isActive: true
        }
      });
      return { user, employee };
    });
    res.status(201).json({
      message: `Employee ${created.user.fullName} (${created.employee.employeeCode}) created.`,
      employee: {
        id: created.employee.id,
        userId: created.user.id,
        employeeCode: created.employee.employeeCode,
        fullName: created.user.fullName,
        email: created.user.email,
        phone: created.user.phone,
        department: created.employee.department,
        designation: created.employee.designation,
        isActive: created.employee.isActive
      }
    });
  } catch (err) {
    next(err);
  }
});
router2.patch("/employees/:id", validateBody(updateEmployeeSchema), async (req, res, next) => {
  try {
    const emp = await prisma.employee.findUnique({
      where: { id: req.params.id },
      include: { user: true }
    });
    if (!emp) throw new AppError(404, "Employee not found.");
    let phone = req.body.phone;
    if (phone !== void 0 && phone.length > 0) {
      const norm = normalizeMobile(phone);
      if (!isValidMobile(norm)) throw new AppError(400, "Please enter a valid mobile number.");
      phone = norm;
    }
    const passwordHash = req.body.newPassword ? await import_bcryptjs2.default.hash(req.body.newPassword, 12) : void 0;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: emp.userId },
        data: {
          ...req.body.fullName !== void 0 ? { fullName: req.body.fullName } : {},
          ...phone !== void 0 ? { phone } : {},
          ...req.body.isActive !== void 0 ? { isActive: req.body.isActive } : {},
          ...passwordHash ? { passwordHash } : {}
        }
      });
      await tx.employee.update({
        where: { id: emp.id },
        data: {
          ...req.body.department !== void 0 ? { department: req.body.department } : {},
          ...req.body.designation !== void 0 ? { designation: req.body.designation } : {},
          ...req.body.isActive !== void 0 ? { isActive: req.body.isActive } : {}
        }
      });
    });
    res.json({ message: "Employee updated successfully." });
  } catch (err) {
    next(err);
  }
});
var admin_routes_default = router2;

// server/src/routes/customers.routes.ts
var import_express3 = require("express");
var import_zod3 = require("zod");
var XLSX = __toESM(require("xlsx"));
var import_client7 = require("@prisma/client");

// server/src/utils/dates.ts
function getTodayDateString(date = /* @__PURE__ */ new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function getTimeString(date = /* @__PURE__ */ new Date()) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
function combineDateAndTime(dateStr, timeStr) {
  const cleanDate = dateStr.trim().slice(0, 10);
  const cleanTime = (timeStr || "09:00").trim().slice(0, 5);
  const [y, m, d] = cleanDate.split("-").map(Number);
  const [hh, mm] = cleanTime.split(":").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0, 0);
  if (Number.isNaN(dt.getTime())) {
    throw new Error("Invalid date or time value.");
  }
  return dt;
}
function startOfDay(date = /* @__PURE__ */ new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}
function endOfDay(date = /* @__PURE__ */ new Date()) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}
function parseBudgetAmount(raw) {
  if (raw === null || raw === void 0) return { amount: null, label: null };
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return { amount: raw, label: formatBudgetLabel(raw) };
  }
  const str = String(raw).trim();
  if (!str) return { amount: null, label: null };
  const lower = str.toLowerCase().replace(/[,₹\s]/g, "");
  let multiplier = 1;
  if (lower.includes("cr") || lower.includes("crore")) multiplier = 1e7;
  else if (lower.includes("lac") || lower.includes("lakh") || /\dl$/.test(lower)) multiplier = 1e5;
  else if (lower.includes("k") && !lower.includes("lakh")) multiplier = 1e3;
  const numMatch = lower.match(/\d+(\.\d+)?/);
  if (!numMatch) {
    return { amount: null, label: str };
  }
  const num = parseFloat(numMatch[0]) * multiplier;
  if (!Number.isFinite(num)) return { amount: null, label: str };
  return { amount: num, label: str };
}
function formatBudgetLabel(amount) {
  if (amount >= 1e7) return `\u20B9${(amount / 1e7).toFixed(2).replace(/\.00$/, "")} Cr`;
  if (amount >= 1e5) return `\u20B9${(amount / 1e5).toFixed(2).replace(/\.00$/, "")} L`;
  return `\u20B9${amount.toLocaleString("en-IN")}`;
}

// server/src/services/assignmentService.ts
var import_client6 = require("@prisma/client");
var CLOSED_STATUSES = [import_client6.CustomerStatus.CONVERTED, import_client6.CustomerStatus.NOT_INTERESTED];
async function pickBalancedEmployee(db = prisma) {
  const employees = await db.employee.findMany({
    where: {
      isActive: true,
      user: { isActive: true }
    },
    select: {
      id: true,
      userId: true,
      lastAutoAssignedAt: true,
      user: { select: { fullName: true } },
      _count: {
        select: {
          customers: {
            where: {
              status: { notIn: CLOSED_STATUSES }
            }
          }
        }
      }
    }
  });
  if (employees.length === 0) return null;
  employees.sort((a, b) => {
    const loadDiff = a._count.customers - b._count.customers;
    if (loadDiff !== 0) return loadDiff;
    const aTime = a.lastAutoAssignedAt ? a.lastAutoAssignedAt.getTime() : 0;
    const bTime = b.lastAutoAssignedAt ? b.lastAutoAssignedAt.getTime() : 0;
    return aTime - bTime;
  });
  const chosen = employees[0];
  return { id: chosen.id, userId: chosen.userId, fullName: chosen.user.fullName };
}
async function getWorkloadPool(db = prisma) {
  const employees = await db.employee.findMany({
    where: {
      isActive: true,
      user: { isActive: true }
    },
    select: {
      id: true,
      userId: true,
      lastAutoAssignedAt: true,
      user: { select: { fullName: true } },
      _count: {
        select: {
          customers: {
            where: { status: { notIn: CLOSED_STATUSES } }
          }
        }
      }
    }
  });
  return employees.map((e) => ({
    id: e.id,
    userId: e.userId,
    fullName: e.user.fullName,
    load: e._count.customers,
    lastAssigned: e.lastAutoAssignedAt ? e.lastAutoAssignedAt.getTime() : 0
  }));
}
function pickNextFromPool(pool, nowMs) {
  if (pool.length === 0) return null;
  pool.sort((a, b) => {
    if (a.load !== b.load) return a.load - b.load;
    return a.lastAssigned - b.lastAssigned;
  });
  const chosen = pool[0];
  chosen.load += 1;
  chosen.lastAssigned = nowMs;
  return chosen;
}
async function assignCustomerToEmployee(params) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id: params.customerId },
      select: { id: true, fullName: true, customerCode: true, assignedEmployeeId: true }
    });
    if (!customer) throw new AppError(404, "Customer not found.");
    const employee = await tx.employee.findUnique({
      where: { id: params.toEmployeeId },
      select: { id: true, userId: true, isActive: true, user: { select: { fullName: true, isActive: true } } }
    });
    if (!employee || !employee.isActive || !employee.user.isActive) {
      throw new AppError(400, "Selected employee is not active.");
    }
    const fromEmployeeId = customer.assignedEmployeeId;
    const updated = await tx.customer.update({
      where: { id: customer.id },
      data: { assignedEmployeeId: employee.id },
      include: {
        assignedEmployee: {
          select: { id: true, employeeCode: true, user: { select: { fullName: true, email: true } } }
        }
      }
    });
    if (params.method === import_client6.AssignmentMethod.AUTO) {
      await tx.employee.update({
        where: { id: employee.id },
        data: { lastAutoAssignedAt: /* @__PURE__ */ new Date() }
      });
    }
    const history = await tx.customerAssignment.create({
      data: {
        customerId: customer.id,
        fromEmployeeId,
        toEmployeeId: employee.id,
        assignedByUserId: params.assignedByUserId,
        method: params.method,
        reason: params.reason || (params.method === import_client6.AssignmentMethod.AUTO ? "Automatic workload distribution" : "Manual assignment")
      }
    });
    if (fromEmployeeId !== employee.id) {
      await tx.notification.create({
        data: {
          userId: employee.userId,
          type: import_client6.NotificationType.CUSTOMER_ASSIGNED,
          title: "Customer Assigned",
          message: `${customer.fullName} (${customer.customerCode}) has been assigned to you.`,
          linkUrl: `/customers/${customer.id}`,
          entityType: "CUSTOMER",
          entityId: customer.id
        }
      });
    }
    return { customer: updated, assignment: history };
  });
}
async function autoDistributeCustomers(params) {
  return prisma.$transaction(async (tx) => {
    const pool = await getWorkloadPool(tx);
    if (pool.length === 0) {
      throw new AppError(400, "No active employees available for automatic distribution.");
    }
    const where = {};
    if (params.customerIds && params.customerIds.length > 0) {
      where.id = { in: params.customerIds };
    } else if (params.onlyUnassigned !== false) {
      where.assignedEmployeeId = null;
    }
    const customers = await tx.customer.findMany({
      where,
      select: { id: true, fullName: true, customerCode: true, assignedEmployeeId: true },
      orderBy: { createdAt: "asc" }
    });
    if (customers.length === 0) {
      return { assignedCount: 0, distribution: [] };
    }
    const now = /* @__PURE__ */ new Date();
    const nowMs = now.getTime();
    const counts = /* @__PURE__ */ new Map();
    const assignmentRecords = [];
    for (let i = 0; i < customers.length; i++) {
      const cust = customers[i];
      const target = pickNextFromPool(pool, nowMs + i);
      if (!target) break;
      await tx.customer.update({
        where: { id: cust.id },
        data: { assignedEmployeeId: target.id }
      });
      assignmentRecords.push({
        customerId: cust.id,
        fromEmployeeId: cust.assignedEmployeeId,
        toEmployeeId: target.id,
        assignedByUserId: params.assignedByUserId,
        method: import_client6.AssignmentMethod.AUTO,
        reason: "Automatic equal workload distribution",
        assignedAt: now
      });
      const entry = counts.get(target.id) || { employeeId: target.id, fullName: target.fullName, userId: target.userId, count: 0 };
      entry.count += 1;
      counts.set(target.id, entry);
    }
    if (assignmentRecords.length > 0) {
      await tx.customerAssignment.createMany({ data: assignmentRecords });
    }
    const distribution = Array.from(counts.values());
    for (const d of distribution) {
      await tx.employee.update({
        where: { id: d.employeeId },
        data: { lastAutoAssignedAt: now }
      });
      await tx.notification.create({
        data: {
          userId: d.userId,
          type: import_client6.NotificationType.CUSTOMER_ASSIGNED,
          title: "New Customers Assigned",
          message: `${d.count} customer(s) were assigned to you via automatic workload distribution.`,
          linkUrl: "/customers",
          entityType: "BULK_ASSIGNMENT"
        }
      });
    }
    return {
      assignedCount: assignmentRecords.length,
      distribution: distribution.map(({ employeeId, fullName, count }) => ({ employeeId, fullName, count }))
    };
  });
}

// server/src/routes/customers.routes.ts
var router3 = (0, import_express3.Router)();
router3.use(authenticate);
var createCustomerSchema = import_zod3.z.object({
  fullName: import_zod3.z.string().trim().min(2, "Customer full name is required.").max(140),
  primaryMobile: import_zod3.z.string().trim().min(10, "Primary mobile number is required.").max(20),
  altMobile: import_zod3.z.string().trim().max(20).optional().nullable(),
  interestedPropertyType: import_zod3.z.string().trim().max(80).optional().nullable(),
  propertyLocation: import_zod3.z.string().trim().max(160).optional().nullable(),
  budget: import_zod3.z.union([import_zod3.z.number(), import_zod3.z.string()]).optional().nullable(),
  requirements: import_zod3.z.string().trim().max(1e3).optional().nullable(),
  assignedEmployeeId: import_zod3.z.string().trim().optional().nullable(),
  autoAssign: import_zod3.z.boolean().optional(),
  priority: import_zod3.z.nativeEnum(import_client7.CustomerPriority).optional(),
  status: import_zod3.z.nativeEnum(import_client7.CustomerStatus).optional(),
  nextFollowUpDate: import_zod3.z.string().trim().optional().nullable(),
  nextFollowUpTime: import_zod3.z.string().trim().optional().nullable(),
  additionalNotes: import_zod3.z.string().trim().max(2e3).optional().nullable()
});
var updateCustomerSchema = createCustomerSchema.partial();
var reassignSchema = import_zod3.z.object({
  toEmployeeId: import_zod3.z.string().min(1, "Please select an employee."),
  reason: import_zod3.z.string().trim().max(300).optional()
});
function buildScopeWhere(req) {
  if (req.user.role === import_client7.UserRole.ADMIN) return {};
  return { assignedEmployeeId: req.user.employeeId || "__none__" };
}
router3.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const limit = Math.min(100, Math.max(5, parseInt(String(req.query.limit || "20"), 10)));
    const search = String(req.query.search || "").trim();
    const status = String(req.query.status || "").trim().toUpperCase();
    const priority = String(req.query.priority || "").trim().toUpperCase();
    const propertyType = String(req.query.propertyType || "").trim();
    const location = String(req.query.location || "").trim();
    const employeeId = String(req.query.employeeId || "").trim();
    const followUp = String(req.query.followUp || "").trim().toLowerCase();
    const sortBy = String(req.query.sortBy || "createdAt");
    const sortOrder = String(req.query.sortOrder || "desc").toLowerCase() === "asc" ? "asc" : "desc";
    const where = { ...buildScopeWhere(req) };
    const andClauses = [];
    if (search) {
      andClauses.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { customerCode: { contains: search, mode: "insensitive" } },
          { primaryMobile: { contains: search.replace(/\D/g, "") || search } },
          { altMobile: { contains: search.replace(/\D/g, "") || search } },
          { propertyLocation: { contains: search, mode: "insensitive" } },
          { interestedPropertyType: { contains: search, mode: "insensitive" } }
        ]
      });
    }
    if (status && Object.values(import_client7.CustomerStatus).includes(status)) {
      andClauses.push({ status });
    }
    if (priority && Object.values(import_client7.CustomerPriority).includes(priority)) {
      andClauses.push({ priority });
    }
    if (propertyType) {
      andClauses.push({ interestedPropertyType: { equals: propertyType, mode: "insensitive" } });
    }
    if (location) {
      andClauses.push({ propertyLocation: { contains: location, mode: "insensitive" } });
    }
    if (req.user.role === import_client7.UserRole.ADMIN && employeeId) {
      if (employeeId === "unassigned") {
        andClauses.push({ assignedEmployeeId: null });
      } else {
        andClauses.push({ assignedEmployeeId: employeeId });
      }
    }
    if (followUp === "today") {
      andClauses.push({ nextFollowUpDate: { gte: startOfDay(), lte: endOfDay() } });
    } else if (followUp === "overdue") {
      andClauses.push({ nextFollowUpDate: { lt: startOfDay() } });
    } else if (followUp === "none") {
      andClauses.push({ nextFollowUpDate: null });
    }
    if (andClauses.length > 0) where.AND = andClauses;
    const allowedSort = {
      createdAt: { createdAt: sortOrder },
      updatedAt: { updatedAt: sortOrder },
      fullName: { fullName: sortOrder },
      budgetAmount: { budgetAmount: sortOrder },
      nextFollowUpDate: { nextFollowUpDate: sortOrder },
      lastContactDate: { lastContactDate: sortOrder },
      priority: { priority: sortOrder },
      aiScore: { aiScore: sortOrder }
    };
    const isAdmin = req.user.role === import_client7.UserRole.ADMIN;
    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        select: {
          id: true,
          customerCode: true,
          fullName: true,
          primaryMobile: true,
          altMobile: true,
          interestedPropertyType: true,
          propertyLocation: true,
          budgetAmount: true,
          budgetLabel: true,
          requirements: true,
          assignedEmployeeId: true,
          priority: true,
          aiScore: true,
          aiInterestLevel: true,
          aiSummary: true,
          status: true,
          lastContactDate: true,
          nextFollowUpDate: true,
          nextFollowUpTime: true,
          // Keep employee personal notes private in Admin list view
          additionalNotes: !isAdmin,
          createdAt: true,
          updatedAt: true,
          assignedEmployee: {
            select: {
              id: true,
              employeeCode: true,
              user: { select: { fullName: true } }
            }
          },
          _count: {
            select: {
              calls: true,
              reminders: { where: { status: { in: ["PENDING", "OVERDUE"] } } }
            }
          }
        },
        orderBy: allowedSort[sortBy] || { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit
      })
    ]);
    res.json({
      customers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    next(err);
  }
});
router3.get("/export", async (req, res, next) => {
  try {
    const format = String(req.query.format || "xlsx").toLowerCase() === "csv" ? "csv" : "xlsx";
    const isAdmin = req.user.role === import_client7.UserRole.ADMIN;
    const where = { ...buildScopeWhere(req) };
    const customers = await prisma.customer.findMany({
      where,
      include: {
        assignedEmployee: { select: { employeeCode: true, user: { select: { fullName: true } } } },
        _count: { select: { calls: true, reminders: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 1e4
    });
    const rows = customers.map((c) => ({
      "Customer ID": c.customerCode,
      "Full Name": c.fullName,
      "Primary Mobile": c.primaryMobile,
      "Alt Mobile": c.altMobile || "",
      "Property Type": c.interestedPropertyType || "",
      "Location": c.propertyLocation || "",
      "Budget": c.budgetLabel || (c.budgetAmount ? String(c.budgetAmount) : ""),
      "Requirements": c.requirements || "",
      "Assigned Employee": c.assignedEmployee?.user.fullName || "Unassigned",
      "Priority": c.priority,
      "AI Score": c.aiScore ?? "",
      "Status": c.status,
      "Last Contact": c.lastContactDate ? c.lastContactDate.toISOString().slice(0, 10) : "",
      "Next Follow-up Date": c.nextFollowUpDate ? getTodayDateString(c.nextFollowUpDate) : "",
      "Next Follow-up Time": c.nextFollowUpTime || "",
      "Total Calls": c._count.calls,
      ...isAdmin ? {} : { "Notes": c.additionalNotes || "" }
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Customers");
    const dateTag = getTodayDateString();
    if (format === "csv") {
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="call-reminder-customers-${dateTag}.csv"`);
      res.send(csv);
    } else {
      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="call-reminder-customers-${dateTag}.xlsx"`);
      res.send(buf);
    }
  } catch (err) {
    next(err);
  }
});
router3.get("/:id", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client7.UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({
      where: { id: req.params.id },
      include: {
        assignedEmployee: {
          select: { id: true, employeeCode: true, department: true, user: { select: { fullName: true, email: true, phone: true } } }
        },
        calls: {
          orderBy: { callDate: "desc" },
          select: {
            id: true,
            callDate: true,
            callTime: true,
            callDurationSeconds: true,
            callDirection: true,
            callStatus: true,
            // Respect privacy rule: Admin reports focus on outcomes/metrics rather than private call notes
            callNotes: !isAdmin,
            source: true,
            createdAt: true,
            employee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } }
          }
        },
        reminders: {
          orderBy: { scheduledAt: "desc" },
          select: {
            id: true,
            scheduledAt: true,
            scheduledDate: true,
            scheduledTime: true,
            reason: true,
            notes: !isAdmin,
            status: true,
            completedAt: true,
            missedAt: true,
            rescheduledFromId: true,
            createdAt: true,
            employee: { select: { id: true, user: { select: { fullName: true } } } }
          }
        },
        assignments: {
          orderBy: { assignedAt: "desc" },
          include: {
            fromEmployee: { select: { id: true, user: { select: { fullName: true } } } },
            toEmployee: { select: { id: true, user: { select: { fullName: true } } } },
            assignedBy: { select: { fullName: true, role: true } }
          }
        }
      }
    });
    if (!customer) throw new AppError(404, "Customer not found.");
    if (!isAdmin && customer.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You are not authorized to view this customer.");
    }
    res.json({
      customer: isAdmin ? { ...customer, additionalNotes: null } : customer,
      notesRedactedForAdmin: isAdmin
    });
  } catch (err) {
    next(err);
  }
});
router3.post("/", validateBody(createCustomerSchema), async (req, res, next) => {
  try {
    const primaryMobile = normalizeMobile(req.body.primaryMobile);
    if (!isValidMobile(primaryMobile)) {
      throw new AppError(400, "Please enter a valid 10 to 15 digit primary mobile number.");
    }
    let altMobile = null;
    if (req.body.altMobile) {
      altMobile = normalizeMobile(req.body.altMobile);
      if (!isValidMobile(altMobile)) {
        throw new AppError(400, "Alternative mobile number is invalid.");
      }
    }
    const existingDup = await prisma.customer.findUnique({
      where: { primaryMobile },
      select: { id: true, customerCode: true, fullName: true }
    });
    if (existingDup) {
      throw new AppError(
        409,
        `Duplicate mobile number: ${primaryMobile} already belongs to ${existingDup.fullName} (${existingDup.customerCode}).`
      );
    }
    const { amount: budgetAmount, label: budgetLabel } = parseBudgetAmount(req.body.budget);
    let targetEmployeeId = null;
    let assignMethod = import_client7.AssignmentMethod.MANUAL;
    if (req.user.role === import_client7.UserRole.EMPLOYEE) {
      if (!req.user.employeeId) throw new AppError(403, "Employee profile missing.");
      targetEmployeeId = req.user.employeeId;
    } else if (req.body.autoAssign) {
      const picked = await pickBalancedEmployee();
      targetEmployeeId = picked?.id ?? null;
      assignMethod = import_client7.AssignmentMethod.AUTO;
    } else if (req.body.assignedEmployeeId) {
      const emp = await prisma.employee.findUnique({ where: { id: req.body.assignedEmployeeId } });
      if (!emp || !emp.isActive) throw new AppError(400, "Selected employee is invalid or inactive.");
      targetEmployeeId = emp.id;
    }
    let nextFollowUpDate = null;
    const nextFollowUpTime = req.body.nextFollowUpTime || null;
    if (req.body.nextFollowUpDate) {
      nextFollowUpDate = combineDateAndTime(req.body.nextFollowUpDate, nextFollowUpTime || "10:00");
    }
    const customer = await prisma.$transaction(async (tx) => {
      const customerCode = await generateNextCustomerCode(tx);
      const created = await tx.customer.create({
        data: {
          customerCode,
          fullName: req.body.fullName,
          primaryMobile,
          altMobile,
          interestedPropertyType: req.body.interestedPropertyType || null,
          propertyLocation: req.body.propertyLocation || null,
          budgetAmount,
          budgetLabel,
          requirements: req.body.requirements || null,
          assignedEmployeeId: targetEmployeeId,
          createdByUserId: req.user.id,
          priority: req.body.priority || import_client7.CustomerPriority.MEDIUM,
          status: req.body.status || import_client7.CustomerStatus.NEW,
          nextFollowUpDate,
          nextFollowUpTime: nextFollowUpDate ? nextFollowUpTime || "10:00" : null,
          additionalNotes: req.body.additionalNotes || null
        },
        include: {
          assignedEmployee: {
            select: { id: true, userId: true, employeeCode: true, user: { select: { fullName: true } } }
          }
        }
      });
      if (targetEmployeeId) {
        await tx.customerAssignment.create({
          data: {
            customerId: created.id,
            toEmployeeId: targetEmployeeId,
            assignedByUserId: req.user.id,
            method: assignMethod,
            reason: assignMethod === import_client7.AssignmentMethod.AUTO ? "Auto-assigned on creation" : "Initial assignment on creation"
          }
        });
        if (assignMethod === import_client7.AssignmentMethod.AUTO) {
          await tx.employee.update({ where: { id: targetEmployeeId }, data: { lastAutoAssignedAt: /* @__PURE__ */ new Date() } });
        }
        if (req.user.role === import_client7.UserRole.ADMIN && created.assignedEmployee) {
          await tx.notification.create({
            data: {
              userId: created.assignedEmployee.userId,
              type: import_client7.NotificationType.CUSTOMER_ASSIGNED,
              title: "New Customer Assigned",
              message: `${created.fullName} (${created.customerCode}) was assigned to you.`,
              linkUrl: `/customers/${created.id}`,
              entityType: "CUSTOMER",
              entityId: created.id
            }
          });
        }
      }
      if (nextFollowUpDate && targetEmployeeId) {
        await tx.reminder.create({
          data: {
            customerId: created.id,
            employeeId: targetEmployeeId,
            scheduledAt: nextFollowUpDate,
            scheduledDate: req.body.nextFollowUpDate,
            scheduledTime: nextFollowUpTime || "10:00",
            reason: "Initial follow-up call",
            notes: req.body.requirements || null
          }
        });
      }
      return created;
    });
    res.status(201).json({ message: "Customer created successfully.", customer });
  } catch (err) {
    next(err);
  }
});
router3.patch("/:id", validateBody(updateCustomerSchema), async (req, res, next) => {
  try {
    const existing = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, "Customer not found.");
    if (req.user.role !== import_client7.UserRole.ADMIN && existing.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You are not authorized to edit this customer.");
    }
    const data = {};
    if (req.body.fullName !== void 0) data.fullName = req.body.fullName;
    if (req.body.primaryMobile !== void 0) {
      const norm = normalizeMobile(req.body.primaryMobile);
      if (!isValidMobile(norm)) throw new AppError(400, "Primary mobile number is invalid.");
      if (norm !== existing.primaryMobile) {
        const dup = await prisma.customer.findUnique({ where: { primaryMobile: norm } });
        if (dup) throw new AppError(409, `Duplicate mobile number: already assigned to ${dup.fullName} (${dup.customerCode}).`);
      }
      data.primaryMobile = norm;
    }
    if (req.body.altMobile !== void 0) {
      if (!req.body.altMobile) {
        data.altMobile = null;
      } else {
        const norm = normalizeMobile(req.body.altMobile);
        if (!isValidMobile(norm)) throw new AppError(400, "Alternative mobile number is invalid.");
        data.altMobile = norm;
      }
    }
    if (req.body.interestedPropertyType !== void 0) data.interestedPropertyType = req.body.interestedPropertyType || null;
    if (req.body.propertyLocation !== void 0) data.propertyLocation = req.body.propertyLocation || null;
    if (req.body.budget !== void 0) {
      const { amount, label } = parseBudgetAmount(req.body.budget);
      data.budgetAmount = amount;
      data.budgetLabel = label;
    }
    if (req.body.requirements !== void 0) data.requirements = req.body.requirements || null;
    if (req.body.priority !== void 0) data.priority = req.body.priority;
    if (req.body.status !== void 0) data.status = req.body.status;
    if (req.body.additionalNotes !== void 0 && req.user.role !== import_client7.UserRole.ADMIN) {
      data.additionalNotes = req.body.additionalNotes || null;
    }
    if (req.body.nextFollowUpDate !== void 0) {
      if (!req.body.nextFollowUpDate) {
        data.nextFollowUpDate = null;
        data.nextFollowUpTime = null;
      } else {
        const t = req.body.nextFollowUpTime || existing.nextFollowUpTime || "10:00";
        data.nextFollowUpDate = combineDateAndTime(req.body.nextFollowUpDate, t);
        data.nextFollowUpTime = t;
      }
    } else if (req.body.nextFollowUpTime !== void 0) {
      data.nextFollowUpTime = req.body.nextFollowUpTime || null;
    }
    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data,
      include: {
        assignedEmployee: {
          select: { id: true, employeeCode: true, user: { select: { fullName: true } } }
        }
      }
    });
    res.json({ message: "Customer updated successfully.", customer: updated });
  } catch (err) {
    next(err);
  }
});
router3.post("/:id/reassign", validateBody(reassignSchema), async (req, res, next) => {
  try {
    if (req.user.role !== import_client7.UserRole.ADMIN) {
      throw new AppError(403, "Only Admin can reassign customers.");
    }
    const result = await assignCustomerToEmployee({
      customerId: req.params.id,
      toEmployeeId: req.body.toEmployeeId,
      assignedByUserId: req.user.id,
      method: import_client7.AssignmentMethod.MANUAL,
      reason: req.body.reason
    });
    res.json({ message: "Customer reassigned successfully.", ...result });
  } catch (err) {
    next(err);
  }
});
router3.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, "Customer not found.");
    if (req.user.role !== import_client7.UserRole.ADMIN && existing.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You are not authorized to delete this customer.");
    }
    await prisma.customer.delete({ where: { id: existing.id } });
    res.json({ message: `Customer ${existing.customerCode} deleted successfully.` });
  } catch (err) {
    next(err);
  }
});
var customers_routes_default = router3;

// server/src/routes/import.routes.ts
var import_express4 = require("express");
var import_multer = __toESM(require("multer"));
var XLSX2 = __toESM(require("xlsx"));
var import_client8 = require("@prisma/client");
var router4 = (0, import_express4.Router)();
router4.use(authenticate);
var upload = (0, import_multer.default)({
  storage: import_multer.default.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  // 15 MB
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    if (name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".csv")) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type"));
    }
  }
});
var HEADER_ALIASES = {
  fullName: ["full name", "name", "customer name", "client name", "lead name", "buyer name", "fullname"],
  primaryMobile: ["mobile", "phone", "primary mobile", "primary number", "phone number", "mobile number", "contact", "contact number", "whatsapp", "cell"],
  altMobile: ["alt mobile", "alternative mobile", "secondary phone", "secondary mobile", "alt phone", "alternate number", "other phone"],
  interestedPropertyType: ["property type", "interested property type", "type", "category", "unit type", "bhk", "configuration"],
  propertyLocation: ["location", "property location", "area", "city", "locality", "preferred location", "project"],
  budget: ["budget", "customer budget", "price range", "max budget", "amount"],
  requirements: ["requirements", "customer requirements", "requirement", "preference", "preferences", "details"],
  priority: ["priority", "customer priority", "lead priority"],
  status: ["status", "customer status", "lead status"],
  additionalNotes: ["notes", "additional notes", "remarks", "comment", "comments", "description"]
};
function autoDetectMapping(headers) {
  const mapping = {};
  const usedHeaders = /* @__PURE__ */ new Set();
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const lower = h.trim().toLowerCase().replace(/[_-]+/g, " ");
      if (aliases.includes(lower) || aliases.some((a) => lower.includes(a))) {
        mapping[field] = h;
        usedHeaders.add(h);
        break;
      }
    }
  }
  return mapping;
}
function parseSpreadsheet(buffer) {
  const wb = XLSX2.read(buffer, { type: "buffer", raw: false });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) throw new AppError(400, "The uploaded file has no sheets.");
  const ws = wb.Sheets[firstSheet];
  const rows = XLSX2.utils.sheet_to_json(ws, { defval: "" });
  if (rows.length === 0) throw new AppError(400, "The uploaded file contains no data rows.");
  const headers = Object.keys(rows[0]);
  return { headers, rows };
}
function mapPriority(raw) {
  const s = String(raw || "").trim().toUpperCase();
  if (s === "HIGH" || s === "HOT") return import_client8.CustomerPriority.HIGH;
  if (s === "LOW" || s === "COLD") return import_client8.CustomerPriority.LOW;
  return import_client8.CustomerPriority.MEDIUM;
}
function mapStatus(raw) {
  const s = String(raw || "").trim().toUpperCase().replace(/\s+/g, "_");
  if (Object.values(import_client8.CustomerStatus).includes(s)) return s;
  if (s === "INTERESTED") return import_client8.CustomerStatus.BUY;
  if (s === "CALLBACK") return import_client8.CustomerStatus.CALLBACK_REQUESTED;
  return import_client8.CustomerStatus.NEW;
}
router4.post("/preview", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.");
    const { headers, rows } = parseSpreadsheet(req.file.buffer);
    const suggestedMapping = autoDetectMapping(headers);
    res.json({
      fileName: req.file.originalname,
      totalRows: rows.length,
      headers,
      suggestedMapping,
      sampleRows: rows.slice(0, 10)
    });
  } catch (err) {
    next(err);
  }
});
router4.post("/validate", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "File is required for validation.");
    const mapping = JSON.parse(String(req.body.mapping || "{}"));
    if (!mapping.fullName || !mapping.primaryMobile) {
      throw new AppError(400, "Please map both Full Name and Primary Mobile columns.");
    }
    const { rows } = parseSpreadsheet(req.file.buffer);
    const seenInFile = /* @__PURE__ */ new Set();
    const candidateMobiles = [];
    for (const row of rows) {
      const m = normalizeMobile(row[mapping.primaryMobile]);
      if (isValidMobile(m)) candidateMobiles.push(m);
    }
    const existingMobiles = /* @__PURE__ */ new Set();
    const chunkSize = 2e3;
    for (let i = 0; i < candidateMobiles.length; i += chunkSize) {
      const chunk = candidateMobiles.slice(i, i + chunkSize);
      const found = await prisma.customer.findMany({
        where: { primaryMobile: { in: chunk } },
        select: { primaryMobile: true }
      });
      for (const f of found) existingMobiles.add(f.primaryMobile);
    }
    let validCount = 0;
    let duplicateInFileCount = 0;
    let duplicateInDbCount = 0;
    let invalidCount = 0;
    const issues = [];
    const previewValid = [];
    rows.forEach((row, idx) => {
      const rowNumber = idx + 2;
      const fullName = String(row[mapping.fullName] ?? "").trim();
      const rawMobile = String(row[mapping.primaryMobile] ?? "").trim();
      const normMobile = normalizeMobile(rawMobile);
      if (!fullName || fullName.length < 2) {
        invalidCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName || "(empty)", mobile: rawMobile, reason: "Missing or invalid name" });
        return;
      }
      if (!isValidMobile(normMobile)) {
        invalidCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName, mobile: rawMobile || "(empty)", reason: "Invalid mobile number (must be 10-15 digits)" });
        return;
      }
      if (seenInFile.has(normMobile)) {
        duplicateInFileCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName, mobile: normMobile, reason: "Duplicate mobile number within uploaded file" });
        return;
      }
      seenInFile.add(normMobile);
      if (existingMobiles.has(normMobile)) {
        duplicateInDbCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName, mobile: normMobile, reason: "Mobile number already exists in database" });
        return;
      }
      validCount += 1;
      if (previewValid.length < 15) {
        previewValid.push({
          rowNumber: String(rowNumber),
          fullName,
          primaryMobile: normMobile,
          propertyType: mapping.interestedPropertyType ? String(row[mapping.interestedPropertyType] ?? "").trim() : "",
          location: mapping.propertyLocation ? String(row[mapping.propertyLocation] ?? "").trim() : "",
          budget: mapping.budget ? String(row[mapping.budget] ?? "").trim() : ""
        });
      }
    });
    res.json({
      totalRows: rows.length,
      validCount,
      duplicateInFileCount,
      duplicateInDbCount,
      invalidCount,
      issues,
      previewValid
    });
  } catch (err) {
    next(err);
  }
});
router4.post("/confirm", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "File is required for import.");
    const mapping = JSON.parse(String(req.body.mapping || "{}"));
    const assignmentMode = String(req.body.assignmentMode || "self");
    const targetEmployeeId = req.body.assignedEmployeeId ? String(req.body.assignedEmployeeId) : null;
    if (!mapping.fullName || !mapping.primaryMobile) {
      throw new AppError(400, "Please map both Full Name and Primary Mobile columns.");
    }
    const { rows } = parseSpreadsheet(req.file.buffer);
    const isAdmin = req.user.role === import_client8.UserRole.ADMIN;
    const candidateMobiles = rows.map((r) => normalizeMobile(r[mapping.primaryMobile])).filter((m) => isValidMobile(m));
    const existingMobiles = /* @__PURE__ */ new Set();
    for (let i = 0; i < candidateMobiles.length; i += 2e3) {
      const found = await prisma.customer.findMany({
        where: { primaryMobile: { in: candidateMobiles.slice(i, i + 2e3) } },
        select: { primaryMobile: true }
      });
      for (const f of found) existingMobiles.add(f.primaryMobile);
    }
    const pool = isAdmin && assignmentMode === "auto" ? await getWorkloadPool() : [];
    const now = /* @__PURE__ */ new Date();
    const nowMs = now.getTime();
    let seq = await getNextCustomerSequence(prisma);
    const seenInFile = /* @__PURE__ */ new Set();
    const toCreate = [];
    const assignmentLogs = [];
    let skippedDuplicates = 0;
    let failedInvalid = 0;
    rows.forEach((row, idx) => {
      const fullName = String(row[mapping.fullName] ?? "").trim();
      const normMobile = normalizeMobile(row[mapping.primaryMobile]);
      if (!fullName || fullName.length < 2 || !isValidMobile(normMobile)) {
        failedInvalid += 1;
        return;
      }
      if (seenInFile.has(normMobile) || existingMobiles.has(normMobile)) {
        skippedDuplicates += 1;
        return;
      }
      seenInFile.add(normMobile);
      const altRaw = mapping.altMobile ? normalizeMobile(row[mapping.altMobile]) : null;
      const altMobile = isValidMobile(altRaw) ? altRaw : null;
      const { amount: budgetAmount, label: budgetLabel } = mapping.budget ? parseBudgetAmount(row[mapping.budget]) : { amount: null, label: null };
      let empId = null;
      let assignMethod = import_client8.AssignmentMethod.MANUAL;
      if (!isAdmin) {
        empId = req.user.employeeId;
      } else if (assignmentMode === "auto" && pool.length > 0) {
        const picked = pickNextFromPool(pool, nowMs + idx);
        empId = picked?.id ?? null;
        assignMethod = import_client8.AssignmentMethod.AUTO;
      } else if (assignmentMode === "employee" && targetEmployeeId) {
        empId = targetEmployeeId;
      }
      toCreate.push({
        customerCode: formatCustomerCode(seq++),
        fullName,
        primaryMobile: normMobile,
        altMobile,
        interestedPropertyType: mapping.interestedPropertyType ? String(row[mapping.interestedPropertyType] ?? "").trim() || null : null,
        propertyLocation: mapping.propertyLocation ? String(row[mapping.propertyLocation] ?? "").trim() || null : null,
        budgetAmount,
        budgetLabel,
        requirements: mapping.requirements ? String(row[mapping.requirements] ?? "").trim() || null : null,
        assignedEmployeeId: empId,
        createdByUserId: req.user.id,
        priority: mapping.priority ? mapPriority(row[mapping.priority]) : import_client8.CustomerPriority.MEDIUM,
        status: mapping.status ? mapStatus(row[mapping.status]) : import_client8.CustomerStatus.NEW,
        additionalNotes: mapping.additionalNotes ? String(row[mapping.additionalNotes] ?? "").trim() || null : null
      });
      if (empId) {
        assignmentLogs.push({ primaryMobile: normMobile, toEmployeeId: empId, method: assignMethod });
      }
    });
    let insertedCount = 0;
    const batchSize = 500;
    for (let i = 0; i < toCreate.length; i += batchSize) {
      const batch = toCreate.slice(i, i + batchSize);
      const resInsert = await prisma.customer.createMany({
        data: batch,
        skipDuplicates: true
      });
      insertedCount += resInsert.count;
    }
    if (assignmentLogs.length > 0) {
      const createdMobiles = assignmentLogs.map((a) => a.primaryMobile);
      const idByMobile = /* @__PURE__ */ new Map();
      for (let i = 0; i < createdMobiles.length; i += 2e3) {
        const found = await prisma.customer.findMany({
          where: { primaryMobile: { in: createdMobiles.slice(i, i + 2e3) } },
          select: { id: true, primaryMobile: true }
        });
        for (const f of found) idByMobile.set(f.primaryMobile, f.id);
      }
      const historyBatch = [];
      for (const a of assignmentLogs) {
        const customerId = idByMobile.get(a.primaryMobile);
        if (!customerId) continue;
        historyBatch.push({
          customerId,
          toEmployeeId: a.toEmployeeId,
          assignedByUserId: req.user.id,
          method: a.method,
          reason: "Bulk Excel/CSV import",
          assignedAt: now
        });
      }
      for (let i = 0; i < historyBatch.length; i += batchSize) {
        await prisma.customerAssignment.createMany({ data: historyBatch.slice(i, i + batchSize) });
      }
    }
    res.status(201).json({
      message: `Import complete: ${insertedCount} customer(s) added.`,
      summary: {
        totalRows: rows.length,
        successCount: insertedCount,
        duplicateCount: skippedDuplicates,
        invalidCount: failedInvalid,
        failedCount: skippedDuplicates + failedInvalid
      }
    });
  } catch (err) {
    next(err);
  }
});
router4.get("/template", (_req, res) => {
  const sample = [
    {
      "Full Name": "Example Buyer",
      "Primary Mobile": "9876543210",
      "Alt Mobile": "",
      "Property Type": "Apartment",
      "Location": "Whitefield",
      "Budget": "85 Lakh",
      "Requirements": "3 BHK ready to move",
      "Priority": "HIGH",
      "Notes": "Sample row - replace with your real customer records"
    }
  ];
  const ws = XLSX2.utils.json_to_sheet(sample);
  const wb = XLSX2.utils.book_new();
  XLSX2.utils.book_append_sheet(wb, ws, "Customers");
  const buf = XLSX2.write(wb, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="call-reminder-import-template.xlsx"');
  res.send(buf);
});
var import_routes_default = router4;

// server/src/routes/calls.routes.ts
var import_express5 = require("express");
var import_zod4 = require("zod");
var import_client9 = require("@prisma/client");
var router5 = (0, import_express5.Router)();
var createCallSchema = import_zod4.z.object({
  customerId: import_zod4.z.string().min(1, "Customer is required."),
  callDate: import_zod4.z.string().optional(),
  callTime: import_zod4.z.string().optional(),
  callDurationSeconds: import_zod4.z.number().int().min(0).max(86400).optional().nullable(),
  callDirection: import_zod4.z.nativeEnum(import_client9.CallDirection).default(import_client9.CallDirection.OUTBOUND),
  callStatus: import_zod4.z.nativeEnum(import_client9.CallStatus),
  callNotes: import_zod4.z.string().trim().max(2e3).optional().nullable(),
  // Optional next follow-up reminder scheduled during call logging
  nextFollowUpDate: import_zod4.z.string().trim().optional().nullable(),
  nextFollowUpTime: import_zod4.z.string().trim().optional().nullable(),
  nextFollowUpReason: import_zod4.z.string().trim().max(300).optional().nullable(),
  // Optional reminder being completed by this call
  completeReminderId: import_zod4.z.string().optional().nullable()
});
router5.post("/telephony-webhook", async (req, res, next) => {
  try {
    if (!env.telephonyWebhookSecret) {
      res.status(503).json({
        message: "Telephony webhook integration is not configured. Set TELEPHONY_WEBHOOK_SECRET in server environment."
      });
      return;
    }
    const secret = String(req.headers["x-telephony-secret"] || "");
    if (secret !== env.telephonyWebhookSecret) {
      res.status(401).json({ message: "Invalid telephony webhook secret." });
      return;
    }
    const schema = import_zod4.z.object({
      externalCallId: import_zod4.z.string().min(1),
      customerMobile: import_zod4.z.string().min(10),
      employeeCode: import_zod4.z.string().optional(),
      callDirection: import_zod4.z.nativeEnum(import_client9.CallDirection).default(import_client9.CallDirection.OUTBOUND),
      callDurationSeconds: import_zod4.z.number().int().min(0).optional(),
      callStatus: import_zod4.z.nativeEnum(import_client9.CallStatus).default(import_client9.CallStatus.CALLBACK_REQUESTED),
      startedAt: import_zod4.z.string().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "Invalid telephony payload.");
    const norm = normalizeMobile(parsed.data.customerMobile);
    if (!norm) throw new AppError(400, "Invalid customer mobile number.");
    const customer = await prisma.customer.findUnique({ where: { primaryMobile: norm } });
    if (!customer) throw new AppError(404, "No matching customer found for this phone number.");
    let employeeId = customer.assignedEmployeeId;
    if (parsed.data.employeeCode) {
      const emp = await prisma.employee.findUnique({ where: { employeeCode: parsed.data.employeeCode } });
      if (emp) employeeId = emp.id;
    }
    if (!employeeId) throw new AppError(400, "No employee assigned to record this call.");
    const callDt = parsed.data.startedAt ? new Date(parsed.data.startedAt) : /* @__PURE__ */ new Date();
    const record = await prisma.callHistory.create({
      data: {
        customerId: customer.id,
        employeeId,
        callDate: callDt,
        callTime: getTimeString(callDt),
        callDurationSeconds: parsed.data.callDurationSeconds ?? null,
        callDirection: parsed.data.callDirection,
        callStatus: parsed.data.callStatus,
        source: import_client9.CallSource.TELEPHONY_WEBHOOK,
        externalCallId: parsed.data.externalCallId
      }
    });
    await prisma.customer.update({
      where: { id: customer.id },
      data: { lastContactDate: callDt }
    });
    res.status(201).json({ message: "Telephony call record stored.", call: record });
  } catch (err) {
    next(err);
  }
});
router5.use(authenticate);
router5.get("/", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client9.UserRole.ADMIN;
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const limit = Math.min(100, Math.max(5, parseInt(String(req.query.limit || "20"), 10)));
    const status = String(req.query.status || "").trim().toUpperCase();
    const search = String(req.query.search || "").trim();
    const dateFilter = String(req.query.date || "").trim();
    const employeeId = String(req.query.employeeId || "").trim();
    const where = {};
    if (!isAdmin) {
      where.employeeId = req.user.employeeId || "__none__";
    } else if (employeeId) {
      where.employeeId = employeeId;
    }
    if (status && Object.values(import_client9.CallStatus).includes(status)) {
      where.callStatus = status;
    }
    if (dateFilter === "today") {
      where.callDate = { gte: startOfDay(), lte: endOfDay() };
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      const d = /* @__PURE__ */ new Date(`${dateFilter}T00:00:00`);
      where.callDate = { gte: startOfDay(d), lte: endOfDay(d) };
    }
    if (search) {
      where.customer = {
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { primaryMobile: { contains: search.replace(/\D/g, "") || search } },
          { customerCode: { contains: search, mode: "insensitive" } }
        ]
      };
    }
    const [total, calls] = await Promise.all([
      prisma.callHistory.count({ where }),
      prisma.callHistory.findMany({
        where,
        select: {
          id: true,
          callDate: true,
          callTime: true,
          callDurationSeconds: true,
          callDirection: true,
          callStatus: true,
          // Strictly omit employee call notes when Admin accesses reports
          callNotes: !isAdmin,
          source: true,
          createdAt: true,
          customer: {
            select: {
              id: true,
              customerCode: true,
              fullName: true,
              primaryMobile: true,
              priority: true,
              status: true
            }
          },
          employee: {
            select: {
              id: true,
              employeeCode: true,
              user: { select: { fullName: true } }
            }
          }
        },
        orderBy: [{ callDate: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit
      })
    ]);
    res.json({
      calls,
      notesRedactedForAdmin: isAdmin,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    next(err);
  }
});
router5.post("/", validateBody(createCallSchema), async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client9.UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.body.customerId } });
    if (!customer) throw new AppError(404, "Customer not found.");
    if (!isAdmin && customer.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You can only log calls for your assigned customers.");
    }
    const employeeId = req.user.employeeId || customer.assignedEmployeeId;
    if (!employeeId) {
      throw new AppError(400, "Assign an employee to this customer before logging calls.");
    }
    const now = /* @__PURE__ */ new Date();
    const callDateStr = req.body.callDate || getTodayDateString(now);
    const callTimeStr = req.body.callTime || getTimeString(now);
    const callDate = combineDateAndTime(callDateStr, callTimeStr);
    const statusMap = {
      [import_client9.CallStatus.BUY]: import_client9.CustomerStatus.BUY,
      [import_client9.CallStatus.HOLD]: import_client9.CustomerStatus.HOLD,
      [import_client9.CallStatus.NOT_INTERESTED]: import_client9.CustomerStatus.NOT_INTERESTED,
      [import_client9.CallStatus.NO_RESPONSE]: import_client9.CustomerStatus.NO_RESPONSE,
      [import_client9.CallStatus.CALLBACK_REQUESTED]: import_client9.CustomerStatus.CALLBACK_REQUESTED
    };
    const result = await prisma.$transaction(async (tx) => {
      const call = await tx.callHistory.create({
        data: {
          customerId: customer.id,
          employeeId,
          callDate,
          callTime: callTimeStr,
          callDurationSeconds: req.body.callDurationSeconds ?? null,
          callDirection: req.body.callDirection,
          callStatus: req.body.callStatus,
          callNotes: req.body.callNotes || null,
          source: import_client9.CallSource.MANUAL
        },
        include: {
          customer: { select: { id: true, customerCode: true, fullName: true, primaryMobile: true } },
          employee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } }
        }
      });
      if (req.body.completeReminderId) {
        await tx.reminder.updateMany({
          where: {
            id: req.body.completeReminderId,
            customerId: customer.id,
            status: { in: [import_client9.ReminderStatus.PENDING, import_client9.ReminderStatus.OVERDUE] }
          },
          data: {
            status: import_client9.ReminderStatus.COMPLETED,
            completedAt: now
          }
        });
      }
      let nextReminder = null;
      const updateCustomerData = {
        lastContactDate: callDate,
        status: customer.status === import_client9.CustomerStatus.CONVERTED ? import_client9.CustomerStatus.CONVERTED : statusMap[req.body.callStatus]
      };
      if (req.body.nextFollowUpDate) {
        const nextTime = req.body.nextFollowUpTime || "10:00";
        const nextAt = combineDateAndTime(req.body.nextFollowUpDate, nextTime);
        nextReminder = await tx.reminder.create({
          data: {
            customerId: customer.id,
            employeeId,
            scheduledAt: nextAt,
            scheduledDate: req.body.nextFollowUpDate,
            scheduledTime: nextTime,
            reason: req.body.nextFollowUpReason || `Follow-up after ${req.body.callStatus.replace(/_/g, " ")}`,
            notes: req.body.callNotes || null,
            status: import_client9.ReminderStatus.PENDING
          }
        });
        updateCustomerData.nextFollowUpDate = nextAt;
        updateCustomerData.nextFollowUpTime = nextTime;
      }
      await tx.customer.update({
        where: { id: customer.id },
        data: updateCustomerData
      });
      return { call, nextReminder };
    });
    res.status(201).json({
      message: result.nextReminder ? "Call recorded and next follow-up reminder scheduled." : "Call recorded successfully.",
      ...result
    });
  } catch (err) {
    next(err);
  }
});
router5.patch("/:id", async (req, res, next) => {
  try {
    const schema = import_zod4.z.object({
      callStatus: import_zod4.z.nativeEnum(import_client9.CallStatus).optional(),
      callNotes: import_zod4.z.string().trim().max(2e3).optional().nullable(),
      callDurationSeconds: import_zod4.z.number().int().min(0).max(86400).optional().nullable()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "Invalid update payload.");
    const existing = await prisma.callHistory.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, "Call record not found.");
    if (req.user.role !== import_client9.UserRole.ADMIN && existing.employeeId !== req.user.employeeId) {
      throw new AppError(403, "You can only update your own call records.");
    }
    const updated = await prisma.callHistory.update({
      where: { id: existing.id },
      data: {
        ...parsed.data.callStatus ? { callStatus: parsed.data.callStatus } : {},
        ...parsed.data.callDurationSeconds !== void 0 ? { callDurationSeconds: parsed.data.callDurationSeconds } : {},
        ...parsed.data.callNotes !== void 0 && req.user.role !== import_client9.UserRole.ADMIN ? { callNotes: parsed.data.callNotes } : {}
      }
    });
    res.json({ message: "Call record updated.", call: updated });
  } catch (err) {
    next(err);
  }
});
var calls_routes_default = router5;

// server/src/routes/reminders.routes.ts
var import_express6 = require("express");
var import_zod5 = require("zod");
var import_client11 = require("@prisma/client");

// server/src/services/reminderService.ts
var import_client10 = require("@prisma/client");
var sweepRunning = false;
async function runReminderSweep() {
  if (sweepRunning) {
    return { markedOverdue: 0, approachingNotified: 0, dueNotified: 0 };
  }
  sweepRunning = true;
  try {
    const now = /* @__PURE__ */ new Date();
    const soonWindow = new Date(now.getTime() + 15 * 60 * 1e3);
    const dueGraceWindow = new Date(now.getTime() - 2 * 60 * 1e3);
    let markedOverdue = 0;
    let approachingNotified = 0;
    let dueNotified = 0;
    const overdueList = await prisma.reminder.findMany({
      where: {
        status: import_client10.ReminderStatus.PENDING,
        scheduledAt: { lt: dueGraceWindow }
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryMobile: true } },
        employee: { select: { id: true, userId: true } }
      },
      take: 500
    });
    for (const r of overdueList) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: {
          status: import_client10.ReminderStatus.OVERDUE,
          missedAt: r.missedAt ?? now,
          notifiedOverdueAt: r.notifiedOverdueAt ?? now
        }
      });
      if (!r.notifiedOverdueAt) {
        await prisma.notification.create({
          data: {
            userId: r.employee.userId,
            type: import_client10.NotificationType.REMINDER_OVERDUE,
            title: `Overdue Follow-up: ${r.customer.fullName}`,
            message: `Follow-up scheduled for ${r.scheduledDate} at ${r.scheduledTime} is overdue (${r.reason}).`,
            linkUrl: `/customers/${r.customer.id}`,
            entityType: "REMINDER",
            entityId: r.id
          }
        });
      }
      markedOverdue += 1;
    }
    const dueNow = await prisma.reminder.findMany({
      where: {
        status: import_client10.ReminderStatus.PENDING,
        scheduledAt: { gte: dueGraceWindow, lte: now },
        notifiedDueAt: null
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryMobile: true } },
        employee: { select: { id: true, userId: true } }
      },
      take: 200
    });
    for (const r of dueNow) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: { notifiedDueAt: now }
      });
      await prisma.notification.create({
        data: {
          userId: r.employee.userId,
          type: import_client10.NotificationType.REMINDER_DUE,
          title: `Call Due Now: ${r.customer.fullName}`,
          message: `Scheduled call at ${r.scheduledTime} (${r.customer.primaryMobile}) \u2014 ${r.reason}`,
          linkUrl: `/customers/${r.customer.id}`,
          entityType: "REMINDER",
          entityId: r.id
        }
      });
      dueNotified += 1;
    }
    const approaching = await prisma.reminder.findMany({
      where: {
        status: import_client10.ReminderStatus.PENDING,
        scheduledAt: { gt: now, lte: soonWindow },
        notifiedApproachingAt: null
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryMobile: true } },
        employee: { select: { id: true, userId: true } }
      },
      take: 200
    });
    for (const r of approaching) {
      const minsLeft = Math.max(1, Math.round((r.scheduledAt.getTime() - now.getTime()) / 6e4));
      await prisma.reminder.update({
        where: { id: r.id },
        data: { notifiedApproachingAt: now }
      });
      await prisma.notification.create({
        data: {
          userId: r.employee.userId,
          type: import_client10.NotificationType.REMINDER_APPROACHING,
          title: `Upcoming Call in ${minsLeft} min`,
          message: `${r.customer.fullName} (${r.customer.primaryMobile}) at ${r.scheduledTime} \u2014 ${r.reason}`,
          linkUrl: `/customers/${r.customer.id}`,
          entityType: "REMINDER",
          entityId: r.id
        }
      });
      approachingNotified += 1;
    }
    return { markedOverdue, approachingNotified, dueNotified };
  } catch (err) {
    console.error("[ReminderSweep] Error:", err);
    return { markedOverdue: 0, approachingNotified: 0, dueNotified: 0 };
  } finally {
    sweepRunning = false;
  }
}
async function rescheduleReminder(params) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.reminder.findUnique({
      where: { id: params.reminderId },
      include: { customer: { select: { id: true, fullName: true } } }
    });
    if (!existing) throw new AppError(404, "Reminder not found.");
    if (!params.isAdmin && existing.employeeId !== params.actorEmployeeId) {
      throw new AppError(403, "You can only reschedule your own reminders.");
    }
    const scheduledAt = combineDateAndTime(params.newDate, params.newTime);
    await tx.reminder.update({
      where: { id: existing.id },
      data: {
        status: import_client10.ReminderStatus.RESCHEDULED
      }
    });
    const newReminder = await tx.reminder.create({
      data: {
        customerId: existing.customerId,
        employeeId: existing.employeeId,
        scheduledAt,
        scheduledDate: params.newDate,
        scheduledTime: params.newTime,
        reason: params.reason?.trim() || existing.reason,
        notes: params.notes !== void 0 ? params.notes.trim() || null : existing.notes,
        status: import_client10.ReminderStatus.PENDING,
        rescheduledFromId: existing.id
      },
      include: {
        customer: {
          select: { id: true, customerCode: true, fullName: true, primaryMobile: true, status: true, priority: true }
        },
        employee: {
          select: { id: true, employeeCode: true, user: { select: { fullName: true } } }
        }
      }
    });
    await tx.customer.update({
      where: { id: existing.customerId },
      data: {
        nextFollowUpDate: scheduledAt,
        nextFollowUpTime: params.newTime
      }
    });
    return newReminder;
  });
}

// server/src/routes/reminders.routes.ts
var router6 = (0, import_express6.Router)();
router6.use(authenticate);
var createReminderSchema = import_zod5.z.object({
  customerId: import_zod5.z.string().min(1, "Customer is required."),
  scheduledDate: import_zod5.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD."),
  scheduledTime: import_zod5.z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:mm."),
  reason: import_zod5.z.string().trim().min(2, "Follow-up reason is required.").max(300),
  notes: import_zod5.z.string().trim().max(1500).optional().nullable()
});
var rescheduleSchema = import_zod5.z.object({
  newDate: import_zod5.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD."),
  newTime: import_zod5.z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:mm."),
  reason: import_zod5.z.string().trim().max(300).optional(),
  notes: import_zod5.z.string().trim().max(1500).optional()
});
router6.get("/", async (req, res, next) => {
  try {
    await runReminderSweep();
    const isAdmin = req.user.role === import_client11.UserRole.ADMIN;
    const view = String(req.query.view || "all").toLowerCase();
    const employeeId = String(req.query.employeeId || "").trim();
    const todayStr = getTodayDateString();
    const where = {};
    if (!isAdmin) {
      where.employeeId = req.user.employeeId || "__none__";
    } else if (employeeId) {
      where.employeeId = employeeId;
    }
    if (view === "today") {
      where.scheduledDate = todayStr;
      where.status = { in: [import_client11.ReminderStatus.PENDING, import_client11.ReminderStatus.OVERDUE, import_client11.ReminderStatus.COMPLETED] };
    } else if (view === "upcoming") {
      where.scheduledDate = { gt: todayStr };
      where.status = import_client11.ReminderStatus.PENDING;
    } else if (view === "pending") {
      where.status = import_client11.ReminderStatus.PENDING;
    } else if (view === "completed") {
      where.status = import_client11.ReminderStatus.COMPLETED;
    } else if (view === "overdue") {
      where.status = { in: [import_client11.ReminderStatus.OVERDUE, import_client11.ReminderStatus.MISSED] };
    } else if (view === "rescheduled") {
      where.status = import_client11.ReminderStatus.RESCHEDULED;
    }
    const baseScope = !isAdmin ? { employeeId: req.user.employeeId || "__none__" } : employeeId ? { employeeId } : {};
    const [reminders, countsToday, countsUpcoming, countsPending, countsCompleted, countsOverdue] = await Promise.all([
      prisma.reminder.findMany({
        where,
        select: {
          id: true,
          scheduledAt: true,
          scheduledDate: true,
          scheduledTime: true,
          reason: true,
          notes: !isAdmin,
          status: true,
          completedAt: true,
          missedAt: true,
          rescheduledFromId: true,
          createdAt: true,
          customer: {
            select: {
              id: true,
              customerCode: true,
              fullName: true,
              primaryMobile: true,
              status: true,
              priority: true,
              interestedPropertyType: true,
              propertyLocation: true
            }
          },
          employee: {
            select: {
              id: true,
              employeeCode: true,
              user: { select: { fullName: true } }
            }
          }
        },
        orderBy: view === "completed" || view === "rescheduled" ? [{ updatedAt: "desc" }] : [{ scheduledAt: "asc" }],
        take: 250
      }),
      prisma.reminder.count({
        where: { ...baseScope, scheduledDate: todayStr, status: { in: [import_client11.ReminderStatus.PENDING, import_client11.ReminderStatus.OVERDUE] } }
      }),
      prisma.reminder.count({
        where: { ...baseScope, scheduledDate: { gt: todayStr }, status: import_client11.ReminderStatus.PENDING }
      }),
      prisma.reminder.count({ where: { ...baseScope, status: import_client11.ReminderStatus.PENDING } }),
      prisma.reminder.count({ where: { ...baseScope, status: import_client11.ReminderStatus.COMPLETED } }),
      prisma.reminder.count({ where: { ...baseScope, status: { in: [import_client11.ReminderStatus.OVERDUE, import_client11.ReminderStatus.MISSED] } } })
    ]);
    res.json({
      reminders,
      counts: {
        today: countsToday,
        upcoming: countsUpcoming,
        pending: countsPending,
        completed: countsCompleted,
        overdue: countsOverdue
      }
    });
  } catch (err) {
    next(err);
  }
});
router6.post("/", validateBody(createReminderSchema), async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client11.UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.body.customerId } });
    if (!customer) throw new AppError(404, "Customer not found.");
    if (!isAdmin && customer.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You can only schedule reminders for your assigned customers.");
    }
    const employeeId = req.user.employeeId || customer.assignedEmployeeId;
    if (!employeeId) throw new AppError(400, "Please assign an employee to this customer first.");
    const scheduledAt = combineDateAndTime(req.body.scheduledDate, req.body.scheduledTime);
    const reminder = await prisma.$transaction(async (tx) => {
      const created = await tx.reminder.create({
        data: {
          customerId: customer.id,
          employeeId,
          scheduledAt,
          scheduledDate: req.body.scheduledDate,
          scheduledTime: req.body.scheduledTime,
          reason: req.body.reason,
          notes: req.body.notes || null,
          status: import_client11.ReminderStatus.PENDING
        },
        include: {
          customer: {
            select: { id: true, customerCode: true, fullName: true, primaryMobile: true, status: true, priority: true }
          },
          employee: {
            select: { id: true, employeeCode: true, user: { select: { fullName: true } } }
          }
        }
      });
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          nextFollowUpDate: scheduledAt,
          nextFollowUpTime: req.body.scheduledTime
        }
      });
      return created;
    });
    res.status(201).json({ message: "Follow-up reminder scheduled.", reminder });
  } catch (err) {
    next(err);
  }
});
router6.post("/:id/complete", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client11.UserRole.ADMIN;
    const existing = await prisma.reminder.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, "Reminder not found.");
    if (!isAdmin && existing.employeeId !== req.user.employeeId) {
      throw new AppError(403, "You can only complete your own reminders.");
    }
    const updated = await prisma.reminder.update({
      where: { id: existing.id },
      data: {
        status: import_client11.ReminderStatus.COMPLETED,
        completedAt: /* @__PURE__ */ new Date()
      }
    });
    res.json({ message: "Reminder marked as completed.", reminder: updated });
  } catch (err) {
    next(err);
  }
});
router6.post("/:id/reschedule", validateBody(rescheduleSchema), async (req, res, next) => {
  try {
    const newReminder = await rescheduleReminder({
      reminderId: req.params.id,
      newDate: req.body.newDate,
      newTime: req.body.newTime,
      reason: req.body.reason,
      notes: req.body.notes,
      actorEmployeeId: req.user.employeeId,
      isAdmin: req.user.role === import_client11.UserRole.ADMIN
    });
    res.json({
      message: "Reminder rescheduled. Previous reminder preserved in history.",
      reminder: newReminder
    });
  } catch (err) {
    next(err);
  }
});
var reminders_routes_default = router6;

// server/src/routes/notifications.routes.ts
var import_express7 = require("express");
var router7 = (0, import_express7.Router)();
router7.use(authenticate);
router7.get("/", async (req, res, next) => {
  try {
    await runReminderSweep();
    const onlyUnread = String(req.query.unread || "false") === "true";
    const limit = Math.min(50, Math.max(5, parseInt(String(req.query.limit || "25"), 10)));
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId: req.user.id,
          ...onlyUnread ? { isRead: false } : {}
        },
        orderBy: { createdAt: "desc" },
        take: limit
      }),
      prisma.notification.count({
        where: { userId: req.user.id, isRead: false }
      })
    ]);
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});
router7.post("/:id/read", async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { isRead: true, readAt: /* @__PURE__ */ new Date() }
    });
    res.json({ message: "Notification marked as read." });
  } catch (err) {
    next(err);
  }
});
router7.post("/read-all", async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true, readAt: /* @__PURE__ */ new Date() }
    });
    res.json({ message: "All notifications marked as read." });
  } catch (err) {
    next(err);
  }
});
var notifications_routes_default = router7;

// server/src/routes/assignments.routes.ts
var import_express8 = require("express");
var import_zod6 = require("zod");
var import_client12 = require("@prisma/client");
var router8 = (0, import_express8.Router)();
router8.use(authenticate, requireRole(import_client12.UserRole.ADMIN));
var bulkManualSchema = import_zod6.z.object({
  customerIds: import_zod6.z.array(import_zod6.z.string().min(1)).min(1),
  toEmployeeId: import_zod6.z.string().min(1),
  reason: import_zod6.z.string().trim().max(300).optional()
});
var autoDistributeSchema = import_zod6.z.object({
  customerIds: import_zod6.z.array(import_zod6.z.string().min(1)).optional(),
  onlyUnassigned: import_zod6.z.boolean().default(true)
});
router8.get("/history", async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(10, parseInt(String(req.query.limit || "50"), 10)));
    const history = await prisma.customerAssignment.findMany({
      include: {
        customer: { select: { id: true, customerCode: true, fullName: true, primaryMobile: true } },
        fromEmployee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
        toEmployee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
        assignedBy: { select: { fullName: true, role: true } }
      },
      orderBy: { assignedAt: "desc" },
      take: limit
    });
    res.json({ history });
  } catch (err) {
    next(err);
  }
});
router8.get("/workloads", async (_req, res, next) => {
  try {
    const [employees, unassignedCount] = await Promise.all([
      prisma.employee.findMany({
        where: { isActive: true, user: { isActive: true } },
        select: {
          id: true,
          employeeCode: true,
          department: true,
          user: { select: { fullName: true, email: true } },
          _count: {
            select: {
              customers: true,
              reminders: { where: { status: { in: ["PENDING", "OVERDUE"] } } }
            }
          }
        },
        orderBy: { employeeCode: "asc" }
      }),
      prisma.customer.count({ where: { assignedEmployeeId: null } })
    ]);
    res.json({
      unassignedCount,
      employees: employees.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: e.user.fullName,
        email: e.user.email,
        department: e.department,
        totalCustomers: e._count.customers,
        openReminders: e._count.reminders
      }))
    });
  } catch (err) {
    next(err);
  }
});
router8.post("/manual", validateBody(bulkManualSchema), async (req, res, next) => {
  try {
    const results = [];
    for (const customerId of req.body.customerIds) {
      const r = await assignCustomerToEmployee({
        customerId,
        toEmployeeId: req.body.toEmployeeId,
        assignedByUserId: req.user.id,
        method: import_client12.AssignmentMethod.MANUAL,
        reason: req.body.reason
      });
      results.push(r.customer.id);
    }
    res.json({ message: `${results.length} customer(s) assigned successfully.`, count: results.length });
  } catch (err) {
    next(err);
  }
});
router8.post("/auto-distribute", validateBody(autoDistributeSchema), async (req, res, next) => {
  try {
    const result = await autoDistributeCustomers({
      customerIds: req.body.customerIds,
      onlyUnassigned: req.body.onlyUnassigned,
      assignedByUserId: req.user.id
    });
    res.json({
      message: result.assignedCount > 0 ? `Distributed ${result.assignedCount} customer(s) equally across active employees.` : "No matching customers available to distribute.",
      ...result
    });
  } catch (err) {
    next(err);
  }
});
var assignments_routes_default = router8;

// server/src/routes/analytics.routes.ts
var import_express9 = require("express");
var XLSX3 = __toESM(require("xlsx"));
var import_client14 = require("@prisma/client");

// server/src/services/analyticsService.ts
var import_client13 = require("@prisma/client");
async function getAdminOverview() {
  const todayStr = getTodayDateString();
  const todayStart = startOfDay();
  const todayEnd = endOfDay();
  const [
    totalEmployees,
    activeEmployees,
    pendingRegistrations,
    totalCustomers,
    unassignedCustomers,
    totalCalls,
    todayCalls,
    completedFollowUps,
    pendingFollowUps,
    overdueFollowUps,
    todayFollowUps,
    customerStatusGroups,
    callStatusGroups
  ] = await Promise.all([
    prisma.employee.count(),
    prisma.employee.count({ where: { isActive: true, user: { isActive: true } } }),
    prisma.employeeRegistration.count({ where: { status: import_client13.RegistrationStatus.PENDING } }),
    prisma.customer.count(),
    prisma.customer.count({ where: { assignedEmployeeId: null } }),
    prisma.callHistory.count(),
    prisma.callHistory.count({ where: { callDate: { gte: todayStart, lte: todayEnd } } }),
    prisma.reminder.count({ where: { status: import_client13.ReminderStatus.COMPLETED } }),
    prisma.reminder.count({ where: { status: import_client13.ReminderStatus.PENDING } }),
    prisma.reminder.count({ where: { status: { in: [import_client13.ReminderStatus.OVERDUE, import_client13.ReminderStatus.MISSED] } } }),
    prisma.reminder.count({ where: { scheduledDate: todayStr, status: { in: [import_client13.ReminderStatus.PENDING, import_client13.ReminderStatus.OVERDUE] } } }),
    prisma.customer.groupBy({ by: ["status"], _count: { id: true } }),
    prisma.callHistory.groupBy({ by: ["callStatus"], _count: { id: true } })
  ]);
  const statusMap = {};
  for (const g of customerStatusGroups) statusMap[g.status] = g._count.id;
  const buyCount = statusMap[import_client13.CustomerStatus.BUY] || 0;
  const convertedCount = statusMap[import_client13.CustomerStatus.CONVERTED] || 0;
  const holdCount = statusMap[import_client13.CustomerStatus.HOLD] || 0;
  const conversionRate = totalCustomers > 0 ? Number(((buyCount + convertedCount) / totalCustomers * 100).toFixed(1)) : 0;
  const callBreakdown = {};
  for (const g of callStatusGroups) callBreakdown[g.callStatus] = g._count.id;
  return {
    metrics: {
      totalEmployees,
      activeEmployees,
      pendingRegistrations,
      totalCustomers,
      unassignedCustomers,
      totalCalls,
      todayCalls,
      completedFollowUps,
      pendingFollowUps,
      overdueFollowUps,
      todayFollowUps,
      buyCustomers: buyCount,
      convertedCustomers: convertedCount,
      holdCustomers: holdCount,
      conversionRate
    },
    customerStatusBreakdown: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
    callStatusBreakdown: Object.entries(callBreakdown).map(([status, count]) => ({ status, count }))
  };
}
async function getEmployeePerformanceReport(range = "all") {
  let since;
  const now = /* @__PURE__ */ new Date();
  if (range === "daily") since = startOfDay(now);
  else if (range === "weekly") since = startOfDay(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1e3));
  else if (range === "monthly") since = startOfDay(new Date(now.getTime() - 29 * 24 * 60 * 60 * 1e3));
  const employees = await prisma.employee.findMany({
    select: {
      id: true,
      employeeCode: true,
      department: true,
      designation: true,
      isActive: true,
      user: { select: { fullName: true, email: true, phone: true } }
    },
    orderBy: { createdAt: "asc" }
  });
  const dateCallFilter = since ? { callDate: { gte: since } } : {};
  const dateRemFilter = since ? { scheduledAt: { gte: since } } : {};
  const rows = await Promise.all(
    employees.map(async (emp) => {
      const [
        assignedCustomers,
        buyCustomers,
        convertedCustomers,
        holdCustomers,
        totalCalls,
        completedFollowUps,
        pendingFollowUps,
        overdueFollowUps,
        rescheduledFollowUps
      ] = await Promise.all([
        prisma.customer.count({ where: { assignedEmployeeId: emp.id } }),
        prisma.customer.count({ where: { assignedEmployeeId: emp.id, status: import_client13.CustomerStatus.BUY } }),
        prisma.customer.count({ where: { assignedEmployeeId: emp.id, status: import_client13.CustomerStatus.CONVERTED } }),
        prisma.customer.count({ where: { assignedEmployeeId: emp.id, status: import_client13.CustomerStatus.HOLD } }),
        prisma.callHistory.count({ where: { employeeId: emp.id, ...dateCallFilter } }),
        prisma.reminder.count({ where: { employeeId: emp.id, status: import_client13.ReminderStatus.COMPLETED, ...dateRemFilter } }),
        prisma.reminder.count({ where: { employeeId: emp.id, status: import_client13.ReminderStatus.PENDING, ...dateRemFilter } }),
        prisma.reminder.count({
          where: { employeeId: emp.id, status: { in: [import_client13.ReminderStatus.OVERDUE, import_client13.ReminderStatus.MISSED] }, ...dateRemFilter }
        }),
        prisma.reminder.count({ where: { employeeId: emp.id, status: import_client13.ReminderStatus.RESCHEDULED, ...dateRemFilter } })
      ]);
      const conversionRate = assignedCustomers > 0 ? Number(((buyCustomers + convertedCustomers) / assignedCustomers * 100).toFixed(1)) : 0;
      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.user.fullName,
        email: emp.user.email,
        department: emp.department,
        designation: emp.designation,
        isActive: emp.isActive,
        assignedCustomers,
        totalCalls,
        completedFollowUps,
        pendingFollowUps,
        overdueFollowUps,
        rescheduledFollowUps,
        buyCustomers,
        convertedCustomers,
        holdCustomers,
        conversionRate
      };
    })
  );
  return rows;
}
async function getTrendReport(range = "weekly") {
  const days = range === "daily" ? 1 : range === "weekly" ? 7 : 30;
  const startDate = startOfDay(new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1e3));
  const [calls, reminders] = await Promise.all([
    prisma.callHistory.findMany({
      where: { callDate: { gte: startDate } },
      select: { callDate: true, callStatus: true }
    }),
    prisma.reminder.findMany({
      where: { scheduledAt: { gte: startDate } },
      select: { scheduledDate: true, status: true }
    })
  ]);
  const bucket = /* @__PURE__ */ new Map();
  for (let i = 0; i < days; i++) {
    const d = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1e3);
    const key = getTodayDateString(d);
    bucket.set(key, {
      date: key,
      totalCalls: 0,
      buyCalls: 0,
      holdCalls: 0,
      completedFollowUps: 0,
      overdueFollowUps: 0
    });
  }
  for (const c of calls) {
    const key = getTodayDateString(c.callDate);
    const item = bucket.get(key);
    if (!item) continue;
    item.totalCalls += 1;
    if (c.callStatus === import_client13.CallStatus.BUY) item.buyCalls += 1;
    if (c.callStatus === import_client13.CallStatus.HOLD) item.holdCalls += 1;
  }
  for (const r of reminders) {
    const item = bucket.get(r.scheduledDate);
    if (!item) continue;
    if (r.status === import_client13.ReminderStatus.COMPLETED) item.completedFollowUps += 1;
    if (r.status === import_client13.ReminderStatus.OVERDUE || r.status === import_client13.ReminderStatus.MISSED) item.overdueFollowUps += 1;
  }
  return Array.from(bucket.values());
}
async function getEmployeeDashboard(employeeId) {
  const todayStr = getTodayDateString();
  const todayStart = startOfDay();
  const todayEnd = endOfDay();
  const [
    totalCustomers,
    todayCalls,
    completedCalls,
    interestedCustomers,
    pendingReminders,
    overdueReminders,
    todayRemindersList,
    overdueRemindersList
  ] = await Promise.all([
    prisma.customer.count({ where: { assignedEmployeeId: employeeId } }),
    prisma.callHistory.count({ where: { employeeId, callDate: { gte: todayStart, lte: todayEnd } } }),
    prisma.callHistory.count({ where: { employeeId } }),
    prisma.customer.count({
      where: { assignedEmployeeId: employeeId, status: { in: [import_client13.CustomerStatus.BUY, import_client13.CustomerStatus.CONVERTED] } }
    }),
    prisma.reminder.count({ where: { employeeId, status: import_client13.ReminderStatus.PENDING } }),
    prisma.reminder.count({ where: { employeeId, status: { in: [import_client13.ReminderStatus.OVERDUE, import_client13.ReminderStatus.MISSED] } } }),
    prisma.reminder.findMany({
      where: { employeeId, scheduledDate: todayStr },
      include: {
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            primaryMobile: true,
            status: true,
            priority: true,
            interestedPropertyType: true,
            propertyLocation: true
          }
        }
      },
      orderBy: [{ scheduledTime: "asc" }]
    }),
    prisma.reminder.findMany({
      where: { employeeId, status: { in: [import_client13.ReminderStatus.OVERDUE, import_client13.ReminderStatus.MISSED] } },
      include: {
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            primaryMobile: true,
            status: true,
            priority: true
          }
        }
      },
      orderBy: [{ scheduledAt: "asc" }],
      take: 15
    })
  ]);
  return {
    metrics: {
      totalCustomers,
      todayCalls,
      todayFollowUps: todayRemindersList.length,
      pendingReminders,
      overdueReminders,
      completedCalls,
      interestedCustomers
    },
    todayFollowUps: todayRemindersList,
    overdueFollowUps: overdueRemindersList
  };
}

// server/src/routes/analytics.routes.ts
var router9 = (0, import_express9.Router)();
router9.use(authenticate);
router9.get("/employee-dashboard", async (req, res, next) => {
  try {
    await runReminderSweep();
    if (!req.user.employeeId) {
      res.status(400).json({ message: "No employee profile linked to this account." });
      return;
    }
    const data = await getEmployeeDashboard(req.user.employeeId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});
router9.get("/admin-overview", requireRole(import_client14.UserRole.ADMIN), async (_req, res, next) => {
  try {
    await runReminderSweep();
    const overview = await getAdminOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});
router9.get("/employee-performance", requireRole(import_client14.UserRole.ADMIN), async (req, res, next) => {
  try {
    const rawRange = String(req.query.range || "all").toLowerCase();
    const range = ["daily", "weekly", "monthly", "all"].includes(rawRange) ? rawRange : "all";
    const rows = await getEmployeePerformanceReport(range);
    res.json({ range, employees: rows });
  } catch (err) {
    next(err);
  }
});
router9.get("/trends", requireRole(import_client14.UserRole.ADMIN), async (req, res, next) => {
  try {
    const rawRange = String(req.query.range || "weekly").toLowerCase();
    const range = ["daily", "weekly", "monthly"].includes(rawRange) ? rawRange : "weekly";
    const series = await getTrendReport(range);
    res.json({ range, series });
  } catch (err) {
    next(err);
  }
});
router9.get("/export-performance", requireRole(import_client14.UserRole.ADMIN), async (req, res, next) => {
  try {
    const rawRange = String(req.query.range || "monthly").toLowerCase();
    const range = ["daily", "weekly", "monthly", "all"].includes(rawRange) ? rawRange : "monthly";
    const format = String(req.query.format || "xlsx").toLowerCase() === "csv" ? "csv" : "xlsx";
    const rows = await getEmployeePerformanceReport(range);
    const sheetData = rows.map((r) => ({
      "Employee Code": r.employeeCode,
      "Employee Name": r.fullName,
      Department: r.department,
      Status: r.isActive ? "Active" : "Inactive",
      "Assigned Customers": r.assignedCustomers,
      "Total Calls": r.totalCalls,
      "Completed Follow-ups": r.completedFollowUps,
      "Pending Follow-ups": r.pendingFollowUps,
      "Overdue Follow-ups": r.overdueFollowUps,
      "BUY Customers": r.buyCustomers,
      "Converted Customers": r.convertedCustomers,
      "HOLD Customers": r.holdCustomers,
      "Conversion Rate (%)": r.conversionRate
    }));
    const ws = XLSX3.utils.json_to_sheet(sheetData);
    const wb = XLSX3.utils.book_new();
    XLSX3.utils.book_append_sheet(wb, ws, "Performance");
    const tag = `${range}-${getTodayDateString()}`;
    if (format === "csv") {
      const csv = XLSX3.utils.sheet_to_csv(ws);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="employee-performance-${tag}.csv"`);
      res.send(csv);
    } else {
      const buf = XLSX3.write(wb, { type: "buffer", bookType: "xlsx" });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="employee-performance-${tag}.xlsx"`);
      res.send(buf);
    }
  } catch (err) {
    next(err);
  }
});
var analytics_routes_default = router9;

// server/src/routes/ai.routes.ts
var import_express10 = require("express");
var import_client16 = require("@prisma/client");

// server/src/services/aiService.ts
var import_client15 = require("@prisma/client");
var POSITIVE_KEYWORDS = [
  "interested",
  "visit",
  "site visit",
  "booking",
  "book",
  "token",
  "loan",
  "approved",
  "ready",
  "urgent",
  "this week",
  "budget matched",
  "liked",
  "shortlisted",
  "final",
  "negotiation",
  "family liked",
  "confirm",
  "buy",
  "immediate",
  "floor plan",
  "price sheet"
];
var CAUTION_KEYWORDS = [
  "later",
  "next month",
  "thinking",
  "discuss",
  "compare",
  "expensive",
  "high price",
  "hold",
  "busy",
  "call back",
  "callback",
  "weekend",
  "after salary"
];
var NEGATIVE_KEYWORDS = [
  "not interested",
  "cancelled",
  "cancel",
  "wrong number",
  "already bought",
  "dropped",
  "no requirement",
  "stop calling",
  "do not call",
  "dnc"
];
function buildRuleBasedAnalysis(c) {
  let score = 45;
  const evidence = [];
  const riskFlags = [];
  switch (c.status) {
    case import_client15.CustomerStatus.CONVERTED:
      score = 98;
      evidence.push("Customer status is CONVERTED.");
      break;
    case import_client15.CustomerStatus.BUY:
      score += 38;
      evidence.push("Current customer status is BUY (explicitly interested).");
      break;
    case import_client15.CustomerStatus.CALLBACK_REQUESTED:
      score += 18;
      evidence.push("Customer requested a callback.");
      break;
    case import_client15.CustomerStatus.HOLD:
      score += 5;
      evidence.push("Customer status is HOLD (needs more time).");
      break;
    case import_client15.CustomerStatus.NO_RESPONSE:
      score -= 12;
      riskFlags.push("Current status is NO RESPONSE.");
      break;
    case import_client15.CustomerStatus.NOT_INTERESTED:
      score -= 40;
      evidence.push("Customer status is marked NOT INTERESTED.");
      break;
    default:
      evidence.push("New lead awaiting qualification.");
  }
  const totalCalls = c.calls.length;
  if (totalCalls === 0) {
    evidence.push("No recorded calls yet.");
    riskFlags.push("Uncontacted customer \u2014 initiate first call.");
  } else {
    const buyCalls = c.calls.filter((x) => x.callStatus === import_client15.CallStatus.BUY).length;
    const cbCalls = c.calls.filter((x) => x.callStatus === import_client15.CallStatus.CALLBACK_REQUESTED).length;
    const noRespCalls = c.calls.filter((x) => x.callStatus === import_client15.CallStatus.NO_RESPONSE).length;
    const holdCalls = c.calls.filter((x) => x.callStatus === import_client15.CallStatus.HOLD).length;
    const niCalls = c.calls.filter((x) => x.callStatus === import_client15.CallStatus.NOT_INTERESTED).length;
    evidence.push(`${totalCalls} call(s) logged: ${buyCalls} BUY, ${cbCalls} Callback, ${holdCalls} HOLD, ${noRespCalls} No Response, ${niCalls} Not Interested.`);
    if (buyCalls > 0) score += Math.min(20, buyCalls * 10);
    if (cbCalls > 0) score += Math.min(10, cbCalls * 5);
    if (noRespCalls >= 2) {
      score -= Math.min(20, noRespCalls * 5);
      riskFlags.push(`${noRespCalls} unanswered call attempt(s).`);
    }
    if (niCalls > 0) score -= 25;
    const latestCall = c.calls[0];
    if (latestCall?.callDurationSeconds && latestCall.callDurationSeconds >= 180) {
      score += 8;
      evidence.push(`Most recent call lasted ${Math.round(latestCall.callDurationSeconds / 60)} min (engaged conversation).`);
    }
  }
  const overdueCount = c.reminders.filter((r) => r.status === import_client15.ReminderStatus.OVERDUE || r.status === import_client15.ReminderStatus.MISSED).length;
  const rescheduledCount = c.reminders.filter((r) => r.status === import_client15.ReminderStatus.RESCHEDULED).length;
  if (overdueCount > 0) {
    riskFlags.push(`${overdueCount} overdue/missed follow-up reminder(s).`);
    if (overdueCount >= 2) {
      riskFlags.push("Repeated missed follow-ups detected \u2014 immediate attention needed.");
    }
  }
  if (rescheduledCount >= 2) {
    riskFlags.push(`Follow-up has been rescheduled ${rescheduledCount} times.`);
  }
  const combinedText = [
    c.additionalNotes || "",
    c.requirements || "",
    ...c.calls.map((x) => x.callNotes || "")
  ].join(" ").toLowerCase();
  const matchedPositive = POSITIVE_KEYWORDS.filter((kw) => combinedText.includes(kw));
  const matchedCaution = CAUTION_KEYWORDS.filter((kw) => combinedText.includes(kw));
  const matchedNegative = NEGATIVE_KEYWORDS.filter((kw) => combinedText.includes(kw));
  if (matchedPositive.length > 0) {
    score += Math.min(18, matchedPositive.length * 6);
    evidence.push(`Positive signals found in notes: ${matchedPositive.slice(0, 4).join(", ")}.`);
  }
  if (matchedCaution.length > 0) {
    evidence.push(`Timing/deliberation notes detected: ${matchedCaution.slice(0, 3).join(", ")}.`);
  }
  if (matchedNegative.length > 0) {
    score -= Math.min(25, matchedNegative.length * 12);
    evidence.push(`Negative signals found in notes: ${matchedNegative.slice(0, 3).join(", ")}.`);
  }
  if (c.budgetAmount && c.interestedPropertyType && c.propertyLocation) {
    score += 5;
    evidence.push("Budget, property type, and preferred location are documented.");
  }
  if (c.lastContactDate) {
    const daysSince = Math.floor((Date.now() - c.lastContactDate.getTime()) / (1e3 * 60 * 60 * 24));
    if (daysSince > 14 && c.status !== import_client15.CustomerStatus.CONVERTED && c.status !== import_client15.CustomerStatus.NOT_INTERESTED) {
      riskFlags.push(`Last contacted ${daysSince} days ago \u2014 lead is cooling down.`);
      score -= 8;
    } else if (daysSince <= 3) {
      evidence.push(`Recently contacted (${daysSince === 0 ? "today" : `${daysSince} day(s) ago`}).`);
    }
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  let interestLevel = "UNKNOWN";
  if (totalCalls === 0 && !c.additionalNotes && c.status === import_client15.CustomerStatus.NEW) {
    interestLevel = "UNKNOWN";
  } else if (score >= 70) {
    interestLevel = "HIGH";
  } else if (score >= 40) {
    interestLevel = "MODERATE";
  } else {
    interestLevel = "LOW";
  }
  let recommendedPriority = import_client15.CustomerPriority.MEDIUM;
  if (score >= 70 || c.status === import_client15.CustomerStatus.BUY && overdueCount > 0) {
    recommendedPriority = import_client15.CustomerPriority.HIGH;
  } else if (score < 40 || c.status === import_client15.CustomerStatus.NOT_INTERESTED) {
    recommendedPriority = import_client15.CustomerPriority.LOW;
  }
  let suggestedAction = "Review customer profile and make a discovery call.";
  let suggestedFollowUpWindow = "Within 24 hours";
  if (c.status === import_client15.CustomerStatus.CONVERTED) {
    suggestedAction = "Thank the customer, share booking documents, and ask for referrals.";
    suggestedFollowUpWindow = "Within 7 days";
  } else if (c.status === import_client15.CustomerStatus.NOT_INTERESTED) {
    suggestedAction = "Pause active calling. Keep record archived unless customer reaches out.";
    suggestedFollowUpWindow = "No immediate follow-up";
  } else if (overdueCount > 0) {
    suggestedAction = "Clear overdue reminder immediately: call customer, apologize for delay, and confirm next step.";
    suggestedFollowUpWindow = "Today (Urgent)";
  } else if (c.status === import_client15.CustomerStatus.BUY) {
    suggestedAction = "Prioritize closing: share matching property options, pricing breakdown, and propose a site visit.";
    suggestedFollowUpWindow = "Today or tomorrow";
  } else if (c.status === import_client15.CustomerStatus.CALLBACK_REQUESTED) {
    suggestedAction = "Call back promptly at the requested time with concise property details.";
    suggestedFollowUpWindow = c.nextFollowUpDate ? "On scheduled date" : "Within 4 hours";
  } else if (c.status === import_client15.CustomerStatus.HOLD) {
    suggestedAction = "Send a brief property update or comparable option before checking back on their decision timeline.";
    suggestedFollowUpWindow = "In 3 to 5 days";
  } else if (c.status === import_client15.CustomerStatus.NO_RESPONSE) {
    suggestedAction = "Retry at a different time of day. After 3 unanswered calls, send a polite text/WhatsApp summary if permitted.";
    suggestedFollowUpWindow = "Next business day (alternate slot)";
  } else if (totalCalls === 0) {
    suggestedAction = "Make introductory qualification call to confirm budget, property type, location, and timeline.";
    suggestedFollowUpWindow = "Within 24 hours";
  }
  return {
    customerId: c.id,
    customerCode: c.customerCode,
    fullName: c.fullName,
    engine: "rule-based",
    interestLevel,
    recommendedPriority,
    score,
    suggestedAction,
    suggestedFollowUpWindow,
    evidence,
    riskFlags,
    analyzedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function tryExternalLlmEnhancement(customer, baseline) {
  if (!env.geminiApiKey && !env.openaiApiKey) return baseline;
  const factsPayload = {
    customerCode: customer.customerCode,
    status: customer.status,
    propertyType: customer.interestedPropertyType,
    location: customer.propertyLocation,
    budget: customer.budgetAmount,
    requirements: customer.requirements,
    notes: customer.additionalNotes,
    calls: customer.calls.slice(0, 10).map((c) => ({
      date: c.callDate.toISOString().slice(0, 10),
      status: c.callStatus,
      durationSeconds: c.callDurationSeconds,
      notes: c.callNotes
    })),
    remindersSummary: {
      overdue: customer.reminders.filter((r) => r.status === import_client15.ReminderStatus.OVERDUE || r.status === import_client15.ReminderStatus.MISSED).length,
      rescheduled: customer.reminders.filter((r) => r.status === import_client15.ReminderStatus.RESCHEDULED).length,
      pending: customer.reminders.filter((r) => r.status === import_client15.ReminderStatus.PENDING).length
    },
    baselineScore: baseline.score
  };
  const prompt = `You are a Real Estate CRM assistant. Analyze ONLY the factual JSON below. NEVER invent facts, names, dates, budgets, or conversations not present in the JSON. Return strict JSON with keys: interestLevel ("HIGH"|"MODERATE"|"LOW"|"UNKNOWN"), recommendedPriority ("HIGH"|"MEDIUM"|"LOW"), score (0-100 integer), suggestedAction (concise string), suggestedFollowUpWindow (concise string), evidence (array of 2-4 short factual strings), riskFlags (array of 0-3 short factual strings). Facts:
${JSON.stringify(factsPayload)}`;
  try {
    if (env.geminiApiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
          }),
          signal: AbortSignal.timeout(8e3)
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw);
          return mergeLlmResult(baseline, parsed, "gemini");
        }
      }
    } else if (env.openaiApiKey) {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.openaiApiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }]
        }),
        signal: AbortSignal.timeout(8e3)
      });
      if (resp.ok) {
        const data = await resp.json();
        const raw = data.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw);
          return mergeLlmResult(baseline, parsed, "openai");
        }
      }
    }
  } catch (err) {
    console.warn("[AI Service] External LLM fallback to rule-based:", err.message);
  }
  return baseline;
}
function mergeLlmResult(baseline, parsed, engine) {
  const validInterest = ["HIGH", "MODERATE", "LOW", "UNKNOWN"].includes(String(parsed.interestLevel)) ? parsed.interestLevel : baseline.interestLevel;
  const validPriority = ["HIGH", "MEDIUM", "LOW"].includes(String(parsed.recommendedPriority)) ? parsed.recommendedPriority : baseline.recommendedPriority;
  const score = typeof parsed.score === "number" && Number.isFinite(parsed.score) ? Math.max(0, Math.min(100, Math.round(parsed.score))) : baseline.score;
  return {
    ...baseline,
    engine,
    interestLevel: validInterest,
    recommendedPriority: validPriority,
    score,
    suggestedAction: typeof parsed.suggestedAction === "string" && parsed.suggestedAction.trim() ? parsed.suggestedAction.trim() : baseline.suggestedAction,
    suggestedFollowUpWindow: typeof parsed.suggestedFollowUpWindow === "string" && parsed.suggestedFollowUpWindow.trim() ? parsed.suggestedFollowUpWindow.trim() : baseline.suggestedFollowUpWindow,
    evidence: Array.isArray(parsed.evidence) && parsed.evidence.length > 0 ? parsed.evidence.map(String).slice(0, 6) : baseline.evidence,
    riskFlags: Array.isArray(parsed.riskFlags) ? parsed.riskFlags.map(String).slice(0, 5) : baseline.riskFlags
  };
}
async function analyzeCustomerById(customerId, useExternalLlm = true) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      calls: { orderBy: { callDate: "desc" }, take: 25 },
      reminders: { orderBy: { scheduledAt: "desc" }, take: 25 }
    }
  });
  if (!customer) return null;
  const baseline = buildRuleBasedAnalysis(customer);
  const analysis = useExternalLlm ? await tryExternalLlmEnhancement(customer, baseline) : baseline;
  await prisma.customer.update({
    where: { id: customer.id },
    data: {
      aiScore: analysis.score,
      aiInterestLevel: analysis.interestLevel,
      aiSummary: analysis.suggestedAction,
      aiLastAnalyzedAt: /* @__PURE__ */ new Date()
    }
  });
  return analysis;
}
async function generateWorkspaceInsights(params) {
  const customerWhere = params.isAdmin ? {} : { assignedEmployeeId: params.employeeId || "__none__" };
  const customers = await prisma.customer.findMany({
    where: customerWhere,
    include: {
      calls: { orderBy: { callDate: "desc" }, take: 20 },
      reminders: { orderBy: { scheduledAt: "desc" }, take: 20 },
      assignedEmployee: {
        select: { id: true, user: { select: { fullName: true } } }
      }
    },
    take: 500,
    orderBy: { updatedAt: "desc" }
  });
  const analyzed = customers.map((c) => {
    const res = buildRuleBasedAnalysis(c);
    return {
      ...res,
      customerStatus: c.status,
      primaryMobile: c.primaryMobile,
      propertyType: c.interestedPropertyType,
      propertyLocation: c.propertyLocation,
      assignedTo: c.assignedEmployee?.user.fullName || "Unassigned",
      overdueCount: c.reminders.filter((r) => r.status === import_client15.ReminderStatus.OVERDUE || r.status === import_client15.ReminderStatus.MISSED).length,
      totalCalls: c.calls.length
    };
  });
  const highlyInterested = analyzed.filter((a) => a.interestLevel === "HIGH" && a.customerStatus !== import_client15.CustomerStatus.CONVERTED).sort((a, b) => b.score - a.score).slice(0, 10);
  const requiringAttention = analyzed.filter((a) => a.riskFlags.length > 0 && a.customerStatus !== import_client15.CustomerStatus.NOT_INTERESTED && a.customerStatus !== import_client15.CustomerStatus.CONVERTED).sort((a, b) => b.overdueCount - a.overdueCount || b.score - a.score).slice(0, 10);
  const repeatedMissed = analyzed.filter((a) => a.overdueCount >= 2).sort((a, b) => b.overdueCount - a.overdueCount).slice(0, 10);
  const conversionOpportunities = analyzed.filter((a) => (a.customerStatus === import_client15.CustomerStatus.BUY || a.score >= 70) && a.customerStatus !== import_client15.CustomerStatus.CONVERTED).sort((a, b) => b.score - a.score).slice(0, 10);
  const dashboardInsights = [];
  if (customers.length === 0) {
    dashboardInsights.push({
      title: "Waiting for customer data",
      detail: "Add or import customers to generate real-time AI prioritization and follow-up insights.",
      tone: "info"
    });
  } else {
    const uncontacted = analyzed.filter((a) => a.totalCalls === 0 && a.customerStatus === import_client15.CustomerStatus.NEW).length;
    const highCount = analyzed.filter((a) => a.interestLevel === "HIGH").length;
    const totalOverdue = analyzed.reduce((s, a) => s + a.overdueCount, 0);
    if (totalOverdue > 0) {
      dashboardInsights.push({
        title: `${totalOverdue} overdue follow-up(s) need attention`,
        detail: `${repeatedMissed.length} customer(s) have 2 or more missed/overdue follow-ups.`,
        tone: "danger"
      });
    }
    if (highCount > 0) {
      dashboardInsights.push({
        title: `${highCount} high-interest lead(s) identified`,
        detail: `Based on call outcomes, status, and recorded notes across ${customers.length} customer(s).`,
        tone: "success"
      });
    }
    if (uncontacted > 0) {
      dashboardInsights.push({
        title: `${uncontacted} new customer(s) not yet called`,
        detail: "Scheduling first-contact reminders helps prevent lead drop-off.",
        tone: "warning"
      });
    }
    if (dashboardInsights.length === 0) {
      dashboardInsights.push({
        title: "Follow-ups are on track",
        detail: `All ${customers.length} analyzed customer record(s) have no overdue follow-ups right now.`,
        tone: "success"
      });
    }
  }
  return {
    engine: env.geminiApiKey ? "gemini (configured)" : env.openaiApiKey ? "openai (configured)" : "rule-based",
    externalAiEnabled: Boolean(env.geminiApiKey || env.openaiApiKey),
    totalAnalyzed: analyzed.length,
    priorityBreakdown: {
      HIGH: analyzed.filter((a) => a.recommendedPriority === import_client15.CustomerPriority.HIGH).length,
      MEDIUM: analyzed.filter((a) => a.recommendedPriority === import_client15.CustomerPriority.MEDIUM).length,
      LOW: analyzed.filter((a) => a.recommendedPriority === import_client15.CustomerPriority.LOW).length
    },
    dashboardInsights,
    highlyInterested,
    requiringAttention,
    repeatedMissed,
    conversionOpportunities
  };
}

// server/src/routes/ai.routes.ts
var router10 = (0, import_express10.Router)();
router10.use(authenticate);
router10.get("/insights", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client16.UserRole.ADMIN;
    const insights = await generateWorkspaceInsights({
      employeeId: req.user.employeeId,
      isAdmin
    });
    res.json(insights);
  } catch (err) {
    next(err);
  }
});
router10.post("/customers/:id/analyze", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client16.UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new AppError(404, "Customer not found.");
    if (!isAdmin && customer.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You are not authorized to analyze this customer.");
    }
    const analysis = await analyzeCustomerById(customer.id, true);
    if (!analysis) throw new AppError(404, "Customer not found.");
    res.json({ analysis });
  } catch (err) {
    next(err);
  }
});
router10.post("/customers/:id/apply-priority", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === import_client16.UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new AppError(404, "Customer not found.");
    if (!isAdmin && customer.assignedEmployeeId !== req.user.employeeId) {
      throw new AppError(403, "You are not authorized to update this customer.");
    }
    const analysis = await analyzeCustomerById(customer.id, false);
    if (!analysis) throw new AppError(404, "Customer not found.");
    await prisma.customer.update({
      where: { id: customer.id },
      data: { priority: analysis.recommendedPriority }
    });
    res.json({
      message: `Priority updated to ${analysis.recommendedPriority} based on AI analysis.`,
      analysis
    });
  } catch (err) {
    next(err);
  }
});
var ai_routes_default = router10;

// server/src/routes/calendar.routes.ts
var import_express11 = require("express");
var import_client17 = require("@prisma/client");
var router11 = (0, import_express11.Router)();
router11.use(authenticate);
router11.get("/", async (req, res, next) => {
  try {
    await runReminderSweep();
    const isAdmin = req.user.role === import_client17.UserRole.ADMIN;
    const now = /* @__PURE__ */ new Date();
    const monthParam = String(req.query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    const match = monthParam.match(/^(\d{4})-(\d{2})$/);
    const year = match ? parseInt(match[1], 10) : now.getFullYear();
    const month = match ? parseInt(match[2], 10) : now.getMonth() + 1;
    const prefix = `${year}-${String(month).padStart(2, "0")}`;
    const employeeId = String(req.query.employeeId || "").trim();
    const where = {
      scheduledDate: { startsWith: prefix }
    };
    if (!isAdmin) {
      where.employeeId = req.user.employeeId || "__none__";
    } else if (employeeId) {
      where.employeeId = employeeId;
    }
    const reminders = await prisma.reminder.findMany({
      where,
      select: {
        id: true,
        scheduledDate: true,
        scheduledTime: true,
        reason: true,
        notes: !isAdmin,
        status: true,
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            primaryMobile: true,
            status: true,
            priority: true
          }
        },
        employee: {
          select: {
            id: true,
            user: { select: { fullName: true } }
          }
        }
      },
      orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }]
    });
    res.json({ month: prefix, reminders });
  } catch (err) {
    next(err);
  }
});
var calendar_routes_default = router11;

// server/src/app.ts
var app = (0, import_express12.default)();
app.set("trust proxy", 1);
app.use((0, import_helmet.default)({ contentSecurityPolicy: false }));
app.use(
  (0, import_cors.default)({
    origin: (origin, cb) => {
      const allowed = env.clientOrigin.split(",").map((s) => s.trim());
      if (!origin || allowed.includes(origin) || !env.isProd) {
        cb(null, true);
      } else {
        cb(new Error("Not allowed by CORS"));
      }
    },
    credentials: true
  })
);
app.use((0, import_cookie_parser.default)());
app.use(import_express12.default.json({ limit: "5mb" }));
app.use(import_express12.default.urlencoded({ extended: true }));
var authLimiter = (0, import_express_rate_limit.default)({
  windowMs: 15 * 60 * 1e3,
  max: 60,
  message: { message: "Too many authentication attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false
});
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "CALL REMINDER API",
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
app.use("/api/auth", authLimiter, auth_routes_default);
app.use("/api/admin", admin_routes_default);
app.use("/api/customers", customers_routes_default);
app.use("/api/import", import_routes_default);
app.use("/api/calls", calls_routes_default);
app.use("/api/reminders", reminders_routes_default);
app.use("/api/notifications", notifications_routes_default);
app.use("/api/assignments", assignments_routes_default);
app.use("/api/analytics", analytics_routes_default);
app.use("/api/ai", ai_routes_default);
app.use("/api/calendar", calendar_routes_default);
var clientDist = import_path.default.resolve(__dirname, "../../client/dist");
if (import_fs.default.existsSync(clientDist)) {
  app.use(import_express12.default.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(import_path.default.join(clientDist, "index.html"));
  });
}
app.use(notFoundHandler);
app.use(errorHandler);
var app_default = app;

// scripts/.vercel-entry.temp.ts
var vercel_entry_temp_default = app_default;
if (module.exports && module.exports.default) { module.exports = module.exports.default; }

