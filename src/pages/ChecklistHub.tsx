import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Circle,
  ArrowLeft,
  Send,
  Save,
  ChevronRight,
  ClipboardList,
  User,
  Calendar,
  ImageIcon,
  MoreVertical,
  CheckCircle,
  RotateCcw,
  Search,
  Trash2
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { checklistService } from '@/src/services/checklistService';
import { Checklist, WorkflowStatus } from '@/src/types';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from '@/src/lib/toast';
import { useBreadcrumbExtra } from '@/src/lib/uiState';
import { Skeleton } from '@/src/components/ui/Skeleton';
import DocumentHeader from '@/src/components/ui/DocumentHeader';

type HubMode = 'list' | 'execution' | 'review';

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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadItemId = useRef<string | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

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
    setSelectedChecklist(checklist);
    setMode(checklist.status === 'Submitted' || checklist.status === 'Review' ? 'review' : 'execution');
  };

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

  const handleRenameChecklist = async (newName: string) => {
    if (!selectedChecklist) return;
    setSelectedChecklist({ ...selectedChecklist, name: newName });
    await checklistService.updateChecklist(selectedChecklist.id, { name: newName });
    toast.success('Inspection renamed', newName);
  };

  const handleSaveDraft = async () => {
    if (!selectedChecklist) return;
    setIsSaving(true);
    await checklistService.updateChecklist(selectedChecklist.id, {
      items: selectedChecklist.items,
      status: 'Draft'
    });
    setIsSaving(false);
    toast.success('Draft saved', `${selectedChecklist.name} was saved. You can resume it anytime.`);
    setMode('list');
    fetchChecklists();
  };

  const handleSubmit = async () => {
    if (!selectedChecklist) return;

    const unanswered = selectedChecklist.items.filter(i => i.required && (i.value === undefined || i.value === ''));
    if (unanswered.length > 0) {
      setShakeItemIds(new Set(unanswered.map(u => u.id)));
      toast.error('Missing required answers', `${unanswered.length} item(s) still need a response before you can submit.`);
      const firstEl = itemRefs.current[unanswered[0].id];
      firstEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setIsSaving(true);
    await checklistService.updateStatus(selectedChecklist.id, 'Submitted');
    await checklistService.updateChecklist(selectedChecklist.id, { items: selectedChecklist.items });
    setIsSaving(false);
    setSuccessOverlay('Inspection submitted for review');
  };

  const handleReviewAction = async (status: WorkflowStatus) => {
    if (!selectedChecklist) return;
    setIsSaving(true);
    await checklistService.updateStatus(selectedChecklist.id, status);
    setIsSaving(false);
    setSuccessOverlay(status === 'Approved' ? 'Inspection approved' : 'Sent back for rework');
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
        className="hidden"
        onChange={(e) => { handleFileSelected(e.target.files?.[0]); e.target.value = ''; }}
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
                .map((c, i) => (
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
                            animate={{ width: `${(c.items.filter(i => i.value !== undefined).length / c.items.length) * 100}%` }}
                            transition={{ duration: 0.8, ease: 'easeOut' }}
                          />
                        </div>
                        <span className="text-[10px] font-black text-primary">
                          {Math.round((c.items.filter(i => i.value !== undefined).length / c.items.length) * 100)}%
                        </span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-outline group-hover:translate-x-1 transition-transform ml-2" />
                    </div>
                  </motion.div>
                ))}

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
                  onClick={() => setMode('list')}
                  className="icon-glow p-2.5 hover:bg-surface rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                >
                  <ArrowLeft className="w-6 h-6" />
                </button>
                <div>
                  <h2 className="text-xl font-black text-on-surface tracking-tight">{selectedChecklist?.name}</h2>
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                    {mode === 'review' ? 'Reviewing Submission' : 'Executing Checklist'}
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
                      onClick={handleSubmit}
                      disabled={isSaving}
                      className="btn-press bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50 min-h-[48px]"
                    >
                      <Send className="w-4 h-4" />
                      Submit
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleReviewAction('Rework')}
                      disabled={isSaving}
                      className="btn-press flex items-center gap-2 px-6 py-3 rounded-xl border border-warning/30 text-warning bg-warning/5 text-sm font-bold hover:bg-warning/10 transition-all uppercase tracking-widest disabled:opacity-50 min-h-[48px]"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span className="hidden sm:inline">Need Rework</span>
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
                )}
              </div>
            </div>

            {selectedChecklist && (
              <DocumentHeader
                title={selectedChecklist.name}
                onTitleChange={mode === 'execution' ? handleRenameChecklist : undefined}
                docNo={selectedChecklist.id.slice(0, 10).toUpperCase()}
                revInfo={`${(selectedChecklist.history?.length || 1)}.0 / ${new Date(selectedChecklist.createdAt).toLocaleDateString()}`}
              />
            )}

            <div className="space-y-6">
              {selectedChecklist?.items.map((item, index) => (
                <motion.div
                  key={item.id}
                  ref={(el) => { itemRefs.current[item.id] = el; }}
                  animate={shakeItemIds.has(item.id) ? { x: [0, -6, 6, -6, 6, 0] } : {}}
                  transition={{ duration: 0.4 }}
                  className={cn(
                    "bento-card group transition-shadow",
                    shakeItemIds.has(item.id) && "ring-2 ring-error/60 border-error/30"
                  )}
                >
                  <div className="flex items-start gap-6">
                    <div className="mt-1 flex flex-col items-center">
                      <span className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center font-black text-sm border-2 transition-all",
                        item.value !== undefined
                          ? "bg-primary text-white border-primary"
                          : "border-outline text-outline"
                      )}>
                        {index + 1}
                      </span>
                      {index < selectedChecklist.items.length - 1 && (
                        <div className="w-0.5 h-full bg-outline-variant/30 min-h-[40px]" />
                      )}
                    </div>

                    <div className="flex-1 space-y-4 min-w-0">
                      <div>
                        <h4 className="text-lg font-bold text-on-surface leading-tight">
                          {item.label}
                          {item.required && <span className="text-error ml-1">*</span>}
                        </h4>
                      </div>

                      <div className="bg-surface-container-low p-6 rounded-2xl border border-outline-variant">
                        {item.type === 'Text' && (
                          <textarea
                            value={item.value || ''}
                            onChange={(e) => handleUpdateItemValue(item.id, e.target.value)}
                            placeholder="Type your response here..."
                            className="w-full bg-transparent border-none focus:ring-0 text-on-surface font-medium placeholder:opacity-30 resize-none min-h-[100px]"
                          />
                        )}

                        {item.type === 'Checkbox' && (
                          <div className="flex flex-wrap gap-4">
                            {['Pass', 'Fail', 'N/A'].map(opt => (
                              <button
                                key={opt}
                                onClick={() => handleUpdateItemValue(item.id, opt)}
                                className={cn(
                                  "btn-press flex-1 px-6 py-4 rounded-xl border-2 font-black transition-all flex items-center justify-center gap-3 min-h-[48px]",
                                  item.value === opt
                                    ? "bg-primary/10 border-primary text-primary"
                                    : "bg-surface border-outline-variant text-on-surface-variant hover:border-outline"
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
                            onChange={(e) => handleUpdateItemValue(item.id, e.target.value)}
                            className="w-full bg-transparent border-none focus:ring-0 text-on-surface font-bold text-lg"
                          >
                            <option value="">Select an option</option>
                            {item.options?.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        )}

                        {item.type === 'Media' && (
                          <div className="space-y-4">
                            {item.value ? (
                              <div className="relative rounded-xl overflow-hidden group/media">
                                <img src={item.value} alt="evidence" className="w-full h-auto object-cover max-h-[400px]" />
                                <button
                                  onClick={() => handleUpdateItemValue(item.id, undefined)}
                                  className="btn-press absolute top-4 right-4 bg-error text-white p-2 rounded-full shadow-lg hover:scale-110 transition-transform min-w-[44px] min-h-[44px] flex items-center justify-center"
                                  title="Remove image"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>
                            ) : (
                              <div
                                onClick={() => triggerFileBrowse(item.id)}
                                onDragOver={(e) => { e.preventDefault(); setDragOverItemId(item.id); }}
                                onDragLeave={() => setDragOverItemId(null)}
                                onDrop={(e) => handleDrop(e, item.id)}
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
                                  onClick={(e) => { e.stopPropagation(); triggerFileBrowse(item.id); }}
                                  className="btn-press bg-primary/10 text-primary px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest min-h-[40px]"
                                >
                                  Browse Files
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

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
              ))}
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
    </>
  );
}
