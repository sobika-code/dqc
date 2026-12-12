import React, { useState, useEffect, useMemo } from 'react';
import { 
  FolderPlus, 
  ChevronRight, 
  ChevronLeft,
  Folder, 
  CheckSquare, 
  Search, 
  Plus, 
  Trash2, 
  Edit, 
  Download, 
  X, 
  FileText, 
  Eye 
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import BackButton from '@/src/shared/components/ui/BackButton';
import { projectService } from '@/src/features/projects/services/projectService';
import { templateService } from '@/src/features/templates/services/templateService';
import { checklistService } from '@/src/features/checklists/services/checklistService';
import { Project, ProjectStatus, Template } from '@/src/types';
import { currentUser } from '@/src/features/auth/services/session';
import { toast } from '@/src/shared/lib/toast';
import ProjectDetail from '@/src/features/projects/components/ProjectDetail';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

export default function Projects({ onPageChange, onBack }: { onPageChange?: (page: any) => void; onBack?: () => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  
  // Project Detail View
  const [selectedProjectDetail, setSelectedProjectDetail] = useState<Project | null>(null);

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
      projectService.getProjects(),
      templateService.getTemplates()
    ]);
    setProjects(pData);
    setTemplates(tData.filter(t => t.status === 'Published'));
    
    // Sync active detail if open
    if (selectedProjectDetail) {
      const updated = pData.find(p => p.id === selectedProjectDetail.id);
      if (updated) setSelectedProjectDetail(updated);
    }
    
    setLoading(false);
  };

  const handleStartInspection = (project: Project, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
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
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => 
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.division.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.version.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [projects, searchTerm]);

  // Pagination slicing
  const totalPages = Math.ceil(filteredProjects.length / itemsPerPage) || 1;
  const paginatedProjects = filteredProjects.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleOpenModal = (project?: Project, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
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
      if (selectedProjectDetail?.id === editingProject.id) {
        setSelectedProjectDetail({ ...selectedProjectDetail, ...formData });
      }
    } else {
      await projectService.createProject(formData);
      toast.success('Project created', `${formData.name} was added to the portfolio.`);
    }
    setIsModalOpen(false);
    fetchProjects();
  };

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const project = projects.find(p => p.id === id);
    if (window.confirm('Are you sure you want to delete this project folder?')) {
      await projectService.deleteProject(id);
      toast.success('Project folder deleted', project ? `${project.name} was removed.` : undefined);
      if (selectedProjectDetail?.id === id) {
        setSelectedProjectDetail(null);
      }
      fetchProjects();
    }
  };

  const exportPDF = () => {
    const doc = new jsPDF() as any;
    doc.text('Assigned Projects Portfolio', 14, 15);
    const tableData = filteredProjects.map((p, index) => [
      String(index + 1),
      p.division, 
      p.name, 
      p.version, 
      p.deadline || '—'
    ]);
    doc.autoTable({
      head: [['Sl No', 'Folder / Division', 'Project Name', 'Version', 'Target Deadline']],
      body: tableData,
      startY: 20,
    });
    doc.save('projects-portfolio.pdf');
    toast.success('Portfolio Exported', 'Projects list downloaded as PDF.');
  };

  // If a project is selected for detail view, render ProjectDetail page
  if (selectedProjectDetail) {
    return (
      <ProjectDetail
        project={selectedProjectDetail}
        onBack={() => setSelectedProjectDetail(null)}
        onEdit={(proj) => handleOpenModal(proj)}
        onDelete={(id) => handleDelete(id)}
        onPageChange={onPageChange}
      />
    );
  }

  return (
    <div className="space-y-7 pb-12 animate-in fade-in slide-in-from-left-4 duration-200 ease-out">
      {onBack && <BackButton onClick={onBack} />}
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-4">
            <span className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><Folder className="w-7 h-7" /></span>
            <div>
              <h1 className="text-3xl font-black text-on-surface tracking-tighter">Project Management</h1>
              <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                Master folders organizing and categorizing inspection records.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={exportPDF}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-sm font-bold text-on-surface hover:bg-surface-container-low transition-all cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Download className="w-4 h-4 text-on-surface-variant" />
            Export PDF
          </button>
          <button
            onClick={() => handleOpenModal()}
            className="btn-press flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-lg hover:brightness-110 transition-all cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            Add Project
          </button>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl shadow-soft overflow-hidden">
        {/* Table Controls & Search Bar */}
        <div className="p-4 sm:p-5 border-b border-outline-variant/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-surface-container-low/40">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-on-surface-variant/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input 
              type="text" 
              placeholder="Search projects by name, folder division, version..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-8 py-2 bg-surface-container-lowest border border-outline-variant/80 rounded-xl text-xs font-semibold text-on-surface outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all w-full placeholder:text-on-surface-variant/50 shadow-2xs"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant/60">
              <Folder className="w-3.5 h-3.5 text-primary" />
              <span>{filteredProjects.length} {filteredProjects.length === 1 ? 'Project Folder' : 'Project Folders'}</span>
            </span>
          </div>
        </div>

        {/* Projects Listing Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-surface-container-low/70 border-b border-outline-variant/80 text-[11px] font-bold text-on-surface-variant uppercase tracking-wider select-none">
                <th className="py-3.5 pl-6 pr-3 w-16 text-center whitespace-nowrap">Sl. No.</th>
                <th className="py-3.5 px-6 min-w-[320px]">Project & Folder Info</th>
                <th className="py-3.5 px-6 min-w-[160px]">Version/Model</th>
                <th className="py-3.5 pl-4 pr-6 w-36 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 pl-6 pr-3 text-center">
                      <div className="w-7 h-7 mx-auto rounded-md bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-surface-container-high shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-32 rounded bg-surface-container-high" />
                          <div className="h-2.5 w-24 rounded bg-surface-container-high" />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-6 w-16 rounded-md bg-surface-container-high" />
                    </td>
                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="flex justify-end gap-1.5">
                        <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                        <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                        <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-16 px-6 text-center">
                    <div className="max-w-sm mx-auto flex flex-col items-center justify-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant flex items-center justify-center text-on-surface-variant/60 shadow-xs">
                        <Folder className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-on-surface">No projects found</h4>
                      <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                        No project folders match &ldquo;{searchTerm}&rdquo;.
                      </p>
                      <button 
                        onClick={() => handleOpenModal()} 
                        className="mt-2 px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-wider shadow-md hover:brightness-110 transition-all cursor-pointer"
                      >
                        Create your first project folder
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedProjects.map((p, index) => {
                  const serialNo = (currentPage - 1) * itemsPerPage + index + 1;
                  return (
                    <tr 
                      key={p.id} 
                      onClick={() => setSelectedProjectDetail(p)}
                      className="group hover:bg-surface-container-low/50 transition-colors duration-150 cursor-pointer"
                    >
                      {/* 1. Sl No */}
                      <td className="py-4 pl-6 pr-3 text-center align-middle">
                        <span className="inline-flex items-center justify-center font-mono text-xs font-bold text-on-surface-variant/80 bg-surface-container/70 border border-outline-variant/60 rounded-md w-7 h-7 shadow-2xs select-none">
                          {String(serialNo).padStart(2, '0')}
                        </span>
                      </td>

                      {/* 2. Project Info */}
                      <td className="py-4 px-6 align-middle">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-2xs shrink-0 group-hover:scale-105 transition-transform">
                            <Folder className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-on-surface truncate group-hover:text-primary transition-colors">
                              {p.name}
                            </p>
                            <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mt-0.5 opacity-80">
                              Folder: {p.division}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* 3. Version / Model */}
                      <td className="py-4 px-6 align-middle">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-surface-container text-xs font-mono font-bold text-on-surface border border-outline-variant/60">
                          {p.version}
                        </span>
                      </td>

                      {/* 4. Actions */}
                      <td 
                        className="py-4 pl-4 pr-6 align-middle text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedProjectDetail(p)}
                            className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg border border-transparent hover:border-primary/20 transition-all cursor-pointer"
                            title="Open Project Folder & Records"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => handleStartInspection(p, e)}
                            className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg border border-transparent hover:border-primary/20 transition-all cursor-pointer"
                            title="Start Inspection"
                          >
                            <CheckSquare className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => handleOpenModal(p, e)}
                            className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg border border-transparent hover:border-primary/20 transition-all cursor-pointer"
                            title="Edit Project Folder"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => handleDelete(p.id, e)}
                            className="p-2 text-on-surface-variant hover:text-error hover:bg-error-container/40 rounded-lg border border-transparent hover:border-error/20 transition-all cursor-pointer"
                            title="Delete Project Folder"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Real-time pagination controls */}
        <div className="px-6 py-4 bg-surface-container-low/40 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-bold text-on-surface-variant">
            Showing{' '}
            <span className="text-on-surface font-extrabold">
              {filteredProjects.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
            </span>
            -
            <span className="text-on-surface font-extrabold">
              {Math.min(currentPage * itemsPerPage, filteredProjects.length)}
            </span>{' '}
            of{' '}
            <span className="text-on-surface font-extrabold">
              {filteredProjects.length}
            </span>{' '}
            total projects
          </p>
          <div className="flex items-center gap-2">
            <button 
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="p-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shadow-2xs"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }).map((_, pIdx) => {
                const pageNum = pIdx + 1;
                if (
                  totalPages > 6 &&
                  pageNum !== 1 &&
                  pageNum !== totalPages &&
                  Math.abs(pageNum - currentPage) > 1
                ) {
                  if (pageNum === 2 || pageNum === totalPages - 1) {
                    return <span key={pageNum} className="px-1 text-xs text-outline">...</span>;
                  }
                  return null;
                }

                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={cn(
                      "w-8 h-8 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center",
                      currentPage === pageNum
                        ? "bg-primary text-white shadow-sm font-extrabold"
                        : "border border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                    )}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button 
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(p => p + 1)}
              className="p-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shadow-2xs"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Edit / Create Project Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest border border-outline-variant/80 w-full max-w-lg rounded-2xl shadow-overlay overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-outline-variant/80 flex justify-between items-center bg-surface-container-low/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  {editingProject ? <Edit className="w-5 h-5" /> : <FolderPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-on-surface">{editingProject ? 'Edit Project' : 'Add New Project'}</h3>
                  <p className="text-xs text-on-surface-variant font-medium">Define project division, version, and delivery timeline.</p>
                </div>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-xl transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 sm:p-8 space-y-5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Folder Name (Division)</label>
                <input 
                  type="text" 
                  value={formData.division}
                  onChange={(e) => setFormData({ ...formData, division: e.target.value })}
                  placeholder="e.g. Medical, Cleantech"
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface"
                />
              </div>
              
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Sub Folder Name (Project Name)</label>
                <input 
                  type="text" 
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. G Gaiter, Bandicoot X"
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Version</label>
                  <input 
                    type="text" 
                    value={formData.version}
                    onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                    placeholder="e.g. V1.0"
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Target Deadline</label>
                  <input 
                    type="date" 
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="p-5 bg-surface-container-low/50 border-t border-outline-variant/80 flex justify-end gap-3">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-bold uppercase tracking-wider hover:bg-surface-container transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button 
                onClick={handleSave}
                className="px-7 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-wider shadow-md hover:brightness-110 transition-all active:scale-95 cursor-pointer"
              >
                {editingProject ? 'Update Project' : 'Create Project'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template Selection Modal */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest border border-outline-variant/80 w-full max-w-2xl rounded-2xl shadow-overlay overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-outline-variant/80 flex justify-between items-center bg-surface-container-low/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <CheckSquare className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-on-surface">Select Inspection Template</h3>
                  <p className="text-xs text-on-surface-variant font-medium">Launch an inspection for <strong>{selectedProject?.name}</strong></p>
                </div>
              </div>
              <button onClick={() => setIsTemplateModalOpen(false)} className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-xl transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
              {templates.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <FileText className="w-12 h-12 text-outline mx-auto opacity-30" />
                  <p className="text-sm font-bold text-on-surface">No published templates found</p>
                  <button 
                    onClick={() => {
                      setIsTemplateModalOpen(false);
                      onPageChange?.('Templates');
                    }}
                    className="text-primary text-xs font-bold uppercase tracking-wider hover:underline"
                  >
                    Create a template first
                  </button>
                </div>
              ) : (
                templates.map(t => (
                  <button
                    key={t.id}
                    onClick={() => handleCreateChecklist(t.id)}
                    className="w-full text-left p-4 rounded-xl border border-outline-variant/70 hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-on-surface group-hover:text-primary transition-colors">{t.name}</h4>
                        {t.revision && (
                          <span className="text-[9px] font-mono font-bold text-primary bg-primary/10 px-1.5 py-0.2 rounded border border-primary/20">
                            {t.revision}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-on-surface-variant font-medium">Category: {t.category} • {t.items?.length || 0} checkpoints</p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-outline group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </button>
                ))
              )}
            </div>

            <div className="p-5 bg-surface-container-low/50 border-t border-outline-variant/80 flex justify-end">
              <button 
                onClick={() => setIsTemplateModalOpen(false)}
                className="px-6 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-bold uppercase tracking-wider hover:bg-surface-container transition-all cursor-pointer"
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
