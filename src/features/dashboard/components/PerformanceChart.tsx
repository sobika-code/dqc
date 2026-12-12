import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import { Checklist, Project } from '@/src/types';
import { cn } from '@/src/shared/lib/utils';

interface PerformanceChartProps {
  checklists: Checklist[];
  projects: Project[];
}

type Period = 'Daily' | 'Weekly' | 'Monthly';
type ChartType = 'bar' | 'pie';

const STATUS_COLORS: Record<string, string> = {
  'In Progress': '#2563eb',
  'Under Review': '#0d9488',
  'Completed': '#16a34a',
  'Rework': '#f59e0b',
};

const PROJECT_STATUS_COLORS: Record<string, string> = {
  Pending: '#2563eb',
  Completed: '#16a34a',
  Rework: '#f59e0b',
  Overdue: '#dc2626',
};

function classify(status: Checklist['status']): keyof typeof STATUS_COLORS {
  if (status === 'Approved') return 'Completed';
  if (status === 'Submitted' || status === 'Review') return 'Under Review';
  if (status === 'Rework' || status === 'Rejected') return 'Rework';
  return 'In Progress';
}

function withinWindow(dateStr: string, period: Period): boolean {
  const date = new Date(dateStr);
  const now = new Date();
  const days = period === 'Daily' ? 7 : period === 'Weekly' ? 56 : 180;
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return date >= cutoff;
}

function bucketLabel(dateStr: string, period: Period): string {
  const date = new Date(dateStr);
  if (period === 'Daily') return date.toLocaleDateString([], { weekday: 'short' });
  if (period === 'Weekly') {
    const oneJan = new Date(date.getFullYear(), 0, 1);
    const week = Math.ceil(((date.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7);
    return `Wk ${week}`;
  }
  return date.toLocaleDateString([], { month: 'short' });
}

export default function PerformanceChart({ checklists, projects }: PerformanceChartProps) {
  const [period, setPeriod] = useState<Period>('Weekly');
  const [chartType, setChartType] = useState<ChartType>('bar');

  // No inspections started yet anywhere — fall back to project status so the
  // widget never sits blank on a fresh workspace.
  const hasAnyChecklists = checklists.length > 0;

  const scoped = checklists.filter(c => withinWindow(c.createdAt, period));

  const barData = React.useMemo(() => {
    if (!hasAnyChecklists) {
      return Object.entries(
        projects.reduce<Record<string, number>>((acc, p) => {
          acc[p.status] = (acc[p.status] || 0) + 1;
          return acc;
        }, {})
      ).map(([name, value]) => ({ name, value, color: PROJECT_STATUS_COLORS[name] }));
    }
    const buckets = new Map<string, number>();
    scoped.forEach(c => {
      const label = bucketLabel(c.createdAt, period);
      buckets.set(label, (buckets.get(label) || 0) + 1);
    });
    return Array.from(buckets.entries()).map(([name, value]) => ({ name, value }));
  }, [scoped, period, hasAnyChecklists, projects]);

  const pieData = React.useMemo(() => {
    if (!hasAnyChecklists) {
      return Object.entries(
        projects.reduce<Record<string, number>>((acc, p) => {
          acc[p.status] = (acc[p.status] || 0) + 1;
          return acc;
        }, {})
      )
        .filter(([, value]) => value > 0)
        .map(([name, value]) => ({ name, value, color: PROJECT_STATUS_COLORS[name] }));
    }
    const buckets: Record<string, number> = { 'In Progress': 0, 'Under Review': 0, 'Completed': 0, 'Rework': 0 };
    scoped.forEach(c => { buckets[classify(c.status)]++; });
    return Object.entries(buckets)
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({ name, value, color: STATUS_COLORS[name] }));
  }, [scoped, hasAnyChecklists, projects]);

  return (
    <div className="bento-card lg:col-span-2">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-8">
        <div>
          <h2 className="text-xl font-bold text-on-surface">Product Status Visualization</h2>
          <p className="text-sm text-on-surface-variant">Inspection workload distribution</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1 bg-surface-container-low rounded-full p-1">
            {(['Daily', 'Weekly', 'Monthly'] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all",
                  period === p ? "bg-primary text-white shadow-sm" : "text-on-surface-variant hover:text-primary"
                )}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex gap-1 bg-surface-container-low rounded-full p-1">
            <button
              onClick={() => setChartType('bar')}
              title="Bar chart"
              className={cn("p-1.5 rounded-full transition-all", chartType === 'bar' ? "bg-primary text-white shadow-sm" : "text-on-surface-variant hover:text-primary")}
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setChartType('pie')}
              title="Pie chart"
              className={cn("p-1.5 rounded-full transition-all", chartType === 'pie' ? "bg-primary text-white shadow-sm" : "text-on-surface-variant hover:text-primary")}
            >
              <PieChartIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {!hasAnyChecklists && (
        <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant -mt-4 mb-2">
          No inspections started yet — showing project status
        </p>
      )}

      <div className="h-64 mt-4">
        {(chartType === 'bar' ? barData : pieData).length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm font-medium text-on-surface-variant">
            No inspections in this period
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart data={barData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                  dy={10}
                />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0px 8px 24px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                    fontWeight: 'bold'
                  }}
                />
                <Bar dataKey="value" name="Inspections" radius={[6, 6, 0, 0]} barSize={40} fill="#2563eb">
                  {barData.map((entry: any, index) => (
                    <Cell key={`bar-cell-${index}`} fill={entry.color || '#2563eb'} />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0px 8px 24px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                    fontWeight: 'bold'
                  }}
                />
                <Legend
                  verticalAlign="bottom"
                  height={24}
                  formatter={(value) => <span className="text-xs font-bold text-on-surface-variant">{value}</span>}
                />
              </PieChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
