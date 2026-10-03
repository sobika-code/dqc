import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  CheckCircle2,
  Circle,
  ArrowLeft,
  Send,
  Save,
  ChevronRight,
  ChevronDown,
  ClipboardList,
  User,
  Calendar,
  ImageIcon,
  MoreVertical,
  CheckCircle,
  RotateCcw,
  Search,
  Trash2,
  Plus,
  X,
  XCircle,
  ZoomIn,
  Layers,
  MessageSquare
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { checklistService } from '@/src/services/checklistService';
import { Checklist, ChecklistItem, EvidenceImage, WorkflowStatus } from '@/src/types';
import { currentUser } from '@/src/lib/session';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from '@/src/lib/toast';
import { useBreadcrumbExtra } from '@/src/lib/uiState';
import { Skeleton } from '@/src/components/ui/Skeleton';
import ChecklistExecutionHeader from '@/src/components/ui/ChecklistExecutionHeader';
import {
  groupChecklistItems, toLetter, countCheckpoints, isAnswered,
  isFailValue, evidenceRequired, remarksRequired, computeChecklistStats
} from '@/src/lib/checklistHierarchy';

type HubMode = 'list' | 'execution' | 'review';

function genEvidenceId(): string {
  return `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Leaf-checkpoint completion, ignoring non-fillable Section/MainItem rows. */
function checklistProgress(items: ChecklistItem[] = []): { answered: number; total: number; pct: number } {
  const leaves = (items || []).filter(i => !i.kind || i.kind === 'SubCheckpoint');
  const answered = leaves.filter(isAnswered).length;
  const total = leaves.length;
  return { answered, total, pct: total > 0 ? Math.round((answered / total) * 100) : 0 };
}

const STATUS_FILTERS: (WorkflowStatus | 'All')[] = ['All', 'Draft', 'Submitted', 'Review', 'Approved', 'Rework', 'Rejected'];

const STATUS_STYLES: Record<string, string> = {
  Approved: 'bg-success/10 text-success border-success/20',
  Rejected: 'bg-error/10 text-error border-error/20',
  Rework: 'bg-warning/10 text-warning border-warning/20',
  Submitted: 'bg-blue-50 text-blue-700 border-blue-100',
  Review: 'bg-blue-50 text-blue-700 border-blue-100',
  Draft: 'bg-primary/5 text-primary border-primary/10',
};

export default function ChecklistHub() {
  const [mode, setMode] = useState<HubMode>('list');
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [selectedChecklist, setSelectedChecklist] = useState<Checklist | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<WorkflowStatus | 'All'>('All');
  const [shakeItemIds, setShakeItemIds] = useState<Set<string>>(new Set());
  const [successOverlay, setSuccessOverlay] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const [dragOverEvidenceItemId, setDragOverEvidenceItemId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showReviewSummary, setShowReviewSummary] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadItemId = useRef<string | null>(null);
  const pendingEvidenceItemId = useRef<string | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextAutoSave = useRef(true);

  const { sections, ungrouped } = useMemo(
    () => groupChecklistItems(selectedChecklist?.items || []),
    [selectedChecklist?.items]
  );

  const stats = useMemo(
    () => computeChecklistStats(selectedChecklist?.items || []),
    [selectedChecklist?.items]
  );

  const failedItems = useMemo(
    () => (selectedChecklist?.items || []).filter(i => (!i.kind || i.kind === 'SubCheckpoint') && isFailValue(i)),
    [selectedChecklist?.items]
  );

  const sectionLabelById = useMemo(() => {
    const map: Record<string, string> = {};
    sections.forEach(s => { map[s.section.id] = s.section.label; });
    return map;
  }, [sections]);

  useBreadcrumbExtra(mode !== 'list' ? selectedChecklist?.name || null : null);

  useEffect(() => {
    fetchChecklists();
  }, []);

  const fetchChecklists = async () => {
    setLoading(true);
    const data = await checklistService.getChecklists();
    setChecklists(data);
    setLoading(false);
  };

  const handleStartChecklist = (checklist: Checklist) => {
    skipNextAutoSave.current = true;
    setAutoSaveStatus('idle');
    setSelectedChecklist(checklist);
    // Draft/Rework are the only statuses the inspector may still edit.
    // Everything past Submitted (Submitted/Review/Approved/Rejected) opens
    // strictly read-only — a decided or in-flight review can never be
    // silently altered by reopening it.
    const editable = checklist.status === 'Draft' || checklist.status === 'Rework';
    setMode(editable ? 'execution' : 'review');
  };

  const persistChecklist = async (checklist: Checklist) => {
    setAutoSaveStatus('saving');
    await checklistService.updateChecklist(checklist.id, {
      items: checklist.items,
      productName: checklist.productName,
      productId: checklist.productId,
      inspectionDate: checklist.inspectionDate,
    });
    setAutoSaveStatus('saved');
  };

  // Auto-save: debounce persisting every change so progress is never lost if
  // the inspector navigates away, closes the tab, or the browser crashes —
  // without hammering storage on every keystroke.
  useEffect(() => {
    if (mode !== 'execution' || !selectedChecklist) return;
    if (skipNextAutoSave.current) {
      skipNextAutoSave.current = false;
      return;
    }
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      persistChecklist(selectedChecklist);
    }, 1200);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChecklist, mode]);

  // Safety net for the debounce window: if the tab is closed/backgrounded
  // before the 1.2s auto-save timer fires, flush immediately so nothing
  // typed in the last moment is lost. localStorage writes are synchronous
  // under the hood, so this completes even during unload.
  const latestRef = useRef({ mode, selectedChecklist });
  latestRef.current = { mode, selectedChecklist };

  useEffect(() => {
    const flush = () => {
      const { mode: m, selectedChecklist: c } = latestRef.current;
      if (m !== 'execution' || !c || !autoSaveTimer.current) return;
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
      persistChecklist(c);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const handleUpdateItemValue = (itemId: string, value: any) => {
    if (!selectedChecklist) return;
    const updatedItems = selectedChecklist.items.map(item =>
      item.id === itemId ? { ...item, value } : item
    );
    setSelectedChecklist({ ...selectedChecklist, items: updatedItems });
    setShakeItemIds((prev) => {
      if (!prev.has(itemId)) return prev;
      const next = new Set(prev);
      next.delete(itemId);
      return next;
    });
  };

  const triggerFileBrowse = (itemId: string) => {
    pendingUploadItemId.current = itemId;
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (file: File | undefined) => {
    const itemId = pendingUploadItemId.current;
    if (!file || !itemId) return;
    const dataUrl = await checklistService.uploadImage(file);
    handleUpdateItemValue(itemId, dataUrl);
    toast.success('Evidence attached', file.name);
  };

  const handleDrop = (e: React.DragEvent, itemId: string) => {
    e.preventDefault();
    setDragOverItemId(null);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      pendingUploadItemId.current = itemId;
      handleFileSelected(file);
    }
  };

  const triggerEvidenceBrowse = (itemId: string) => {
    pendingEvidenceItemId.current = itemId;
    evidenceInputRef.current?.click();
  };

  const handleEvidenceFilesSelected = async (files: FileList | null) => {
    const itemId = pendingEvidenceItemId.current;
    if (!files || !files.length || !itemId || !selectedChecklist) return;

    const newImages: EvidenceImage[] = [];
    for (const file of Array.from(files)) {
      const dataUrl = await checklistService.uploadImage(file);
      newImages.push({
        id: genEvidenceId(),
        dataUrl,
        remark: '',
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser.displayName || undefined,
      });
    }

    const updatedItems = selectedChecklist.items.map(item =>
      item.id === itemId ? { ...item, images: [...(item.images || []), ...newImages] } : item
    );
    setSelectedChecklist({ ...selectedChecklist, items: updatedItems });
    setShakeItemIds((prev) => {
      if (!prev.has(itemId)) return prev;
      const next = new Set(prev);
      next.delete(itemId);
      return next;
    });
    toast.success('Evidence attached', `${newImages.length} image(s) added`);
  };

  const handleEvidenceDrop = (e: React.DragEvent, itemId: string) => {
    e.preventDefault();
    setDragOverEvidenceItemId(null);
    if (e.dataTransfer.files?.length) {
      pendingEvidenceItemId.current = itemId;
      handleEvidenceFilesSelected(e.dataTransfer.files);
    }
  };

  const handleRemoveEvidenceImage = (itemId: string, imageId: string) => {
    if (!selectedChecklist) return;
    const updatedItems = selectedChecklist.items.map(item =>
      item.id === itemId ? { ...item, images: (item.images || []).filter(img => img.id !== imageId) } : item
    );
    setSelectedChecklist({ ...selectedChecklist, items: updatedItems });
  };

  const handleUpdateEvidenceRemark = (itemId: string, imageId: string, remark: string) => {
    if (!selectedChecklist) return;
    const updatedItems = selectedChecklist.items.map(item =>
      item.id === itemId
        ? { ...item, images: (item.images || []).map(img => img.id === imageId ? { ...img, remark } : img) }
        : item
    );
    setSelectedChecklist({ ...selectedChecklist, items: updatedItems });
  };

  const handleRenameChecklist = async (newName: string) => {
    if (!selectedChecklist) return;
    setSelectedChecklist({ ...selectedChecklist, name: newName });
    await checklistService.updateChecklist(selectedChecklist.id, { name: newName });
    toast.success('Inspection renamed', newName);
  };

  const handleUpdateItemComment = (itemId: string, comment: string) => {
    if (!selectedChecklist) return;
    const updatedItems = selectedChecklist.items.map(item =>
      item.id === itemId ? { ...item, comment } : item
    );
    setSelectedChecklist({ ...selectedChecklist, items: updatedItems });
  };

  const handleUpdateChecklistField = (field: 'productName' | 'productId' | 'inspectionDate', value: string) => {
    if (!selectedChecklist) return;
    setSelectedChecklist({ ...selectedChecklist, [field]: value });
  };

  const toggleSectionCollapsed = (id: string) => {
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const scrollToSection = (id: string) => {
    sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToItem = (id: string) => {
    itemRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleBack = async () => {
    if (mode === 'execution' && selectedChecklist) {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
      await persistChecklist(selectedChecklist);
      fetchChecklists();
    }
    setMode('list');
  };

  const handleSaveDraft = async () => {
    if (!selectedChecklist) return;
    setIsSaving(true);
    await checklistService.updateChecklist(selectedChecklist.id, {
      items: selectedChecklist.items,
      status: 'Draft',
      productName: selectedChecklist.productName,
      productId: selectedChecklist.productId,
      inspectionDate: selectedChecklist.inspectionDate,
    });
    setIsSaving(false);
    toast.success('Draft saved', `${selectedChecklist.name} was saved. You can resume it anytime.`);
    setMode('list');
    fetchChecklists();
  };

  /** Returns true if the checklist is complete enough to submit; otherwise shakes/toasts the blockers. */
  const validateForSubmit = (): boolean => {
    if (!selectedChecklist) return false;

    const unanswered = selectedChecklist.items.filter(i => i.required && (i.value === undefined || i.value === ''));
    const missingEvidence = selectedChecklist.items.filter(i => evidenceRequired(i) && !(i.images && i.images.length > 0));
    const missingRemarks = selectedChecklist.items.filter(i => remarksRequired(i) && !(i.comment && i.comment.trim()));

    if (unanswered.length > 0 || missingEvidence.length > 0 || missingRemarks.length > 0) {
      const blockingIds = new Set([...unanswered, ...missingEvidence, ...missingRemarks].map(i => i.id));
      setShakeItemIds(blockingIds);

      const parts: string[] = [];
      if (unanswered.length) parts.push(`${unanswered.length} unanswered item(s)`);
      if (missingRemarks.length) parts.push(`${missingRemarks.length} item(s) missing required remarks`);
      if (missingEvidence.length) parts.push(`${missingEvidence.length} item(s) missing required photo evidence`);
      toast.error('Cannot submit yet', `${parts.join(', ')} before you can submit.`);

      const firstBlockingId = unanswered[0]?.id || missingRemarks[0]?.id || missingEvidence[0]?.id;
      const firstEl = firstBlockingId ? itemRefs.current[firstBlockingId] : undefined;
      firstEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }

    return true;
  };

  // "Complete → Review → Submit": clicking Submit opens the Review Summary
  // instead of submitting immediately, so the inspector sees the same
  // structured overview (stats + failed items) before the decision is final.
  const handleOpenReviewSummary = () => {
    if (!validateForSubmit()) return;
    setShowReviewSummary(true);
  };

  const handleConfirmSubmit = async () => {
    if (!selectedChecklist) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    setIsSaving(true);
    await checklistService.updateStatus(selectedChecklist.id, 'Submitted');
    await checklistService.updateChecklist(selectedChecklist.id, {
      items: selectedChecklist.items,
      productName: selectedChecklist.productName,
      productId: selectedChecklist.productId,
      inspectionDate: selectedChecklist.inspectionDate,
    });
    setIsSaving(false);
    setShowReviewSummary(false);
    setSuccessOverlay('Inspection submitted for review');
  };

  const handleReviewAction = async (status: WorkflowStatus) => {
    if (!selectedChecklist) return;
    setIsSaving(true);
    await checklistService.updateStatus(selectedChecklist.id, status);
    setIsSaving(false);
    setSuccessOverlay(status === 'Approved' ? 'Inspection approved' : 'Inspection rejected');
  };

  useEffect(() => {
    if (!successOverlay) return;
    const t = setTimeout(() => {
      setSuccessOverlay(null);
      setMode('list');
      fetchChecklists();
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
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => { handleFileSelected(e.target.files?.[0]); e.target.value = ''; }}
      />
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
        {mode === 'list' ? (
          <motion.div
            key="list"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="space-y-8 pb-20"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl font-black text-on-surface tracking-tighter">Active Inspections</h1>
                <p className="text-on-surface-variant font-medium">Execute and review site protocols in real-time</p>
              </div>

              <div className="relative w-full max-w-xs">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                <input
                  type="text"
                  placeholder="Search inspections..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all shrink-0 min-h-[36px]",
                    statusFilter === s
                      ? "bg-primary text-white shadow-sm"
                      : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {checklists
                .filter(c =>
                  (statusFilter === 'All' || c.status === statusFilter) &&
                  (c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    c.assignedTo.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    c.status.toLowerCase().includes(searchQuery.toLowerCase()))
                )
                .map((c, i) => {
                  const { answered, total, pct } = checklistProgress(c.items);
                  return (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.04, 0.3) }}
                    whileHover={{ y: -3 }}
                    className="bento-card group hover:border-primary/50 hover:shadow-elevated transition-all cursor-pointer relative overflow-hidden"
                    onClick={() => handleStartChecklist(c)}
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className={cn(
                        "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border",
                        STATUS_STYLES[c.status] || STATUS_STYLES.Draft
                      )}>
                        {c.status}
                      </div>
                      <div className="p-2 hover:bg-surface-container rounded-lg text-on-surface-variant transition-colors">
                        <MoreVertical className="w-4 h-4" />
                      </div>
                    </div>

                    <h3 className="text-xl font-bold text-on-surface mb-1 group-hover:text-primary transition-colors">{c.name}</h3>
                    <div className="flex flex-col gap-2 mt-4 text-[11px] font-bold text-on-surface-variant uppercase tracking-widest">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-primary" />
                        Assigned to: {c.assignedTo}
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        Created: {new Date(c.createdAt).toLocaleDateString()}
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-outline-variant flex items-center justify-between">
                      <div className="flex items-center gap-2 flex-1">
                        <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden flex-1 min-w-[60px]">
                          <motion.div
                            className="bg-primary h-full"
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.8, ease: 'easeOut' }}
                          />
                        </div>
                        <span className="text-[10px] font-black text-primary">
                          {answered}/{total}
                        </span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-outline group-hover:translate-x-1 transition-transform ml-2" />
                    </div>
                  </motion.div>
                  );
                })}

              {checklists.length === 0 && (
                <div className="col-span-full py-24 text-center bento-card border-dashed">
                  <ClipboardList className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
                  <p className="text-on-surface-variant font-bold">No active inspections. Go to Projects to launch a new one.</p>
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="detail"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="max-w-4xl mx-auto space-y-6 pb-32"
          >
            <div className="flex justify-between items-center bg-surface-container shadow-sm p-6 rounded-3xl border border-outline-variant sticky top-4 z-30 backdrop-blur-md bg-opacity-80">
              <div className="flex items-center gap-4">
                <button
                  onClick={handleBack}
                  className="icon-glow p-2.5 hover:bg-surface rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                >
                  <ArrowLeft className="w-6 h-6" />
                </button>
                <div>
                  <h2 className="text-xl font-black text-on-surface tracking-tight">{selectedChecklist?.name}</h2>
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest flex items-center gap-1.5">
                    {mode === 'review' ? 'Reviewing Submission' : 'Executing Checklist'}
                    {mode === 'execution' && autoSaveStatus !== 'idle' && (
                      <span className={cn(
                        "normal-case tracking-normal font-semibold flex items-center gap-1",
                        autoSaveStatus === 'saving' ? "text-on-surface-variant" : "text-success"
                      )}>
                        · {autoSaveStatus === 'saving' ? (
                          <>Saving<RotateCcw className="w-2.5 h-2.5 animate-spin" /></>
                        ) : (
                          <>All changes saved<CheckCircle2 className="w-3 h-3" /></>
                        )}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                {mode === 'execution' ? (
                  <>
                    <button
                      onClick={handleSaveDraft}
                      disabled={isSaving}
                      className="btn-press flex items-center gap-2 px-6 py-3 rounded-xl border border-outline text-sm font-bold hover:bg-surface transition-all uppercase tracking-widest disabled:opacity-50 min-h-[48px]"
                    >
                      <Save className="w-4 h-4" />
                      <span className="hidden sm:inline">Draft</span>
                    </button>
                    <button
                      onClick={handleOpenReviewSummary}
                      disabled={isSaving}
                      className="btn-press bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50 min-h-[48px]"
                    >
                      <Send className="w-4 h-4" />
                      Submit
                    </button>
                  </>
                ) : selectedChecklist?.status === 'Submitted' || selectedChecklist?.status === 'Review' ? (
                  <>
                    <button
                      onClick={() => handleReviewAction('Rejected')}
                      disabled={isSaving}
                      className="btn-press flex items-center gap-2 px-6 py-3 rounded-xl border border-error/30 text-error bg-error/5 text-sm font-bold hover:bg-error/10 transition-all uppercase tracking-widest disabled:opacity-50 min-h-[48px]"
                    >
                      <XCircle className="w-4 h-4" />
                      <span className="hidden sm:inline">Reject</span>
                    </button>
                    <button
                      onClick={() => handleReviewAction('Approved')}
                      disabled={isSaving}
                      className="btn-press bg-success hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50 min-h-[48px]"
                    >
                      <CheckCircle className="w-4 h-4" />
                      Approve
                    </button>
                  </>
                ) : (
                  <div className={cn(
                    "flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest border",
                    selectedChecklist?.status === 'Approved'
                      ? "bg-success/10 text-success border-success/20"
                      : "bg-error/10 text-error border-error/20"
                  )}>
                    {selectedChecklist?.status === 'Approved' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                    {selectedChecklist?.status}
                  </div>
                )}
              </div>
            </div>

            {selectedChecklist && (
              <ChecklistExecutionHeader
                title={selectedChecklist.name}
                onTitleChange={mode === 'execution' ? handleRenameChecklist : undefined}
                docNo={selectedChecklist.docNo}
                revision={selectedChecklist.revision}
                inspectionId={selectedChecklist.inspectionCode || selectedChecklist.id.slice(0, 10).toUpperCase()}
                inspector={selectedChecklist.assignedTo}
                productName={selectedChecklist.productName}
                onProductNameChange={mode === 'execution' ? (v) => handleUpdateChecklistField('productName', v) : undefined}
                productId={selectedChecklist.productId}
                onProductIdChange={mode === 'execution' ? (v) => handleUpdateChecklistField('productId', v) : undefined}
                inspectionDate={selectedChecklist.inspectionDate}
                onInspectionDateChange={mode === 'execution' ? (v) => handleUpdateChecklistField('inspectionDate', v) : undefined}
              />
            )}

            {selectedChecklist && (selectedChecklist.status === 'Approved' || selectedChecklist.status === 'Rejected') && (
              <div className={cn(
                "flex items-center gap-3 rounded-2xl border px-5 py-3.5",
                selectedChecklist.status === 'Approved'
                  ? "bg-success/5 border-success/20 text-success"
                  : "bg-error/5 border-error/20 text-error"
              )}>
                {selectedChecklist.status === 'Approved' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <XCircle className="w-5 h-5 shrink-0" />}
                <p className="text-sm font-bold">
                  {selectedChecklist.status} by {selectedChecklist.reviewedByName || 'Unknown reviewer'}
                  {selectedChecklist.reviewedAt && (
                    <span className="font-semibold opacity-80"> · {new Date(selectedChecklist.reviewedAt).toLocaleString()}</span>
                  )}
                </p>
              </div>
            )}

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-3 bg-surface-container-lowest border border-outline-variant rounded-2xl p-4">
              {[
                { label: 'Total', value: stats.total, tone: 'text-on-surface' },
                { label: 'Completed', value: stats.completed, tone: 'text-primary' },
                { label: 'Pending', value: stats.pending, tone: 'text-warning' },
                { label: 'Pass', value: stats.pass, tone: 'text-success' },
                { label: 'Fail', value: stats.fail, tone: 'text-error' },
                { label: 'N/A', value: stats.na, tone: 'text-on-surface-variant' },
                { label: 'Complete', value: `${stats.completionPct}%`, tone: 'text-primary' },
              ].map(s => (
                <div key={s.label} className="flex flex-col items-center text-center gap-0.5">
                  <span className={cn("text-xl font-black", s.tone)}>{s.value}</span>
                  <span className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{s.label}</span>
                </div>
              ))}
            </div>

            {failedItems.length > 0 && (
              <div className="bg-error/5 border border-error/20 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-error">
                  <XCircle className="w-4 h-4" />
                  <h3 className="text-sm font-black uppercase tracking-widest">
                    {failedItems.length} Failed Item{failedItems.length > 1 ? 's' : ''}
                  </h3>
                </div>
                <div className="space-y-2">
                  {failedItems.map(item => (
                    <button
                      key={item.id}
                      onClick={() => scrollToItem(item.id)}
                      className="w-full flex items-center justify-between gap-3 bg-surface rounded-xl px-4 py-2.5 border border-error/10 hover:border-error/40 transition-colors text-left"
                    >
                      <span className="text-sm font-semibold text-on-surface truncate">{item.label}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {remarksRequired(item) && !(item.comment && item.comment.trim()) && (
                          <span className="text-[9px] font-black uppercase text-error bg-error/10 px-1.5 py-0.5 rounded">No Remarks</span>
                        )}
                        {evidenceRequired(item) && !(item.images && item.images.length > 0) && (
                          <span className="text-[9px] font-black uppercase text-error bg-error/10 px-1.5 py-0.5 rounded">No Photo</span>
                        )}
                        <ChevronRight className="w-4 h-4 text-error" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sections.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sticky top-[92px] z-20 bg-surface/80 backdrop-blur-md -mx-1 px-1 py-1">
                {sections.map(s => {
                  const { answered, total } = checklistProgress([s.section, ...s.mainItems.flatMap(m => [m.main, ...m.subItems])]);
                  const complete = total > 0 && answered === total;
                  return (
                    <button
                      key={s.section.id}
                      onClick={() => scrollToSection(s.section.id)}
                      className={cn(
                        "shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest border transition-all",
                        complete
                          ? "bg-success/10 text-success border-success/20"
                          : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-primary hover:text-primary"
                      )}
                    >
                      {complete && <CheckCircle2 className="w-3 h-3" />}
                      {s.section.label}
                      <span className="opacity-60">{answered}/{total}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-8">
              {sections.map(s => (
                <SectionExecutionBlock
                  key={s.section.id}
                  section={s.section}
                  mainItems={s.mainItems}
                  collapsed={collapsedSections.has(s.section.id)}
                  onToggle={() => toggleSectionCollapsed(s.section.id)}
                  setSectionRef={(el) => { sectionRefs.current[s.section.id] = el; }}
                  mode={mode}
                  shakeItemIds={shakeItemIds}
                  setItemRef={(id, el) => { itemRefs.current[id] = el; }}
                  onUpdateValue={handleUpdateItemValue}
                  onUpdateComment={handleUpdateItemComment}
                  dragOverItemId={dragOverItemId}
                  setDragOverItemId={setDragOverItemId}
                  onFileDrop={handleDrop}
                  onFileBrowse={triggerFileBrowse}
                  dragOverEvidenceItemId={dragOverEvidenceItemId}
                  setDragOverEvidenceItemId={setDragOverEvidenceItemId}
                  onEvidenceDrop={handleEvidenceDrop}
                  onEvidenceBrowse={triggerEvidenceBrowse}
                  onRemoveEvidence={handleRemoveEvidenceImage}
                  onUpdateEvidenceRemark={handleUpdateEvidenceRemark}
                  onPreviewImage={setPreviewImage}
                />
              ))}

              {ungrouped.length > 0 && (
                <div className="space-y-4">
                  {sections.length > 0 && (
                    <h2 className="text-lg font-black text-on-surface flex items-center gap-2">
                      <Layers className="w-4 h-4 text-primary" /> Other Items
                    </h2>
                  )}
                  {ungrouped.map((item, index) => (
                    <ChecklistItemCard
                      key={item.id}
                      item={item}
                      letter={String(index + 1)}
                      mode={mode}
                      shaking={shakeItemIds.has(item.id)}
                      setRef={(el) => { itemRefs.current[item.id] = el; }}
                      onUpdateValue={handleUpdateItemValue}
                      onUpdateComment={handleUpdateItemComment}
                      dragOverItemId={dragOverItemId}
                      setDragOverItemId={setDragOverItemId}
                      onFileDrop={handleDrop}
                      onFileBrowse={triggerFileBrowse}
                      dragOverEvidenceItemId={dragOverEvidenceItemId}
                      setDragOverEvidenceItemId={setDragOverEvidenceItemId}
                      onEvidenceDrop={handleEvidenceDrop}
                      onEvidenceBrowse={triggerEvidenceBrowse}
                      onRemoveEvidence={handleRemoveEvidenceImage}
                      onUpdateEvidenceRemark={handleUpdateEvidenceRemark}
                      onPreviewImage={setPreviewImage}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="text-center py-12 border-t border-outline-variant">
              <p className="text-on-surface-variant font-bold text-sm">
                End of protocol. Double check all answers before submission.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {successOverlay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] flex items-center justify-center bg-on-surface/40 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: 'spring', damping: 18, stiffness: 260 }}
              className="bg-surface-container-lowest rounded-3xl shadow-overlay p-10 flex flex-col items-center gap-4 max-w-xs mx-4"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1, type: 'spring', damping: 12 }}
                className="w-16 h-16 rounded-full bg-success/10 text-success flex items-center justify-center"
              >
                <CheckCircle2 className="w-9 h-9" />
              </motion.div>
              <p className="text-center font-bold text-on-surface">{successOverlay}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6 cursor-zoom-out"
          >
            <motion.img
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: 'spring', damping: 22, stiffness: 260 }}
              src={previewImage}
              alt="evidence preview"
              className="max-w-full max-h-full rounded-2xl shadow-overlay object-contain"
            />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-6 right-6 bg-white/10 hover:bg-white/20 text-white p-3 rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
              title="Close preview"
            >
              <X className="w-6 h-6" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showReviewSummary && selectedChecklist && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[250] flex items-center justify-center bg-on-surface/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', damping: 24, stiffness: 280 }}
              className="bg-surface-container-lowest rounded-3xl shadow-overlay w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
            >
              <div className="px-8 py-6 border-b border-outline-variant flex items-center justify-between shrink-0">
                <div>
                  <h2 className="text-2xl font-black text-on-surface tracking-tight">Review Summary</h2>
                  <p className="text-sm text-on-surface-variant font-medium">Confirm everything below before final submission.</p>
                </div>
                <button
                  onClick={() => setShowReviewSummary(false)}
                  className="p-2.5 hover:bg-surface-container rounded-full transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
                  {[
                    { label: 'Inspection ID', value: selectedChecklist.inspectionCode || selectedChecklist.id.slice(0, 10).toUpperCase() },
                    { label: 'Product', value: selectedChecklist.productName },
                    { label: 'Product ID', value: selectedChecklist.productId },
                    { label: 'Template', value: selectedChecklist.templateName },
                    { label: 'Template Revision', value: selectedChecklist.revision },
                    { label: 'Inspector', value: selectedChecklist.assignedTo },
                    { label: 'Inspection Date', value: selectedChecklist.inspectionDate },
                  ].map(f => (
                    <div key={f.label} className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[9px] font-black text-on-surface-variant uppercase tracking-widest">{f.label}</span>
                      <span className="text-sm font-bold text-on-surface truncate">{f.value || '—'}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-5 gap-3 bg-surface-container-low rounded-2xl p-4">
                  {[
                    { label: 'Total', value: stats.total, tone: 'text-on-surface' },
                    { label: 'Pass', value: stats.pass, tone: 'text-success' },
                    { label: 'Fail', value: stats.fail, tone: 'text-error' },
                    { label: 'N/A', value: stats.na, tone: 'text-on-surface-variant' },
                    { label: 'Pending', value: stats.pending, tone: 'text-warning' },
                  ].map(s => (
                    <div key={s.label} className="flex flex-col items-center text-center gap-0.5">
                      <span className={cn("text-lg font-black", s.tone)}>{s.value}</span>
                      <span className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{s.label}</span>
                    </div>
                  ))}
                </div>

                {failedItems.length > 0 ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-black uppercase tracking-widest text-error flex items-center gap-2">
                      <XCircle className="w-4 h-4" /> Failed Items ({failedItems.length})
                    </h3>
                    <div className="space-y-3">
                      {failedItems.map(item => (
                        <div key={item.id} className="bg-surface rounded-xl border border-error/20 p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[9px] font-black text-outline uppercase tracking-widest truncate">
                                {sectionLabelById[item.sectionId || ''] || 'Ungrouped'}
                              </p>
                              <p className="text-sm font-bold text-on-surface">{item.label}</p>
                            </div>
                            <span className="text-[9px] font-black uppercase text-error bg-error/10 px-2.5 py-1 rounded-full shrink-0">
                              {item.value}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant">
                            <span className="font-bold text-on-surface">Remarks: </span>
                            {item.comment && item.comment.trim() ? item.comment : <span className="italic opacity-60">None entered.</span>}
                          </p>
                          <div>
                            <p className="text-[9px] font-bold text-outline uppercase tracking-widest mb-1.5">Evidence</p>
                            {item.images && item.images.length > 0 ? (
                              <div className="flex gap-2 flex-wrap">
                                {item.images.map(img => (
                                  <button key={img.id} type="button" onClick={() => setPreviewImage(img.dataUrl)}>
                                    <img src={img.dataUrl} alt="evidence" className="w-14 h-14 rounded-lg object-cover border border-outline-variant cursor-zoom-in" />
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-on-surface-variant/60 italic">No evidence attached.</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-success/5 border border-success/20 rounded-xl p-4 flex items-center gap-2 text-success text-sm font-bold">
                    <CheckCircle2 className="w-4 h-4" /> No failed items — everything passed or N/A.
                  </div>
                )}
              </div>

              <div className="px-8 py-5 border-t border-outline-variant flex justify-between items-center gap-3 bg-surface-container-low shrink-0">
                <button
                  onClick={() => setShowReviewSummary(false)}
                  className="px-6 py-3 rounded-xl border border-outline text-sm font-bold hover:bg-surface transition-all uppercase tracking-widest"
                >
                  Back to Checklist
                </button>
                <button
                  onClick={handleConfirmSubmit}
                  disabled={isSaving}
                  className="btn-press bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 shadow-lg uppercase tracking-widest disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Confirm &amp; Submit
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

interface ItemHandlers {
  onUpdateValue: (itemId: string, value: any) => void;
  onUpdateComment: (itemId: string, comment: string) => void;
  dragOverItemId: string | null;
  setDragOverItemId: (id: string | null) => void;
  onFileDrop: (e: React.DragEvent, itemId: string) => void;
  onFileBrowse: (itemId: string) => void;
  dragOverEvidenceItemId: string | null;
  setDragOverEvidenceItemId: (id: string | null) => void;
  onEvidenceDrop: (e: React.DragEvent, itemId: string) => void;
  onEvidenceBrowse: (itemId: string) => void;
  onRemoveEvidence: (itemId: string, imageId: string) => void;
  onUpdateEvidenceRemark: (itemId: string, imageId: string, remark: string) => void;
  onPreviewImage: (url: string) => void;
}

function SectionExecutionBlock({
  section, mainItems, collapsed, onToggle, setSectionRef, mode, shakeItemIds, setItemRef, ...handlers
}: ItemHandlers & {
  key?: string;
  section: ChecklistItem;
  mainItems: { main: ChecklistItem; subItems: ChecklistItem[] }[];
  collapsed: boolean;
  onToggle: () => void;
  setSectionRef: (el: HTMLDivElement | null) => void;
  mode: HubMode;
  shakeItemIds: Set<string>;
  setItemRef: (id: string, el: HTMLDivElement | null) => void;
}) {
  const flatLeaves = mainItems.flatMap(m => m.subItems);
  const { answered, total } = checklistProgress(flatLeaves);
  const complete = total > 0 && answered === total;

  return (
    <div ref={setSectionRef} className="space-y-5 scroll-mt-40">
      <button
        type="button"
        onClick={onToggle}
        title={collapsed ? 'Expand section' : 'Collapse section'}
        className="w-full flex items-center justify-between gap-3 bg-surface-container-low hover:bg-surface-container rounded-2xl px-5 py-4 border border-outline-variant transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ChevronDown className={cn("w-5 h-5 text-primary transition-transform shrink-0", collapsed && "-rotate-90")} />
          <Layers className="w-4 h-4 text-primary shrink-0" />
          <h2 className="text-lg font-black text-on-surface truncate text-left">{section.label}</h2>
        </div>
        <span className={cn(
          "text-xs font-black uppercase tracking-widest shrink-0 flex items-center gap-1.5",
          complete ? "text-success" : "text-primary"
        )}>
          {complete && <CheckCircle2 className="w-3.5 h-3.5" />}
          {answered} / {total} completed
        </span>
      </button>

      {!collapsed && (
        <div className="space-y-6 pl-1 sm:pl-3">
          {mainItems.map((m, i) => (
            <MainItemExecutionBlock
              key={m.main.id}
              main={m.main}
              subItems={m.subItems}
              number={i + 1}
              mode={mode}
              shakeItemIds={shakeItemIds}
              setItemRef={setItemRef}
              {...handlers}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MainItemExecutionBlock({
  main, subItems, number, mode, shakeItemIds, setItemRef, ...handlers
}: ItemHandlers & {
  key?: string;
  main: ChecklistItem;
  subItems: ChecklistItem[];
  number: number;
  mode: HubMode;
  shakeItemIds: Set<string>;
  setItemRef: (id: string, el: HTMLDivElement | null) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="text-sm font-black text-primary bg-primary/10 rounded-lg w-7 h-7 flex items-center justify-center border border-primary/20 shrink-0">
          {number}
        </span>
        <h3 className="text-base font-black text-on-surface">{main.label}</h3>
      </div>
      <div className="space-y-4 pl-4 border-l-2 border-outline-variant/40">
        {subItems.map((sub, i) => (
          <ChecklistItemCard
            key={sub.id}
            item={sub}
            letter={`${toLetter(i)}.`}
            mode={mode}
            shaking={shakeItemIds.has(sub.id)}
            setRef={(el) => setItemRef(sub.id, el)}
            {...handlers}
          />
        ))}
      </div>
    </div>
  );
}

function ChecklistItemCard({
  item, letter, mode, shaking, setRef,
  onUpdateValue, onUpdateComment,
  dragOverItemId, setDragOverItemId, onFileDrop, onFileBrowse,
  dragOverEvidenceItemId, setDragOverEvidenceItemId, onEvidenceDrop, onEvidenceBrowse,
  onRemoveEvidence, onUpdateEvidenceRemark, onPreviewImage,
}: ItemHandlers & {
  key?: string;
  item: ChecklistItem;
  letter: string;
  mode: HubMode;
  shaking: boolean;
  setRef: (el: HTMLDivElement | null) => void;
}) {
  const showEvidence = item.type !== 'Media';
  const showRemarks = item.allowRemarks !== false;
  const failed = isFailValue(item);
  // Review mode is strictly read-only — the inspector's submitted responses
  // can be viewed but never silently altered by the reviewer.
  const readOnly = mode !== 'execution';

  return (
    <motion.div
      ref={setRef}
      animate={shaking ? { x: [0, -6, 6, -6, 6, 0] } : {}}
      transition={{ duration: 0.4 }}
      className={cn(
        "bento-card group transition-shadow",
        shaking && "ring-2 ring-error/60 border-error/30",
        !shaking && failed && "border-error/40 bg-error/[0.03]"
      )}
    >
      <div className="flex items-start gap-4">
        <span className={cn(
          "w-8 h-8 rounded-full flex items-center justify-center font-black text-sm border-2 transition-all shrink-0 uppercase",
          failed
            ? "bg-error text-white border-error"
            : isAnswered(item) ? "bg-primary text-white border-primary" : "border-outline text-outline"
        )}>
          {letter}
        </span>

        <div className="flex-1 space-y-4 min-w-0">
          <h4 className="text-base font-bold text-on-surface leading-tight flex items-center gap-2 flex-wrap">
            {item.label}
            {item.required && <span className="text-error">*</span>}
            {failed && (
              <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-error bg-error/10 border border-error/20 px-2 py-0.5 rounded-full">
                <XCircle className="w-3 h-3" /> Failed
              </span>
            )}
          </h4>

          <div className="bg-surface-container-low p-5 rounded-2xl border border-outline-variant">
            {item.type === 'Text' && (
              <textarea
                value={item.value || ''}
                onChange={(e) => onUpdateValue(item.id, e.target.value)}
                readOnly={readOnly}
                placeholder={readOnly ? 'No response entered.' : 'Type your response here...'}
                className={cn(
                  "w-full bg-transparent border-none focus:ring-0 text-on-surface font-medium placeholder:opacity-30 resize-none min-h-[100px]",
                  readOnly && "cursor-default"
                )}
              />
            )}

            {(item.type === 'PassFailNA' || item.type === 'YesNoNA') && (
              <div className="flex flex-wrap gap-4">
                {(item.type === 'PassFailNA' ? ['Pass', 'Fail', 'N/A'] : ['Yes', 'No', 'N/A']).map(opt => {
                  const isNegative = opt === 'Fail' || opt === 'No';
                  const isPositive = opt === 'Pass' || opt === 'Yes';
                  const active = item.value === opt;
                  return (
                    <button
                      key={opt}
                      disabled={readOnly}
                      onClick={() => !readOnly && onUpdateValue(item.id, opt)}
                      className={cn(
                        "btn-press flex-1 px-6 py-4 rounded-xl border-2 font-black transition-all flex items-center justify-center gap-3 min-h-[48px]",
                        active && isPositive && "bg-success/10 border-success text-success",
                        active && isNegative && "bg-error/10 border-error text-error",
                        active && !isPositive && !isNegative && "bg-primary/10 border-primary text-primary",
                        !active && "bg-surface border-outline-variant text-on-surface-variant hover:border-outline",
                        readOnly && "cursor-default hover:border-outline-variant"
                      )}
                    >
                      {active ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {item.type === 'Checkbox' && (
              <div className="flex flex-wrap gap-4">
                {['Pass', 'Fail', 'N/A'].map(opt => (
                  <button
                    key={opt}
                    disabled={readOnly}
                    onClick={() => !readOnly && onUpdateValue(item.id, opt)}
                    className={cn(
                      "btn-press flex-1 px-6 py-4 rounded-xl border-2 font-black transition-all flex items-center justify-center gap-3 min-h-[48px]",
                      item.value === opt
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-surface border-outline-variant text-on-surface-variant hover:border-outline",
                      readOnly && "cursor-default hover:border-outline-variant"
                    )}
                  >
                    {item.value === opt ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                    {opt}
                  </button>
                ))}
              </div>
            )}

            {item.type === 'Dropdown' && (
              <select
                value={item.value || ''}
                onChange={(e) => onUpdateValue(item.id, e.target.value)}
                disabled={readOnly}
                className={cn(
                  "w-full bg-transparent border-none focus:ring-0 text-on-surface font-bold text-lg",
                  readOnly && "cursor-default appearance-none"
                )}
              >
                <option value="">{readOnly ? 'No selection made' : 'Select an option'}</option>
                {item.options?.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            )}

            {item.type === 'Measurement' && (
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  value={item.value ?? ''}
                  onChange={(e) => onUpdateValue(item.id, e.target.value === '' ? undefined : Number(e.target.value))}
                  readOnly={readOnly}
                  placeholder={readOnly ? 'No value entered' : '0'}
                  className={cn(
                    "flex-1 bg-transparent border-none focus:ring-0 text-on-surface font-bold text-2xl placeholder:opacity-30 placeholder:text-base",
                    readOnly && "cursor-default"
                  )}
                />
                {item.unit && (
                  <span className="text-sm font-black text-on-surface-variant uppercase tracking-widest shrink-0">{item.unit}</span>
                )}
              </div>
            )}

            {item.type === 'Media' && (
              <div className="space-y-4">
                {item.value ? (
                  <div className="relative rounded-xl overflow-hidden group/media">
                    <img src={item.value} alt="evidence" className="w-full h-auto object-cover max-h-[400px]" />
                    {!readOnly && (
                      <button
                        onClick={() => onUpdateValue(item.id, undefined)}
                        className="btn-press absolute top-4 right-4 bg-error text-white p-2 rounded-full shadow-lg hover:scale-110 transition-transform min-w-[44px] min-h-[44px] flex items-center justify-center"
                        title="Remove image"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                ) : readOnly ? (
                  <div className="border-2 border-dashed rounded-2xl py-12 flex flex-col items-center justify-center gap-2 border-outline-variant">
                    <ImageIcon className="w-12 h-12 text-outline opacity-30" />
                    <p className="text-sm font-bold text-on-surface-variant">No image provided.</p>
                  </div>
                ) : (
                  <div
                    onClick={() => onFileBrowse(item.id)}
                    onDragOver={(e) => { e.preventDefault(); setDragOverItemId(item.id); }}
                    onDragLeave={() => setDragOverItemId(null)}
                    onDrop={(e) => onFileDrop(e, item.id)}
                    className={cn(
                      "border-2 border-dashed rounded-2xl py-12 flex flex-col items-center justify-center gap-4 transition-colors cursor-pointer",
                      dragOverItemId === item.id
                        ? "border-primary bg-primary/10"
                        : "border-outline-variant hover:border-primary hover:bg-primary/5"
                    )}
                  >
                    <ImageIcon className="w-12 h-12 text-outline opacity-30" />
                    <div className="text-center">
                      <p className="text-sm font-bold text-on-surface">Upload Evidence Image</p>
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Drag & drop, or click to browse — JPG, PNG up to 10MB</p>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); onFileBrowse(item.id); }}
                      className="btn-press bg-primary/10 text-primary px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest min-h-[40px]"
                    >
                      Browse Files
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {showRemarks && (
            <div className="space-y-2">
              <label className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                Remarks
                {item.requireRemarksOnFail && isFailValue(item) && <span className="text-error">*</span>}
              </label>
              {mode === 'execution' ? (
                <textarea
                  value={item.comment || ''}
                  onChange={(e) => onUpdateComment(item.id, e.target.value)}
                  placeholder="Add a remark (optional)..."
                  className="w-full bg-surface border border-outline-variant rounded-xl p-3 text-sm font-medium focus:border-primary transition-all outline-none resize-none min-h-[64px]"
                />
              ) : item.comment ? (
                <p className="text-sm text-on-surface-variant bg-surface-container-low p-3 rounded-xl border border-outline-variant/50">{item.comment}</p>
              ) : (
                <p className="text-xs text-on-surface-variant/60 italic">No remarks entered.</p>
              )}
            </div>
          )}

          {showEvidence && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  Photo / Evidence
                  {evidenceRequired(item) && <span className="text-error">*</span>}
                </span>
                <span className="text-[9px] font-bold text-on-surface-variant uppercase">
                  {item.images?.length || 0} attached
                </span>
              </div>

              {item.images && item.images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {item.images.map(img => (
                    <div key={img.id} className="relative group/evidence rounded-xl overflow-hidden border border-outline-variant bg-surface">
                      <button type="button" onClick={() => onPreviewImage(img.dataUrl)} className="block w-full">
                        <img src={img.dataUrl} alt="evidence" className="w-full h-28 object-cover cursor-zoom-in" />
                      </button>
                      <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover/evidence:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => onPreviewImage(img.dataUrl)}
                          className="bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors"
                          title="Preview image"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                        {mode === 'execution' && (
                          <button
                            type="button"
                            onClick={() => onRemoveEvidence(item.id, img.id)}
                            className="bg-error text-white p-1.5 rounded-full hover:brightness-110 transition-colors"
                            title="Remove image"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {mode === 'execution' ? (
                        <input
                          type="text"
                          value={img.remark || ''}
                          onChange={(e) => onUpdateEvidenceRemark(item.id, img.id, e.target.value)}
                          placeholder="Add a remark..."
                          className="w-full bg-surface-container-low text-[10px] font-medium px-2 py-1.5 outline-none border-t border-outline-variant focus:border-primary transition-all"
                        />
                      ) : img.remark ? (
                        <p className="w-full bg-surface-container-low text-[10px] font-medium px-2 py-1.5 border-t border-outline-variant text-on-surface-variant">
                          {img.remark}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              {mode === 'execution' && (
                <div
                  onClick={() => onEvidenceBrowse(item.id)}
                  onDragOver={(e) => { e.preventDefault(); setDragOverEvidenceItemId(item.id); }}
                  onDragLeave={() => setDragOverEvidenceItemId(null)}
                  onDrop={(e) => onEvidenceDrop(e, item.id)}
                  className={cn(
                    "flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed transition-colors cursor-pointer text-xs font-bold",
                    dragOverEvidenceItemId === item.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-outline-variant hover:border-primary hover:bg-primary/5 text-on-surface-variant"
                  )}
                >
                  <Plus className="w-4 h-4" />
                  Add Photo
                </div>
              )}
            </div>
          )}

          {mode === 'review' && (
            <div className="mt-4 flex flex-col gap-2">
              <label className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Review Comments</label>
              <textarea
                placeholder="Add specific feedback for this item..."
                className="w-full bg-surface-container-high border border-outline-variant rounded-xl p-4 text-sm font-medium focus:border-primary transition-all outline-none"
              />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
