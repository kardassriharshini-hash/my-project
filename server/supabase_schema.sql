-- ============================================================================
-- CALL REMINDER — Supabase PostgreSQL Schema
-- Matches server/prisma/schema.prisma 1:1 (exact table, column & enum names)
-- Paste and run in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. ENUMS
DO $$ BEGIN CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'EMPLOYEE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CustomerPriority" AS ENUM ('HIGH', 'MEDIUM', 'LOW'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CustomerStatus" AS ENUM ('NEW', 'BUY', 'HOLD', 'NOT_INTERESTED', 'NO_RESPONSE', 'CALLBACK_REQUESTED', 'CONVERTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CallDirection" AS ENUM ('OUTBOUND', 'INBOUND'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CallStatus" AS ENUM ('BUY', 'HOLD', 'NOT_INTERESTED', 'NO_RESPONSE', 'CALLBACK_REQUESTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CallSource" AS ENUM ('MANUAL', 'TELEPHONY_WEBHOOK'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ReminderStatus" AS ENUM ('PENDING', 'COMPLETED', 'OVERDUE', 'RESCHEDULED', 'MISSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssignmentMethod" AS ENUM ('MANUAL', 'AUTO'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "NotificationType" AS ENUM (
  'REMINDER_APPROACHING',
  'REMINDER_DUE',
  'REMINDER_OVERDUE',
  'CUSTOMER_ASSIGNED',
  'REGISTRATION_REQUEST',
  'REGISTRATION_APPROVED',
  'REGISTRATION_REJECTED',
  'SYSTEM'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. TABLES
CREATE TABLE IF NOT EXISTS "User" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "passwordHash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'EMPLOYEE',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Employee" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "userId" TEXT NOT NULL,
  "employeeCode" TEXT NOT NULL,
  "department" TEXT NOT NULL DEFAULT 'Sales',
  "designation" TEXT NOT NULL DEFAULT 'Property Advisor',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastAutoAssignedAt" TIMESTAMP(3),
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "EmployeeRegistration" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "department" TEXT NOT NULL DEFAULT 'Sales',
  "designation" TEXT NOT NULL DEFAULT 'Property Advisor',
  "passwordHash" TEXT NOT NULL,
  "status" "RegistrationStatus" NOT NULL DEFAULT 'PENDING',
  "rejectionReason" TEXT,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeRegistration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Customer" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "customerCode" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "primaryMobile" TEXT NOT NULL,
  "altMobile" TEXT,
  "interestedPropertyType" TEXT,
  "propertyLocation" TEXT,
  "budgetAmount" DOUBLE PRECISION,
  "budgetLabel" TEXT,
  "requirements" TEXT,
  "assignedEmployeeId" TEXT,
  "createdByUserId" TEXT,
  "priority" "CustomerPriority" NOT NULL DEFAULT 'MEDIUM',
  "aiScore" INTEGER,
  "aiInterestLevel" TEXT,
  "aiSummary" TEXT,
  "aiLastAnalyzedAt" TIMESTAMP(3),
  "status" "CustomerStatus" NOT NULL DEFAULT 'NEW',
  "lastContactDate" TIMESTAMP(3),
  "nextFollowUpDate" TIMESTAMP(3),
  "nextFollowUpTime" TEXT,
  "additionalNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CallHistory" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "customerId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "callDate" TIMESTAMP(3) NOT NULL,
  "callTime" TEXT NOT NULL,
  "callDurationSeconds" INTEGER,
  "callDirection" "CallDirection" NOT NULL DEFAULT 'OUTBOUND',
  "callStatus" "CallStatus" NOT NULL,
  "callNotes" TEXT,
  "source" "CallSource" NOT NULL DEFAULT 'MANUAL',
  "externalCallId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Reminder" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "customerId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "scheduledDate" TEXT NOT NULL,
  "scheduledTime" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "notes" TEXT,
  "status" "ReminderStatus" NOT NULL DEFAULT 'PENDING',
  "completedAt" TIMESTAMP(3),
  "missedAt" TIMESTAMP(3),
  "rescheduledFromId" TEXT,
  "notifiedApproachingAt" TIMESTAMP(3),
  "notifiedDueAt" TIMESTAMP(3),
  "notifiedOverdueAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Notification" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "userId" TEXT NOT NULL,
  "type" "NotificationType" NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "linkUrl" TEXT,
  "entityType" TEXT,
  "entityId" TEXT,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CustomerAssignment" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "customerId" TEXT NOT NULL,
  "fromEmployeeId" TEXT,
  "toEmployeeId" TEXT NOT NULL,
  "assignedByUserId" TEXT,
  "method" "AssignmentMethod" NOT NULL DEFAULT 'MANUAL',
  "reason" TEXT,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerAssignment_pkey" PRIMARY KEY ("id")
);

-- 3. UNIQUE INDEXES
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_userId_key" ON "Employee"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_employeeCode_key" ON "Employee"("employeeCode");
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeRegistration_email_key" ON "EmployeeRegistration"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "Customer_customerCode_key" ON "Customer"("customerCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Customer_primaryMobile_key" ON "Customer"("primaryMobile");
CREATE UNIQUE INDEX IF NOT EXISTS "CallHistory_externalCallId_key" ON "CallHistory"("externalCallId");

-- 4. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS "User_role_isActive_idx" ON "User"("role", "isActive");
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"("email");
CREATE INDEX IF NOT EXISTS "Employee_isActive_lastAutoAssignedAt_idx" ON "Employee"("isActive", "lastAutoAssignedAt");
CREATE INDEX IF NOT EXISTS "Employee_employeeCode_idx" ON "Employee"("employeeCode");
CREATE INDEX IF NOT EXISTS "EmployeeRegistration_status_createdAt_idx" ON "EmployeeRegistration"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "EmployeeRegistration_email_idx" ON "EmployeeRegistration"("email");
CREATE INDEX IF NOT EXISTS "Customer_assignedEmployeeId_status_idx" ON "Customer"("assignedEmployeeId", "status");
CREATE INDEX IF NOT EXISTS "Customer_status_priority_idx" ON "Customer"("status", "priority");
CREATE INDEX IF NOT EXISTS "Customer_nextFollowUpDate_idx" ON "Customer"("nextFollowUpDate");
CREATE INDEX IF NOT EXISTS "Customer_primaryMobile_idx" ON "Customer"("primaryMobile");
CREATE INDEX IF NOT EXISTS "Customer_fullName_idx" ON "Customer"("fullName");
CREATE INDEX IF NOT EXISTS "Customer_propertyLocation_idx" ON "Customer"("propertyLocation");
CREATE INDEX IF NOT EXISTS "Customer_createdAt_idx" ON "Customer"("createdAt");
CREATE INDEX IF NOT EXISTS "CallHistory_customerId_callDate_idx" ON "CallHistory"("customerId", "callDate");
CREATE INDEX IF NOT EXISTS "CallHistory_employeeId_callDate_idx" ON "CallHistory"("employeeId", "callDate");
CREATE INDEX IF NOT EXISTS "CallHistory_callStatus_idx" ON "CallHistory"("callStatus");
CREATE INDEX IF NOT EXISTS "CallHistory_callDate_idx" ON "CallHistory"("callDate");
CREATE INDEX IF NOT EXISTS "Reminder_employeeId_status_scheduledAt_idx" ON "Reminder"("employeeId", "status", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Reminder_customerId_scheduledAt_idx" ON "Reminder"("customerId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Reminder_scheduledDate_status_idx" ON "Reminder"("scheduledDate", "status");
CREATE INDEX IF NOT EXISTS "Reminder_status_scheduledAt_idx" ON "Reminder"("status", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification"("createdAt");
CREATE INDEX IF NOT EXISTS "CustomerAssignment_customerId_assignedAt_idx" ON "CustomerAssignment"("customerId", "assignedAt");
CREATE INDEX IF NOT EXISTS "CustomerAssignment_toEmployeeId_assignedAt_idx" ON "CustomerAssignment"("toEmployeeId", "assignedAt");
CREATE INDEX IF NOT EXISTS "CustomerAssignment_fromEmployeeId_idx" ON "CustomerAssignment"("fromEmployeeId");

-- 5. FOREIGN KEYS
DO $$ BEGIN
  ALTER TABLE "Employee" ADD CONSTRAINT "Employee_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "EmployeeRegistration" ADD CONSTRAINT "EmployeeRegistration_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Customer" ADD CONSTRAINT "Customer_assignedEmployeeId_fkey"
    FOREIGN KEY ("assignedEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Customer" ADD CONSTRAINT "Customer_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CallHistory" ADD CONSTRAINT "CallHistory_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CallHistory" ADD CONSTRAINT "CallHistory_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_rescheduledFromId_fkey"
    FOREIGN KEY ("rescheduledFromId") REFERENCES "Reminder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CustomerAssignment" ADD CONSTRAINT "CustomerAssignment_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CustomerAssignment" ADD CONSTRAINT "CustomerAssignment_fromEmployeeId_fkey"
    FOREIGN KEY ("fromEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CustomerAssignment" ADD CONSTRAINT "CustomerAssignment_toEmployeeId_fkey"
    FOREIGN KEY ("toEmployeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CustomerAssignment" ADD CONSTRAINT "CustomerAssignment_assignedByUserId_fkey"
    FOREIGN KEY ("assignedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 6. SECURITY: Lock down tables from Supabase's public PostgREST API (anon/authenticated).
-- Your Express backend connects directly via Postgres/Prisma and bypasses RLS automatically.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Employee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeRegistration" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CallHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Reminder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerAssignment" ENABLE ROW LEVEL SECURITY;

-- 7. AUTO-UPDATE "updatedAt" TRIGGER
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updatedAt" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_updated_at ON "User";
CREATE TRIGGER trg_user_updated_at BEFORE UPDATE ON "User" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_employee_updated_at ON "Employee";
CREATE TRIGGER trg_employee_updated_at BEFORE UPDATE ON "Employee" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_empreg_updated_at ON "EmployeeRegistration";
CREATE TRIGGER trg_empreg_updated_at BEFORE UPDATE ON "EmployeeRegistration" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_customer_updated_at ON "Customer";
CREATE TRIGGER trg_customer_updated_at BEFORE UPDATE ON "Customer" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_callhistory_updated_at ON "CallHistory";
CREATE TRIGGER trg_callhistory_updated_at BEFORE UPDATE ON "CallHistory" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_reminder_updated_at ON "Reminder";
CREATE TRIGGER trg_reminder_updated_at BEFORE UPDATE ON "Reminder" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
