import React, { useEffect, useState } from 'react';
import StatusCards from '@/src/components/dashboard/StatusCards';
import PerformanceChart from '@/src/components/dashboard/PerformanceChart';
import RecentActivity from '@/src/components/dashboard/RecentActivity';
import { PageType, Project, Checklist, Template } from '@/src/types';
import { projectService } from '@/src/services/projectService';
import { checklistService } from '@/src/services/checklistService';
import { templateService } from '@/src/services/templateService';
import { currentUser } from '@/src/lib/session';
import { motion } from 'framer-motion';
import { MoreVertical, Filter, ClipboardCheck, Compass, CheckCircle2, Clock3, RotateCcw, ArrowLeft, FileText, Bell } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Skeleton, SkeletonCard, SkeletonRow } from '@/src/components/ui/Skeleton';

interface DashboardProps {
  onPageChange: (page: PageType) => void;
}

const VISION_STATEMENT = 'To build a trusted system that consistently delivers quality and enables sustainable growth.';

export default function Dashboard({ onPageChange }: DashboardProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<'default' | 'urgency'>('default');
  const [selectedProjectId, setSelectedProjectId] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      await projectService.testConnection();
      const [projectData, checklistData, templateData] = await Promise.all([
        projectService.getProjects(),
        checklistService.getChecklists(),
        templateService.getTemplates()
      ]);
      setProjects(projectData);
      setChecklists(checklistData);
      setTemplates(templateData);
      setLoading(false);
    };
    fetchData();
  }, []);

  const inspectionStatusByProject = React.useMemo(() => {
    return projects.map((project) => {
      const projectChecklists = checklists.filter(c => c.projectId === project.id);
      const completed = projectChecklists.filter(c => c.status === 'Approved').length;
      const underReview = projectChecklists.filter(c => c.status === 'Submitted' || c.status === 'Review').length;
      const inProgress = projectChecklists.length - completed - underReview;
      return { project, total: projectChecklists.length, completed, underReview, inProgress };
    });
  }, [projects, checklists]);

  const selectedProjectStatus = React.useMemo(
    () => inspectionStatusByProject.find(row => row.project.id === selectedProjectId),
    [inspectionStatusByProject, selectedProjectId]
  );

  const userId = currentUser.uid;
  const assignedProjects = projects.filter(p => p.assigneeIds?.includes(userId || '') || p.createdBy === userId);

  const visibleProjects = React.useMemo(() => {
    const base = selectedProjectId ? assignedProjects.filter(p => p.id === selectedProjectId) : assignedProjects;
    if (sortOrder === 'urgency') {
      return [...base].sort((a, b) => {
        if (a.progress !== b.progress) return a.progress - b.progress;
        return a.deadline.localeCompare(b.deadline);
      });
    }
    return base;
  }, [assignedProjects, sortOrder, selectedProjectId]);

  const toggleSort = () => {
    setSortOrder(sortOrder === 'default' ? 'urgency' : 'default');
  };

  const templatesPendingReview = templates.filter(t => t.status === 'Submitted' || t.status === 'Review').length;
  const inspectionsPendingApproval = checklists.filter(c => c.status === 'Submitted' || c.status === 'Review').length;

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
        <div className="bento-card p-0 overflow-hidden">
          <div className="p-6 border-b border-outline-variant"><Skeleton className="h-5 w-56" /></div>
          <div className="divide-y divide-outline-variant">
            {Array.from({ length: 3 }).map((_, i) => <SkeletonRow key={i} />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="bento-card bg-gradient-to-r from-primary/5 via-secondary/5 to-transparent border-primary/10 flex items-center gap-5 py-6"
      >
        <div className="icon-badge w-14 h-14 bg-primary/10 text-primary shrink-0">
          <Compass className="w-6 h-6" />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1.5">Our Vision</p>
          <p className="text-lg font-bold text-on-surface leading-snug">&ldquo;{VISION_STATEMENT}&rdquo;</p>
        </div>
      </motion.div>

      <div>
        <h1 className="text-2xl font-bold text-on-surface">Checklist Status Overview</h1>
        <p className="text-sm text-on-surface-variant font-medium">
          {selectedProjectStatus ? `Showing data for ${selectedProjectStatus.project.name}` : 'Showing data across all projects'}
        </p>
      </div>

      <StatusCards projects={projects} />

      <section className="bento-card p-0 overflow-hidden shadow-soft">
        <div className="px-8 py-6 border-b border-outline-variant bg-surface-container-low/30 flex items-center gap-4">
          {selectedProjectStatus && (
            <button
              onClick={() => setSelectedProjectId('')}
              title="Back to all projects"
              className="btn-press icon-badge w-10 h-10 bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h2 className="text-xl font-bold text-on-surface">Inspection Status by Project</h2>
            <p className="text-xs text-on-surface-variant font-medium mt-1">In progress, under review, and completed — per project</p>
          </div>
        </div>

        {inspectionStatusByProject.length === 0 ? (
          <div className="py-16 text-center">
            <ClipboardCheck className="w-10 h-10 text-outline mx-auto mb-3 opacity-20" />
            <p className="text-sm font-bold text-on-surface-variant">No projects yet</p>
          </div>
        ) : selectedProjectStatus ? (
          <div className="p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold text-on-surface">{selectedProjectStatus.project.name}</h3>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{selectedProjectStatus.project.division}</p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-black text-primary tabular-nums">
                  {selectedProjectStatus.total > 0 ? Math.round((selectedProjectStatus.completed / selectedProjectStatus.total) * 100) : 0}%
                </p>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Complete</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-outline-variant p-5 bg-blue-50">
                <div className="icon-badge w-10 h-10 bg-blue-100 text-blue-600 mb-3"><RotateCcw className="w-5 h-5" /></div>
                <p className="text-2xl font-extrabold text-on-surface">{selectedProjectStatus.inProgress}</p>
                <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest mt-1">In Progress</p>
              </div>
              <div className="rounded-2xl border border-outline-variant p-5 bg-warning/5">
                <div className="icon-badge w-10 h-10 bg-warning/10 text-warning mb-3"><Clock3 className="w-5 h-5" /></div>
                <p className="text-2xl font-extrabold text-on-surface">{selectedProjectStatus.underReview}</p>
                <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest mt-1">Under Review</p>
              </div>
              <div className="rounded-2xl border border-outline-variant p-5 bg-success/5">
                <div className="icon-badge w-10 h-10 bg-success/10 text-success mb-3"><CheckCircle2 className="w-5 h-5" /></div>
                <p className="text-2xl font-extrabold text-on-surface">{selectedProjectStatus.completed}</p>
                <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest mt-1">Completed</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant">
            {inspectionStatusByProject.map(({ project, total, completed, underReview, inProgress }) => (
              <button
                key={project.id}
                onClick={() => setSelectedProjectId(project.id)}
                className="w-full text-left px-8 py-5 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8 hover:bg-primary/5 transition-colors"
              >
                <div className="sm:w-56 shrink-0">
                  <p className="font-bold text-on-surface">{project.name}</p>
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest opacity-70">{project.division}</p>
                </div>

                <div className="flex-1 flex items-center gap-2 h-2 rounded-full overflow-hidden bg-surface-container-highest">
                  {total > 0 && (
                    <>
                      <div className="h-full bg-success" style={{ width: `${(completed / total) * 100}%` }} />
                      <div className="h-full bg-warning" style={{ width: `${(underReview / total) * 100}%` }} />
                      <div className="h-full bg-blue-400" style={{ width: `${(inProgress / total) * 100}%` }} />
                    </>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs font-bold shrink-0">
                  <span className="flex items-center gap-1.5 text-blue-700"><span className="w-2 h-2 rounded-full bg-blue-400" />{inProgress} In Progress</span>
                  <span className="flex items-center gap-1.5 text-amber-700"><span className="w-2 h-2 rounded-full bg-warning" />{underReview} Under Review</span>
                  <span className="flex items-center gap-1.5 text-green-700"><span className="w-2 h-2 rounded-full bg-success" />{completed} Completed</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <PerformanceChart checklists={checklists} projects={projects} />
        <RecentActivity onViewAll={() => onPageChange('Activity')} projectId={selectedProjectId || undefined} />
      </div>

      <section className="bento-card p-0 overflow-hidden shadow-soft">
        <div className="px-8 py-6 border-b border-outline-variant bg-surface-container-low/30 space-y-4">
          <div className="flex justify-between items-center">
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

          {(templatesPendingReview > 0 || inspectionsPendingApproval > 0) && (
            <div className="flex flex-wrap gap-3">
              {templatesPendingReview > 0 && (
                <button
                  onClick={() => onPageChange('Templates')}
                  className="btn-press flex items-center gap-2 pl-3 pr-4 py-2 rounded-full bg-tertiary/10 text-tertiary text-xs font-bold hover:bg-tertiary/20 transition-all"
                >
                  <span className="icon-badge w-6 h-6 bg-tertiary/20"><FileText className="w-3.5 h-3.5" /></span>
                  {templatesPendingReview} Template{templatesPendingReview !== 1 ? 's' : ''} Sent for Review
                </button>
              )}
              {inspectionsPendingApproval > 0 && (
                <button
                  onClick={() => onPageChange('Checklists')}
                  className="btn-press flex items-center gap-2 pl-3 pr-4 py-2 rounded-full bg-warning/10 text-warning text-xs font-bold hover:bg-warning/20 transition-all"
                >
                  <span className="icon-badge w-6 h-6 bg-warning/20"><Bell className="w-3.5 h-3.5" /></span>
                  {inspectionsPendingApproval} Inspection{inspectionsPendingApproval !== 1 ? 's' : ''} Pending Approval
                </button>
              )}
            </div>
          )}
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
              {visibleProjects.map((project) => (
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
                      project.status === 'Rework' ? "bg-amber-50 text-amber-700 border-amber-200" :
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
                            project.status === 'Rework' ? 'bg-amber-500' : 'bg-red-500'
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
