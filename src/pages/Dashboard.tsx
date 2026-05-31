import React, { useEffect, useState } from 'react';
import StatusCards from '@/src/components/dashboard/StatusCards';
import PerformanceChart from '@/src/components/dashboard/PerformanceChart';
import RecentActivity from '@/src/components/dashboard/RecentActivity';
import { PageType, Project } from '@/src/types';
import { projectService } from '@/src/services/projectService';
import { auth } from '@/src/lib/firebase';
import { MoreVertical, Filter, ArrowUpRight, ClipboardList, FileText, ShieldCheck, Clock } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface DashboardProps {
  onPageChange: (page: PageType) => void;
}

export default function Dashboard({ onPageChange }: DashboardProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<'default' | 'urgency'>('default');

  useEffect(() => {
    const fetchProjects = async () => {
      setLoading(true);
      await projectService.testConnection();
      const data = await projectService.getProjects();
      setProjects(data);
      setLoading(false);
    };
    fetchProjects();
  }, []);

  const userId = auth.currentUser?.uid;
  const assignedProjects = projects.filter(p => p.assigneeIds?.includes(userId || '') || p.createdBy === userId);
  const selectedProject = assignedProjects[0];

  const sortedProjects = React.useMemo(() => {
    if (sortOrder === 'urgency') {
      return [...assignedProjects].sort((a, b) => {
        if (a.progress !== b.progress) return a.progress - b.progress;
        return a.deadline.localeCompare(b.deadline);
      });
    }
    return assignedProjects;
  }, [assignedProjects, sortOrder]);

  const toggleSort = () => {
    setSortOrder(sortOrder === 'default' ? 'urgency' : 'default');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {selectedProject && (
        <div className="flex items-center gap-3 animate-in fade-in slide-in-from-left duration-500">
          <div className="w-1 h-8 bg-primary rounded-full" />
          <div>
            <h1 className="text-2xl font-bold text-on-surface">{selectedProject.name}</h1>
            <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest">{selectedProject.division}</p>
          </div>
        </div>
      )}
      
      <StatusCards projects={projects} />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <button 
          onClick={() => onPageChange('Checklists')}
          className="bento-card bg-primary text-white hover:brightness-110 transition-all flex flex-col items-center justify-center gap-3 py-10 group"
        >
          <ClipboardList className="w-10 h-10 group-hover:scale-110 transition-transform" />
          <span className="font-black text-sm uppercase tracking-widest">Active Inspections</span>
        </button>
        <button 
          onClick={() => onPageChange('Templates')}
          className="bento-card border-none bg-surface-container-high hover:bg-surface-container-highest transition-all flex flex-col items-center justify-center gap-3 py-10 group"
        >
          <FileText className="w-10 h-10 text-primary group-hover:scale-110 transition-transform" />
          <span className="font-black text-sm uppercase tracking-widest text-on-surface">Manage Protocols</span>
        </button>
        <button 
          onClick={() => onPageChange('Records')}
          className="bento-card border-none bg-surface-container-high hover:bg-surface-container-highest transition-all flex flex-col items-center justify-center gap-3 py-10 group"
        >
          <ShieldCheck className="w-10 h-10 text-green-600 group-hover:scale-110 transition-transform" />
          <span className="font-black text-sm uppercase tracking-widest text-on-surface">Compliance Ledger</span>
        </button>
        <div className="bento-card border-2 border-dashed border-outline-variant flex flex-col items-center justify-center gap-2 py-10 opacity-60">
          <Clock className="w-8 h-8 text-outline" />
          <span className="font-bold text-xs uppercase tracking-widest text-outline">Analytics Coming Soon</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <PerformanceChart projects={projects} />
        <RecentActivity onViewAll={() => onPageChange('Activity')} />
      </div>

      <section className="bento-card p-0 overflow-hidden shadow-soft">
        <div className="px-8 py-6 border-b border-outline-variant flex justify-between items-center bg-surface-container-low/30">
          <h2 className="text-xl font-bold text-on-surface">Assigned Projects Overview</h2>
          <button 
            onClick={toggleSort}
            className={cn(
              "flex items-center gap-2 font-bold text-xs uppercase tracking-widest px-4 py-2 rounded-lg transition-all",
              sortOrder === 'urgency' ? "bg-primary text-white shadow-md" : "text-primary hover:bg-primary/5 shadow-sm"
            )}
          >
            <Filter className={cn("w-4 h-4", sortOrder === 'urgency' ? "animate-pulse" : "")} />
            {sortOrder === 'urgency' ? 'Urgency Sorted' : 'Sort by Urgency'}
          </button>
        </div>
        
        <div className="overflow-x-auto overflow-y-auto max-h-[500px]">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant sticky top-0 bg-surface">
                <th className="px-8 py-4 text-xs text-outline uppercase tracking-widest font-bold">Project Name</th>
                <th className="px-8 py-4 text-xs text-outline uppercase tracking-widest font-bold">Status</th>
                <th className="px-8 py-4 text-xs text-outline uppercase tracking-widest font-bold">Progress</th>
                <th className="px-8 py-4 text-xs text-outline uppercase tracking-widest font-bold">Deadline</th>
                <th className="px-8 py-4 w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {sortedProjects.map((project) => (
                <tr key={project.id} className="hover:bg-primary/5 transition-colors cursor-pointer group">
                  <td className="px-8 py-4">
                    <p className="font-bold text-on-surface group-hover:text-primary transition-colors">{project.name}</p>
                    <p className="text-[10px] text-on-surface-variant font-semibold">{project.division}</p>
                  </td>
                  <td className="px-8 py-4">
                    <span className={cn(
                      "px-3 py-1 rounded-full text-[9px] font-bold border uppercase tracking-widest",
                      project.status === 'Completed' ? "bg-green-50 text-green-700 border-green-200" : 
                      project.status === 'Pending' ? "bg-blue-50 text-blue-700 border-blue-200" :
                      project.status === 'Rework' ? "bg-orange-50 text-orange-700 border-orange-200" : 
                      "bg-red-50 text-red-700 border-red-200"
                    )}>
                      {project.status}
                    </span>
                  </td>
                  <td className="px-8 py-4 w-48">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                        <div 
                          className={cn("h-full transition-all duration-1000", 
                            project.status === 'Completed' ? 'bg-primary' : 
                            project.status === 'Pending' ? 'bg-blue-500' :
                            project.status === 'Rework' ? 'bg-orange-500' : 'bg-red-500'
                          )} 
                          style={{ width: `${project.progress}%` }} 
                        />
                      </div>
                      <span className="text-[10px] font-bold text-on-surface">{project.progress}%</span>
                    </div>
                  </td>
                  <td className="px-8 py-4 text-sm text-on-surface-variant font-medium">{project.deadline}</td>
                  <td className="px-8 py-4 text-right">
                    <button className="text-outline hover:text-primary transition-colors p-1">
                      <MoreVertical className="w-5 h-5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
