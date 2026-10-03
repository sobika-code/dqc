import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PackageSearch, Plus, Search, ArrowLeft, Send, Save, ChevronRight, ChevronDown,
  CheckCircle2, Circle, XCircle, Image as ImageIcon, X, ZoomIn, MessageSquare, Trash2, Pencil,
  Layers, RotateCcw, Calendar, FileText, ClipboardCheck, CheckCircle, Ruler, AlertTriangle,
  Building2, Hash
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { bomService } from '@/src/services/bomService';
import { iqcService } from '@/src/services/iqcService';
import { templateService } from '@/src/services/templateService';
import { projectService } from '@/src/services/projectService';
import { currentUser } from '@/src/lib/session';
import { toast } from '@/src/lib/toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BOM, BOMComponent, IQCInspection, IQCComponentInspection, Project, Template,
  ChecklistItem, EvidenceImage, WorkflowStatus, QuantityDisposition, PageType
} from '@/src/types';
import {
  groupChecklistItems, toLetter, isAnswered, isFailValue, evidenceRequired, remarksRequired, computeChecklistStats, pluralize, dimensionalResult
} from '@/src/lib/checklistHierarchy';
import { Skeleton } from '@/src/components/ui/Skeleton';

type HubMode = 'list' | 'bom' | 'create' | 'execution' | 'review';

/**
 * Mirrors the sidebar's IQC tree exactly: Active = still Draft (being
 * filled), Pending Review = Submitted (awaiting a decision), Completed =
 * a closed-out record either way (Approved or Rejected) — so every
 * inspection lands in exactly one bucket, matching how the 3 sidebar list
 * links are meant to partition the list.
 */
export type IQCListFilter = 'All' | 'Draft' | 'Submitted' | 'Completed';

function genEvidenceId(): string {
  return `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const DISPOSITIONS: QuantityDisposition[] = ['Accepted', 'Rejected', 'Accepted (Concession)'];

const STATUS_STYLES: Record<string, string> = {
  Approved: 'bg-success/10 text-success border-success/20',
  Rejected: 'bg-error/10 text-error border-error/20',
  Submitted: 'bg-blue-50 text-blue-700 border-blue-100',
  Review: 'bg-blue-50 text-blue-700 border-blue-100',
  Draft: 'bg-primary/5 text-primary border-primary/10',
};

const componentStatusIcon = (status: IQCComponentInspection['status']) => {
  if (status === 'Completed') return <CheckCircle2 className="w-3.5 h-3.5" />;
  if (status === 'In Progress') return <Circle className="w-3.5 h-3.5 fill-current opacity-40" />;
  return <Circle className="w-3.5 h-3.5" />;
};

/** "Draft" is correct internally but reads as "In Progress" to an inspector on the IQC Home cards. */
function displayStatus(status: WorkflowStatus): string {
  return status === 'Draft' ? 'In Progress' : status;
}

interface IQCHubProps {
  onPageChange?: (page: PageType) => void;
  /** Which sidebar route opened this page — decides the initial mode/filter only, still freely navigable after. */
  initialMode?: 'list' | 'create';
  initialFilter?: IQCListFilter;
}

export default function IQCHub({ onPageChange, initialMode = 'list', initialFilter = 'All' }: IQCHubProps) {
  const [mode, setMode] = useState<HubMode>('list');
  const [inspections, setInspections] = useState<IQCInspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [successOverlay, setSuccessOverlay] = useState<string | null>(null);

  const [selected, setSelected] = useState<IQCInspection | null>(null);
  const [activeComponentId, setActiveComponentId] = useState<string | null>(null);
  const [shakeItemIds, setShakeItemIds] = useState<Set<string>>(new Set());
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [showReviewSummary, setShowReviewSummary] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [iqcTemplates, setIqcTemplates] = useState<Template[]>([]);

  // BOM mode
  const [bomProjectId, setBomProjectId] = useState('');
  const [bom, setBom] = useState<BOM | null | undefined>(undefined);
  const [componentForm, setComponentForm] = useState<{ id: string | null; name: string; itemCode: string; partNumber: string; category: string; uom: string; specification: string; templateId: string }>({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '' });

  // Create wizard
  const [createStep, setCreateStep] = useState<'details' | 'components'>('details');
  const [createProjectId, setCreateProjectId] = useState('');
  const [createPublishedBoms, setCreatePublishedBoms] = useState<BOM[]>([]);
  const [createBomId, setCreateBomId] = useState('');
  const [selectedComponentIds, setSelectedComponentIds] = useState<Set<string>>(new Set());
  const [componentSearchQuery, setComponentSearchQuery] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [grnNo, setGrnNo] = useState('');
  const [inspectionDate, setInspectionDate] = useState('');

  const createBom = createPublishedBoms.find(b => b.id === createBomId) || null;
  const canContinue = !!inspectionDate && !!grnNo.trim() && !!createProjectId && !!createBomId;

  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const pendingEvidence = useRef<{ itemId: string } | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const sectionRefs = useRef<Record<IQCListFilter, HTMLDivElement | null>>({ All: null, Draft: null, Submitted: null, Completed: null });

  useEffect(() => { fetchInspections(); }, []);

  // IQC Home shows all three sections at once — a sidebar link (Active /
  // Pending Review / Completed Records) just scrolls straight to its section
  // rather than hiding the other two.
  useEffect(() => {
    if (initialFilter === 'All') return;
    const t = setTimeout(() => sectionRefs.current[initialFilter]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const fetchInspections = async () => {
    setLoading(true);
    const data = await iqcService.getIQCInspections();
    setInspections(data);
    setLoading(false);
  };

  const fetchProjectsAndTemplates = async () => {
    const [p, t] = await Promise.all([projectService.getProjects(), templateService.getTemplates()]);
    setProjects(p);
    setIqcTemplates(t.filter(x => x.moduleType === 'IQC' && x.status === 'Published'));
  };

  // ---------------- BOM mode ----------------
  const openBomMode = async () => {
    await fetchProjectsAndTemplates();
    setBomProjectId('');
    setBom(undefined);
    setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '' });
    setMode('bom');
  };

  const loadBomForProject = async (projectId: string) => {
    setBomProjectId(projectId);
    setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '' });
    if (!projectId) { setBom(undefined); return; }
    const draft = await bomService.getDraftBOM(projectId);
    if (draft) { setBom(draft); return; }
    const published = await bomService.getLatestPublishedBOM(projectId);
    setBom(published); // null if this project has no BOM at all yet
  };

  const handleCreateFirstBom = async () => {
    const project = projects.find(p => p.id === bomProjectId);
    if (!project) return;
    const created = await bomService.createBOM(bomProjectId, project.name);
    setBom(created);
  };

  const handleCreateNewRevision = async () => {
    const project = projects.find(p => p.id === bomProjectId);
    if (!project) return;
    try {
      const created = await bomService.createNewRevision(bomProjectId, project.name);
      setBom(created);
      toast.success('New BOM revision created', created.revision);
    } catch (e: any) {
      toast.error('Could not create revision', e.message);
    }
  };

  const handleSaveComponentForm = async () => {
    if (!bom) return;
    if (!componentForm.name.trim()) { toast.error('Component name is required'); return; }
    try {
      const payload = {
        name: componentForm.name.trim(),
        itemCode: componentForm.itemCode.trim() || undefined,
        partNumber: componentForm.partNumber.trim() || undefined,
        category: componentForm.category.trim() || undefined,
        uom: componentForm.uom.trim() || undefined,
        specification: componentForm.specification.trim() || undefined,
        templateId: componentForm.templateId || undefined,
      };
      const updated = componentForm.id
        ? await bomService.updateComponent(bom.id, componentForm.id, payload)
        : await bomService.addComponent(bom.id, payload);
      setBom(updated);
      setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '' });
      toast.success(componentForm.id ? 'Component updated' : 'Component added', payload.name);
    } catch (e: any) {
      toast.error('Could not save component', e.message);
    }
  };

  const handleEditComponent = (c: BOMComponent) => {
    setComponentForm({ id: c.id, name: c.name, itemCode: c.itemCode || '', partNumber: c.partNumber || '', category: c.category || '', uom: c.uom || '', specification: c.specification || '', templateId: c.templateId || '' });
  };

  const handleDeleteComponent = async (componentId: string, name: string) => {
    if (!bom) return;
    if (!confirm(`Remove "${name}" from the BOM?`)) return;
    const updated = await bomService.deleteComponent(bom.id, componentId);
    setBom(updated);
    toast.success('Component removed', name);
  };

  const handlePublishBom = async () => {
    if (!bom) return;
    if (bom.components.length === 0) { toast.error('Add at least one component before publishing'); return; }
    const updated = await bomService.publishBOM(bom.id);
    setBom(updated);
    toast.success('BOM published', `${updated.revision} is now locked and ready for IQC inspections.`);
  };

  // ---------------- Create wizard ----------------
  const openCreateMode = async () => {
    await fetchProjectsAndTemplates();
    setCreateStep('details');
    setCreateProjectId('');
    setCreatePublishedBoms([]);
    setCreateBomId('');
    setSelectedComponentIds(new Set());
    setComponentSearchQuery('');
    setSupplierName('');
    setGrnNo('');
    setInspectionDate(new Date().toISOString().split('T')[0]);
    setMode('create');
  };

  // Sidebar's "Create Inspection" link lands straight in the wizard.
  useEffect(() => {
    if (initialMode === 'create') openCreateMode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectCreateProject = async (projectId: string) => {
    setCreateProjectId(projectId);
    setSelectedComponentIds(new Set());
    if (!projectId) { setCreatePublishedBoms([]); setCreateBomId(''); return; }
    const published = await bomService.getPublishedBOMs(projectId);
    setCreatePublishedBoms(published);
    setCreateBomId(published[0]?.id || ''); // default to the latest revision; still a real, changeable field
  };

  const toggleComponentSelection = (id: string) => {
    setSelectedComponentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleCreateInspection = async () => {
    if (!createBom) return;
    const project = projects.find(p => p.id === createProjectId);
    if (!project) return;
    const chosen = createBom.components.filter(c => selectedComponentIds.has(c.id));
    if (chosen.length === 0) { toast.error('Select at least one component to inspect'); return; }

    const components = await Promise.all(chosen.map(async c => {
      let items: ChecklistItem[] = [];
      let templateName: string | undefined;
      let templateRevision: string | undefined;
      if (c.templateId) {
        const tmpl = await templateService.getTemplate(c.templateId);
        if (tmpl) {
          items = tmpl.items.map(i => ({ ...i, value: undefined, comment: undefined, images: undefined }));
          templateName = tmpl.name;
          templateRevision = tmpl.revision;
        }
      }
      return {
        bomComponentId: c.id,
        componentName: c.name,
        itemCode: c.itemCode,
        partNumber: c.partNumber,
        uom: c.uom,
        specification: c.specification,
        templateId: c.templateId,
        templateName,
        templateRevision,
        items,
      };
    }));

    const created = await iqcService.createIQCInspection({
      projectId: createProjectId,
      projectName: project.name,
      bomId: createBom.id,
      bomRevision: createBom.revision,
      supplierName: supplierName.trim() || undefined,
      grnNo: grnNo.trim() || undefined,
      inspectionDate: inspectionDate || undefined,
      components,
    });

    toast.success('IQC inspection created', created.inspectionCode);
    setSelected(created);
    setActiveComponentId(created.components[0]?.id || null);
    setMode('execution');
    fetchInspections();
  };

  // ---------------- Execution / Review ----------------
  const handleOpenInspection = (inspection: IQCInspection) => {
    setSelected(inspection);
    setActiveComponentId(inspection.components.find(c => c.status !== 'Completed')?.id || inspection.components[0]?.id || null);
    setShakeItemIds(new Set());
    setShowReviewSummary(false);
    setMode(inspection.status === 'Draft' ? 'execution' : 'review');
  };

  const activeComponent = selected?.components.find(c => c.id === activeComponentId) || null;
  const readOnly = mode === 'review';
  const canDecide = selected ? (selected.status === 'Submitted' || selected.status === 'Review') : false;

  const updateActiveComponent = (updates: Partial<IQCComponentInspection>) => {
    if (!selected || !activeComponent) return;
    const nextStatus = updates.status ?? (activeComponent.status === 'Pending' ? 'In Progress' : activeComponent.status);
    const components = selected.components.map(c => c.id === activeComponent.id ? { ...c, ...updates, status: nextStatus } : c);
    setSelected({ ...selected, components });
  };

  const handleUpdateItem = (itemId: string, updates: Partial<ChecklistItem>) => {
    if (!activeComponent) return;
    const items = activeComponent.items.map(i => i.id === itemId ? { ...i, ...updates } : i);
    updateActiveComponent({ items });
    setShakeItemIds(prev => { if (!prev.has(itemId)) return prev; const n = new Set(prev); n.delete(itemId); return n; });
  };

  const triggerEvidenceBrowse = (itemId: string) => {
    pendingEvidence.current = { itemId };
    evidenceInputRef.current?.click();
  };

  const handleEvidenceFilesSelected = async (files: FileList | null) => {
    const pending = pendingEvidence.current;
    if (!files || !files.length || !pending || !activeComponent) return;
    const newImages: EvidenceImage[] = [];
    for (const file of Array.from(files)) {
      const dataUrl = await iqcService.uploadImage(file);
      newImages.push({ id: genEvidenceId(), dataUrl, remark: '', uploadedAt: new Date().toISOString(), uploadedBy: currentUser.displayName || undefined });
    }
    const items = activeComponent.items.map(i => i.id === pending.itemId ? { ...i, images: [...(i.images || []), ...newImages] } : i);
    updateActiveComponent({ items });
    toast.success('Evidence attached', `${newImages.length} image(s) added`);
  };

  const handleRemoveEvidence = (itemId: string, imageId: string) => {
    if (!activeComponent) return;
    const items = activeComponent.items.map(i => i.id === itemId ? { ...i, images: (i.images || []).filter(img => img.id !== imageId) } : i);
    updateActiveComponent({ items });
  };

  const handleUpdateEvidenceRemark = (itemId: string, imageId: string, remark: string) => {
    if (!activeComponent) return;
    const items = activeComponent.items.map(i => i.id === itemId ? { ...i, images: (i.images || []).map(img => img.id === imageId ? { ...img, remark } : img) } : i);
    updateActiveComponent({ items });
  };

  const validateComponent = (component: IQCComponentInspection) => {
    const unanswered = component.items.filter(i => i.required && (i.value === undefined || i.value === ''));
    const missingEvidence = component.items.filter(i => evidenceRequired(i) && !(i.images && i.images.length > 0));
    const missingRemarks = component.items.filter(i => remarksRequired(i) && !(i.comment && i.comment.trim()));
    return { unanswered, missingEvidence, missingRemarks };
  };

  const handleSaveExit = async () => {
    if (!selected) return;
    setIsSaving(true);
    await iqcService.updateIQCInspection(selected.id, { components: selected.components });
    setIsSaving(false);
    toast.success('Progress saved', `${selected.inspectionCode} can be resumed anytime.`);
    setMode('list');
    setSelected(null);
    fetchInspections();
  };

  const handleSaveComponent = async () => {
    if (!selected || !activeComponent) return;
    const { unanswered, missingEvidence, missingRemarks } = validateComponent(activeComponent);

    if (unanswered.length || missingEvidence.length || missingRemarks.length) {
      setShakeItemIds(new Set([...unanswered, ...missingEvidence, ...missingRemarks].map(i => i.id)));
      const parts: string[] = [];
      if (unanswered.length) parts.push(`${unanswered.length} unanswered item(s)`);
      if (missingRemarks.length) parts.push(`${missingRemarks.length} missing required remarks`);
      if (missingEvidence.length) parts.push(`${missingEvidence.length} missing required photo evidence`);
      toast.error('Cannot save component yet', `${parts.join(', ')}.`);
      const firstId = unanswered[0]?.id || missingRemarks[0]?.id || missingEvidence[0]?.id;
      if (firstId) itemRefs.current[firstId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (activeComponent.disposition === 'Pending') {
      toast.error('Select a disposition', 'Accepted, Rejected, or Accepted (Concession) before saving this component.');
      return;
    }

    const components = selected.components.map(c => c.id === activeComponent.id ? { ...c, status: 'Completed' as const } : c);
    const updatedSelected = { ...selected, components };
    setSelected(updatedSelected);

    setIsSaving(true);
    await iqcService.updateIQCInspection(selected.id, { components });
    setIsSaving(false);
    toast.success('Component saved', `${activeComponent.componentName} marked complete.`);

    const nextPending = components.find(c => c.status !== 'Completed');
    setActiveComponentId(nextPending ? nextPending.id : components[0]?.id || null);
    if (!nextPending) toast.success('All components complete', 'Ready for review.');
  };

  const allComponentsCompleted = selected ? selected.components.every(c => c.status === 'Completed') : false;

  const aggregateStats = useMemo(() => {
    if (!selected) return { total: 0, completed: 0, pending: 0, pass: 0, fail: 0, na: 0 };
    return selected.components.reduce((acc, c) => {
      const s = computeChecklistStats(c.items);
      return {
        total: acc.total + s.total, completed: acc.completed + s.completed, pending: acc.pending + s.pending,
        pass: acc.pass + s.pass, fail: acc.fail + s.fail, na: acc.na + s.na,
      };
    }, { total: 0, completed: 0, pending: 0, pass: 0, fail: 0, na: 0 });
  }, [selected]);

  const allFailedItems = useMemo(() => {
    if (!selected) return [] as { componentName: string; item: ChecklistItem }[];
    return selected.components.flatMap(c =>
      c.items.filter(i => (!i.kind || i.kind === 'SubCheckpoint') && isFailValue(i)).map(i => ({ componentName: c.componentName, item: i }))
    );
  }, [selected]);

  const handleOpenReviewSummary = () => {
    if (!selected) return;
    if (!allComponentsCompleted) {
      const remaining = selected.components.filter(c => c.status !== 'Completed').length;
      toast.error('Complete all components first', `${remaining} component(s) still pending.`);
      return;
    }
    setShowReviewSummary(true);
  };

  const handleConfirmSubmit = async () => {
    if (!selected) return;
    setIsSaving(true);
    await iqcService.updateIQCInspection(selected.id, { components: selected.components });
    await iqcService.updateStatus(selected.id, 'Submitted');
    setIsSaving(false);
    setShowReviewSummary(false);
    setSuccessOverlay('IQC inspection submitted for review');
  };

  const handleReviewAction = async (status: WorkflowStatus) => {
    if (!selected) return;
    setIsSaving(true);
    await iqcService.updateStatus(selected.id, status);
    setIsSaving(false);
    setSuccessOverlay(status === 'Approved' ? 'IQC inspection approved' : 'IQC inspection rejected');
  };

  useEffect(() => {
    if (!successOverlay) return;
    const t = setTimeout(() => {
      setSuccessOverlay(null);
      setMode('list');
      setSelected(null);
      fetchInspections();
    }, 1100);
    return () => clearTimeout(t);
  }, [successOverlay]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bento-card space-y-4">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <input
        ref={evidenceInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => { handleEvidenceFilesSelected(e.target.files); e.target.value = ''; }}
      />

      <AnimatePresence mode="wait">
        {mode === 'list' && (() => {
          const q = searchQuery.toLowerCase();
          const matchesSearch = (i: IQCInspection) =>
            i.name.toLowerCase().includes(q) || i.inspectionCode.toLowerCase().includes(q) ||
            (i.supplierName || '').toLowerCase().includes(q) || (i.grnNo || '').toLowerCase().includes(q);

          const active = inspections.filter(i => i.status === 'Draft' && matchesSearch(i));
          const pendingReview = inspections.filter(i => (i.status === 'Submitted' || i.status === 'Review') && matchesSearch(i));
          const completed = inspections.filter(i => (i.status === 'Approved' || i.status === 'Rejected') && matchesSearch(i));

          return (
            <motion.div key="list" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="space-y-10 pb-20">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-black text-on-surface tracking-tighter">IQC – Incoming Quality Control</h1>
                  <p className="text-on-surface-variant font-medium">One checklist per incoming component</p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <button onClick={openBomMode} className="text-xs font-bold text-on-surface-variant hover:text-primary uppercase tracking-widest transition-colors flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" /> Manage BOM
                  </button>
                  <button onClick={openCreateMode} className="btn-press bg-primary hover:brightness-110 text-white px-6 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest min-h-[48px]">
                    <Plus className="w-4 h-4" /> Create IQC Inspection
                  </button>
                </div>
              </div>

              <div className="relative w-full max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                <input type="text" placeholder="Search by IQC ID, GRN No., supplier..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface" />
              </div>

              <InspectionSection sectionRef={(el) => { sectionRefs.current.Draft = el; }} title="Active Inspections" count={active.length} emptyText="No inspections in progress.">
                {active.map((i, idx) => <InspectionCard key={i.id} inspection={i} index={idx} onClick={() => handleOpenInspection(i)} />)}
              </InspectionSection>

              <InspectionSection sectionRef={(el) => { sectionRefs.current.Submitted = el; }} title="Pending Review" count={pendingReview.length} emptyText="Nothing awaiting review.">
                {pendingReview.map((i, idx) => <InspectionCard key={i.id} inspection={i} index={idx} onClick={() => handleOpenInspection(i)} />)}
              </InspectionSection>

              <InspectionSection sectionRef={(el) => { sectionRefs.current.Completed = el; }} title="Completed Records" count={completed.length} emptyText="No completed records yet.">
                {completed.map((i, idx) => <InspectionCard key={i.id} inspection={i} index={idx} onClick={() => handleOpenInspection(i)} />)}
              </InspectionSection>

              {inspections.length === 0 && (
                <div className="py-24 text-center bento-card border-dashed">
                  <PackageSearch className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
                  <p className="text-on-surface-variant font-bold">No IQC inspections yet. Set up a BOM, then create one.</p>
                </div>
              )}
            </motion.div>
          );
        })()}

        {mode === 'bom' && (
          <motion.div key="bom" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }} className="max-w-4xl mx-auto space-y-6 pb-20">
            <div className="flex items-center gap-4">
              <button onClick={() => setMode('list')} className="icon-glow p-2.5 hover:bg-surface-container rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center">
                <ArrowLeft className="w-6 h-6" />
              </button>
              <div>
                <h2 className="text-2xl font-black text-on-surface tracking-tight">BOM / Component Master</h2>
                <p className="text-sm text-on-surface-variant font-medium">Every component needs its own approved IQC checklist.</p>
              </div>
            </div>

            <div className="bento-card space-y-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Project</label>
              <select value={bomProjectId} onChange={(e) => loadBomForProject(e.target.value)}
                className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low appearance-none">
                <option value="">Select a project…</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.division} — {p.name}</option>)}
              </select>
            </div>

            {bomProjectId && bom === null && (
              <div className="bento-card text-center py-12 space-y-4">
                <Layers className="w-10 h-10 text-outline mx-auto opacity-30" />
                <p className="text-sm text-on-surface-variant font-bold">No BOM exists yet for this project.</p>
                <button onClick={handleCreateFirstBom} className="btn-press bg-primary text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg">
                  Create BOM — Rev 00
                </button>
              </div>
            )}

            {bom && (
              <>
                <div className="bento-card flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-black text-on-surface">BOM {bom.revision}</span>
                    <span className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border",
                      bom.status === 'Published' ? "bg-success/10 text-success border-success/20" : "bg-primary/5 text-primary border-primary/10")}>
                      {bom.status}
                    </span>
                  </div>
                  {bom.status === 'Draft' ? (
                    <button onClick={handlePublishBom} className="btn-press bg-primary hover:brightness-110 text-white px-6 py-2.5 rounded-xl font-black flex items-center gap-2 text-xs uppercase tracking-widest shadow-lg">
                      <Send className="w-4 h-4" /> Publish BOM
                    </button>
                  ) : (
                    <button onClick={handleCreateNewRevision} className="btn-press flex items-center gap-2 px-6 py-2.5 rounded-xl border border-outline-variant text-xs font-bold uppercase tracking-widest hover:bg-surface-container transition-all">
                      <RotateCcw className="w-4 h-4" /> Create New Revision
                    </button>
                  )}
                </div>

                {bom.status === 'Draft' && (
                  <div className="bento-card space-y-4">
                    <h3 className="text-sm font-black text-primary uppercase tracking-widest">{componentForm.id ? 'Edit Component' : 'Add Component'}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <input type="text" placeholder="Component name (e.g. UPS)" value={componentForm.name}
                        onChange={(e) => setComponentForm(f => ({ ...f, name: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                      <input type="text" placeholder="Item code (optional)" value={componentForm.itemCode}
                        onChange={(e) => setComponentForm(f => ({ ...f, itemCode: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                      <input type="text" placeholder="Part number (optional)" value={componentForm.partNumber}
                        onChange={(e) => setComponentForm(f => ({ ...f, partNumber: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                      <input type="text" placeholder="Category (e.g. Electrical)" value={componentForm.category}
                        onChange={(e) => setComponentForm(f => ({ ...f, category: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                      <input type="text" placeholder="UOM (e.g. Nos, Kg, Mtr)" value={componentForm.uom}
                        onChange={(e) => setComponentForm(f => ({ ...f, uom: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                      <input type="text" placeholder="Specification (optional, e.g. 40x40x4 MM MS)" value={componentForm.specification}
                        onChange={(e) => setComponentForm(f => ({ ...f, specification: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low md:col-span-2" />
                      <select value={componentForm.templateId} onChange={(e) => setComponentForm(f => ({ ...f, templateId: e.target.value }))}
                        className="border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low appearance-none">
                        <option value="">No approved template yet</option>
                        {iqcTemplates.map(t => <option key={t.id} value={t.id}>{t.name} ({t.revision})</option>)}
                      </select>
                    </div>
                    {iqcTemplates.length === 0 && (
                      <p className="text-xs text-on-surface-variant">
                        No published IQC templates found.{' '}
                        <button onClick={() => onPageChange?.('Templates')} className="text-primary font-bold hover:underline">Create one in Inspection Templates</button> (set Module = IQC).
                      </p>
                    )}
                    <div className="flex gap-3">
                      <button onClick={handleSaveComponentForm} className="btn-press bg-primary text-white px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg">
                        {componentForm.id ? 'Update Component' : 'Add Component'}
                      </button>
                      {componentForm.id && (
                        <button onClick={() => setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '' })}
                          className="px-6 py-2.5 rounded-xl border border-outline-variant text-xs font-bold uppercase tracking-widest hover:bg-surface-container transition-all">
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="bento-card space-y-3">
                  <h3 className="text-sm font-black text-on-surface-variant uppercase tracking-widest">{pluralize(bom.components.length, 'Component')}</h3>
                  {bom.components.length === 0 && <p className="text-sm text-on-surface-variant italic py-4">No components added yet.</p>}
                  {bom.components.map(c => {
                    const tmpl = iqcTemplates.find(t => t.id === c.templateId);
                    return (
                      <div key={c.id} className="flex items-center justify-between gap-4 p-4 rounded-xl border border-outline-variant bg-surface-container-low/50">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-on-surface">{c.name} {c.partNumber && <span className="text-on-surface-variant font-medium">— {c.partNumber}</span>}</p>
                          {c.specification && <p className="text-xs text-on-surface-variant font-medium mt-0.5">{c.specification}</p>}
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {c.itemCode && <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">Item: {c.itemCode}</span>}
                            {c.category && <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">{c.category}</span>}
                            {c.uom && <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">UOM: {c.uom}</span>}
                            {tmpl ? (
                              <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded">{tmpl.name} · {tmpl.revision}</span>
                            ) : (
                              <span className="text-[9px] font-black uppercase tracking-widest text-error bg-error/10 px-2 py-0.5 rounded flex items-center gap-1">
                                <AlertTriangle className="w-2.5 h-2.5" /> No template assigned
                              </span>
                            )}
                          </div>
                        </div>
                        {bom.status === 'Draft' && (
                          <div className="flex gap-1 shrink-0">
                            <button onClick={() => handleEditComponent(c)} className="p-2 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors"><Pencil className="w-4 h-4" /></button>
                            <button onClick={() => handleDeleteComponent(c.id, c.name)} className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-outline transition-colors"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </motion.div>
        )}

        {mode === 'create' && (
          <motion.div key="create" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }} className="max-w-3xl mx-auto space-y-6 pb-20">
            <div className="flex items-center gap-4">
              <button
                onClick={() => createStep === 'components' ? setCreateStep('details') : setMode('list')}
                className="icon-glow p-2.5 hover:bg-surface-container rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center">
                <ArrowLeft className="w-6 h-6" />
              </button>
              <div>
                <h2 className="text-2xl font-black text-on-surface tracking-tight">New IQC Inspection</h2>
                <p className="text-sm text-on-surface-variant font-medium">
                  {createStep === 'details' ? 'Enter the inspection details, then select incoming components.' : 'Select the incoming components to inspect.'}
                </p>
              </div>
            </div>

            {createStep === 'details' && (
              <>
                <div className="bento-card space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Inspection Date <span className="text-error">*</span></label>
                    <input type="date" value={inspectionDate} onChange={(e) => setInspectionDate(e.target.value)}
                      className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">GRN No. <span className="text-error">*</span></label>
                    <input type="text" value={grnNo} onChange={(e) => setGrnNo(e.target.value)} placeholder="e.g. 2894"
                      className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Product ID / Project <span className="text-error">*</span></label>
                    <select value={createProjectId} onChange={(e) => handleSelectCreateProject(e.target.value)}
                      className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low appearance-none">
                      <option value="">Select a project…</option>
                      {projects.map(p => <option key={p.id} value={p.id}>{p.division} — {p.name}</option>)}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">BOM Revision <span className="text-error">*</span></label>
                    <select value={createBomId} onChange={(e) => setCreateBomId(e.target.value)} disabled={!createProjectId || createPublishedBoms.length === 0}
                      className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low appearance-none disabled:opacity-50">
                      {createPublishedBoms.length === 0 ? (
                        <option value="">{createProjectId ? 'No published BOM for this project' : 'Select a project first'}</option>
                      ) : (
                        createPublishedBoms.map(b => <option key={b.id} value={b.id}>{b.revision} · {pluralize(b.components.length, 'component')}</option>)
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-outline-variant">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Supplier Name <span className="normal-case font-medium opacity-70">(Optional)</span></label>
                    <input type="text" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="e.g. Acme Components Pvt Ltd"
                      className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10 bg-surface-container-low" />
                  </div>
                </div>

                {createProjectId && createPublishedBoms.length === 0 && (
                  <div className="bento-card text-center py-10 space-y-3">
                    <Layers className="w-10 h-10 text-outline mx-auto opacity-30" />
                    <p className="text-sm text-on-surface-variant font-bold">No published BOM for this project yet.</p>
                    <button onClick={openBomMode} className="text-primary text-xs font-bold uppercase tracking-widest hover:underline">Set one up in BOM / Component Master</button>
                  </div>
                )}

                <button onClick={() => setCreateStep('components')} disabled={!canContinue}
                  className="btn-press w-full bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3 disabled:opacity-40">
                  Continue <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {createStep === 'components' && createBom && (() => {
              const q = componentSearchQuery.trim().toLowerCase();
              const filteredComponents = createBom.components.filter(c =>
                !q || c.name.toLowerCase().includes(q) || (c.itemCode || '').toLowerCase().includes(q)
              );

              return (
                <>
                  <div className="bento-card space-y-3">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">BOM Components — {createBom.revision}</label>
                      <span className="text-[10px] font-bold text-primary shrink-0">{selectedComponentIds.size} selected</span>
                    </div>

                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                      <input type="text" placeholder="Search by Item Code or Component Name..." value={componentSearchQuery}
                        onChange={(e) => setComponentSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface" />
                    </div>

                    <p className="text-[10px] text-on-surface-variant font-medium">Select only the components actually received in this GRN.</p>

                    <div className="space-y-2">
                      {filteredComponents.map(c => {
                        const hasTemplate = !!c.templateId;
                        const checked = selectedComponentIds.has(c.id);
                        return (
                          <button key={c.id} type="button" disabled={!hasTemplate}
                            onClick={() => toggleComponentSelection(c.id)}
                            className={cn(
                              "w-full flex items-start gap-4 p-4 rounded-xl border-2 text-left transition-all",
                              !hasTemplate && "opacity-50 cursor-not-allowed border-outline-variant",
                              hasTemplate && checked && "border-primary bg-primary/5",
                              hasTemplate && !checked && "border-outline-variant hover:border-primary/40"
                            )}>
                            <span className={cn("w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 mt-0.5",
                              checked ? "bg-primary border-primary text-white" : "border-outline-variant")}>
                              {checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                            </span>
                            <div className="flex-1 min-w-0 space-y-0.5">
                              {c.itemCode && <p className="text-[10px] font-black text-primary uppercase tracking-widest">{c.itemCode}</p>}
                              <p className="text-sm font-bold text-on-surface">{c.name}</p>
                              {c.specification && <p className="text-xs text-on-surface-variant font-medium">{c.specification}</p>}
                              <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-widest">
                                {c.uom && <>UOM: {c.uom}</>}
                                {!hasTemplate && <span className="text-error ml-2">No approved checklist — configure in BOM management</span>}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                      {filteredComponents.length === 0 && (
                        <p className="text-sm text-on-surface-variant italic py-4">
                          {createBom.components.length === 0 ? 'This BOM has no components yet.' : 'No components match your search.'}
                        </p>
                      )}
                    </div>
                  </div>

                  <button onClick={handleCreateInspection} disabled={selectedComponentIds.size === 0}
                    className="btn-press w-full bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3 disabled:opacity-40">
                    <Plus className="w-5 h-5" /> Start IQC
                  </button>
                </>
              );
            })()}
          </motion.div>
        )}

        {(mode === 'execution' || mode === 'review') && selected && (
          <motion.div key="detail" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }} className="max-w-4xl mx-auto space-y-6 pb-32">
            <div className="flex justify-between items-center bg-surface-container shadow-sm p-6 rounded-3xl border border-outline-variant sticky top-4 z-30 backdrop-blur-md bg-opacity-80 flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <button onClick={() => { setMode('list'); setSelected(null); }} className="icon-glow p-2.5 hover:bg-surface rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center">
                  <ArrowLeft className="w-6 h-6" />
                </button>
                <div>
                  <h2 className="text-xl font-black text-on-surface tracking-tight">{selected.projectName}</h2>
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                    {mode === 'review' ? (canDecide ? 'Reviewing Submission' : 'Permanent Record') : 'Executing IQC Inspection'}
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                {mode === 'execution' && (
                  <>
                    <button onClick={handleSaveExit} disabled={isSaving}
                      className="btn-press flex items-center gap-2 px-6 py-3 rounded-xl border border-outline text-sm font-bold hover:bg-surface transition-all uppercase tracking-widest disabled:opacity-50 min-h-[48px]">
                      <Save className="w-4 h-4" /> <span className="hidden sm:inline">Save &amp; Exit</span>
                    </button>
                    <button onClick={handleOpenReviewSummary} disabled={isSaving}
                      className="btn-press bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50 min-h-[48px]">
                      <Send className="w-4 h-4" /> Review &amp; Submit
                    </button>
                  </>
                )}
                {mode === 'review' && canDecide && (
                  <>
                    <button onClick={() => handleReviewAction('Rejected')} disabled={isSaving}
                      className="btn-press flex items-center gap-2 px-6 py-3 rounded-xl border border-error/30 text-error bg-error/5 text-sm font-bold hover:bg-error/10 transition-all uppercase tracking-widest disabled:opacity-50 min-h-[48px]">
                      <XCircle className="w-4 h-4" /> Reject
                    </button>
                    <button onClick={() => handleReviewAction('Approved')} disabled={isSaving}
                      className="btn-press bg-success hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50 min-h-[48px]">
                      <CheckCircle className="w-4 h-4" /> Approve
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* IQC header */}
            <div className="rounded-2xl overflow-hidden border-2 border-secondary/20 bg-surface-container-lowest shadow-soft">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4 px-6 py-5">
                <HeaderField label="Inspection ID" value={selected.inspectionCode} />
                <HeaderField label="BOM Revision" value={selected.bomRevision} />
                <HeaderField label="Supplier" value={selected.supplierName || '—'} />
                <HeaderField label="GRN No." value={selected.grnNo || '—'} />
                <HeaderField label="Inspection Date" value={selected.inspectionDate || '—'} />
                <HeaderField label="Inspector" value={selected.inspector} />
                {selected.reviewedByName && <HeaderField label={`${selected.status} By`} value={selected.reviewedByName} />}
                {selected.reviewedAt && <HeaderField label="Decision Date" value={new Date(selected.reviewedAt).toLocaleString()} />}
              </div>
            </div>

            {/* Aggregate stats */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 bg-surface-container-lowest border border-outline-variant rounded-2xl p-4">
              {[
                { label: 'Total', value: aggregateStats.total, tone: 'text-on-surface' },
                { label: 'Completed', value: aggregateStats.completed, tone: 'text-primary' },
                { label: 'Pending', value: aggregateStats.pending, tone: 'text-warning' },
                { label: 'Pass', value: aggregateStats.pass, tone: 'text-success' },
                { label: 'Fail', value: aggregateStats.fail, tone: 'text-error' },
                { label: 'N/A', value: aggregateStats.na, tone: 'text-on-surface-variant' },
              ].map(s => (
                <div key={s.label} className="flex flex-col items-center text-center gap-0.5">
                  <span className={cn("text-xl font-black", s.tone)}>{s.value}</span>
                  <span className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{s.label}</span>
                </div>
              ))}
            </div>

            {/* Component stepper */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sticky top-[92px] z-20 bg-surface/80 backdrop-blur-md -mx-1 px-1 py-1">
              {selected.components.map(c => {
                const active = c.id === activeComponentId;
                const failCount = c.items.filter(isFailValue).length;
                return (
                  <button key={c.id} onClick={() => setActiveComponentId(c.id)}
                    className={cn(
                      "shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest border transition-all",
                      active ? "bg-primary text-white border-primary shadow-sm"
                        : c.status === 'Completed' ? "bg-success/10 text-success border-success/20"
                        : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-primary hover:text-primary"
                    )}>
                    {componentStatusIcon(c.status)}
                    {c.componentName}
                    {failCount > 0 && <span className={cn("opacity-80", active ? "text-white" : "text-error")}>· {failCount} fail</span>}
                  </button>
                );
              })}
            </div>

            {activeComponent && (
              <ComponentPanel
                key={activeComponent.id}
                component={activeComponent}
                index={selected.components.findIndex(c => c.id === activeComponent.id) + 1}
                total={selected.components.length}
                readOnly={readOnly}
                shakeItemIds={shakeItemIds}
                itemRefs={itemRefs}
                onUpdateItem={handleUpdateItem}
                onUpdateComponentField={(updates) => updateActiveComponent(updates)}
                onEvidenceBrowse={triggerEvidenceBrowse}
                onRemoveEvidence={handleRemoveEvidence}
                onUpdateEvidenceRemark={handleUpdateEvidenceRemark}
                onPreviewImage={setPreviewImage}
                onSaveComponent={mode === 'execution' ? handleSaveComponent : undefined}
                isSaving={isSaving}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Review Summary modal */}
      <AnimatePresence>
        {showReviewSummary && selected && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }} transition={{ type: 'spring', damping: 22, stiffness: 300 }}
              className="bg-surface w-full max-w-2xl max-h-[85vh] rounded-3xl shadow-overlay overflow-hidden flex flex-col">
              <div className="p-6 border-b border-outline-variant flex justify-between items-start bg-surface-container-low">
                <div>
                  <h3 className="text-xl font-black text-on-surface">Review Summary</h3>
                  <p className="text-xs text-on-surface-variant font-medium mt-0.5">Confirm everything below before final submission.</p>
                </div>
                <button onClick={() => setShowReviewSummary(false)} className="p-2 text-on-surface-variant hover:text-primary transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <SummaryField label="Inspection ID" value={selected.inspectionCode} />
                  <SummaryField label="Product" value={selected.projectName} />
                  <SummaryField label="BOM Revision" value={selected.bomRevision} />
                  <SummaryField label="Supplier" value={selected.supplierName || '—'} />
                  <SummaryField label="Inspector" value={selected.inspector} />
                  <SummaryField label="Inspection Date" value={selected.inspectionDate || '—'} />
                </div>

                <div className="grid grid-cols-5 gap-2 bg-surface-container-low rounded-xl p-4">
                  {[
                    { label: 'Total', value: aggregateStats.total, tone: 'text-on-surface' },
                    { label: 'Pass', value: aggregateStats.pass, tone: 'text-success' },
                    { label: 'Fail', value: aggregateStats.fail, tone: 'text-error' },
                    { label: 'N/A', value: aggregateStats.na, tone: 'text-on-surface-variant' },
                    { label: 'Pending', value: aggregateStats.pending, tone: 'text-warning' },
                  ].map(s => (
                    <div key={s.label} className="flex flex-col items-center text-center gap-0.5">
                      <span className={cn("text-lg font-black", s.tone)}>{s.value}</span>
                      <span className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{s.label}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <h4 className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Components</h4>
                  {selected.components.map(c => (
                    <div key={c.id} className="flex items-center justify-between p-3 rounded-xl border border-outline-variant bg-surface-container-low/50">
                      <span className="text-sm font-bold text-on-surface">#{c.slNo} · {c.componentName}</span>
                      <span className={cn("text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border",
                        c.disposition === 'Accepted' ? "bg-success/10 text-success border-success/20"
                          : c.disposition === 'Rejected' ? "bg-error/10 text-error border-error/20"
                          : "bg-warning/10 text-warning border-warning/20")}>
                        {c.disposition}
                      </span>
                    </div>
                  ))}
                </div>

                {allFailedItems.length > 0 && (
                  <div>
                    <h4 className="text-[10px] font-black text-error uppercase tracking-[0.2em] flex items-center gap-1.5 mb-2">
                      <XCircle className="w-3.5 h-3.5" /> Failed Items ({allFailedItems.length})
                    </h4>
                    <div className="space-y-2">
                      {allFailedItems.map(({ componentName, item }) => (
                        <div key={item.id} className="p-3 rounded-xl border border-error/20 bg-error/5">
                          <p className="text-[9px] font-black uppercase tracking-widest text-error mb-1">{componentName}</p>
                          <p className="text-sm font-bold text-on-surface">{item.label}</p>
                          <p className="text-xs text-on-surface-variant mt-1">
                            <span className="font-bold">Remarks:</span> {item.comment || 'None'}
                          </p>
                          <p className="text-[10px] text-on-surface-variant uppercase tracking-widest mt-1">
                            Evidence: {item.images && item.images.length > 0 ? `${item.images.length} photo(s)` : 'No evidence attached'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-between gap-4">
                <button onClick={() => setShowReviewSummary(false)} className="px-6 py-3 rounded-xl border border-outline-variant text-sm font-bold uppercase tracking-widest hover:bg-surface-container transition-all">
                  Back to Checklist
                </button>
                <button onClick={handleConfirmSubmit} disabled={isSaving}
                  className="btn-press bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50">
                  <Send className="w-4 h-4" /> Confirm &amp; Submit
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {successOverlay && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[300] flex items-center justify-center bg-on-surface/40 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ type: 'spring', damping: 18, stiffness: 260 }}
              className="bg-surface-container-lowest rounded-3xl shadow-overlay p-10 flex flex-col items-center gap-4 max-w-xs mx-4">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1, type: 'spring', damping: 12 }} className="w-16 h-16 rounded-full bg-success/10 text-success flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </motion.div>
              <p className="text-center font-bold text-on-surface">{successOverlay}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewImage && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6 cursor-zoom-out">
            <motion.img initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', damping: 22, stiffness: 260 }}
              src={previewImage} alt="evidence preview" className="max-w-full max-h-full rounded-2xl shadow-overlay object-contain" />
            <button onClick={() => setPreviewImage(null)} className="absolute top-6 right-6 bg-white/10 hover:bg-white/20 text-white p-3 rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center">
              <X className="w-6 h-6" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function InspectionSection({ title, count, emptyText, sectionRef, children }: {
  key?: string;
  title: string;
  count: number;
  emptyText: string;
  sectionRef: (el: HTMLDivElement | null) => void;
  children: React.ReactNode;
}) {
  return (
    <div ref={sectionRef} className="space-y-4 scroll-mt-6">
      <h2 className="text-lg font-black text-on-surface flex items-center gap-2">
        {title}
        <span className="text-xs font-bold text-on-surface-variant bg-surface-container-low px-2 py-0.5 rounded-full">{count}</span>
      </h2>
      {count > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {children}
        </div>
      ) : (
        <p className="text-sm text-on-surface-variant italic py-6 px-1">{emptyText}</p>
      )}
    </div>
  );
}

function InspectionCard({ inspection: i, index, onClick }: { key?: string; inspection: IQCInspection; index: number; onClick: () => void }) {
  const completed = i.components.filter(c => c.status === 'Completed').length;
  const total = i.components.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.04, 0.3) }} whileHover={{ y: -3 }}
      className="bento-card group hover:border-primary/50 hover:shadow-elevated transition-all cursor-pointer relative overflow-hidden"
      onClick={onClick}>
      <div className="flex justify-between items-start mb-3">
        <span className="text-base font-black text-on-surface group-hover:text-primary transition-colors">{i.inspectionCode}</span>
        <div className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border shrink-0", STATUS_STYLES[i.status] || STATUS_STYLES.Draft)}>
          {displayStatus(i.status)}
        </div>
      </div>

      <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">GRN {i.grnNo || '—'}</p>
      <h3 className="text-lg font-bold text-on-surface mt-0.5">{i.projectName}</h3>

      {i.inspectionDate && (
        <div className="flex items-center gap-1.5 mt-2 text-[11px] font-bold text-on-surface-variant uppercase tracking-widest">
          <Calendar className="w-3.5 h-3.5 text-primary" /> {i.inspectionDate}
        </div>
      )}

      <div className="mt-5 pt-4 border-t border-outline-variant flex items-center justify-between">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden flex-1 min-w-[60px]">
            <motion.div className="bg-primary h-full" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
          </div>
          <span className="text-[10px] font-black text-primary shrink-0">{completed} / {total} Components</span>
        </div>
        <ChevronRight className="w-5 h-5 text-outline group-hover:translate-x-1 transition-transform ml-2 shrink-0" />
      </div>
    </motion.div>
  );
}

function HeaderField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className="text-[9px] font-black text-on-surface-variant uppercase tracking-widest">{label}</span>
      <span className="text-sm font-bold text-on-surface truncate" title={value}>{value}</span>
    </div>
  );
}

function SummaryField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{label}</p>
      <p className="text-sm font-black text-on-surface">{value}</p>
    </div>
  );
}

interface ComponentPanelProps {
  key?: string;
  component: IQCComponentInspection;
  index: number;
  total: number;
  readOnly: boolean;
  shakeItemIds: Set<string>;
  itemRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onUpdateItem: (itemId: string, updates: Partial<ChecklistItem>) => void;
  onUpdateComponentField: (updates: Partial<IQCComponentInspection>) => void;
  onEvidenceBrowse: (itemId: string) => void;
  onRemoveEvidence: (itemId: string, imageId: string) => void;
  onUpdateEvidenceRemark: (itemId: string, imageId: string, remark: string) => void;
  onPreviewImage: (url: string) => void;
  onSaveComponent?: () => void;
  isSaving: boolean;
}

function ComponentPanel({
  component, index, total, readOnly, shakeItemIds, itemRefs, onUpdateItem, onUpdateComponentField,
  onEvidenceBrowse, onRemoveEvidence, onUpdateEvidenceRemark, onPreviewImage, onSaveComponent, isSaving,
}: ComponentPanelProps) {
  const { sections, ungrouped } = useMemo(() => groupChecklistItems(component.items), [component.items]);

  return (
    <div className="space-y-6">
      <div className="bento-card space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-primary uppercase tracking-widest bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
              Component {index} of {total}
            </span>
            <span className="text-[9px] font-black text-on-surface-variant uppercase tracking-widest bg-surface-container-low px-2 py-1 rounded-full border border-outline-variant">
              SL No. {component.slNo}
            </span>
          </div>
          {component.templateName && (
            <span className="text-[10px] font-black uppercase tracking-widest text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
              {component.templateName} · {component.templateRevision}
            </span>
          )}
        </div>

        {/* Component information — Item Code / Component / UOM / BOM Specification */}
        <div className="pb-5 border-b border-outline-variant space-y-3">
          <div>
            {component.itemCode && (
              <p className="text-[10px] font-black text-primary uppercase tracking-widest">{component.itemCode}</p>
            )}
            <h3 className="text-2xl font-black text-on-surface">{component.componentName}</h3>
            {component.partNumber && <p className="text-xs text-on-surface-variant font-medium mt-0.5">Part No. {component.partNumber}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <HeaderField label="UOM" value={component.uom || '—'} />
            <HeaderField label="BOM Specification" value={component.specification || '—'} />
          </div>
        </div>

        {/* Quantity disposition */}
        <div className="space-y-3">
          <h4 className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Quantity Disposition</h4>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">UOM</label>
              <input type="text" readOnly={readOnly} value={component.uom || ''} placeholder="Nos"
                onChange={(e) => onUpdateComponentField({ uom: e.target.value })}
                className={cn("w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10", readOnly && "cursor-default")} />
            </div>
            {([
              { key: 'receivedQty' as const, label: 'Received' },
              { key: 'inspectedQty' as const, label: 'Inspected' },
              { key: 'acceptedQty' as const, label: 'Accepted' },
              { key: 'rejectedQty' as const, label: 'Rejected' },
            ]).map(f => (
              <div key={f.key} className="space-y-1">
                <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{f.label} Qty</label>
                <input type="number" min={0} readOnly={readOnly} value={component[f.key] ?? ''}
                  onChange={(e) => onUpdateComponentField({ [f.key]: e.target.value === '' ? undefined : Number(e.target.value) } as any)}
                  className={cn("w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10", readOnly && "cursor-default")} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {DISPOSITIONS.map(d => (
              <button key={d} type="button" disabled={readOnly} onClick={() => onUpdateComponentField({ disposition: d })}
                className={cn(
                  "px-4 py-2 rounded-xl border-2 text-xs font-black uppercase tracking-widest transition-all",
                  component.disposition === d
                    ? d === 'Accepted' ? "bg-success/10 border-success text-success"
                      : d === 'Rejected' ? "bg-error/10 border-error text-error"
                      : "bg-warning/10 border-warning text-warning"
                    : "bg-surface border-outline-variant text-on-surface-variant hover:border-outline",
                  readOnly && "cursor-default"
                )}>
                {d}
              </button>
            ))}
          </div>
          {(component.disposition === 'Rejected' || component.rejectionNumber) && (
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Rejection Number (if applicable)</label>
              <input type="text" readOnly={readOnly} value={component.rejectionNumber || ''} placeholder="e.g. NCR-2026-014"
                onChange={(e) => onUpdateComponentField({ rejectionNumber: e.target.value })}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10" />
            </div>
          )}
        </div>

        {/* Instrument / serial */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Instrument Used</label>
            <input type="text" readOnly={readOnly} value={component.instrumentUsed || ''} placeholder="e.g. Vernier Caliper #INST-014"
              onChange={(e) => onUpdateComponentField({ instrumentUsed: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10" />
          </div>
          <div className="space-y-1.5">
            <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Serial / Batch Number</label>
            <input type="text" readOnly={readOnly} value={component.serialNumber || ''} placeholder="e.g. SN-88213"
              onChange={(e) => onUpdateComponentField({ serialNumber: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10" />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Component Remarks</label>
          <textarea readOnly={readOnly} value={component.remarks || ''} placeholder="Overall remarks for this component (optional)..."
            onChange={(e) => onUpdateComponentField({ remarks: e.target.value })}
            className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-medium outline-none focus:ring-4 focus:ring-primary/10 resize-none min-h-[72px]" />
        </div>
      </div>

      {/* Checklist */}
      {component.items.length === 0 ? (
        <div className="bento-card text-center py-12">
          <AlertTriangle className="w-10 h-10 text-warning mx-auto mb-3 opacity-60" />
          <p className="text-sm font-bold text-on-surface-variant">No approved checklist assigned to this component.</p>
          <p className="text-xs text-on-surface-variant mt-1">Configure its template in BOM / Component Master.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map(s => (
            <div key={s.section.id} className="space-y-3">
              <div className="flex items-center gap-2 bg-surface-container-low rounded-xl px-4 py-3 border border-outline-variant">
                <Layers className="w-4 h-4 text-primary" />
                <h4 className="text-sm font-black text-on-surface">{s.section.label}</h4>
              </div>
              {s.mainItems.map((m, mi) => (
                <div key={m.main.id} className="space-y-3 pl-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-primary bg-primary/10 rounded-lg w-6 h-6 flex items-center justify-center border border-primary/20">{mi + 1}</span>
                    <h5 className="text-sm font-bold text-on-surface">{m.main.label}</h5>
                  </div>
                  <div className="space-y-3 pl-4 border-l-2 border-outline-variant/40">
                    {m.subItems.map((item, si) => (
                      <IQCItemRow key={item.id} item={item} letter={`${toLetter(si)}.`} readOnly={readOnly}
                        shaking={shakeItemIds.has(item.id)} setRef={(el) => { itemRefs.current[item.id] = el; }}
                        onUpdateItem={onUpdateItem} onEvidenceBrowse={onEvidenceBrowse}
                        onRemoveEvidence={onRemoveEvidence} onUpdateEvidenceRemark={onUpdateEvidenceRemark} onPreviewImage={onPreviewImage} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
          {ungrouped.map((item, i) => (
            <IQCItemRow key={item.id} item={item} letter={String(i + 1)} readOnly={readOnly}
              shaking={shakeItemIds.has(item.id)} setRef={(el) => { itemRefs.current[item.id] = el; }}
              onUpdateItem={onUpdateItem} onEvidenceBrowse={onEvidenceBrowse}
              onRemoveEvidence={onRemoveEvidence} onUpdateEvidenceRemark={onUpdateEvidenceRemark} onPreviewImage={onPreviewImage} />
          ))}
        </div>
      )}

      {onSaveComponent && (
        <button onClick={onSaveComponent} disabled={isSaving}
          className="btn-press w-full bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3 disabled:opacity-50">
          {isSaving ? <RotateCcw className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
          Save Component &amp; Next
        </button>
      )}
    </div>
  );
}

function IQCItemRow({
  item, letter, readOnly, shaking, setRef, onUpdateItem, onEvidenceBrowse, onRemoveEvidence, onUpdateEvidenceRemark, onPreviewImage,
}: {
  key?: string;
  item: ChecklistItem;
  letter: string;
  readOnly: boolean;
  shaking: boolean;
  setRef: (el: HTMLDivElement | null) => void;
  onUpdateItem: (itemId: string, updates: Partial<ChecklistItem>) => void;
  onEvidenceBrowse: (itemId: string) => void;
  onRemoveEvidence: (itemId: string, imageId: string) => void;
  onUpdateEvidenceRemark: (itemId: string, imageId: string, remark: string) => void;
  onPreviewImage: (url: string) => void;
}) {
  const failed = isFailValue(item);
  const showRemarks = item.allowRemarks !== false;
  const showEvidence = item.type !== 'Media';

  return (
    <motion.div ref={setRef} animate={shaking ? { x: [0, -6, 6, -6, 6, 0] } : {}} transition={{ duration: 0.4 }}
      className={cn("bento-card group transition-shadow", shaking && "ring-2 ring-error/60 border-error/30", !shaking && failed && "border-error/40 bg-error/[0.03]")}>
      <div className="flex items-start gap-4">
        <span className={cn("w-7 h-7 rounded-full flex items-center justify-center font-black text-xs border-2 shrink-0 uppercase",
          failed ? "bg-error text-white border-error" : isAnswered(item) ? "bg-primary text-white border-primary" : "border-outline text-outline")}>
          {letter}
        </span>
        <div className="flex-1 space-y-3 min-w-0">
          <h4 className="text-sm font-bold text-on-surface leading-tight flex items-center gap-2 flex-wrap">
            {item.label}
            {item.required && <span className="text-error">*</span>}
            {failed && <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-error bg-error/10 border border-error/20 px-2 py-0.5 rounded-full"><XCircle className="w-3 h-3" /> Failed</span>}
          </h4>

          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
            {item.type === 'Text' && (
              <textarea value={item.value || ''} readOnly={readOnly} onChange={(e) => onUpdateItem(item.id, { value: e.target.value })}
                placeholder={readOnly ? 'No response entered.' : 'Type your response here...'}
                className={cn("w-full bg-transparent border-none focus:ring-0 text-on-surface font-medium placeholder:opacity-30 resize-none min-h-[80px]", readOnly && "cursor-default")} />
            )}

            {(item.type === 'PassFailNA' || item.type === 'YesNoNA' || item.type === 'Checkbox') && (
              <div className="flex flex-wrap gap-3">
                {(item.type === 'YesNoNA' ? ['Yes', 'No', 'N/A'] : ['Pass', 'Fail', 'N/A']).map(opt => {
                  const isNegative = opt === 'Fail' || opt === 'No';
                  const isPositive = opt === 'Pass' || opt === 'Yes';
                  const active = item.value === opt;
                  return (
                    <button key={opt} disabled={readOnly} onClick={() => !readOnly && onUpdateItem(item.id, { value: opt })}
                      className={cn(
                        "btn-press flex-1 px-4 py-3 rounded-xl border-2 font-black transition-all flex items-center justify-center gap-2 min-h-[44px] text-sm",
                        active && isPositive && "bg-success/10 border-success text-success",
                        active && isNegative && "bg-error/10 border-error text-error",
                        active && !isPositive && !isNegative && "bg-primary/10 border-primary text-primary",
                        !active && "bg-surface border-outline-variant text-on-surface-variant hover:border-outline",
                        readOnly && "cursor-default hover:border-outline-variant"
                      )}>
                      {active ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {item.type === 'Dropdown' && (
              <select value={item.value || ''} disabled={readOnly} onChange={(e) => onUpdateItem(item.id, { value: e.target.value })}
                className={cn("w-full bg-transparent border-none focus:ring-0 text-on-surface font-bold", readOnly && "cursor-default appearance-none")}>
                <option value="">{readOnly ? 'No selection made' : 'Select an option'}</option>
                {item.options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            )}

            {item.type === 'Measurement' && (() => {
              const result = dimensionalResult(item);
              return (
                <div className="space-y-3">
                  {item.referenceSpec && (
                    <div>
                      <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Specification</p>
                      <p className="text-sm font-bold text-on-surface">{item.referenceSpec}</p>
                    </div>
                  )}
                  <div className="flex items-end gap-4 flex-wrap">
                    <div className="flex-1 min-w-[120px]">
                      <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-1">Measured Value</p>
                      <div className="flex items-center gap-3">
                        <Ruler className="w-4 h-4 text-on-surface-variant shrink-0" />
                        <input type="number" value={item.value ?? ''} readOnly={readOnly}
                          onChange={(e) => onUpdateItem(item.id, { value: e.target.value === '' ? undefined : Number(e.target.value) })}
                          placeholder={readOnly ? 'No value entered' : '0'}
                          className={cn("flex-1 bg-transparent border-none focus:ring-0 text-on-surface font-bold text-xl placeholder:opacity-30 placeholder:text-sm", readOnly && "cursor-default")} />
                      </div>
                    </div>
                    {item.unit && (
                      <div>
                        <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-1">Unit</p>
                        <p className="text-sm font-bold text-on-surface">{item.unit}</p>
                      </div>
                    )}
                    {result && (
                      <div>
                        <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-1">Result</p>
                        <span className={cn(
                          "inline-flex items-center gap-1 text-xs font-black uppercase tracking-widest px-3 py-1.5 rounded-full border",
                          result === 'Pass' ? "bg-success/10 text-success border-success/20" : "bg-error/10 text-error border-error/20"
                        )}>
                          {result === 'Pass' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                          {result.toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>
                  {item.nominalValue !== undefined && (
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Nominal: {item.nominalValue}{item.unit ? ` ${item.unit}` : ''}{item.tolerance ? ` ± ${item.tolerance}${item.unit || ''}` : ''}
                    </p>
                  )}
                </div>
              );
            })()}

            {item.type === 'Media' && (
              <div className="space-y-3">
                {item.value ? (
                  <div className="relative rounded-xl overflow-hidden">
                    <img src={item.value} alt="evidence" className="w-full h-auto object-cover max-h-[300px]" />
                    {!readOnly && (
                      <button onClick={() => onUpdateItem(item.id, { value: undefined })}
                        className="btn-press absolute top-3 right-3 bg-error text-white p-2 rounded-full shadow-lg min-w-[40px] min-h-[40px] flex items-center justify-center">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : readOnly ? (
                  <p className="text-xs text-on-surface-variant italic py-4 text-center">No image provided.</p>
                ) : (
                  <button onClick={() => onEvidenceBrowse(item.id)} className="w-full border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 rounded-xl py-8 flex flex-col items-center gap-2 transition-colors">
                    <ImageIcon className="w-8 h-8 text-outline opacity-30" />
                    <span className="text-xs font-bold text-on-surface">Tap to add photo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {showRemarks && (
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                <MessageSquare className="w-3 h-3" /> Remarks
                {item.requireRemarksOnFail && failed && <span className="text-error">*</span>}
              </label>
              {readOnly ? (
                item.comment ? <p className="text-xs text-on-surface-variant bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/50">{item.comment}</p>
                  : <p className="text-[11px] text-on-surface-variant/60 italic">No remarks entered.</p>
              ) : (
                <textarea value={item.comment || ''} onChange={(e) => onUpdateItem(item.id, { comment: e.target.value })} placeholder="Add a remark (optional)..."
                  className="w-full bg-surface border border-outline-variant rounded-lg p-2.5 text-xs font-medium focus:border-primary transition-all outline-none resize-none min-h-[52px]" />
              )}
            </div>
          )}

          {showEvidence && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                  <ImageIcon className="w-3 h-3" /> Evidence
                  {evidenceRequired(item) && <span className="text-error">*</span>}
                </span>
                <span className="text-[9px] font-bold text-on-surface-variant uppercase">{item.images?.length || 0} attached</span>
              </div>
              {item.images && item.images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {item.images.map(img => (
                    <div key={img.id} className="relative group/ev rounded-lg overflow-hidden border border-outline-variant bg-surface">
                      <button type="button" onClick={() => onPreviewImage(img.dataUrl)} className="block w-full">
                        <img src={img.dataUrl} alt="evidence" className="w-full h-20 object-cover cursor-zoom-in" />
                      </button>
                      <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover/ev:opacity-100 transition-opacity">
                        <button type="button" onClick={() => onPreviewImage(img.dataUrl)} className="bg-black/60 text-white p-1 rounded-full"><ZoomIn className="w-3 h-3" /></button>
                        {!readOnly && <button type="button" onClick={() => onRemoveEvidence(item.id, img.id)} className="bg-error text-white p-1 rounded-full"><X className="w-3 h-3" /></button>}
                      </div>
                      {!readOnly ? (
                        <input type="text" value={img.remark || ''} onChange={(e) => onUpdateEvidenceRemark(item.id, img.id, e.target.value)} placeholder="Remark..."
                          className="w-full bg-surface-container-low text-[9px] font-medium px-1.5 py-1 outline-none border-t border-outline-variant" />
                      ) : img.remark ? (
                        <p className="w-full bg-surface-container-low text-[9px] font-medium px-1.5 py-1 border-t border-outline-variant text-on-surface-variant">{img.remark}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
              {!readOnly && (
                <button onClick={() => onEvidenceBrowse(item.id)} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 transition-colors text-[11px] font-bold text-on-surface-variant">
                  <Plus className="w-3.5 h-3.5" /> Add Photo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
