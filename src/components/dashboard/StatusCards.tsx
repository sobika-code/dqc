import React, { useState, useEffect } from 'react';
import { Hourglass, CheckCircle, FileEdit, AlertCircle, ClipboardList, ShieldCheck, FileText } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Project } from '@/src/types';
import { checklistService } from '@/src/services/checklistService';
import { recordService } from '@/src/services/recordService';
import { templateService } from '@/src/services/templateService';

interface StatusCardsProps {
  projects: Project[];
}

export default function StatusCards({ projects }: StatusCardsProps) {
  const [counts, setCounts] = useState({
    checklists: 0,
    records: 0,
    templates: 0
  });

  useEffect(() => {
    const fetchCounts = async () => {
      const [c, r, t] = await Promise.all([
        checklistService.getChecklists(),
        recordService.getRecords(),
        templateService.getTemplates()
      ]);
      setCounts({
        checklists: c.length,
        records: r.length,
        templates: t.length
      });
    };
    fetchCounts();
  }, []);

  const stats = [
    {
      label: 'Total Projects',
      value: projects.length,
      change: 'Active portfolio',
      icon: Hourglass,
      color: 'text-primary',
      bgColor: 'bg-primary/10'
    },
    {
      label: 'Inspections',
      value: counts.checklists,
      change: 'In progress',
      icon: ClipboardList,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50'
    },
    {
      label: 'Verified Records',
      value: counts.records,
      change: 'Audit ready',
      icon: ShieldCheck,
      color: 'text-green-600',
      bgColor: 'bg-green-50'
    },
    {
      label: 'Protocols',
      value: counts.templates,
      change: 'Standardized',
      icon: FileText,
      color: 'text-orange-600',
      bgColor: 'bg-orange-50'
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat, i) => (
        <div key={i} className="bento-card hover:scale-[1.02] cursor-pointer group">
          <div className="flex justify-between items-start mb-4">
            <div className={cn(
              "w-12 h-12 rounded-lg flex items-center justify-center transition-colors shadow-sm",
              stat.bgColor,
              stat.color,
              "group-hover:bg-primary group-hover:text-white"
            )}>
              <stat.icon className="w-6 h-6" />
            </div>
            <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">{stat.label}</span>
          </div>
          <div className="flex items-end justify-between">
            <h3 className="text-3xl font-bold text-on-surface">{stat.value}</h3>
            <span className={cn(
              "text-xs font-semibold",
              stat.label === 'Overdue' ? 'text-red-600' : 
              stat.label === 'Rework' ? 'text-orange-600' :
              stat.label === 'Completed' ? 'text-green-600' : 'text-primary'
            )}>
              {stat.change}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
