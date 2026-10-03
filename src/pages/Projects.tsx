import React, { useState, useEffect, useMemo } from 'react';
import { 
  FolderPlus, 
  ChevronRight, 
  ChevronDown, 
  Folder, 
  CheckSquare, 
  MoreVertical,
  Filter,
  Search,
  Plus,
  Trash2,
  Edit,
  Download,
  X,
  PlusCircle,
  FileText,
  AlertCircle,
  CheckCircle2,
  Clock,
  RotateCcw
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { projectService } from '@/src/services/projectService';
import { templateService } from '@/src/services/templateService';
import { checklistService } from '@/src/services/checklistService';
import { Project, ProjectStatus, Template } from '@/src/types';
import { currentUser } from '@/src/lib/session';
import { SkeletonRow } from '@/src/components/ui/Skeleton';
import { toast } from '@/src/lib/toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const PREDEFINED_PROJECTS: Partial<Project>[] = [
  { name: 'G Gaiter', division: 'Medical', version: 'V1.0', deadline: '2023-12-01' },
  { name: 'G Kai', division: 'Medical', version: 'V1.0', deadline: '2024-01-15' },
  { name: 'Bandicoot', division: 'Cleantech', version: 'V1.0', deadline: '2024-02-10' },
  { name: 'Bandicoot Mobility Plus', division: 'Cleantech', version: 'V1.0', deadline: '2024-03-05' },
  { name: 'Bandicoot X', division: 'Cleantech', version: 'V1.0', deadline: '2024-04-05' },
];

export default function Projects({ onPageChange }: { onPageChange?: (page: any) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'All'>('All');
  const [createdByMe, setCreatedByMe] = useState(false);
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    division: '',
    version: '',
    deadline: '',
    status: 'Pending' as ProjectStatus
  });

  const fetchProjects = async () => {
    setLoading(true);
    const [pData, tData] = await Promise.all([
      projectService.getProjects({
        status: statusFilter === 'All' ? undefined : statusFilter,
        createdByMe
      }),
      templateService.getTemplates()
    ]);
    setProjects(pData);
    setTemplates(tData.filter(t => t.status === 'Published'));
    setLoading(false);
  };

  const handleStartInspection = (project: Project) => {
    setSelectedProject(project);
    setIsTemplateModalOpen(true);
  };

  const handleCreateChecklist = async (templateId: string) => {
    if (!selectedProject) return;
    const template = templates.find(t => t.id === templateId);
    if (!template) return;

    try {
      await checklistService.createChecklist({
        templateId: template.id,
        projectId: selectedProject.id,
        projectName: selectedProject.name,
        name: `${template.name} - ${selectedProject.name}`,
        description: template.description,
        items: template.items,
        status: 'Draft',
        assignedTo: currentUser.displayName || 'Inspector',
        docNo: template.docNo,
        revision: template.revision,
        templateName: template.name,
      });
      setIsTemplateModalOpen(false);
      toast.success('Inspection started', `${template.name} launched for ${selectedProject.name}.`);
      if (onPageChange) onPageChange('Checklists');
    } catch (e) {
      toast.error('Could not start inspection', 'Please try again.');
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [statusFilter, createdByMe]);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => 
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.division.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.version.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [projects, searchTerm]);

  const handleOpenModal = (project?: Project) => {
    if (project) {
      setEditingProject(project);
      setFormData({
        name: project.name,
        division: project.division,
        version: project.version,
        deadline: project.deadline,
        status: project.status
      });
    } else {
      setEditingProject(null);
      setFormData({
        name: '',
        division: '',
        version: '',
        deadline: new Date().toISOString().split('T')[0],
        status: 'Pending'
      });
    }
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (editingProject) {
      await projectService.updateProject(editingProject.id, formData);
      toast.success('Project updated', `${formData.name} was saved.`);
    } else {
      await projectService.createProject(formData);
      toast.success('Project created', `${formData.name} was added to the portfolio.`);
    }
    setIsModalOpen(false);
    fetchProjects();
  };

  const handleDelete = async (id: string) => {
    const project = projects.find(p => p.id === id);
    if (window.confirm('Are you sure you want to delete this project?')) {
      await projectService.deleteProject(id);
      toast.success('Project deleted', project ? `${project.name} was removed.` : undefined);
      fetchProjects();
    }
  };

  const handleSeed = async () => {
    if (!confirm('This will replace all current projects with the predefined Medical & Cleantech sample set. Continue?')) return;

    setLoading(true);
    const existing = await projectService.getProjects();
    for (const p of existing) {
      await projectService.deleteProject(p.id);
    }
    for (const p of PREDEFINED_PROJECTS) {
      await projectService.createProject(p);
    }
    toast.success('Predefined projects seeded', `Replaced with ${PREDEFINED_PROJECTS.length} sample projects (Medical & Cleantech).`);
    fetchProjects();
  };

  const exportPDF = () => {
    const doc = new jsPDF() as any;
    doc.text('Assigned Projects Report', 14, 15);
    const tableData = filteredProjects.map(p => [
      p.division, 
      p.name, 
      p.version, 
      p.status, 
      p.deadline
    ]);
    doc.autoTable({
      head: [['Folder', 'Sub Folder', 'Version', 'Status', 'Deadline']],
      body: tableData,
      startY: 20,
    });
    doc.save('projects-report.pdf');
  };

  const getStatusIcon = (status: ProjectStatus) => {
    switch (status) {
      case 'Pending': return <Clock className="w-3.5 h-3.5 text-blue-500" />;
      case 'Completed': return <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />;
      case 'Rework': return <RotateCcw className="w-3.5 h-3.5 text-amber-500" />;
      case 'Overdue': return <AlertCircle className="w-3.5 h-3.5 text-red-500" />;
    }
  };

  const getStatusColor = (status: ProjectStatus) => {
    switch (status) {
      case 'Pending': return 'bg-blue-50 text-blue-700 border-blue-100';
      case 'Completed': return 'bg-green-50 text-green-700 border-green-100';
      case 'Rework': return 'bg-amber-50 text-amber-700 border-amber-100';
      case 'Overdue': return 'bg-red-50 text-red-700 border-red-100';
    }
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold text-on-surface">Project Management</h2>
          <p className="text-sm text-on-surface-variant font-medium">Create and track inspection workloads</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleSeed}
            className="btn-press flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant hover:bg-surface-container-high text-xs font-bold uppercase tracking-widest transition-all min-h-[44px]"
          >
            <PlusCircle className="w-4 h-4" /> Seed Predefined
          </button>
          <button
            onClick={exportPDF}
            className="btn-press flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant hover:bg-surface-container-high text-xs font-bold uppercase tracking-widest transition-all min-h-[44px]"
          >
            <Download className="w-4 h-4" /> Export PDF
          </button>
          <button
            onClick={() => handleOpenModal()}
            className="btn-press bg-primary text-white px-6 py-2.5 rounded-lg font-bold flex items-center gap-2 shadow-lg hover:brightness-110 transition-all text-xs uppercase tracking-widest min-h-[44px]"
          >
            <Plus className="w-4 h-4" /> Add Project
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
          <input 
            type="text" 
            placeholder="Search projects..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
        <div className="flex gap-2">
          <select 
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="flex-1 px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-bold uppercase tracking-widest outline-none focus:ring-2 focus:ring-primary/20 transition-all"
          >
            <option value="All">All Status</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
            <option value="Rework">Rework</option>
            <option value="Overdue">Overdue</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setCreatedByMe(!createdByMe)}
            className={cn(
              "px-4 py-2.5 rounded-xl border text-[10px] font-bold uppercase tracking-widest transition-all",
              createdByMe ? "bg-primary text-white border-primary shadow-sm" : "bg-surface border-outline-variant text-on-surface-variant hover:bg-surface-container-high"
            )}
          >
            Created by Me
          </button>
        </div>
      </div>

      <div className="flex-1 bento-card p-0 overflow-hidden shadow-soft flex flex-col">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-surface-container-low/50 sticky top-0 z-10 border-b border-outline-variant">
                <th className="px-8 py-5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Project Info</th>
                <th className="px-8 py-5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Version</th>
                <th className="px-8 py-5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Deadline</th>
                <th className="px-8 py-5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Status</th>
                <th className="px-8 py-5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="p-0"><SkeletonRow /></td>
                  </tr>
                ))
              ) : filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-16 h-16 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant">
                        <Folder className="w-8 h-8" />
                      </div>
                      <p className="text-sm font-bold text-on-surface animate-pulse">No projects found</p>
                      <button onClick={() => handleOpenModal()} className="text-primary text-xs font-bold uppercase tracking-widest hover:underline">Create your first project</button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-primary/5 transition-colors group">
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shadow-sm border border-outline-variant/30">
                          <Folder className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-on-surface group-hover:text-primary transition-colors">{p.name}</p>
                          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest opacity-70">{p.division}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <span className="px-2 py-1 rounded bg-surface-container-highest text-[10px] font-bold text-on-surface border border-outline-variant/30">
                        {p.version}
                      </span>
                    </td>
                    <td className="px-8 py-5 text-sm font-semibold text-on-surface-variant">{p.deadline}</td>
                    <td className="px-8 py-5">
                      <div className={cn(
                        "inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest border",
                        getStatusColor(p.status)
                      )}>
                        {getStatusIcon(p.status)}
                        {p.status}
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleStartInspection(p)}
                          className="icon-glow p-2 text-primary hover:bg-primary/10 rounded-lg transition-all"
                          title="Start Inspection"
                        >
                          <CheckSquare className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleOpenModal(p)} className="icon-glow p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg transition-all">
                          <Edit className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(p.id)} className="icon-glow p-2 text-on-surface-variant hover:text-red-500 hover:bg-red-50 rounded-lg transition-all">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface w-full max-w-lg rounded-2xl shadow-overlay overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-surface-container-low">
              <h3 className="text-xl font-bold text-on-surface">{editingProject ? 'Edit Project' : 'Add New Project'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-2 text-on-surface-variant hover:text-primary transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Folder Name (Division)</label>
                <input 
                  type="text" 
                  value={formData.division}
                  onChange={(e) => setFormData({ ...formData, division: e.target.value })}
                  placeholder="e.g. Medical"
                  className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Sub Folder Name (Project Name)</label>
                <input 
                  type="text" 
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. G Gaiter"
                  className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Version</label>
                  <input 
                    type="text" 
                    value={formData.version}
                    onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                    placeholder="e.g. V1.0"
                    className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Deadline</label>
                  <input 
                    type="date" 
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                    className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Status</label>
                <select 
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as ProjectStatus })}
                  className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                >
                  <option value="Pending">Pending</option>
                  <option value="Completed">Completed</option>
                  <option value="Rework">Rework</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-end gap-4">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-2.5 rounded-xl border border-outline text-xs font-bold uppercase tracking-widest hover:bg-surface-container-high transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={handleSave}
                className="px-8 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-widest shadow-lg hover:brightness-110 transition-all active:scale-95"
              >
                {editingProject ? 'Update Project' : 'Create Project'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface w-full max-w-2xl rounded-2xl shadow-overlay overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-surface-container-low">
              <h3 className="text-xl font-bold text-on-surface">Select Inspection Template</h3>
              <button onClick={() => setIsTemplateModalOpen(false)} className="p-2 text-on-surface-variant hover:text-primary transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-8 space-y-4 max-h-[60vh] overflow-y-auto">
              {templates.length === 0 ? (
                <div className="text-center py-12">
                  <FileText className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
                  <p className="text-on-surface-variant font-bold">No published templates found.</p>
                  <button 
                    onClick={() => onPageChange?.('Templates')}
                    className="text-primary text-xs font-bold uppercase tracking-widest hover:underline mt-2"
                  >
                    Create a template first
                  </button>
                </div>
              ) : (
                templates.map(t => (
                  <button
                    key={t.id}
                    onClick={() => handleCreateChecklist(t.id)}
                    className="w-full text-left p-6 rounded-2xl border border-outline-variant hover:border-primary hover:bg-primary/5 transition-all group"
                  >
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-lg font-bold text-on-surface group-hover:text-primary transition-colors">{t.name}</h4>
                          {t.revision && (
                            <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container-low border border-outline-variant px-2 py-0.5 rounded-full shrink-0">
                              {t.revision}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-1 font-medium italic">{t.category}</p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-outline group-hover:translate-x-1 transition-transform" />
                    </div>
                  </button>
                ))
              )}
            </div>
            <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-end">
              <button 
                onClick={() => setIsTemplateModalOpen(false)}
                className="px-6 py-2.5 rounded-xl border border-outline text-xs font-bold uppercase tracking-widest hover:bg-surface-container-high transition-all"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
