export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type CustomerPriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type CustomerStatus =
  | 'NEW'
  | 'BUY'
  | 'HOLD'
  | 'NOT_INTERESTED'
  | 'NO_RESPONSE'
  | 'CALLBACK_REQUESTED'
  | 'CONVERTED';
export type CallDirection = 'OUTBOUND' | 'INBOUND';
export type CallStatus =
  | 'BUY'
  | 'HOLD'
  | 'NOT_INTERESTED'
  | 'NO_RESPONSE'
  | 'CALLBACK_REQUESTED';
export type ReminderStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'OVERDUE'
  | 'RESCHEDULED'
  | 'MISSED';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  employeeId?: string | null;
  employeeCode?: string | null;
  department?: string | null;
  designation?: string | null;
  isActive?: boolean;
  createdAt?: string;
}

export interface EmployeeSummary {
  id: string;
  userId?: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string | null;
  department: string;
  designation?: string;
  isActive: boolean;
  joinedAt?: string;
  customerCount?: number;
  totalCustomers?: number;
  callCount?: number;
  openReminderCount?: number;
  openReminders?: number;
}

export interface RegistrationRequest {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  status: RegistrationStatus;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  reviewedBy?: { fullName: string } | null;
}

export interface Customer {
  id: string;
  customerCode: string;
  fullName: string;
  primaryMobile: string;
  altMobile?: string | null;
  interestedPropertyType?: string | null;
  propertyLocation?: string | null;
  budgetAmount?: number | null;
  budgetLabel?: string | null;
  requirements?: string | null;
  assignedEmployeeId?: string | null;
  priority: CustomerPriority;
  aiScore?: number | null;
  aiInterestLevel?: string | null;
  aiSummary?: string | null;
  aiLastAnalyzedAt?: string | null;
  status: CustomerStatus;
  lastContactDate?: string | null;
  nextFollowUpDate?: string | null;
  nextFollowUpTime?: string | null;
  additionalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  assignedEmployee?: {
    id: string;
    employeeCode: string;
    department?: string;
    user: { fullName: string; email?: string; phone?: string | null };
  } | null;
  _count?: {
    calls: number;
    reminders: number;
  };
  calls?: CallRecord[];
  reminders?: ReminderRecord[];
  assignments?: AssignmentRecord[];
}

export interface CallRecord {
  id: string;
  callDate: string;
  callTime: string;
  callDurationSeconds?: number | null;
  callDirection: CallDirection;
  callStatus: CallStatus;
  callNotes?: string | null;
  source: 'MANUAL' | 'TELEPHONY_WEBHOOK';
  createdAt: string;
  customer?: {
    id: string;
    customerCode: string;
    fullName: string;
    primaryMobile: string;
    priority?: CustomerPriority;
    status?: CustomerStatus;
  };
  employee?: {
    id: string;
    employeeCode: string;
    user: { fullName: string };
  };
}

export interface ReminderRecord {
  id: string;
  scheduledAt?: string;
  scheduledDate: string;
  scheduledTime: string;
  reason: string;
  notes?: string | null;
  status: ReminderStatus;
  completedAt?: string | null;
  missedAt?: string | null;
  rescheduledFromId?: string | null;
  createdAt?: string;
  customer: {
    id: string;
    customerCode: string;
    fullName: string;
    primaryMobile: string;
    status: CustomerStatus;
    priority: CustomerPriority;
    interestedPropertyType?: string | null;
    propertyLocation?: string | null;
  };
  employee?: {
    id: string;
    employeeCode?: string;
    user: { fullName: string };
  };
}

export interface AssignmentRecord {
  id: string;
  method: 'MANUAL' | 'AUTO';
  reason?: string | null;
  assignedAt: string;
  customer?: {
    id: string;
    customerCode: string;
    fullName: string;
    primaryMobile: string;
  };
  fromEmployee?: { id: string; employeeCode?: string; user: { fullName: string } } | null;
  toEmployee: { id: string; employeeCode?: string; user: { fullName: string } };
  assignedBy?: { fullName: string; role: UserRole } | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface CustomerAiAnalysis {
  customerId: string;
  customerCode: string;
  fullName: string;
  engine: 'rule-based' | 'gemini' | 'openai';
  interestLevel: 'HIGH' | 'MODERATE' | 'LOW' | 'UNKNOWN';
  recommendedPriority: CustomerPriority;
  score: number;
  suggestedAction: string;
  suggestedFollowUpWindow: string;
  evidence: string[];
  riskFlags: string[];
  analyzedAt: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
