import { CallStatus, CustomerPriority, CustomerStatus, ReminderStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';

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

const POSITIVE_KEYWORDS = [
  'interested', 'visit', 'site visit', 'booking', 'book', 'token', 'loan', 'approved',
  'ready', 'urgent', 'this week', 'budget matched', 'liked', 'shortlisted', 'final',
  'negotiation', 'family liked', 'confirm', 'buy', 'immediate', 'floor plan', 'price sheet',
];

const CAUTION_KEYWORDS = [
  'later', 'next month', 'thinking', 'discuss', 'compare', 'expensive', 'high price',
  'hold', 'busy', 'call back', 'callback', 'weekend', 'after salary',
];

const NEGATIVE_KEYWORDS = [
  'not interested', 'cancelled', 'cancel', 'wrong number', 'already bought',
  'dropped', 'no requirement', 'stop calling', 'do not call', 'dnc',
];

interface AnalysisInput {
  id: string;
  customerCode: string;
  fullName: string;
  status: CustomerStatus;
  priority: CustomerPriority;
  budgetAmount: number | null;
  interestedPropertyType: string | null;
  propertyLocation: string | null;
  additionalNotes: string | null;
  requirements: string | null;
  lastContactDate: Date | null;
  nextFollowUpDate: Date | null;
  calls: Array<{ callStatus: CallStatus; callDate: Date; callNotes: string | null; callDurationSeconds: number | null }>;
  reminders: Array<{ status: ReminderStatus; scheduledDate: string; reason: string }>;
}

function buildRuleBasedAnalysis(c: AnalysisInput): CustomerAiAnalysis {
  let score = 45; // baseline neutral for a real estate lead
  const evidence: string[] = [];
  const riskFlags: string[] = [];

  // 1. Customer status signal
  switch (c.status) {
    case CustomerStatus.CONVERTED:
      score = 98;
      evidence.push('Customer status is CONVERTED.');
      break;
    case CustomerStatus.BUY:
      score += 38;
      evidence.push('Current customer status is BUY (explicitly interested).');
      break;
    case CustomerStatus.CALLBACK_REQUESTED:
      score += 18;
      evidence.push('Customer requested a callback.');
      break;
    case CustomerStatus.HOLD:
      score += 5;
      evidence.push('Customer status is HOLD (needs more time).');
      break;
    case CustomerStatus.NO_RESPONSE:
      score -= 12;
      riskFlags.push('Current status is NO RESPONSE.');
      break;
    case CustomerStatus.NOT_INTERESTED:
      score -= 40;
      evidence.push('Customer status is marked NOT INTERESTED.');
      break;
    default:
      evidence.push('New lead awaiting qualification.');
  }

  // 2. Call history signals
  const totalCalls = c.calls.length;
  if (totalCalls === 0) {
    evidence.push('No recorded calls yet.');
    riskFlags.push('Uncontacted customer — initiate first call.');
  } else {
    const buyCalls = c.calls.filter((x) => x.callStatus === CallStatus.BUY).length;
    const cbCalls = c.calls.filter((x) => x.callStatus === CallStatus.CALLBACK_REQUESTED).length;
    const noRespCalls = c.calls.filter((x) => x.callStatus === CallStatus.NO_RESPONSE).length;
    const holdCalls = c.calls.filter((x) => x.callStatus === CallStatus.HOLD).length;
    const niCalls = c.calls.filter((x) => x.callStatus === CallStatus.NOT_INTERESTED).length;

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

  // 3. Overdue / missed follow-ups
  const overdueCount = c.reminders.filter((r) => r.status === ReminderStatus.OVERDUE || r.status === ReminderStatus.MISSED).length;
  const rescheduledCount = c.reminders.filter((r) => r.status === ReminderStatus.RESCHEDULED).length;
  if (overdueCount > 0) {
    riskFlags.push(`${overdueCount} overdue/missed follow-up reminder(s).`);
    if (overdueCount >= 2) {
      riskFlags.push('Repeated missed follow-ups detected — immediate attention needed.');
    }
  }
  if (rescheduledCount >= 2) {
    riskFlags.push(`Follow-up has been rescheduled ${rescheduledCount} times.`);
  }

  // 4. Keyword analysis ONLY on actual notes and requirements
  const combinedText = [
    c.additionalNotes || '',
    c.requirements || '',
    ...c.calls.map((x) => x.callNotes || ''),
  ]
    .join(' ')
    .toLowerCase();

  const matchedPositive = POSITIVE_KEYWORDS.filter((kw) => combinedText.includes(kw));
  const matchedCaution = CAUTION_KEYWORDS.filter((kw) => combinedText.includes(kw));
  const matchedNegative = NEGATIVE_KEYWORDS.filter((kw) => combinedText.includes(kw));

  if (matchedPositive.length > 0) {
    score += Math.min(18, matchedPositive.length * 6);
    evidence.push(`Positive signals found in notes: ${matchedPositive.slice(0, 4).join(', ')}.`);
  }
  if (matchedCaution.length > 0) {
    evidence.push(`Timing/deliberation notes detected: ${matchedCaution.slice(0, 3).join(', ')}.`);
  }
  if (matchedNegative.length > 0) {
    score -= Math.min(25, matchedNegative.length * 12);
    evidence.push(`Negative signals found in notes: ${matchedNegative.slice(0, 3).join(', ')}.`);
  }

  // 5. Profile completeness & recency
  if (c.budgetAmount && c.interestedPropertyType && c.propertyLocation) {
    score += 5;
    evidence.push('Budget, property type, and preferred location are documented.');
  }
  if (c.lastContactDate) {
    const daysSince = Math.floor((Date.now() - c.lastContactDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSince > 14 && c.status !== CustomerStatus.CONVERTED && c.status !== CustomerStatus.NOT_INTERESTED) {
      riskFlags.push(`Last contacted ${daysSince} days ago — lead is cooling down.`);
      score -= 8;
    } else if (daysSince <= 3) {
      evidence.push(`Recently contacted (${daysSince === 0 ? 'today' : `${daysSince} day(s) ago`}).`);
    }
  }

  // Clamp score
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Derive interest level & priority
  let interestLevel: CustomerAiAnalysis['interestLevel'] = 'UNKNOWN';
  if (totalCalls === 0 && !c.additionalNotes && c.status === CustomerStatus.NEW) {
    interestLevel = 'UNKNOWN';
  } else if (score >= 70) {
    interestLevel = 'HIGH';
  } else if (score >= 40) {
    interestLevel = 'MODERATE';
  } else {
    interestLevel = 'LOW';
  }

  let recommendedPriority: CustomerPriority = CustomerPriority.MEDIUM;
  if (score >= 70 || (c.status === CustomerStatus.BUY && overdueCount > 0)) {
    recommendedPriority = CustomerPriority.HIGH;
  } else if (score < 40 || c.status === CustomerStatus.NOT_INTERESTED) {
    recommendedPriority = CustomerPriority.LOW;
  }

  // Suggested next action grounded in actual state
  let suggestedAction = 'Review customer profile and make a discovery call.';
  let suggestedFollowUpWindow = 'Within 24 hours';

  if (c.status === CustomerStatus.CONVERTED) {
    suggestedAction = 'Thank the customer, share booking documents, and ask for referrals.';
    suggestedFollowUpWindow = 'Within 7 days';
  } else if (c.status === CustomerStatus.NOT_INTERESTED) {
    suggestedAction = 'Pause active calling. Keep record archived unless customer reaches out.';
    suggestedFollowUpWindow = 'No immediate follow-up';
  } else if (overdueCount > 0) {
    suggestedAction = 'Clear overdue reminder immediately: call customer, apologize for delay, and confirm next step.';
    suggestedFollowUpWindow = 'Today (Urgent)';
  } else if (c.status === CustomerStatus.BUY) {
    suggestedAction = 'Prioritize closing: share matching property options, pricing breakdown, and propose a site visit.';
    suggestedFollowUpWindow = 'Today or tomorrow';
  } else if (c.status === CustomerStatus.CALLBACK_REQUESTED) {
    suggestedAction = 'Call back promptly at the requested time with concise property details.';
    suggestedFollowUpWindow = c.nextFollowUpDate ? 'On scheduled date' : 'Within 4 hours';
  } else if (c.status === CustomerStatus.HOLD) {
    suggestedAction = 'Send a brief property update or comparable option before checking back on their decision timeline.';
    suggestedFollowUpWindow = 'In 3 to 5 days';
  } else if (c.status === CustomerStatus.NO_RESPONSE) {
    suggestedAction = 'Retry at a different time of day. After 3 unanswered calls, send a polite text/WhatsApp summary if permitted.';
    suggestedFollowUpWindow = 'Next business day (alternate slot)';
  } else if (totalCalls === 0) {
    suggestedAction = 'Make introductory qualification call to confirm budget, property type, location, and timeline.';
    suggestedFollowUpWindow = 'Within 24 hours';
  }

  return {
    customerId: c.id,
    customerCode: c.customerCode,
    fullName: c.fullName,
    engine: 'rule-based',
    interestLevel,
    recommendedPriority,
    score,
    suggestedAction,
    suggestedFollowUpWindow,
    evidence,
    riskFlags,
    analyzedAt: new Date().toISOString(),
  };
}

async function tryExternalLlmEnhancement(
  customer: AnalysisInput,
  baseline: CustomerAiAnalysis
): Promise<CustomerAiAnalysis> {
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
      notes: c.callNotes,
    })),
    remindersSummary: {
      overdue: customer.reminders.filter((r) => r.status === ReminderStatus.OVERDUE || r.status === ReminderStatus.MISSED).length,
      rescheduled: customer.reminders.filter((r) => r.status === ReminderStatus.RESCHEDULED).length,
      pending: customer.reminders.filter((r) => r.status === ReminderStatus.PENDING).length,
    },
    baselineScore: baseline.score,
  };

  const prompt = `You are a Real Estate CRM assistant. Analyze ONLY the factual JSON below. NEVER invent facts, names, dates, budgets, or conversations not present in the JSON. Return strict JSON with keys: interestLevel ("HIGH"|"MODERATE"|"LOW"|"UNKNOWN"), recommendedPriority ("HIGH"|"MEDIUM"|"LOW"), score (0-100 integer), suggestedAction (concise string), suggestedFollowUpWindow (concise string), evidence (array of 2-4 short factual strings), riskFlags (array of 0-3 short factual strings). Facts:\n${JSON.stringify(factsPayload)}`;

  try {
    if (env.geminiApiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CustomerAiAnalysis>;
          return mergeLlmResult(baseline, parsed, 'gemini');
        }
      }
    } else if (env.openaiApiKey) {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const raw = data.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CustomerAiAnalysis>;
          return mergeLlmResult(baseline, parsed, 'openai');
        }
      }
    }
  } catch (err) {
    console.warn('[AI Service] External LLM fallback to rule-based:', (err as Error).message);
  }
  return baseline;
}

function mergeLlmResult(
  baseline: CustomerAiAnalysis,
  parsed: Partial<CustomerAiAnalysis>,
  engine: 'gemini' | 'openai'
): CustomerAiAnalysis {
  const validInterest = ['HIGH', 'MODERATE', 'LOW', 'UNKNOWN'].includes(String(parsed.interestLevel))
    ? (parsed.interestLevel as CustomerAiAnalysis['interestLevel'])
    : baseline.interestLevel;
  const validPriority = ['HIGH', 'MEDIUM', 'LOW'].includes(String(parsed.recommendedPriority))
    ? (parsed.recommendedPriority as CustomerPriority)
    : baseline.recommendedPriority;
  const score = typeof parsed.score === 'number' && Number.isFinite(parsed.score)
    ? Math.max(0, Math.min(100, Math.round(parsed.score)))
    : baseline.score;

  return {
    ...baseline,
    engine,
    interestLevel: validInterest,
    recommendedPriority: validPriority,
    score,
    suggestedAction: typeof parsed.suggestedAction === 'string' && parsed.suggestedAction.trim()
      ? parsed.suggestedAction.trim()
      : baseline.suggestedAction,
    suggestedFollowUpWindow: typeof parsed.suggestedFollowUpWindow === 'string' && parsed.suggestedFollowUpWindow.trim()
      ? parsed.suggestedFollowUpWindow.trim()
      : baseline.suggestedFollowUpWindow,
    evidence: Array.isArray(parsed.evidence) && parsed.evidence.length > 0
      ? parsed.evidence.map(String).slice(0, 6)
      : baseline.evidence,
    riskFlags: Array.isArray(parsed.riskFlags)
      ? parsed.riskFlags.map(String).slice(0, 5)
      : baseline.riskFlags,
  };
}

export async function analyzeCustomerById(customerId: string, useExternalLlm = true): Promise<CustomerAiAnalysis | null> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      calls: { orderBy: { callDate: 'desc' }, take: 25 },
      reminders: { orderBy: { scheduledAt: 'desc' }, take: 25 },
    },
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
      aiLastAnalyzedAt: new Date(),
    },
  });

  return analysis;
}

export async function generateWorkspaceInsights(params: { employeeId?: string | null; isAdmin: boolean }) {
  const customerWhere = params.isAdmin ? {} : { assignedEmployeeId: params.employeeId || '__none__' };

  const customers = await prisma.customer.findMany({
    where: customerWhere,
    include: {
      calls: { orderBy: { callDate: 'desc' }, take: 20 },
      reminders: { orderBy: { scheduledAt: 'desc' }, take: 20 },
      assignedEmployee: {
        select: { id: true, user: { select: { fullName: true } } },
      },
    },
    take: 500,
    orderBy: { updatedAt: 'desc' },
  });

  const analyzed = customers.map((c) => {
    const res = buildRuleBasedAnalysis(c);
    // Respect Admin privacy: strip raw note mentions inside Admin overview if needed
    return {
      ...res,
      customerStatus: c.status,
      primaryMobile: c.primaryMobile,
      propertyType: c.interestedPropertyType,
      propertyLocation: c.propertyLocation,
      assignedTo: c.assignedEmployee?.user.fullName || 'Unassigned',
      overdueCount: c.reminders.filter((r) => r.status === ReminderStatus.OVERDUE || r.status === ReminderStatus.MISSED).length,
      totalCalls: c.calls.length,
    };
  });

  const highlyInterested = analyzed
    .filter((a) => a.interestLevel === 'HIGH' && a.customerStatus !== CustomerStatus.CONVERTED)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const requiringAttention = analyzed
    .filter((a) => a.riskFlags.length > 0 && a.customerStatus !== CustomerStatus.NOT_INTERESTED && a.customerStatus !== CustomerStatus.CONVERTED)
    .sort((a, b) => b.overdueCount - a.overdueCount || b.score - a.score)
    .slice(0, 10);

  const repeatedMissed = analyzed
    .filter((a) => a.overdueCount >= 2)
    .sort((a, b) => b.overdueCount - a.overdueCount)
    .slice(0, 10);

  const conversionOpportunities = analyzed
    .filter((a) => (a.customerStatus === CustomerStatus.BUY || a.score >= 70) && a.customerStatus !== CustomerStatus.CONVERTED)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  // Dashboard-level factual summary statements
  const dashboardInsights: Array<{ title: string; detail: string; tone: 'info' | 'success' | 'warning' | 'danger' }> = [];

  if (customers.length === 0) {
    dashboardInsights.push({
      title: 'Waiting for customer data',
      detail: 'Add or import customers to generate real-time AI prioritization and follow-up insights.',
      tone: 'info',
    });
  } else {
    const uncontacted = analyzed.filter((a) => a.totalCalls === 0 && a.customerStatus === CustomerStatus.NEW).length;
    const highCount = analyzed.filter((a) => a.interestLevel === 'HIGH').length;
    const totalOverdue = analyzed.reduce((s, a) => s + a.overdueCount, 0);

    if (totalOverdue > 0) {
      dashboardInsights.push({
        title: `${totalOverdue} overdue follow-up(s) need attention`,
        detail: `${repeatedMissed.length} customer(s) have 2 or more missed/overdue follow-ups.`,
        tone: 'danger',
      });
    }
    if (highCount > 0) {
      dashboardInsights.push({
        title: `${highCount} high-interest lead(s) identified`,
        detail: `Based on call outcomes, status, and recorded notes across ${customers.length} customer(s).`,
        tone: 'success',
      });
    }
    if (uncontacted > 0) {
      dashboardInsights.push({
        title: `${uncontacted} new customer(s) not yet called`,
        detail: 'Scheduling first-contact reminders helps prevent lead drop-off.',
        tone: 'warning',
      });
    }
    if (dashboardInsights.length === 0) {
      dashboardInsights.push({
        title: 'Follow-ups are on track',
        detail: `All ${customers.length} analyzed customer record(s) have no overdue follow-ups right now.`,
        tone: 'success',
      });
    }
  }

  return {
    engine: env.geminiApiKey ? 'gemini (configured)' : env.openaiApiKey ? 'openai (configured)' : 'rule-based',
    externalAiEnabled: Boolean(env.geminiApiKey || env.openaiApiKey),
    totalAnalyzed: analyzed.length,
    priorityBreakdown: {
      HIGH: analyzed.filter((a) => a.recommendedPriority === CustomerPriority.HIGH).length,
      MEDIUM: analyzed.filter((a) => a.recommendedPriority === CustomerPriority.MEDIUM).length,
      LOW: analyzed.filter((a) => a.recommendedPriority === CustomerPriority.LOW).length,
    },
    dashboardInsights,
    highlyInterested,
    requiringAttention,
    repeatedMissed,
    conversionOpportunities,
  };
}
