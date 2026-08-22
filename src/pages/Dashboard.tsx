import React, { useEffect, useState } from 'react';
import StatusCards from '@/src/components/dashboard/StatusCards';
import PerformanceChart from '@/src/components/dashboard/PerformanceChart';
import RecentActivity from '@/src/components/dashboard/RecentActivity';
import { PageType, Project, Checklist } from '@/src/types';
import { projectService } from '@/src/services/projectService';
import { checklistService } from '@/src/services/checklistService';
import { currentUser } from '@/src/lib/session';
import { MoreVertical, Filter, ClipboardCheck } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface DashboardProps {
  onPageChange: (page: PageType) => void;
}

export default function Dashboard({ onPageChange }: DashboardProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<'default' | 'urgency'>('default');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      await projectService.testConnection();
      const [projectData, checklistData] = await Promise.all([
        projectService.getProjects(),
        checklistService.getChecklists()
      ]);
      setProjects(projectData);
      setChecklists(checklistData);
      setLoading(false);
    };
    fetchData();
  }, []);

  const inspectionStatusByProject = React.useMemo(() => {
    return projects.map((project) => {
      const projectChecklists = checklists.filter(c => c.projectId === project.id);
      const completed = projectChecklists.filter(c => c.status === 'Approved').length;
      const rework = projectChecklists.filter(c => c.status === 'Rework' || c.status === 'Rejected').length;
      const pending = projectChecklists.length - completed - rework;
      return { project, total: projectChecklists.length, completed, pending, rework };
    });
  }, [projects, checklists]);

  const userId = currentUser.uid;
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

      <section className="bento-card p-0 overflow-hidden shadow-soft">
        <div className="px-8 py-6 border-b border-outline-variant bg-surface-container-low/30">
          <h2 className="text-xl font-bold text-on-surface">Inspection Status by Project</h2>
          <p className="text-xs text-on-surface-variant font-medium mt-1">How many inspections are complete, pending, or need rework, per project</p>
        </div>

        {inspectionStatusByProject.length === 0 ? (
          <div className="py-16 text-center">
            <ClipboardCheck className="w-10 h-10 text-outline mx-auto mb-3 opacity-20" />
            <p className="text-sm font-bold text-on-surface-variant">No projects yet</p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant">
            {inspectionStatusByProject.map(({ project, total, completed, pending, rework }) => (
              <div key={project.id} className="px-8 py-5 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
                <div className="sm:w-56 shrink-0">
                  <p className="font-bold text-on-surface">{project.name}</p>
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest opacity-70">{project.division}</p>
                </div>

                <div className="flex-1 flex items-center gap-2 h-2 rounded-full overflow-hidden bg-surface-container-highest">
                  {total > 0 && (
                    <>
                      <div className="h-full bg-green-500" style={{ width: `${(completed / total) * 100}%` }} />
                      <div className="h-full bg-orange-500" style={{ width: `${(rework / total) * 100}%` }} />
                      <div className="h-full bg-blue-400" style={{ width: `${(pending / total) * 100}%` }} />
                    </>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs font-bold shrink-0">
                  <span className="flex items-center gap-1.5 text-green-700"><span className="w-2 h-2 rounded-full bg-green-500" />{completed} Completed</span>
                  <span className="flex items-center gap-1.5 text-blue-700"><span className="w-2 h-2 rounded-full bg-blue-400" />{pending} Pending</span>
                  <span className="flex items-center gap-1.5 text-orange-700"><span className="w-2 h-2 rounded-full bg-orange-500" />{rework} Rework</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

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
