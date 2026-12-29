import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Flame, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, EmptyState, PageLoader, StatCard } from '../../components/ui/Primitives';

interface InsightItem {
  customerId: string;
  customerCode: string;
  fullName: string;
  primaryMobile: string;
  score: number;
  interestLevel: string;
  recommendedPriority: string;
  suggestedAction: string;
  overdueCount: number;
  assignedTo: string;
  evidence: string[];
  riskFlags: string[];
}

interface WorkspaceInsights {
  engine: string;
  externalAiEnabled: boolean;
  totalAnalyzed: number;
  priorityBreakdown: { HIGH: number; MEDIUM: number; LOW: number };
  dashboardInsights: Array<{ title: string; detail: string; tone: 'info' | 'success' | 'warning' | 'danger' }>;
  highlyInterested: InsightItem[];
  requiringAttention: InsightItem[];
  repeatedMissed: InsightItem[];
  conversionOpportunities: InsightItem[];
}

export const AiInsightsPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<WorkspaceInsights | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get<WorkspaceInsights>('/ai/insights');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <PageLoader label="Analyzing live CRM records..." />;
  if (!data) return null;

  const renderList = (title: string, icon: React.ReactNode, items: InsightItem[], emptyText: string) => (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        {icon}
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
        <Badge className="ml-auto bg-slate-100 text-slate-600 border-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:border-slate-700">
          {items.length}
        </Badge>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<Sparkles className="h-6 w-6" />} title="None right now" description={emptyText} />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => (
            <div key={item.customerId} className="p-4 hover:bg-slate-50 dark:hover:bg-navy-800/40 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <button
                    onClick={() => navigate(`/customers/${item.customerId}`)}
                    className="font-bold text-sm text-slate-900 dark:text-white hover:text-blue-600"
                  >
                    {item.fullName}
                  </button>
                  <p className="text-xs text-slate-500">
                    {item.customerCode} • {item.primaryMobile} • {item.assignedTo}
                  </p>
                </div>
                <Badge className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                  Score {item.score}
                </Badge>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200">{item.suggestedAction}</p>
              {item.evidence[0] && (
                <p className="text-[11px] text-slate-500">Evidence: {item.evidence[0]}</p>
              )}
              {item.riskFlags[0] && (
                <p className="text-[11px] font-medium text-red-600 dark:text-red-400">Flag: {item.riskFlags[0]}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-blue-600" /> AI Insights & Lead Prioritization
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Explainable recommendations grounded strictly in your actual CRM data. Engine: <strong>{data.engine}</strong>.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Refresh Analysis
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Records Analyzed" value={data.totalAnalyzed} icon={<Sparkles className="h-5 w-5" />} accent="navy" />
        <StatCard title="High Priority" value={data.priorityBreakdown.HIGH} icon={<Flame className="h-5 w-5" />} accent="red" />
        <StatCard title="Medium Priority" value={data.priorityBreakdown.MEDIUM} icon={<TrendingUp className="h-5 w-5" />} accent="orange" />
        <StatCard title="Low Priority" value={data.priorityBreakdown.LOW} icon={<AlertTriangle className="h-5 w-5" />} accent="slate" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderList(
          'Highly Interested Customers',
          <Flame className="h-4 w-4 text-emerald-600" />,
          data.highlyInterested,
          'Customers with BUY outcomes or strong positive note signals will appear here.'
        )}
        {renderList(
          'Requiring Immediate Attention',
          <AlertTriangle className="h-4 w-4 text-orange-500" />,
          data.requiringAttention,
          'Uncontacted, cooling, or overdue leads needing follow-up will appear here.'
        )}
        {renderList(
          'Repeated Missed Follow-ups (2+)',
          <AlertTriangle className="h-4 w-4 text-red-600" />,
          data.repeatedMissed,
          'Great job! No customers currently have repeated missed follow-ups.'
        )}
        {renderList(
          'Potential Conversion Opportunities',
          <TrendingUp className="h-4 w-4 text-blue-600" />,
          data.conversionOpportunities,
          'High-scoring leads ready for closing or site visits will appear here.'
        )}
      </div>
    </div>
  );
};
