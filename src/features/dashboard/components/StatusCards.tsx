import React, { useState, useEffect } from 'react';
import { Hourglass, FileText, ShieldCheck, ArrowUpRight, TrendingUp } from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import { Project } from '@/src/types';
import { recordService } from '@/src/features/records/services/recordService';
import { templateService } from '@/src/features/templates/services/templateService';
import { useCountUp } from '@/src/shared/lib/useCountUp';
import { SkeletonCard } from '@/src/shared/components/ui/Skeleton';

interface StatusCardsProps {
  projects: Project[];
}

function StatCard(props) {
  const stat = props.stat;
  const animatedValue = useCountUp(stat.value);

  if (stat.hero) {
    return (
      <div className="bento-card bg-secondary text-white border-secondary hover:-translate-y-0.5 hover:shadow-elevated cursor-pointer transition-all duration-200 relative overflow-hidden">
        <div className="absolute -top-8 -right-8 w-32 h-32 rounded-full bg-white/5" />
        <div className="flex justify-between items-start mb-5 relative">
          <span className="text-[11px] font-bold text-white/70 uppercase tracking-wider">{stat.label}</span>
          <span className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center text-white shrink-0">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        </div>
        <div className="flex items-end justify-between relative">
          <h3 className="text-4xl font-extrabold tabular-nums">{animatedValue}</h3>
        </div>
        <div className="flex items-center gap-1.5 mt-3 text-[11px] font-semibold text-white/70 relative">
          <TrendingUp className="w-3.5 h-3.5" />
          {stat.change}
        </div>
      </div>
    );
  }

  return (
    <div className="bento-card bento-card-hover cursor-pointer group">
      <div className="flex justify-between items-start mb-5">
        <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">{stat.label}</span>
        <span className={cn('w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all', stat.color, 'border-outline-variant group-hover:border-transparent', stat.hoverBg)}>
          <ArrowUpRight className="w-4 h-4" />
        </span>
      </div>
      <div className="flex items-end justify-between">
        <h3 className="text-4xl font-extrabold text-on-surface tabular-nums">{animatedValue}</h3>
      </div>
      <div className="flex items-center gap-1.5 mt-3 text-[11px] font-semibold text-primary">
        <stat.icon className="w-3.5 h-3.5" />
        {stat.change}
      </div>
    </div>
  );
}

export default function StatusCards({ projects }: StatusCardsProps) {
  const [counts, setCounts] = useState({ records: 0, templates: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCounts = async () => {
      const [r, t] = await Promise.all([
        recordService.getRecords(),
        templateService.getTemplates()
      ]);
      setCounts({
        records: r.length,
        templates: t.length
      });
      setLoading(false);
    };
    fetchCounts();
  }, []);

  const stats = [
    {
      label: 'Total Projects',
      value: projects.length,
      change: 'Active portfolio',
      icon: Hourglass,
      hero: true
    },
    {
      label: 'Inspection Templates',
      value: counts.templates,
      change: 'Inspection templates',
      icon: FileText,
      color: 'text-tertiary',
      hoverBg: 'group-hover:bg-tertiary group-hover:text-white'
    },
    {
      label: 'Total Inspection Records',
      value: counts.records,
      change: 'Audit ready',
      icon: ShieldCheck,
      color: 'text-success',
      hoverBg: 'group-hover:bg-success group-hover:text-white'
    }
  ];

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
      {stats.map((stat, i) => (
        <StatCard key={i} stat={stat} />
      ))}
    </div>
  );
}
