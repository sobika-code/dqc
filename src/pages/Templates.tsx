import React, { useState, useEffect } from 'react';
import { 
  Info as InfoIcon, 
  Plus as PlusIcon, 
  CheckSquare as CheckSquareIcon, 
  MoreHorizontal, 
  Edit, 
  Trash2, 
  GripVertical,
  Type,
  CheckCircle,
  ChevronDown,
  Image as ImageIcon,
  Layout,
  Eye,
  ShieldCheck,
  FolderOpen,
  Send,
  Save,
  Trash,
  CheckCircle2,
  Circle,
  Eye as EyeIcon,
  Upload,
  ArrowRight,
  History,
  RotateCcw,
  Search,
  Filter,
  ArrowLeft,
  X
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { templateService } from '@/src/services/templateService';
import { projectService } from '@/src/services/projectService';
import { Template, ChecklistItem, FieldType, Project, WorkflowStatus, TemplateVersion } from '@/src/types';
import { currentUser } from '@/src/lib/session';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from '@/src/lib/toast';
import Dropdown from '@/src/components/ui/Dropdown';

type ViewMode = 'list' | 'editor';

export default function Templates() {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingTemplate, setEditingTemplate] = useState<Partial<Template> | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [selectedQuickViewTemplate, setSelectedQuickViewTemplate] = useState<Template | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const [tData, pData] = await Promise.all([
      templateService.getTemplates(),
      projectService.getProjects()
    ]);
    setTemplates(tData);
    setProjects(pData);
    setLoading(false);
  };

  const handleCreateNew = () => {
    setEditingTemplate({
      name: '',
      category: 'General',
      description: '',
      items: [],
      status: 'Draft',
    });
    setViewMode('editor');
  };

  const handleEdit = (template: Template) => {
    setEditingTemplate(template);
    setViewMode('editor');
  };

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete "${name}"?`)) {
      await templateService.deleteTemplate(id, name);
      toast.success('Template deleted', `${name} was removed.`);
      fetchData();
    }
  };

  const handleSave = async (status: WorkflowStatus = 'Draft') => {
    if (!editingTemplate?.name) {
      toast.error('Template name is required');
      return;
    }
    
    setIsSaving(true);
    try {
      let finalProjectId = editingTemplate.projectId;
      
      // Handle on-the-fly project creation if requested
      if (finalProjectId === 'create') {
        const newProject = await projectService.createProject({
          name: `${editingTemplate.name} Project`,
          division: editingTemplate.category || 'General',
          version: 'V1.0',
          deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          status: 'Pending'
        });
        finalProjectId = newProject;
      }

      let updatedVersions = editingTemplate.versions || [];
      if (editingTemplate.id) {
        const now = new Date().toISOString();
        const lastVersion = updatedVersions[updatedVersions.length - 1];
        const nextNum = lastVersion 
          ? (parseFloat(lastVersion.version) + 0.1).toFixed(1) 
          : '1.0';

        const newVersion: TemplateVersion = {
          id: `v-${Date.now()}`,
          version: nextNum,
          date: now,
          author: currentUser.displayName || 'Alex Rivera',
          changes: status === 'Published' ? 'Published updated version' : 'Saved draft update'
        };
        updatedVersions = [...updatedVersions, newVersion];
      }

      const data = {
        ...editingTemplate,
        projectId: finalProjectId,
        status,
        items: editingTemplate.items || [],
        versions: updatedVersions
      } as any;

      if (editingTemplate.id) {
        await templateService.updateTemplate(editingTemplate.id, data);
      } else {
        await templateService.createTemplate(data);
      }

      toast.success(status === 'Published' ? 'Template published' : 'Template saved', editingTemplate.name);
      setViewMode('list');
      fetchData();
    } catch (e) {
      toast.error('Error saving template', 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddField = (type: FieldType) => {
    const newItem: ChecklistItem = {
      id: `item-${Date.now()}`,
      label: 'New Question',
      type,
      required: false,
      options: type === 'Dropdown' ? ['Option 1', 'Option 2'] : undefined
    };
    setEditingTemplate(prev => ({
      ...prev,
      items: [...(prev?.items || []), newItem]
    }));
  };

  const handleUpdateField = (id: string, updates: Partial<ChecklistItem>) => {
    setEditingTemplate(prev => ({
      ...prev,
      items: prev?.items?.map(item => item.id === id ? { ...item, ...updates } : item)
    }));
  };

  const handleRemoveField = (id: string) => {
    setEditingTemplate(prev => ({
      ...prev,
      items: prev?.items?.filter(item => item.id !== id)
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (viewMode === 'list') {
    const filteredTemplates = templates.filter(t =>
      (t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.description?.toLowerCase().includes(searchQuery.toLowerCase())) &&
      (!projectFilter || t.projectId === projectFilter)
    );

    return (
      <div className="space-y-8 animate-in fade-in duration-500">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
          <div>
            <h1 className="text-3xl font-black text-on-surface tracking-tighter">Inspection Templates</h1>
          </div>
          <button
            onClick={handleCreateNew}
            className="btn-press bg-primary hover:primary-container text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest min-h-[48px] shrink-0"
          >
            <PlusIcon className="w-4 h-4" />
            New Template
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
            <input
              type="text"
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface"
            />
          </div>
          <Dropdown
            value={projectFilter}
            onChange={setProjectFilter}
            icon={Filter}
            className="sm:w-64"
            options={[
              { value: '', label: 'All Projects' },
              ...projects.map((p) => ({ value: p.id, label: `${p.division} — ${p.name}` })),
            ]}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map((t) => (
            <motion.div 
              layoutId={t.id}
              key={t.id}
              className="bento-card group hover:border-primary/50 transition-all cursor-pointer relative overflow-hidden"
              onClick={() => handleEdit(t)}
            >
              <div className="flex justify-between items-start mb-4">
                <div className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border",
                  t.status === 'Published' ? "bg-green-50 text-green-700 border-green-100" : "bg-primary/5 text-primary border-primary/10"
                )}>
                  {t.status}
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleEdit(t); }}
                    className="icon-glow p-2 hover:bg-surface-container rounded-lg text-on-surface-variant transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDelete(t.id, t.name); }}
                    className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-on-surface-variant transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              
              <h3 className="text-xl font-bold text-on-surface mb-1 group-hover:text-primary transition-colors">{t.name}</h3>
              <p className="text-xs text-on-surface-variant font-medium mb-6 uppercase tracking-wider">{t.category}</p>
              
              <div className="flex items-center justify-between text-[10px] font-bold text-outline uppercase tracking-widest pt-4 border-t border-outline-variant">
                <div className="flex flex-col gap-0.5">
                  <span>{t.items?.length || 0} Questions</span>
                  <span>Updated {new Date(t.updatedAt).toLocaleDateString()}</span>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); setSelectedQuickViewTemplate(t); }}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-primary/5 hover:bg-primary/20 text-primary border border-primary/10 rounded-lg text-[9px] font-black tracking-widest uppercase transition-all shrink-0"
                >
                  <Eye className="w-3 h-3" />
                  Quick View
                </button>
              </div>
            </motion.div>
          ))}

          {templates.length === 0 && (
            <div className="col-span-full py-24 text-center bento-card border-dashed">
              <Layout className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
              <p className="text-on-surface-variant font-bold">No templates found. Create your first protocol to get started.</p>
            </div>
          )}
        </div>

        <AnimatePresence>
          {selectedQuickViewTemplate && (
            <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.2 }}
                className="bg-surface max-w-2xl w-full rounded-2xl border border-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[85vh] text-left"
              >
                {/* Modal Header */}
                <div className="px-6 py-5 border-b border-outline-variant bg-surface-container-low flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
                  <div>
                    <span className="bg-primary/10 text-primary px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-primary/20">
                      {selectedQuickViewTemplate.category}
                    </span>
                    <h3 className="text-xl font-bold text-on-surface mt-1.5">{selectedQuickViewTemplate.name}</h3>
                  </div>
                  <button 
                    onClick={() => setSelectedQuickViewTemplate(null)}
                    className="p-2 hover:bg-surface-container rounded-full text-on-surface-variant transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="px-6 py-6 overflow-y-auto space-y-6">
                  {selectedQuickViewTemplate.description && (
                    <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/50">
                      <h4 className="text-[10px] font-bold text-outline uppercase tracking-widest mb-1.5">Description</h4>
                      <p className="text-sm text-on-surface font-medium leading-relaxed">{selectedQuickViewTemplate.description}</p>
                    </div>
                  )}

                  <div className="space-y-4">
                    <h4 className="text-[10px] font-bold text-outline uppercase tracking-widest">Protocol Structure</h4>
                    
                    {selectedQuickViewTemplate.items && selectedQuickViewTemplate.items.length > 0 ? (
                      <div className="space-y-3">
                        {selectedQuickViewTemplate.items.map((item, index) => (
                          <div key={item.id} className="flex gap-4 items-start bg-surface-container-low/30 p-4 rounded-xl border border-outline-variant/50 hover:bg-surface-container-low/50 transition-colors">
                            <span className="text-[10px] font-black text-outline bg-surface rounded-lg w-6 h-6 flex items-center justify-center border border-outline-variant shrink-0 mt-0.5">
                              {index + 1}
                            </span>
                            <div className="flex-1 space-y-1">
                              <p className="text-sm font-bold text-on-surface leading-tight">{item.label}</p>
                              <div className="flex items-center gap-2 text-primary text-[10px] font-extrabold tracking-wide uppercase">
                                {item.type === 'Text' && <Type className="w-3.5 h-3.5" />}
                                {item.type === 'Checkbox' && <CheckCircle2 className="w-3.5 h-3.5" />}
                                {item.type === 'Dropdown' && <ChevronDown className="w-3.5 h-3.5" />}
                                {item.type === 'Media' && <ImageIcon className="w-3.5 h-3.5" />}
                                <span>{item.type} Field</span>
                                {item.required && <span className="text-red-500 font-extrabold text-[9px] uppercase tracking-wider ml-2 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/10">* Required</span>}
                              </div>
                              {item.type === 'Dropdown' && item.options && item.options.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2 pt-1 border-t border-outline-variant/30">
                                  {item.options.map((opt, oi) => (
                                    <span key={oi} className="bg-surface-container text-on-surface-variant px-2 py-0.5 rounded text-[10px] font-bold">
                                      {opt}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 bg-surface-container-low rounded-xl border border-dashed border-outline-variant">
                        <p className="text-sm text-on-surface-variant italic">This template has no questions defined yet.</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-low flex justify-between items-center text-[10px] font-bold text-outline uppercase tracking-widest">
                  <span>Total Items: {selectedQuickViewTemplate.items?.length || 0}</span>
                  <button 
                    onClick={() => setSelectedQuickViewTemplate(null)}
                    className="bg-primary hover:brightness-110 text-white px-5 py-2.5 rounded-xl font-bold uppercase tracking-widest transition-all"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20 animate-in slide-in-from-right duration-500">
      <div className="flex justify-between items-end">
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setViewMode('list')}
            className="p-3 hover:bg-surface-container rounded-full transition-colors"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div>
            <h2 className="text-3xl font-black text-on-surface tracking-tighter">
              {editingTemplate?.id ? 'Edit Template' : 'Create Template'}
            </h2>
            <p className="text-on-surface-variant font-medium">Design and configure inspection logic</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => handleSave('Draft')}
            disabled={isSaving}
            className="flex items-center gap-2 px-6 py-3 rounded-xl border border-outline-variant bg-surface text-sm font-bold text-on-surface hover:bg-surface-container transition-all uppercase tracking-widest shadow-sm"
          >
            <Save className="w-4 h-4" />
            Save Draft
          </button>
          <button 
            onClick={() => handleSave('Published' as any)}
            disabled={isSaving}
            className="bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg active:scale-95 text-sm uppercase tracking-widest"
          >
            {isSaving ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Publish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-8">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-8">
          <section className="bento-card">
            <div className="flex items-center gap-2 mb-6 text-primary">
              <InfoIcon className="w-5 h-5" />
              <h3 className="text-lg font-bold">General Information</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Template Name</label>
                <input 
                  type="text" 
                  value={editingTemplate?.name || ''}
                  onChange={(e) => setEditingTemplate(prev => ({ ...prev!, name: e.target.value }))}
                  placeholder="e.g. Safety Audit v2"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none bg-surface-container-low"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Category</label>
                <select 
                  value={editingTemplate?.category || 'General'}
                  onChange={(e) => setEditingTemplate(prev => ({ ...prev!, category: e.target.value }))}
                  className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none bg-surface-container-low appearance-none"
                >
                  <option>General</option>
                  <option>Facility Inspection</option>
                  <option>Health & Safety</option>
                  <option>Quality Control</option>
                  <option>Environment</option>
                </select>
              </div>
              <div className="col-span-full flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Description</label>
                <textarea 
                  rows={3}
                  value={editingTemplate?.description || ''}
                  onChange={(e) => setEditingTemplate(prev => ({ ...prev!, description: e.target.value }))}
                  placeholder="What is the purpose of this inspection protocol?"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-medium focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none resize-none bg-surface-container-low"
                />
              </div>
            </div>
          </section>

          <section className="bento-card">
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-2 text-primary">
                <CheckSquareIcon className="w-5 h-5" />
                <h3 className="text-lg font-bold">Checklist Definition</h3>
              </div>
              <span className="bg-primary/10 text-primary px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                {editingTemplate?.items?.length || 0} Questions
              </span>
            </div>

            <div className="space-y-4">
              {editingTemplate?.items?.map((item, index) => (
                <div key={item.id} className="group/item flex gap-4 items-start bg-surface-container-low/50 p-6 rounded-2xl border border-outline-variant hover:border-primary/50 transition-all relative">
                  <div className="mt-1 flex flex-col items-center gap-2">
                    <GripVertical className="text-outline cursor-grab w-5 h-5" />
                    <span className="text-[10px] font-black text-outline bg-surface rounded w-6 h-6 flex items-center justify-center border border-outline-variant">
                      {index + 1}
                    </span>
                  </div>
                  
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-8">
                      <label className="text-[10px] font-bold text-outline uppercase tracking-widest">Question Text</label>
                      <input 
                        type="text" 
                        value={item.label}
                        onChange={(e) => handleUpdateField(item.id, { label: e.target.value })}
                        className="w-full mt-1 border-none bg-transparent text-lg font-bold p-0 focus:ring-0 text-on-surface placeholder:opacity-30"
                      />
                    </div>
                    
                    <div className="md:col-span-3">
                      <label className="text-[10px] font-bold text-outline uppercase tracking-widest">Field Type</label>
                      <div className="mt-1 flex items-center gap-2 text-primary font-bold text-sm">
                        {item.type === 'Text' && <Type className="w-4 h-4" />}
                        {item.type === 'Checkbox' && <CheckCircle2 className="w-4 h-4" />}
                        {item.type === 'Dropdown' && <ChevronDown className="w-4 h-4" />}
                        {item.type === 'Media' && <ImageIcon className="w-4 h-4" />}
                        {item.type}
                      </div>
                    </div>

                    <div className="md:col-span-1 flex justify-end">
                      <button 
                        onClick={() => handleRemoveField(item.id)}
                        className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-outline transition-colors opacity-0 group-hover/item:opacity-100"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                    
                    {item.type === 'Dropdown' && (
                      <div className="col-span-full bg-white/50 p-4 rounded-xl border border-outline-variant/30 mt-2">
                        <label className="text-[10px] font-bold text-outline uppercase tracking-widest block mb-2">Options (Comma separated)</label>
                        <input 
                          type="text"
                          value={item.options?.join(', ') || ''}
                          onChange={(e) => handleUpdateField(item.id, { options: e.target.value.split(',').map(s => s.trim()) })}
                          className="w-full bg-transparent border-b border-outline-variant p-1 text-sm font-bold focus:border-primary transition-all outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <div className="mt-8 pt-8 border-t border-outline-variant">
                <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em] text-center mb-6">Add New Component</p>
                <div className="flex flex-wrap justify-center gap-4">
                  {[
                    { icon: Type, label: 'Text' as FieldType },
                    { icon: CheckCircle2, label: 'Checkbox' as FieldType },
                    { icon: ChevronDown, label: 'Dropdown' as FieldType },
                    { icon: ImageIcon, label: 'Media' as FieldType },
                  ].map((btn) => (
                    <button 
                      key={btn.label} 
                      onClick={() => handleAddField(btn.label)}
                      className="flex items-center gap-3 px-6 py-3 rounded-xl border-2 border-outline-variant hover:border-primary hover:text-primary transition-all text-xs font-black text-on-surface-variant bg-surface group"
                    >
                      <btn.icon className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="col-span-12 lg:col-span-4 flex flex-col gap-8">
          <section className="bento-card">
            <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" />
              Workflow Settings
            </h3>
            <div className="space-y-6">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Default Project Assignment</label>
                <select 
                  value={editingTemplate?.projectId || ''}
                  onChange={(e) => setEditingTemplate(prev => ({ ...prev!, projectId: e.target.value }))}
                  className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low appearance-none"
                >
                  <option value="">No Project Assigned</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                  {projects.length === 0 && <option value="create">+ Create New Project</option>}
                </select>
                {editingTemplate?.projectId === 'create' && (
                  <div className="mt-2 p-4 bg-primary/5 rounded-xl border border-primary/20">
                    <p className="text-[10px] font-bold text-primary uppercase mb-2">Internal Workflow Trigger</p>
                    <p className="text-xs text-on-surface-variant">Project will be created during Publish event.</p>
                  </div>
                )}
              </div>
              
              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  <Layout className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-on-surface">Auto-Versioning</p>
                  <p className="text-[10px] font-bold text-outline uppercase tracking-tight">Enabled for this protocol</p>
                </div>
              </div>
            </div>
          </section>

          <section className="bento-card bg-surface-container text-on-surface border-2 border-primary/20">
            <h4 className="text-xl font-bold mb-4">Submission Summary</h4>
            <div className="space-y-3 mb-8">
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Total Items</span>
                <span className="font-black">{editingTemplate?.items?.length || 0}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Creator</span>
                <span className="font-black text-primary">{currentUser.displayName || 'You'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Current State</span>
                <span className="font-black px-2 py-0.5 bg-primary/10 text-primary rounded">{editingTemplate?.status || 'Draft'}</span>
              </div>
            </div>
            <button 
              onClick={() => handleSave('Published' as any)}
              className="w-full bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3"
            >
              <Send className="w-5 h-5" />
              Finalize & Publish
            </button>
          </section>

          {editingTemplate?.id && (
            <section className="bento-card">
              <h3 className="text-lg font-bold mb-6 flex items-center gap-2 text-primary">
                <History className="w-5 h-5" />
                Version History
              </h3>
              <div className="relative border-l-2 border-outline-variant/50 ml-4 pl-6 space-y-6">
                {(editingTemplate.versions || []).slice().reverse().map((ver, index) => (
                  <div key={ver.id || index} className="relative">
                    {/* Timeline Node */}
                    <div className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-surface border-4 border-primary flex items-center justify-center shadow-sm" />
                    
                    <div className="space-y-1 text-left">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-primary px-2 py-0.5 bg-primary/10 rounded">
                          v{ver.version}
                        </span>
                        <span className="text-[10px] font-bold text-outline uppercase tracking-wider">
                          {new Date(ver.date).toLocaleDateString()} {new Date(ver.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      
                      <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-surface-container-high text-[8px] font-bold flex items-center justify-center border border-outline-variant">
                          {ver.author.charAt(0).toUpperCase()}
                        </span>
                        {ver.author}
                      </p>
                      
                      {ver.changes && (
                        <p className="text-[11px] text-on-surface-variant font-medium bg-surface-container-low p-2 rounded-lg border border-outline-variant/30 mt-1">
                          {ver.changes}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                {(!editingTemplate.versions || editingTemplate.versions.length === 0) && (
                  <p className="text-xs text-on-surface-variant italic">No version history found.</p>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
