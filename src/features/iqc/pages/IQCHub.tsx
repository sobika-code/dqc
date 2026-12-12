import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PackageSearch, Plus, Search, ArrowLeft, Send, Save, ChevronRight, ChevronDown,
  CheckCircle2, Circle, XCircle, Image as ImageIcon, X, ZoomIn, MessageSquare, Trash2, Pencil,
  Layers, RotateCcw, Calendar, FileText, ClipboardCheck, CheckCircle, Ruler, AlertTriangle,
  Building2, Hash, ScanEye, Camera, Upload, ArrowRight, Lock, Eye
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import { bomService } from '@/src/features/projects/services/bomService';
import { iqcService } from '@/src/features/iqc/services/iqcService';
import { templateService } from '@/src/features/templates/services/templateService';
import { projectService } from '@/src/features/projects/services/projectService';
import { instrumentService } from '@/src/features/iqc/services/instrumentService';
import { userService } from '@/src/features/users/services/userService';
import { activityService } from '@/src/features/activity/services/activityService';
import { IQC_SITES, IQC_CATEGORIES } from '@/src/constants';
import IQCTwoPathForm, { createIQCInspectionFields, IQCPath, BomMeta } from '@/src/features/iqc/components/IQCTwoPathForm';
import { currentUser } from '@/src/features/auth/services/session';
import { toast } from '@/src/shared/lib/toast';
import { generateRejectionNumber, rejectionNumberPrefix, formatRevision } from '@/src/shared/lib/versioning';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BOM, BOMComponent, IQCInspection, IQCComponentInspection, Project, Template, User,
  ChecklistItem, EvidenceImage, WorkflowStatus, QuantityDisposition, PageType, Instrument, FieldType, IQCInspectionTemplateField
} from '@/src/types';
import {
  groupChecklistItems, toLetter, isAnswered, isFailValue, evidenceRequired, remarksRequired, computeChecklistStats, pluralize, dimensionalResult, parseCheckTypes
} from '@/src/features/checklists/utils/checklistHierarchy';
import { Skeleton } from '@/src/shared/components/ui/Skeleton';
import BackButton from '@/src/shared/components/ui/BackButton';

type HubMode = 'list' | 'bom' | 'create' | 'execution' | 'review';
type IQCSummaryView = 'total' | 'accepted' | 'rejected' | 'rework' | null;

/**
 * Mirrors the sidebar's IQC tree exactly: Active = still Draft (being
 * filled), Pending Review = Submitted (awaiting a decision), Completed =
 * a closed-out record either way (Approved or Rejected) — so every
 * inspection lands in exactly one bucket, matching how the 3 sidebar list
 * links are meant to partition the list.
 */
export type IQCListFilter = 'All' | 'Today' | 'Draft' | 'Submitted' | 'Completed';

function genEvidenceId(): string {
  return `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Received Qty = Accepted Qty + Rejected Qty must always hold — if the
 * three fields don't add up, the split is invalid and no disposition can
 * be derived from it yet.
 */
function quantitiesMismatch(received?: number, accepted?: number, rejected?: number): boolean {
  if (received === undefined || accepted === undefined || rejected === undefined) return false;
  return accepted + rejected !== received;
}

/**
 * The disposition is derived from the quantity split, not chosen by hand:
 * all received qty accepted -> Accepted, all rejected -> Rejected, a mix
 * of both -> Partially Accepted. Stays Pending until all three fields are
 * filled in and consistent.
 */
function computeDisposition(received?: number, accepted?: number, rejected?: number): QuantityDisposition {
  if (received === undefined || accepted === undefined || rejected === undefined) return 'Pending';
  if (!received || quantitiesMismatch(received, accepted, rejected)) return 'Pending';
  if (accepted === received && rejected === 0) return 'Accepted';
  if (accepted === 0 && rejected === received) return 'Rejected';
  return 'Partially Accepted';
}

/**
 * Common remark categories pulled straight from the real IQC Log history —
 * offered as quick-pick suggestions on the component Remarks field so
 * inspectors don't have to retype them, without ever restricting free text.
 */
const REMARK_SUGGESTIONS = [
  'BOM mismatch', 'Item code mismatch', 'Brand mismatch', 'Specification mismatch',
  'Shortage', 'Replacement', 'Re-inspection', 'Concessionally accepted',
  'Not in BOM', 'New item', 'Other inspection observations',
];

/** "Visual Inspection" -> "Visual" for compact summary badges; custom check types pass through untouched. */
function shortCheckTypeLabel(checkType: string): string {
  const trimmed = checkType.trim();
  return trimmed.replace(/ Inspection$/i, '') || trimmed;
}

/**
 * A component's checklist can freely mix check categories — e.g. Visual +
 * Dimensional, Visual + Functional, Power ON only — since each checkpoint
 * carries its own free-text `checkType` (see IQCTemplateEditor). This just
 * summarizes the distinct categories actually present on THIS component's
 * template, in first-seen order, so the real pattern is visible at a
 * glance instead of only being implicit in the checkpoint list below.
 */
function summarizeInspectionTypes(items: ChecklistItem[]): string {
  const leaves = items.filter(i => !i.kind || i.kind === 'SubCheckpoint');
  const seen: string[] = [];
  for (const item of leaves) {
    // A single checkpoint's checkType can itself be a combined real-world
    // description (e.g. "FUNCTIONAL TEST/VISUAL INSPECTION") — parseCheckTypes
    // splits it so every distinct type it names contributes to the summary,
    // not just whichever substring happened to match first.
    for (const parsed of parseCheckTypes(item.checkType)) {
      const label = shortCheckTypeLabel(parsed);
      if (!seen.includes(label)) seen.push(label);
    }
  }
  return seen.join(' + ');
}

const componentStatusIcon = (status: IQCComponentInspection['status']) => {
  if (status === 'Completed') return <CheckCircle2 className="w-3.5 h-3.5" />;
  if (status === 'In Progress') return <Circle className="w-3.5 h-3.5 fill-current opacity-40" />;
  return <Circle className="w-3.5 h-3.5" />;
};

/** A completed component's overall result: FAIL if any of its checkpoints failed, otherwise PASS. */
function componentOverallResult(component: IQCComponentInspection): 'PASS' | 'FAIL' {
  return component.items.some(isFailValue) ? 'FAIL' : 'PASS';
}

/** Response types where one tap/selection completes the answer — safe to auto-collapse their accordion row immediately, unlike Text/Measurement which are still being typed. */
const ONE_TAP_TYPES: FieldType[] = ['PassFailNA', 'YesNoNA', 'Checkbox', 'Dropdown', 'Media'];

/** One-line summary of a checkpoint's current answer, shown when its accordion row is collapsed. */
function answerPreview(item: ChecklistItem): string {
  if (!isAnswered(item)) return 'Not answered yet';
  switch (item.type) {
    case 'Measurement': {
      const result = dimensionalResult(item);
      return `${item.value}${item.unit ? ` ${item.unit}` : ''}${result ? ` · ${result.toUpperCase()}` : ''}`;
    }
    case 'Media':
      return item.value ? 'Photo attached' : 'No photo';
    case 'Text':
      return String(item.value);
    default:
      return String(item.value);
  }
}

/**
 * Whether any checkpoint on this component is Dimensional or Functional — the
 * cases that call for a registered measuring/test instrument. Uses
 * parseCheckTypes so real-world wording ("Function Test", "FUNCTIONAL
 * TEST/VISUAL INSPECTION", etc.) is recognized the same as the canonical
 * suggestions, not just an exact "Dimensional"/"Functional" match.
 */
function componentNeedsInstrument(items: ChecklistItem[]): boolean {
  return items.some(i => i.type === 'Measurement' || parseCheckTypes(i.checkType).some(t => t === 'Dimensional Inspection' || t === 'Functional Inspection'));
}

interface SubmissionIssue {
  componentId: string;
  componentName: string;
  itemId?: string;
  message: string;
}

/**
 * The final, consolidated gate before submission — re-checks every rule across
 * every component in one pass, independent of (and in addition to) the
 * per-component Save validation. Per-component saves already enforce most of
 * this, but this is the explicit, defense-in-depth check the inspector sees
 * right before an irreversible submit.
 */
function validateFullInspection(inspection: IQCInspection): SubmissionIssue[] {
  const issues: SubmissionIssue[] = [];

  for (const c of inspection.components) {
    const push = (message: string, itemId?: string) => issues.push({ componentId: c.id, componentName: c.componentName, itemId, message });

    for (const item of c.items) {
      if (item.kind && item.kind !== 'SubCheckpoint') continue;
      if (item.required && !isAnswered(item)) push(`"${item.label}" is not answered`, item.id);
      if (evidenceRequired(item) && !(item.images && item.images.length > 0)) push(`"${item.label}" requires photo evidence`, item.id);
      if (remarksRequired(item) && !(item.comment && item.comment.trim())) push(`"${item.label}" requires remarks`, item.id);
    }

    if (c.receivedQty === undefined) push('Received Qty is not entered');
    if (c.acceptedQty === undefined) push('Accepted Qty is not entered');
    if (c.rejectedQty === undefined) push('Rejected Qty is not entered');
    if (c.receivedQty !== undefined && c.acceptedQty !== undefined && c.rejectedQty !== undefined
      && quantitiesMismatch(c.receivedQty, c.acceptedQty, c.rejectedQty)) {
      push(`Accepted (${c.acceptedQty}) + Rejected (${c.rejectedQty}) must equal Received (${c.receivedQty})`);
    }
    if ((c.rejectedQty ?? 0) > 0 && !c.rejectionNumber) push('Rejection Number was not generated');
    if ((c.reworkQty ?? 0) > 0 && !c.reworkReason?.trim()) push('Rework Reason is required when Rework Qty is greater than zero');
    if ((c.reworkQty ?? 0) > 0 && !c.reworkExpectedDate) push('Rework Expected Date is required when Rework Qty is greater than zero');

    if (c.items.some(remarksRequired) && !c.remarks?.trim()) push('Component Remarks is required — a failed item requires it');

    if (c.requiresSerialNumber) {
      const receivedQty = c.receivedQty ?? 0;
      const filledCount = receivedQty > 1
        ? (c.serialNumbers || []).filter(s => s.trim()).length
        : (c.serialNumber?.trim() ? 1 : 0);
      if (filledCount < Math.max(receivedQty, 1)) push('Serial Number is required for this component');
    }

    if (componentNeedsInstrument(c.items) && !c.instrumentUsed?.trim()) push('Measuring Instrument is required for this component');
  }

  return issues;
}

/** Internal WorkflowStatus values read differently to an inspector on the IQC Home cards. */
function displayStatus(status: WorkflowStatus): string {
  // Inspection records have no review step: anything not yet completed is still in progress.
  if (status === 'Draft' || status === 'Submitted' || status === 'Review') return 'In Progress';
  if (status === 'Rework') return 'Returned for Rework';
  return status;
}

interface IQCHubProps {
  onPageChange?: (page: PageType, opts?: { replace?: boolean }) => void;
  /** Returns to the previously visited page (main-page Back). */
  onBack?: () => void;
  /** Which sidebar route opened this page — decides the initial mode/filter only, still freely navigable after. */
  initialMode?: 'list' | 'create';
  initialFilter?: IQCListFilter;
}

export default function IQCHub({ onPageChange, onBack, initialMode = 'list', initialFilter = 'All' }: IQCHubProps) {
  const [mode, setMode] = useState<HubMode>('list');
  const [inspections, setInspections] = useState<IQCInspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [summaryView, setSummaryView] = useState<IQCSummaryView>(null);
  const [componentSearchQuery, setComponentSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [successOverlay, setSuccessOverlay] = useState<string | null>(null);

  const [selected, setSelected] = useState<IQCInspection | null>(null);
  const [activeComponentId, setActiveComponentId] = useState<string | null>(null);
  /** 'progress' = the component checklist/overview screen; 'detail' = one component's full inspection form. */
  const [componentView, setComponentView] = useState<'progress' | 'detail'>('detail');
  const [shakeItemIds, setShakeItemIds] = useState<Set<string>>(new Set());
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [showReviewSummary, setShowReviewSummary] = useState(false);
  const [previewComponentId, setPreviewComponentId] = useState<string | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  // The Current Active IQC Template (latest approved revision) — applied automatically to every new inspection.
  const [activeTemplate, setActiveTemplate] = useState<Template | null>(null);
  // Latest IQC template revision in any status — pre-fills the form even before approval.
  const [latestTemplate, setLatestTemplate] = useState<Template | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  // Inspection open on the With BOM / Without BOM form (null = a new one).
  const [formInspection, setFormInspection] = useState<IQCInspection | null>(null);
  // Set right after "Complete Inspection" — shows the "Inspection Record Saved" screen.
  const [savedRecord, setSavedRecord] = useState<IQCInspection | null>(null);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  /** Record pending deletion — shows the confirm dialog when set. */
  const [deleteConfirm, setDeleteConfirm] = useState<IQCInspection | null>(null);

  // BOM mode
  const [bomProjectId, setBomProjectId] = useState('');
  const [bom, setBom] = useState<BOM | null | undefined>(undefined);
  const [componentForm, setComponentForm] = useState<{ id: string | null; name: string; itemCode: string; partNumber: string; category: string; uom: string; specification: string; templateId: string; requiresSerialNumber: boolean }>({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '', requiresSerialNumber: false });

  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const evidenceUploadInputRef = useRef<HTMLInputElement>(null);
  const pendingEvidence = useRef<{ itemId: string } | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextAutoSave = useRef(true);

  useEffect(() => { fetchInspections(); instrumentService.getInstruments().then(setInstruments); projectService.getProjects().then(setProjects); }, []);

  // IQC Home shows one filtered list at a time — Active / Pending Review / Completed
  // Records are tabs, not three stacked sections. A sidebar link sets this filter
  // directly rather than scrolling to a section.
  // Log filters: record status, inspection date, site and project. Older routes preset them
  // ('Completed' = Completed records, 'Today' = today's date; 'Draft' / 'Submitted' = all records).
  const statusFor = (f: IQCListFilter) => f === 'Completed' ? 'Completed' : '';
  const dateFor = (f: IQCListFilter) => f === 'Today' ? new Date().toISOString().split('T')[0] : '';
  const [statusFilter, setStatusFilter] = useState(statusFor(initialFilter));
  const [dateFilter, setDateFilter] = useState(dateFor(initialFilter));
  const [siteFilter, setSiteFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  useEffect(() => { setStatusFilter(statusFor(initialFilter)); setDateFilter(dateFor(initialFilter)); }, [initialFilter]);

  const fetchInspections = async () => {
    setLoading(true);
    const data = await iqcService.getIQCInspections();
    setInspections(data);
    setLoading(false);
  };

  const fetchProjectsAndTemplates = async () => {
    const [p, t, u, revisions] = await Promise.all([projectService.getProjects(), templateService.getActiveIQCTemplate(), userService.getUsers(), templateService.getIQCRevisions()]);
    setProjects(p);
    setActiveTemplate(t);
    setLatestTemplate(revisions[0] || null);
    setUsers(u);
  };

  // ---------------- BOM mode ----------------
  const openBomMode = async () => {
    await fetchProjectsAndTemplates();
    setBomProjectId('');
    setBom(undefined);
    setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '', requiresSerialNumber: false });
    setMode('bom');
  };

  const loadBomForProject = async (projectId: string) => {
    setBomProjectId(projectId);
    setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '', requiresSerialNumber: false });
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
        requiresSerialNumber: componentForm.requiresSerialNumber,
      };
      const updated = componentForm.id
        ? await bomService.updateComponent(bom.id, componentForm.id, payload)
        : await bomService.addComponent(bom.id, payload);
      setBom(updated);
      setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '', requiresSerialNumber: false });
      toast.success(componentForm.id ? 'Component updated' : 'Component added', payload.name);
    } catch (e: any) {
      toast.error('Could not save component', e.message);
    }
  };

  const handleEditComponent = (c: BOMComponent) => {
    setComponentForm({ id: c.id, name: c.name, itemCode: c.itemCode || '', partNumber: c.partNumber || '', category: c.category || '', uom: c.uom || '', specification: c.specification || '', templateId: c.templateId || '', requiresSerialNumber: c.requiresSerialNumber || false });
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

  // ---------------- Create (With BOM / Without BOM form) ----------------
  const openCreateMode = async () => {
    await fetchProjectsAndTemplates();
    setSelected(null);
    setFormInspection(null);
    setSavedRecord(null);
    setMode('create');
  };

  // Sidebar's "Create Inspection" link lands straight in the form.
  useEffect(() => {
    if (initialMode === 'create') openCreateMode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Saves the form as a one-component IQC inspection, mapping each field onto the existing IQC Log columns. */
  const handleSaveFormInspection = async (status: 'Draft' | 'Completed', v: Record<string, string>, path: IQCPath, bomMeta: BomMeta, images: string[] = []) => {
    const qty = (value: string) => (value === '' || value === undefined ? undefined : Number(value));
    const [receivedQty, acceptedQty, rejectedQty, reworkQty] = [qty(v.receivedQuantity), qty(v.acceptedQuantity), qty(v.rejectedQuantity), qty(v.reworkQuantity)];
    const project = projects.find(pr => pr.name === v.productProject);
    const header = {
      projectId: project?.id || '',
      projectName: v.productProject || '',
      site: v.site || undefined,
      category: v.category || undefined,
      bomRevision: path === 'withBom' ? bomMeta.revision || '' : '',
      grnNo: v.grnNumber || undefined,
      inspectionDate: v.inspectionDate || undefined,
      supplierName: v.supplierName || undefined,
      inspector: v.inspectedBy || '',
      iqcCreationMode: path,
    };
    const fieldsOfComponent = {
      componentName: v.component || '',
      itemCode: v.itemCode || undefined,
      uom: v.uom || undefined,
      inspectionDetails: v.inspectionDetails || undefined,
      receivedQty, acceptedQty, rejectedQty, reworkQty,
      reworkReason: v.reworkReason || undefined,
      reworkExpectedDate: v.reworkExpectedDate || undefined,
      rejectionNumber: v.rejectionNumber || undefined,
      instrumentUsed: v.measuringInstrumentsUsed || undefined,
      serialNumber: v.serialNumber || undefined,
      remarks: v.remarks || undefined,
    };
    const progress = {
      disposition: computeDisposition(receivedQty, acceptedQty, rejectedQty),
      status: (status === 'Completed' ? 'Completed' : 'In Progress') as IQCComponentInspection['status'],
    };

    setIsSaving(true);
    try {
      let id = formInspection?.id;
      if (formInspection) {
        // An existing draft keeps the template revision it was created with.
        await iqcService.updateIQCInspection(formInspection.id, {
          ...header,
          images: images.length > 0 ? images : formInspection.images,
          components: formInspection.components.map((c, i) => (i === 0 ? { ...c, ...fieldsOfComponent, ...progress, updatedAt: new Date().toISOString() } : c)),
        });
      } else {
        // Re-read at creation time so the revision applied is the one active right now.
        const tmpl = await templateService.getActiveIQCTemplate();
        // No approved template yet: the inspection is still created, using the standard IQC fields.
        const created = await iqcService.createIQCInspection({
          ...header,
          bomId: '',
          templateId: tmpl?.id,
          templateName: tmpl?.name,
          templateRevision: tmpl ? tmpl.revision || formatRevision(tmpl.revisionNumber || 1) : undefined,
          components: [{
            bomComponentId: '',
            ...fieldsOfComponent,
            templateId: tmpl?.id,
            templateName: tmpl?.name,
            templateRevision: tmpl ? tmpl.revision || formatRevision(tmpl.revisionNumber || 1) : undefined,
            templateFieldConfiguration: tmpl?.iqcInspectionFields?.map(field => ({ ...field, options: field.options ? [...field.options] : undefined })),
            items: [],
          }],
          images: images.length > 0 ? images : undefined,
        });
        id = created.id;
        await iqcService.updateIQCInspection(id, { components: created.components.map(c => ({ ...c, ...progress })) });
      }
      if (status === 'Completed') {
        // Completed records go straight into the IQC Inspection Log — no review/approval step.
        const completed = await iqcService.updateIQCInspection(id!, { status: 'Completed' });
        await activityService.logActivity({ action: 'Completed', targetId: id!, targetName: completed.name, type: 'IQC' });
        setFormInspection(null);
        setSelected(null);
        setSavedRecord(completed);
        fetchInspections();
        return;
      }
      toast.success('Draft saved', v.grnNumber ? `GRN ${v.grnNumber}` : undefined);
      setFormInspection(null);
      setMode('list');
      fetchInspections();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteInspection = async (inspection: IQCInspection) => {
    try {
      await iqcService.deleteIQCInspection(inspection.id);
      toast.success('Inspection deleted', inspection.inspectionCode);
      fetchInspections();
    } catch (e: any) {
      toast.error('Could not delete', e.message);
    } finally {
      setDeleteConfirm(null);
    }
  };

  // ---------------- Execution / Review ----------------
  const handleOpenInspection = async (inspection: IQCInspection) => {
    if (inspection.iqcCreationMode) {
      await fetchProjectsAndTemplates();
      setSelected(inspection); // review actions (Return / Approve) act on `selected`
      setFormInspection(inspection);
      setMode('create');
      return;
    }
    skipNextAutoSave.current = true;
    setAutoSaveStatus('idle');
    setSelected(inspection);
    setActiveComponentId(inspection.components.find(c => c.status !== 'Completed')?.id || inspection.components[0]?.id || null);
    setShakeItemIds(new Set());
    setShowReviewSummary(false);
    // Resuming a Draft always lands on the component progress/list screen first.
    setComponentView('progress');
    // Draft/Rework are the only statuses the inspector may still edit — a Rework
    // decision sends the inspection back to be fixed and resubmitted, same as
    // IPQC's review flow.
    const editable = inspection.status === 'Draft' || inspection.status === 'Rework';
    setMode(editable ? 'execution' : 'review');
  };

  const persistInspection = async (inspection: IQCInspection) => {
    setAutoSaveStatus('saving');
    await iqcService.updateIQCInspection(inspection.id, { components: inspection.components });
    setAutoSaveStatus('saved');
  };

  // Auto-save: debounce persisting every change so progress is never lost if the
  // inspector switches components, navigates away, closes the tab, or the browser
  // crashes — without hammering storage on every keystroke.
  useEffect(() => {
    if (mode !== 'execution' || !selected) return;
    if (skipNextAutoSave.current) {
      skipNextAutoSave.current = false;
      return;
    }
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      persistInspection(selected);
    }, 1200);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, mode]);

  // Safety net for the debounce window: if the tab is closed/backgrounded before
  // the 1.2s auto-save timer fires, flush immediately so nothing entered in the
  // last moment is lost. localStorage writes are synchronous under the hood, so
  // this completes even during unload.
  const latestRef = useRef({ mode, selected });
  latestRef.current = { mode, selected };

  useEffect(() => {
    const flush = () => {
      const { mode: m, selected: s } = latestRef.current;
      if (m !== 'execution' || !s || !autoSaveTimer.current) return;
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
      persistInspection(s);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // A second safety net, distinct from the browser-level one above: navigating to a
  // completely different page in the app (Dashboard, Projects, another sidebar item)
  // unmounts this whole component without ever firing pagehide/visibilitychange — the
  // browser tab itself never unloads, only the React tree changes. An empty-deps
  // effect's cleanup only runs on true unmount (never on every selected/mode edit), so
  // this is the one place that safely catches "leaves the screen" via in-app navigation.
  useEffect(() => {
    return () => {
      const { mode: m, selected: s } = latestRef.current;
      if (m === 'execution' && s && autoSaveTimer.current) {
        clearTimeout(autoSaveTimer.current);
        autoSaveTimer.current = null;
        iqcService.updateIQCInspection(s.id, { components: s.components });
      }
    };
  }, []);

  const activeComponent = selected?.components.find(c => c.id === activeComponentId) || null;
  const readOnly = mode === 'review';
  const canDecide = selected ? (selected.status === 'Submitted' || selected.status === 'Review') : false;

  const updateActiveComponent = (updates: Partial<IQCComponentInspection>) => {
    if (!selected || !activeComponent) return;
    // Editing a previously-Completed component (e.g. flipping an answer to Fail after
    // it was saved) must drop it back to In Progress, so it has to clear validation
    // again via Save before the inspection can be submitted — otherwise a newly-failed
    // item with unmet remarks/evidence could slip past the submit gate unnoticed.
    const nextStatus = updates.status ?? (activeComponent.status !== 'In Progress' ? 'In Progress' : activeComponent.status);

    // Rejection Number is never typed by hand: the instant any qty is rejected it's
    // assigned automatically and stays fixed; if the rejection is later corrected
    // back to 0, the stale number is cleared so the field reads N/A again.
    const mergedRejectedQty = updates.rejectedQty !== undefined ? updates.rejectedQty : activeComponent.rejectedQty;
    let rejectionNumber = updates.rejectionNumber !== undefined ? updates.rejectionNumber : activeComponent.rejectionNumber;
    if ((mergedRejectedQty ?? 0) > 0) {
      if (!rejectionNumber) {
        const division = projects.find(p => p.id === selected.projectId)?.division || 'General';
        const prefix = rejectionNumberPrefix(division);
        const existingCount = [...inspections, selected]
          .flatMap(i => i.components.map(c => c.rejectionNumber || ''))
          .filter(n => n.startsWith(prefix)).length;
        rejectionNumber = generateRejectionNumber(division, existingCount);
      }
    } else {
      rejectionNumber = undefined;
    }

    const components = selected.components.map(c => c.id === activeComponent.id ? { ...c, ...updates, rejectionNumber, status: nextStatus } : c);
    setSelected({ ...selected, components });
  };

  const handleUpdateItem = (itemId: string, updates: Partial<ChecklistItem>) => {
    if (!activeComponent) return;
    const items = activeComponent.items.map(i => i.id === itemId ? { ...i, ...updates } : i);
    updateActiveComponent({ items });
    setShakeItemIds(prev => { if (!prev.has(itemId)) return prev; const n = new Set(prev); n.delete(itemId); return n; });
  };

  const triggerEvidenceBrowse = (itemId: string, mode: 'capture' | 'upload' = 'capture') => {
    pendingEvidence.current = { itemId };
    (mode === 'upload' ? evidenceUploadInputRef : evidenceInputRef).current?.click();
  };

  const handleEvidenceFilesSelected = async (files: FileList | null) => {
    const pending = pendingEvidence.current;
    if (!files || !files.length || !pending || !activeComponent) return;
    const targetItem = activeComponent.items.find(i => i.id === pending.itemId);
    if (!targetItem) return;

    // A "Photo" response checkpoint's picked image IS its answer (single value) —
    // distinct from the Evidence attachments (images[]) every other response
    // type can optionally carry alongside its answer.
    if (targetItem.type === 'Media') {
      const dataUrl = await iqcService.uploadImage(files[0]);
      const items = activeComponent.items.map(i => i.id === pending.itemId ? { ...i, value: dataUrl } : i);
      updateActiveComponent({ items });
      toast.success('Photo captured');
      return;
    }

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

  /**
   * The sticky header's back arrow — "leaves the screen" without an explicit Save.
   * Unlike Save & Exit, this needs no confirmation/toast, but it must still flush any
   * edit sitting in the auto-save debounce window first: clearing `selected` re-runs
   * the auto-save effect, whose cleanup only cancels the pending timer rather than
   * persisting it, so without this the last <1.2s of typing would be silently lost.
   */
  const handleBackToList = async () => {
    if (mode === 'execution' && selected && autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
      await iqcService.updateIQCInspection(selected.id, { components: selected.components });
    }
    setMode('list');
    setSelected(null);
    fetchInspections();
  };

  /**
   * Explicit "Save Draft" — persists exactly what's on screen right now, with
   * no validation and no status change, and stays on the current component.
   * Distinct from "Save & Next Component", which requires everything complete
   * before marking the component Completed and advancing. Auto-save already
   * covers this in the background; this just gives the inspector an explicit,
   * immediate checkpoint on demand (and flushes the pending debounce).
   */
  const handleSaveDraft = async () => {
    if (!selected) return;
    if (autoSaveTimer.current) { clearTimeout(autoSaveTimer.current); autoSaveTimer.current = null; }
    setIsSaving(true);
    await iqcService.updateIQCInspection(selected.id, { components: selected.components });
    setIsSaving(false);
    setAutoSaveStatus('saved');
    toast.success('Draft saved', 'Your progress has been saved — nothing entered so far will be lost.');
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
    if (activeComponent.receivedQty === undefined || activeComponent.acceptedQty === undefined || activeComponent.rejectedQty === undefined) {
      toast.error('Quantities required', 'Received, Accepted and Rejected quantities must all be entered before saving this component.');
      return;
    }
    if (quantitiesMismatch(activeComponent.receivedQty, activeComponent.acceptedQty, activeComponent.rejectedQty)) {
      toast.error('Quantity mismatch', `Accepted (${activeComponent.acceptedQty}) + Rejected (${activeComponent.rejectedQty}) must equal Received (${activeComponent.receivedQty}).`);
      return;
    }
    if ((activeComponent.reworkQty ?? 0) > 0 && (!activeComponent.reworkReason?.trim() || !activeComponent.reworkExpectedDate)) {
      toast.error('Rework details required', 'Enter a rework reason and expected date when Rework Qty is greater than zero.');
      return;
    }
    if (activeComponent.requiresSerialNumber) {
      const receivedQty = activeComponent.receivedQty ?? 0;
      const filledCount = receivedQty > 1
        ? (activeComponent.serialNumbers || []).filter(s => s.trim()).length
        : (activeComponent.serialNumber?.trim() ? 1 : 0);
      if (filledCount < Math.max(receivedQty, 1)) {
        toast.error('Serial number required', receivedQty > 1
          ? `Record all ${receivedQty} serial numbers before saving this component (${filledCount} of ${receivedQty} entered).`
          : 'This component requires a serial number before saving.');
        return;
      }
    }
    if (activeComponent.items.some(remarksRequired) && !activeComponent.remarks?.trim()) {
      toast.error('Component remarks required', 'A failed item on this component requires remarks before saving — add an overall remark explaining it.');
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
    // Land back on the component progress/list screen rather than jumping straight
    // into the next form — the inspector picks up from there, in their own time.
    setComponentView('progress');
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
    setPreviewComponentId(null);
    setShowReviewSummary(true);
  };

  // Final, consolidated submission gate — recomputed every time the Review
  // Summary is open, independent of the per-component Save validation.
  const submissionIssues = useMemo(() => (selected ? validateFullInspection(selected) : []), [selected]);

  /** Clicking a listed issue jumps straight to the exact component (and checkpoint, if applicable). */
  const handleJumpToIssue = (issue: SubmissionIssue) => {
    setShowReviewSummary(false);
    setPreviewComponentId(null);
    setActiveComponentId(issue.componentId);
    setComponentView('detail');
    if (issue.itemId) {
      const itemId = issue.itemId;
      setShakeItemIds(new Set([itemId]));
      setTimeout(() => itemRefs.current[itemId]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!selected) return;
    if (submissionIssues.length > 0) {
      toast.error('Please complete the following required fields', `${submissionIssues.length} item(s) still need attention.`);
      return;
    }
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
    setSuccessOverlay(status === 'Approved' ? 'IQC inspection approved' : 'IQC inspection returned to inspector');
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
      {/* No `capture` attribute — opens the gallery/file picker instead of forcing the camera, for "Upload Photo". */}
      <input
        ref={evidenceUploadInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => { handleEvidenceFilesSelected(e.target.files); e.target.value = ''; }}
      />

      <AnimatePresence mode="wait">
        {mode === 'list' && (() => {
          const q = searchQuery.trim().toLowerCase();
          const componentsOf = (i: IQCInspection) => i.components.map(c => c.componentName).filter(Boolean).join(', ');
          const matchesSearch = (i: IQCInspection) => !q || [i.inspectionCode, i.grnNo, i.supplierName, i.inspector, componentsOf(i), ...i.components.map(c => c.itemCode)]
            .some(v => (v || '').toLowerCase().includes(q));

          // No review step for inspection records: a record is either still being filled or completed.
          const isDone = (i: IQCInspection) => i.status === 'Completed' || i.status === 'Approved' || i.status === 'Rejected';
          const dateOf = (i: IQCInspection) => i.inspectionDate || i.createdAt.split('T')[0];
          const visible = inspections.filter(i => matchesSearch(i)
            && (!statusFilter || (statusFilter === 'Completed') === isDone(i))
            && (!dateFilter || dateOf(i) === dateFilter)
            && (!siteFilter || i.site === siteFilter)
            && (!projectFilter || i.projectName === projectFilter));
          const filtersOn = !!(statusFilter || dateFilter || siteFilter || projectFilter);
          const clearFilters = () => { setStatusFilter(''); setDateFilter(''); setSiteFilter(''); setProjectFilter(''); };
          const emptyText = inspections.length ? 'No records match the selected filters.' : 'No IQC inspections yet. Create one to get started.';
          const filterClass = 'w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface';
          const sum = (i: IQCInspection, key: 'receivedQty' | 'acceptedQty' | 'rejectedQty' | 'reworkQty') => i.components.reduce((n, c) => n + (c[key] ?? 0), 0);
          const total = (key: 'receivedQty' | 'acceptedQty' | 'rejectedQty' | 'reworkQty') => visible.reduce((n, i) => n + sum(i, key), 0);
          const recordStatus = (inspection: IQCInspection) => {
            const received = sum(inspection, 'receivedQty');
            const accepted = sum(inspection, 'acceptedQty');
            const rejected = sum(inspection, 'rejectedQty');
            const rework = sum(inspection, 'reworkQty');
            if (rework > 0 && accepted > 0) return { label: 'Rework', className: 'bg-warning/10 text-warning border-warning/25', icon: <RotateCcw className="w-3.5 h-3.5" /> };
            if (rejected > 0) return { label: 'Rejected', className: 'bg-error/10 text-error border-error/25', icon: <XCircle className="w-3.5 h-3.5" /> };
            if (rework > 0) return { label: 'Rework', className: 'bg-warning/10 text-warning border-warning/25', icon: <RotateCcw className="w-3.5 h-3.5" /> };
            if (received > 0 && accepted > 0) return { label: 'Accepted', className: 'bg-success/10 text-success border-success/25', icon: <CheckCircle2 className="w-3.5 h-3.5" /> };
            return { label: displayStatus(inspection.status), className: 'bg-info-container text-info border-info/20', icon: <Circle className="w-3.5 h-3.5" /> };
          };
          const componentStatus = (component: IQCComponentInspection) => {
            const accepted = component.acceptedQty ?? 0;
            const rejected = component.rejectedQty ?? 0;
            const rework = component.reworkQty ?? 0;
            if (rework > 0 && accepted > 0) return { label: 'Rework', className: 'bg-warning/10 text-warning border-warning/25', icon: <RotateCcw className="w-3.5 h-3.5" /> };
            if (rejected > 0) return { label: 'Rejected', className: 'bg-error/10 text-error border-error/25', icon: <XCircle className="w-3.5 h-3.5" /> };
            if (rework > 0) return { label: 'Rework', className: 'bg-warning/10 text-warning border-warning/25', icon: <RotateCcw className="w-3.5 h-3.5" /> };
            return { label: 'Accepted', className: 'bg-success/10 text-success border-success/25', icon: <CheckCircle2 className="w-3.5 h-3.5" /> };
          };
          const componentRows = visible.flatMap(inspection => inspection.components.map(component => ({ inspection, component })));
          const viewConfig = summaryView === 'accepted'
            ? { title: 'Accepted Components', subtitle: 'Component-wise details for accepted components.', tone: 'success', Icon: CheckCircle2 }
            : summaryView === 'rejected'
              ? { title: 'Rejected Components', subtitle: 'Component-wise details for rejected components.', tone: 'error', Icon: XCircle }
              : summaryView === 'rework'
                ? { title: 'Rework Components', subtitle: 'Component-wise details for rework components.', tone: 'warning', Icon: RotateCcw }
                : { title: 'Total Quantity', subtitle: 'Component-wise details for all components.', tone: 'primary', Icon: PackageSearch };
          const summaryRows = componentRows.filter(({ component }) => {
            if (summaryView === 'accepted') return (component.acceptedQty ?? 0) > 0 && (component.rejectedQty ?? 0) === 0 && (component.reworkQty ?? 0) === 0;
            if (summaryView === 'rejected') return (component.rejectedQty ?? 0) > 0;
            if (summaryView === 'rework') return (component.reworkQty ?? 0) > 0;
            return true;
          }).filter(({ inspection, component }) => {
            const search = componentSearchQuery.trim().toLowerCase();
            return !search || [component.componentName, component.itemCode, inspection.grnNo, inspection.supplierName, inspection.inspector]
              .some(value => (value || '').toLowerCase().includes(search));
          });
          const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const fmtDate = (ymd: string) => { const [y, m, d] = ymd.split('-'); return y && m && d ? `${d} ${MONTHS[Number(m) - 1]} ${y}` : ymd; };

          if (summaryView) {
            const tone = viewConfig.tone === 'success' ? 'border-success/35 bg-success/5 text-success' : viewConfig.tone === 'error' ? 'border-error/35 bg-error/5 text-error' : viewConfig.tone === 'warning' ? 'border-warning/35 bg-warning/5 text-warning' : 'border-primary/35 bg-primary/5 text-primary';
            const Icon = viewConfig.Icon;
            return (
              <motion.div key={`summary-${summaryView}`} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="space-y-6 pb-20">
                <button type="button" onClick={() => { setSummaryView(null); setComponentSearchQuery(''); }} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant bg-surface text-sm font-bold text-on-surface hover:bg-surface-container transition-colors"><ArrowLeft className="w-4 h-4" /> Back</button>
                <div className="flex items-center gap-4">
                  <span className={cn('w-14 h-14 rounded-2xl flex items-center justify-center shrink-0', tone)}><Icon className="w-7 h-7" /></span>
                  <div><h1 className="text-3xl font-black text-on-surface tracking-tighter">{viewConfig.title}</h1><p className="text-on-surface-variant font-medium">{viewConfig.subtitle}</p></div>
                </div>
                <section className="bento-card !p-0 overflow-hidden">
                  <div className="p-5 space-y-4">
                    <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" /><input type="text" placeholder="Search component name, item code, or GRN..." value={componentSearchQuery} onChange={e => setComponentSearchQuery(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface" /></div>
                    <div className="flex flex-wrap gap-2 text-xs text-on-surface-variant">
                      <span className="font-semibold">Current filters preserved:</span>
                      {statusFilter && <span className="px-2 py-1 rounded-md bg-surface-container">{statusFilter}</span>}
                      {dateFilter && <span className="px-2 py-1 rounded-md bg-surface-container">{fmtDate(dateFilter)}</span>}
                      {siteFilter && <span className="px-2 py-1 rounded-md bg-surface-container">{siteFilter}</span>}
                      {projectFilter && <span className="px-2 py-1 rounded-md bg-surface-container">{projectFilter}</span>}
                      {!filtersOn && <span className="px-2 py-1 rounded-md bg-surface-container">All inspections</span>}
                    </div>
                    <p className="text-sm text-on-surface-variant font-medium">Showing {summaryRows.length} component{summaryRows.length === 1 ? '' : 's'}</p>
                    <div className={cn('overflow-x-auto rounded-xl border', tone)}>
                      <table className="w-full min-w-[760px] text-sm">
                        <thead className="bg-surface-container-low text-left text-on-surface-variant"><tr>
                          <th className="px-4 py-3 text-xs font-semibold">#</th><th className="px-4 py-3 text-xs font-semibold">Component / Item</th><th className="px-4 py-3 text-xs font-semibold">GRN Number</th>
                          {summaryView === 'rejected' ? <><th className="px-4 py-3 text-right text-xs font-semibold">Rejected Qty</th><th className="px-4 py-3 text-xs font-semibold">Rejection Number</th><th className="px-4 py-3 text-xs font-semibold">Reason</th></> : summaryView === 'rework' ? <><th className="px-4 py-3 text-right text-xs font-semibold">Rework Qty</th><th className="px-4 py-3 text-xs font-semibold">Expected Date</th><th className="px-4 py-3 text-xs font-semibold">Reason</th></> : <><th className="px-4 py-3 text-right text-xs font-semibold">Received</th><th className="px-4 py-3 text-right text-xs font-semibold">Accepted</th><th className="px-4 py-3 text-right text-xs font-semibold">Rejected</th><th className="px-4 py-3 text-right text-xs font-semibold">Rework</th></>}
                          <th className="px-4 py-3 text-center text-xs font-semibold">Status</th><th className="px-4 py-3 text-center text-xs font-semibold">Action</th>
                        </tr></thead>
                        <tbody>{summaryRows.map(({ inspection, component }, index) => { const status = componentStatus(component); return <tr key={`${inspection.id}-${component.id}`} className="border-t border-outline-variant hover:bg-surface-container-low"><td className="px-4 py-3 text-on-surface-variant">{index + 1}</td><td className="px-4 py-3"><p className="font-medium">{component.componentName || '—'}</p>{component.itemCode && <p className="text-xs text-on-surface-variant">{component.itemCode}</p>}</td><td className="px-4 py-3">{inspection.grnNo || '—'}</td>{summaryView === 'rejected' ? <><td className="px-4 py-3 text-right font-bold text-error">{component.rejectedQty}</td><td className="px-4 py-3">{component.rejectionNumber || '—'}</td><td className="px-4 py-3">{component.remarks || '—'}</td></> : summaryView === 'rework' ? <><td className="px-4 py-3 text-right font-bold text-warning">{component.reworkQty}</td><td className="px-4 py-3">{component.reworkExpectedDate || '—'}</td><td className="px-4 py-3">{component.reworkReason || '—'}</td></> : <><td className="px-4 py-3 text-right tabular-nums">{component.receivedQty ?? 0}</td><td className="px-4 py-3 text-right tabular-nums">{component.acceptedQty ?? 0}</td><td className="px-4 py-3 text-right tabular-nums">{component.rejectedQty ?? 0}</td><td className="px-4 py-3 text-right tabular-nums">{component.reworkQty ?? 0}</td></>}<td className="px-4 py-3 text-center"><span className={cn('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap', status.className)}>{status.icon}{status.label}</span></td><td className="px-4 py-3 text-center"><button type="button" onClick={() => handleOpenInspection(inspection)} aria-label={`Open ${component.componentName}`} className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container text-on-surface-variant hover:text-primary transition-colors"><Eye className="w-4 h-4" /></button></td></tr>; })}</tbody>
                      </table>
                      {summaryRows.length === 0 && <div className="py-14 text-center text-sm font-bold text-on-surface-variant">No components match this view.</div>}
                    </div>
                  </div>
                </section>
              </motion.div>
            );
          }

          return (
            <motion.div key="list" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="space-y-6 pb-20">
              {onBack && <BackButton onClick={onBack} />}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <span className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><FileText className="w-7 h-7" /></span>
                  <div>
                    <h1 className="text-3xl font-black text-on-surface tracking-tighter">IQC Inspections</h1>
                    <p className="text-on-surface-variant font-medium">View and track all IQC inspection records.</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <button onClick={openCreateMode} className="btn-press bg-primary hover:brightness-110 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg text-sm min-h-[48px]">
                    <Plus className="w-4 h-4" /> Create Inspection
                  </button>
                </div>
              </div>

              <section className="bento-card !p-0 overflow-hidden">
                <div className="p-5 space-y-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input type="text" placeholder="Search by GRN, Supplier, Component, Inspected By..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 transition-all text-on-surface" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-on-surface-variant">Status</span>
                      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={filterClass}>
                        <option value="">All Statuses</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-on-surface-variant">Date</span>
                      <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className={filterClass} />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-on-surface-variant">Site</span>
                      <select value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className={filterClass}>
                        <option value="">All Sites</option>
                        {IQC_SITES.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-on-surface-variant">Project</span>
                      <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className={filterClass}>
                        <option value="">All Projects</option>
                        {[...new Set(projects.map(p => p.name))].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-on-surface-variant font-medium">Showing {visible.length} of {inspections.length} records</span>
                    {filtersOn && (
                      <button onClick={clearFilters} className="font-bold text-primary hover:underline">Clear filters</button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {[
                      { label: 'Total Quantity', value: total('receivedQty'), Icon: PackageSearch, tone: 'bg-primary/10 text-primary', view: 'total' as const },
                      { label: 'Accepted', value: total('acceptedQty'), Icon: CheckCircle2, tone: 'bg-success/10 text-success', view: 'accepted' as const },
                      { label: 'Rejected', value: total('rejectedQty'), Icon: XCircle, tone: 'bg-error/10 text-error', view: 'rejected' as const },
                      { label: 'Rework', value: total('reworkQty'), Icon: RotateCcw, tone: 'bg-warning/10 text-warning', view: 'rework' as const },
                    ].map(({ label, value, Icon, tone, view }) => (
                      <button key={label} type="button" onClick={() => { setComponentSearchQuery(''); setSummaryView(view); }} className="group flex items-center gap-3 rounded-xl border border-outline-variant bg-surface-container-low/50 px-4 py-3 text-left transition-colors hover:border-primary/50 hover:bg-surface-container-low">
                        <span className={cn('w-10 h-10 rounded-full flex items-center justify-center', tone)}><Icon className="w-5 h-5" /></span>
                        <div className="flex-1"><p className="text-2xl leading-none font-black text-on-surface tabular-nums">{value}</p><p className="mt-1 text-xs font-semibold text-on-surface-variant">{label}</p></div>
                        <ChevronRight className="w-5 h-5 text-on-surface-variant group-hover:text-primary transition-colors" />
                      </button>
                    ))}
                  </div>

                  {visible.length > 0 ? (
                    <div className="overflow-x-auto border border-outline-variant rounded-lg">
                      <table className="w-full text-sm">
                        <thead className="bg-surface-container-low text-left text-on-surface-variant">
                          <tr>
                            {['#', 'Date', 'GRN Number', 'Component / Item', 'Received', 'Accepted', 'Rejected', 'Rework', 'Status', 'Actions'].map(h => (
                              <th key={h} className={cn("px-4 py-3 font-semibold whitespace-nowrap", ['Received', 'Accepted', 'Rejected', 'Rework'].includes(h) && "text-right", ['Status', 'Actions'].includes(h) && "text-center")}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {visible.map((i, idx) => {
                            const done = isDone(i);
                            const comps = i.components.map(c => c.componentName).filter(Boolean);
                            const status = recordStatus(i);
                            return (
                              <tr key={i.id} className="border-t border-outline-variant hover:bg-surface-container-low">
                                <td className="px-4 py-3 text-on-surface-variant">{idx + 1}</td>
                                <td className="px-4 py-3 whitespace-nowrap">{fmtDate(dateOf(i))}</td>
                                <td className="px-4 py-3 whitespace-nowrap font-medium">{i.grnNo || '—'}</td>
                                <td className="px-4 py-3">{comps[0] || '—'}{comps.length > 1 && <span className="text-on-surface-variant"> +{comps.length - 1} more</span>}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{sum(i, 'receivedQty')}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{sum(i, 'acceptedQty')}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{sum(i, 'rejectedQty')}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{sum(i, 'reworkQty')}</td>
                                <td className="px-4 py-3 text-center">
                                  <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap", status.className)}>
                                    {status.icon}{status.label}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {/* View / Open */}
                                    <button onClick={() => handleOpenInspection(i)} title={`Open ${i.inspectionCode}`} aria-label={`Open ${i.inspectionCode}`}
                                      className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container text-on-surface-variant hover:text-primary transition-colors">
                                      <Eye className="w-4 h-4" />
                                    </button>
                                    {/* Edit — only for non-completed records */}
                                    {!done && (
                                      <button
                                        onClick={async () => {
                                          await fetchProjectsAndTemplates();
                                          setFormInspection(i);
                                          setSavedRecord(null);
                                          setMode('create');
                                        }}
                                        title={`Edit ${i.inspectionCode}`}
                                        aria-label={`Edit ${i.inspectionCode}`}
                                        className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container text-on-surface-variant hover:text-amber-500 hover:border-amber-400/50 transition-colors"
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                    )}
                                    {/* Delete */}
                                    <button
                                      onClick={() => setDeleteConfirm(i)}
                                      title={`Delete ${i.inspectionCode}`}
                                      aria-label={`Delete ${i.inspectionCode}`}
                                      className="p-1.5 rounded-lg border border-outline-variant hover:bg-rose-500/10 text-on-surface-variant hover:text-rose-600 hover:border-rose-400/50 transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="py-16 text-center">
                      <PackageSearch className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
                      <p className="text-on-surface-variant font-bold">{emptyText}</p>
                    </div>
                  )}
                </div>
              </section>
            </motion.div>
          );
        })()}

        {mode === 'bom' && (
          <motion.div key="bom" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="max-w-4xl mx-auto space-y-6 pb-20">
            <BackButton onClick={() => setMode('list')} />
            <div className="flex items-center gap-4">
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
                      bom.status === 'Published' ? "bg-success/10 text-success border-success/20" : "bg-info-container text-info border-info/20")}>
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
                      <p className="border border-outline-variant rounded-xl p-3 text-sm font-bold bg-surface-container text-on-surface-variant">
                        {activeTemplate ? `IQC template: ${activeTemplate.name} · ${activeTemplate.revision} (Current Active — applied automatically)` : 'No approved IQC template yet'}
                      </p>
                    </div>
                    <button type="button" onClick={() => setComponentForm(f => ({ ...f, requiresSerialNumber: !f.requiresSerialNumber }))}
                      className={cn(
                        "flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 text-xs font-black uppercase tracking-widest transition-all w-fit",
                        componentForm.requiresSerialNumber ? "bg-primary/10 border-primary text-primary" : "bg-surface border-outline-variant text-on-surface-variant hover:border-outline"
                      )}>
                      <span className={cn("w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0",
                        componentForm.requiresSerialNumber ? "bg-primary border-primary text-white" : "border-outline-variant")}>
                        {componentForm.requiresSerialNumber && <CheckCircle2 className="w-3 h-3" />}
                      </span>
                      Requires Serial Number
                    </button>
                    {!activeTemplate && (
                      <p className="text-xs text-on-surface-variant">
                        No approved IQC template found.{' '}
                        <button onClick={() => onPageChange?.('Templates')} className="text-primary font-bold hover:underline">Create one in Inspection Templates</button> (set Module = IQC).
                      </p>
                    )}
                    <div className="flex gap-3">
                      <button onClick={handleSaveComponentForm} className="btn-press bg-primary text-white px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg">
                        {componentForm.id ? 'Update Component' : 'Add Component'}
                      </button>
                      {componentForm.id && (
                        <button onClick={() => setComponentForm({ id: null, name: '', itemCode: '', partNumber: '', category: '', uom: '', specification: '', templateId: '', requiresSerialNumber: false })}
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
                    const tmpl = activeTemplate;
                    return (
                      <div key={c.id} className="flex items-center justify-between gap-4 p-4 rounded-xl border border-outline-variant bg-surface-container-low/50">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-on-surface">{c.name} {c.partNumber && <span className="text-on-surface-variant font-medium">— {c.partNumber}</span>}</p>
                          {c.specification && <p className="text-xs text-on-surface-variant font-medium mt-0.5">{c.specification}</p>}
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {c.itemCode && <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">Item: {c.itemCode}</span>}
                            {c.category && <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">{c.category}</span>}
                            {c.uom && <span className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">UOM: {c.uom}</span>}
                            {c.requiresSerialNumber && <span className="text-[9px] font-black uppercase tracking-widest text-secondary bg-secondary/10 px-2 py-0.5 rounded">Serialized</span>}
                            {tmpl ? (
                              <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded">{tmpl.name} · {tmpl.revision}</span>
                            ) : (
                              <span className="text-[9px] font-black uppercase tracking-widest text-error bg-error/10 px-2 py-0.5 rounded flex items-center gap-1">
                                <AlertTriangle className="w-2.5 h-2.5" /> No approved IQC template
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
          <motion.div key={`create-${formInspection?.id || 'new'}`} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="max-w-6xl mx-auto space-y-5 pb-20">
            {savedRecord ? (
              <>
              <BackButton onClick={() => { setSavedRecord(null); setStatusFilter(''); setDateFilter(''); setSiteFilter(''); setProjectFilter(''); setMode('list'); }} />
              <div className="bento-card max-w-xl mx-auto text-center py-12 px-6 space-y-4">
                <span className="w-16 h-16 rounded-full bg-success text-white flex items-center justify-center mx-auto"><CheckCircle2 className="w-9 h-9" /></span>
                <h2 className="text-2xl font-black text-on-surface">Inspection Record Saved</h2>
                <p className="text-sm text-on-surface-variant">
                  {savedRecord.inspectionCode} has been saved in the IQC log{savedRecord.templateRevision ? ` (Template Revision: ${savedRecord.templateRevision})` : ''}.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button onClick={openCreateMode}
                    className="px-5 py-2.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low transition-colors">Create New Inspection</button>
                  <button onClick={() => { setSavedRecord(null); setStatusFilter(''); setDateFilter(''); setSiteFilter(''); setProjectFilter(''); setMode('list'); }}
                    className="px-5 py-2.5 rounded-lg bg-primary text-white font-bold text-sm">View IQC Log</button>
                </div>
              </div>
              </>
            ) : (
            <IQCInspectionForm
              inspection={formInspection}
              activeTemplate={activeTemplate}
              latestTemplate={latestTemplate}
              projects={projects}
              users={users}
              isSaving={isSaving}
              onBack={() => {
                // Opened from the sidebar's "Create Inspection" page → back to the IQC Inspections page; otherwise back to the list.
                if (initialMode === 'create' && !formInspection && onPageChange) { onPageChange('IQCActive', { replace: true }); return; }
                setMode('list'); setFormInspection(null); setSelected(null);
              }}
              onSave={handleSaveFormInspection}
            />
            )}
          </motion.div>
        )}

        {(mode === 'execution' || mode === 'review') && selected && (
          <motion.div key="detail" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="max-w-4xl mx-auto space-y-6 pb-32">
            <BackButton onClick={handleBackToList} />
            <div className="flex justify-between items-center bg-surface-container shadow-sm p-6 rounded-3xl border border-outline-variant sticky top-4 z-30 backdrop-blur-md bg-opacity-80 flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div>
                  <h2 className="text-xl font-black text-on-surface tracking-tight">IQC Inspection</h2>
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest flex items-center gap-1.5">
                    {mode === 'review'
                      ? (canDecide ? 'Reviewing Submission' : 'Permanent Record')
                      : activeComponent
                        ? `Component ${selected.components.findIndex(c => c.id === activeComponent.id) + 1} / ${selected.components.length}`
                        : 'Executing IQC Inspection'}
                    {mode === 'execution' && autoSaveStatus !== 'idle' && (
                      <span className={cn(
                        "normal-case tracking-normal font-semibold flex items-center gap-1",
                        autoSaveStatus === 'saving' ? "text-on-surface-variant" : "text-success"
                      )}>
                        · {autoSaveStatus === 'saving' ? (
                          <>Saving<RotateCcw className="w-2.5 h-2.5 animate-spin" /></>
                        ) : (
                          <>Saved<CheckCircle2 className="w-2.5 h-2.5" /></>
                        )}
                      </span>
                    )}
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
                    <button onClick={() => handleReviewAction('Rework')} disabled={isSaving}
                      className="btn-press flex items-center gap-2 px-6 py-3 rounded-xl border border-error/30 text-error bg-error/5 text-sm font-bold hover:bg-error/10 transition-all uppercase tracking-widest disabled:opacity-50 min-h-[48px]">
                      <XCircle className="w-4 h-4" /> <span className="hidden sm:inline">Reject /</span> Return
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
                <HeaderField label="Product / Project" value={selected.projectName} />
                <HeaderField label="Inspection ID" value={selected.inspectionCode} />
                <HeaderField label="BOM Revision" value={selected.bomRevision} />
                {selected.templateRevision && <HeaderField label="IQC Template Rev" value={selected.templateRevision} />}
                <HeaderField label="Supplier" value={selected.supplierName || '—'} />
                <HeaderField label="GRN No." value={selected.grnNo || '—'} />
                <HeaderField label="Inspection Date" value={selected.inspectionDate || '—'} />
                <HeaderField label="Inspected By" value={selected.inspector} />
                {selected.submittedByName && <HeaderField label="Submitted By" value={selected.submittedByName} />}
                {selected.submittedAt && <HeaderField label="Submission Date" value={new Date(selected.submittedAt).toLocaleDateString()} />}
                {selected.submittedAt && <HeaderField label="Submission Time" value={new Date(selected.submittedAt).toLocaleTimeString()} />}
                {selected.reviewedByName && <HeaderField label="Reviewer Name" value={selected.reviewedByName} />}
                {selected.reviewedAt && (() => {
                  const prefix = selected.status === 'Approved' ? 'Approval' : selected.status === 'Rejected' ? 'Rejection' : 'Return';
                  const d = new Date(selected.reviewedAt);
                  return (
                    <>
                      <HeaderField label={`${prefix} Date`} value={d.toLocaleDateString()} />
                      <HeaderField label={`${prefix} Time`} value={d.toLocaleTimeString()} />
                    </>
                  );
                })()}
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

            {/* Component progress/list screen — the landing view whenever the inspector
                isn't actively filling one specific component's form. */}
            {mode === 'execution' && componentView === 'progress' && (() => {
              const completedCount = selected.components.filter(c => c.status === 'Completed').length;
              const totalCount = selected.components.length;
              const pct = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;
              const nextUpId = selected.components.find(c => c.status === 'In Progress')?.id
                || selected.components.find(c => c.status === 'Pending')?.id;

              return (
                <div className="space-y-4">
                  <div className="bento-card space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-on-surface-variant uppercase tracking-[0.2em]">Components</h3>
                      <span className="text-xs font-black text-primary">{completedCount} / {totalCount} Completed</span>
                    </div>
                    <div className="w-full h-2 bg-surface-container-low rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="space-y-2.5">
                      {selected.components.map(c => {
                        const isCurrent = c.id === nextUpId;
                        const result = c.status === 'Completed' ? componentOverallResult(c) : null;
                        return (
                          <button key={c.id} onClick={() => { setActiveComponentId(c.id); setComponentView('detail'); }}
                            className={cn(
                              "w-full flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all",
                              c.status === 'Completed' ? "border-success/30 bg-success/[0.03] hover:border-success"
                                : isCurrent ? "border-primary bg-primary/5 hover:brightness-105"
                                : "border-outline-variant hover:border-outline"
                            )}>
                            <span className={cn(
                              "w-8 h-8 rounded-full flex items-center justify-center shrink-0 border-2",
                              c.status === 'Completed' ? "bg-success border-success text-white"
                                : isCurrent ? "bg-primary border-primary text-white"
                                : "border-outline-variant text-outline"
                            )}>
                              {c.status === 'Completed' ? <CheckCircle2 className="w-4 h-4" /> : isCurrent ? <ArrowRight className="w-4 h-4" /> : <Circle className="w-3 h-3" />}
                            </span>
                            <div className="flex-1 min-w-0">
                              {c.itemCode && <p className="text-[10px] font-black text-primary uppercase tracking-widest">{c.itemCode}</p>}
                              <p className="text-sm font-bold text-on-surface">{c.componentName}</p>
                              {c.status === 'Completed' ? (
                                <p className={cn("text-[10px] font-black uppercase tracking-widest mt-0.5", result === 'FAIL' ? "text-error" : "text-success")}>
                                  {result} · {c.acceptedQty ?? 0} / {c.receivedQty ?? 0} Accepted
                                </p>
                              ) : (
                                <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mt-0.5">
                                  {c.status === 'In Progress' ? 'In Progress' : 'Pending'}
                                </p>
                              )}
                            </div>
                            <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {allComponentsCompleted && (
                    <button onClick={handleOpenReviewSummary} disabled={isSaving}
                      className="btn-press w-full bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3">
                      <Send className="w-5 h-5" /> Review &amp; Submit
                    </button>
                  )}
                </div>
              );
            })()}

            {(mode === 'review' || componentView === 'detail') && (
              <>
                {mode === 'execution' && (
                  <BackButton onClick={() => setComponentView('progress')} />
                )}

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
                    onSaveDraft={mode === 'execution' ? handleSaveDraft : undefined}
                    isSaving={isSaving}
                    instruments={instruments}
                    onRegisterInstrument={(id) => instrumentService.registerInstrument(id).then(setInstruments)}
                  />
                )}
              </>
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
                  <SummaryField label="Inspection Date" value={selected.inspectionDate || '—'} />
                  <SummaryField label="GRN No." value={selected.grnNo || '—'} />
                  <SummaryField label="Product ID / Project" value={selected.projectName} />
                  <SummaryField label="BOM Revision" value={selected.bomRevision} />
                  <SummaryField label="Inspected By" value={selected.inspector} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 bg-surface-container-low rounded-xl p-4">
                  {[
                    { label: 'Total Components', value: selected.components.length, tone: 'text-on-surface' },
                    { label: 'Completed', value: selected.components.filter(c => c.status === 'Completed').length, tone: 'text-primary' },
                    { label: 'Total Received', value: selected.components.reduce((sum, c) => sum + (c.receivedQty ?? 0), 0), tone: 'text-on-surface' },
                    { label: 'Total Accepted', value: selected.components.reduce((sum, c) => sum + (c.acceptedQty ?? 0), 0), tone: 'text-success' },
                    { label: 'Total Rejected', value: selected.components.reduce((sum, c) => sum + (c.rejectedQty ?? 0), 0), tone: 'text-error' },
                    { label: 'Total Rework', value: selected.components.reduce((sum, c) => sum + (c.reworkQty ?? 0), 0), tone: 'text-warning' },
                  ].map(s => (
                    <div key={s.label} className="flex flex-col items-center text-center gap-0.5">
                      <span className={cn("text-lg font-black", s.tone)}>{s.value}</span>
                      <span className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">{s.label}</span>
                    </div>
                  ))}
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

                {submissionIssues.length > 0 && (
                  <div className="rounded-xl border-2 border-error/40 bg-error/5 p-4 space-y-3">
                    <h4 className="text-xs font-black text-error uppercase tracking-widest flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" /> Please complete the following required fields
                    </h4>
                    <div className="space-y-1.5">
                      {submissionIssues.map((issue, i) => (
                        <button key={i} type="button" onClick={() => handleJumpToIssue(issue)}
                          className="w-full flex items-center justify-between gap-3 p-2.5 rounded-lg bg-surface border border-error/20 hover:border-error transition-colors text-left">
                          <span className="text-xs font-semibold text-on-surface">
                            <span className="font-black text-error">{issue.componentName}:</span> {issue.message}
                          </span>
                          <ChevronRight className="w-4 h-4 text-error shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Components — tap to open read-only preview</h4>
                  {selected.components.map(c => {
                    const hasRejection = (c.rejectedQty ?? 0) > 0;
                    return (
                      <button key={c.id} type="button" onClick={() => setPreviewComponentId(c.id)}
                        className="w-full flex items-center gap-3 p-3 rounded-xl border border-outline-variant bg-surface-container-low/50 hover:border-primary transition-colors text-left">
                        <span className={cn("w-6 h-6 rounded-full flex items-center justify-center shrink-0",
                          hasRejection ? "bg-error/10 text-error" : "bg-success/10 text-success")}>
                          {hasRejection ? <X className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        </span>
                        <div className="flex-1 min-w-0">
                          {c.itemCode && <p className="text-[9px] font-black text-primary uppercase tracking-widest">{c.itemCode}</p>}
                          <p className="text-sm font-bold text-on-surface">{c.componentName}</p>
                          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mt-0.5">
                            Received: {c.receivedQty ?? 0} &nbsp;·&nbsp; Accepted: {c.acceptedQty ?? 0} &nbsp;·&nbsp; Rejected: {c.rejectedQty ?? 0} &nbsp;·&nbsp; Rework: {c.reworkQty ?? 0}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0" />
                      </button>
                    );
                  })}
                </div>

                {selected.components.some(c => (c.reworkQty ?? 0) > 0) && (
                  <div className="space-y-2">
                    <h4 className="text-[10px] font-black text-warning uppercase tracking-[0.2em]">Rework Components</h4>
                    <div className="space-y-2">
                      {selected.components.filter(c => (c.reworkQty ?? 0) > 0).map(c => (
                        <div key={c.id} className="rounded-xl border border-warning/30 bg-warning/5 p-3">
                          <p className="text-sm font-bold text-on-surface">{c.componentName}</p>
                          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                            <div><dt className="text-on-surface-variant">Rework Quantity</dt><dd className="font-bold text-warning">{c.reworkQty}</dd></div>
                            <div><dt className="text-on-surface-variant">Reason</dt><dd className="font-medium text-on-surface">{c.reworkReason || '—'}</dd></div>
                            <div><dt className="text-on-surface-variant">Expected Date</dt><dd className="font-medium text-on-surface">{c.reworkExpectedDate || '—'}</dd></div>
                          </dl>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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
                <button onClick={handleConfirmSubmit} disabled={isSaving || submissionIssues.length > 0}
                  title={submissionIssues.length > 0 ? 'Complete the required fields listed above first' : undefined}
                  className="btn-press bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest disabled:opacity-50">
                  <Send className="w-4 h-4" /> Submit for Review
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Read-only checklist preview for a single component, opened from the Review Summary */}
      <AnimatePresence>
        {previewComponentId && selected && (() => {
          const previewComponent = selected.components.find(c => c.id === previewComponentId);
          if (!previewComponent) return null;
          return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[250] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
              <motion.div initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }} transition={{ type: 'spring', damping: 22, stiffness: 300 }}
                className="bg-surface w-full max-w-2xl max-h-[85vh] rounded-3xl shadow-overlay overflow-hidden flex flex-col">
                <div className="p-6 border-b border-outline-variant flex justify-between items-start bg-surface-container-low">
                  <div>
                    <h3 className="text-xl font-black text-on-surface">Read-Only Preview</h3>
                    <p className="text-xs text-on-surface-variant font-medium mt-0.5">{previewComponent.componentName} — completed checklist</p>
                  </div>
                  <button onClick={() => setPreviewComponentId(null)} className="p-2 text-on-surface-variant hover:text-primary transition-colors"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-6 overflow-y-auto">
                  <ComponentPanel
                    component={previewComponent}
                    index={selected.components.findIndex(c => c.id === previewComponent.id) + 1}
                    total={selected.components.length}
                    readOnly
                    shakeItemIds={new Set()}
                    itemRefs={itemRefs}
                    onUpdateItem={() => {}}
                    onUpdateComponentField={() => {}}
                    onEvidenceBrowse={() => {}}
                    onRemoveEvidence={() => {}}
                    onUpdateEvidenceRemark={() => {}}
                    onPreviewImage={setPreviewImage}
                    isSaving={false}
                    instruments={instruments}
                    onRegisterInstrument={() => {}}
                  />
                </div>
                <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-end">
                  <button onClick={() => setPreviewComponentId(null)} className="px-6 py-3 rounded-xl border border-outline-variant text-sm font-bold uppercase tracking-widest hover:bg-surface-container transition-all">
                    Back to Summary
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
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
        
        {/* Delete confirmation dialog */}
        {deleteConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[350] flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', damping: 20, stiffness: 260 }}
              className="bg-surface rounded-xl shadow-lg p-6 w-full max-w-sm space-y-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-error" />
                <h3 className="text-lg font-semibold text-on-surface">Confirm Delete</h3>
              </div>
              <p className="text-sm text-on-surface-variant">Are you sure you want to permanently delete inspection <span className="font-medium text-primary">{deleteConfirm.inspectionCode}</span>?</p>
              <div className="flex justify-end gap-3 mt-4">
                <button onClick={() => setDeleteConfirm(null)} className="px-4 py-2 rounded-lg border border-outline-variant text-sm hover:bg-surface-container transition-colors">Cancel</button>
                <button onClick={() => handleDeleteInspection(deleteConfirm)} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm hover:brightness-110 transition-colors">Delete</button>
              </div>
            </motion.div>
          </motion.div>
        )}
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
  onEvidenceBrowse: (itemId: string, mode?: 'capture' | 'upload') => void;
  onRemoveEvidence: (itemId: string, imageId: string) => void;
  onUpdateEvidenceRemark: (itemId: string, imageId: string, remark: string) => void;
  onPreviewImage: (url: string) => void;
  onSaveComponent?: () => void;
  onSaveDraft?: () => void;
  isSaving: boolean;
  instruments: Instrument[];
  onRegisterInstrument: (instrumentId: string) => void;
}

function ComponentPanel({
  component, index, total, readOnly, shakeItemIds, itemRefs, onUpdateItem, onUpdateComponentField,
  onEvidenceBrowse, onRemoveEvidence, onUpdateEvidenceRemark, onPreviewImage, onSaveComponent, onSaveDraft, isSaving,
  instruments, onRegisterInstrument,
}: ComponentPanelProps) {
  const { sections, ungrouped } = useMemo(() => groupChecklistItems(component.items), [component.items]);
  const needsInstrument = useMemo(() => componentNeedsInstrument(component.items), [component.items]);
  const inspectionTypeSummary = useMemo(() => summarizeInspectionTypes(component.items), [component.items]);
  // The overall component Remarks (the IQC Log's "Remarks" column) is optional by
  // default, but becomes mandatory the moment any failed item on this component
  // has "Require Remarks on Fail" enabled — distinct from that item's own remarks.
  const componentRemarksRequired = useMemo(() => component.items.some(remarksRequired), [component.items]);

  const addRemarkSuggestion = (suggestion: string) => {
    const current = (component.remarks || '').trim();
    const already = current.split(',').map(s => s.trim().toLowerCase()).includes(suggestion.toLowerCase());
    if (already) return;
    onUpdateComponentField({ remarks: current ? `${current}, ${suggestion}` : suggestion });
  };

  const qtyMismatch = quantitiesMismatch(component.receivedQty, component.acceptedQty, component.rejectedQty);

  /** Received/Accepted/Rejected are interlinked — every edit re-derives the disposition from the current split. */
  const updateQty = (key: 'receivedQty' | 'acceptedQty' | 'rejectedQty' | 'reworkQty', raw: string) => {
    const value = raw === '' ? undefined : Number(raw);
    const next = {
      receivedQty: key === 'receivedQty' ? value : component.receivedQty,
      acceptedQty: key === 'acceptedQty' ? value : component.acceptedQty,
      rejectedQty: key === 'rejectedQty' ? value : component.rejectedQty,
    };
    onUpdateComponentField({ [key]: value, disposition: computeDisposition(next.receivedQty, next.acceptedQty, next.rejectedQty) } as any);
  };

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
            {inspectionTypeSummary && (
              <p className="text-[10px] font-bold text-primary uppercase tracking-widest mt-1.5 flex items-center gap-1.5">
                <ScanEye className="w-3.5 h-3.5" /> {inspectionTypeSummary}
              </p>
            )}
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
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Received Qty <span className="text-error">*</span></label>
              <input type="number" min={0} readOnly={readOnly} value={component.receivedQty ?? ''}
                onChange={(e) => updateQty('receivedQty', e.target.value)}
                className={cn("w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10", readOnly && "cursor-default")} />
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Accepted Qty <span className="text-error">*</span></label>
              <input type="number" min={0} readOnly={readOnly} value={component.acceptedQty ?? ''}
                onChange={(e) => updateQty('acceptedQty', e.target.value)}
                className={cn("w-full bg-surface-container-low border rounded-xl p-3 text-sm font-bold outline-none focus:ring-4",
                  qtyMismatch ? "border-error focus:ring-error/10" : "border-outline-variant focus:ring-primary/10", readOnly && "cursor-default")} />
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Rejected Qty <span className="text-error">*</span></label>
              <input type="number" min={0} readOnly={readOnly} value={component.rejectedQty ?? ''}
                onChange={(e) => updateQty('rejectedQty', e.target.value)}
                className={cn("w-full bg-surface-container-low border rounded-xl p-3 text-sm font-bold outline-none focus:ring-4",
                  qtyMismatch ? "border-error focus:ring-error/10" : "border-outline-variant focus:ring-primary/10", readOnly && "cursor-default")} />
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Rework Qty</label>
              <input type="number" min={0} readOnly={readOnly} value={component.reworkQty ?? ''}
                onChange={(e) => updateQty('reworkQty', e.target.value)}
                className={cn("w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10", readOnly && "cursor-default")} />
            </div>
          </div>

          {(component.reworkQty ?? 0) > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-warning/30 bg-warning/5 p-3">
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Rework Reason <span className="text-error">*</span></label>
                <textarea readOnly={readOnly} value={component.reworkReason || ''} onChange={e => onUpdateComponentField({ reworkReason: e.target.value })}
                  className={cn("w-full min-h-20 bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-medium outline-none focus:ring-4 focus:ring-primary/10", readOnly && "cursor-default")} />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Expected Date <span className="text-error">*</span></label>
                <input type="date" readOnly={readOnly} value={component.reworkExpectedDate || ''} onChange={e => onUpdateComponentField({ reworkExpectedDate: e.target.value })}
                  className={cn("w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10", readOnly && "cursor-default")} />
              </div>
            </div>
          )}

          {qtyMismatch ? (
            <div className="flex items-start gap-2 bg-error/10 border border-error/30 rounded-xl px-4 py-3">
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <p className="text-xs font-bold text-error">
                Accepted Qty ({component.acceptedQty}) + Rejected Qty ({component.rejectedQty}) must equal Received Qty ({component.receivedQty}).
              </p>
            </div>
          ) : component.disposition !== 'Pending' && (
            <div className={cn(
              "inline-flex items-center gap-2 px-4 py-2 rounded-xl border-2 text-xs font-black uppercase tracking-widest",
              component.disposition === 'Accepted' && "bg-success/10 border-success text-success",
              component.disposition === 'Rejected' && "bg-error/10 border-error text-error",
              (component.disposition === 'Partially Accepted' || component.disposition === 'Accepted (Concession)') && "bg-warning/10 border-warning text-warning"
            )}>
              {component.disposition === 'Accepted' && <CheckCircle2 className="w-4 h-4" />}
              {component.disposition === 'Rejected' && <XCircle className="w-4 h-4" />}
              {component.disposition !== 'Accepted' && component.disposition !== 'Rejected' && <AlertTriangle className="w-4 h-4" />}
              Result: {component.disposition}
            </div>
          )}

          {/* Auto-generated the instant any qty is rejected — never typed by hand. */}
          <div className="space-y-1">
            <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Rejection Number (If applicable)</label>
            <div className={cn(
              "w-full border rounded-xl p-3 text-sm font-bold tracking-wide",
              component.rejectionNumber ? "bg-error/5 border-error/30 text-error" : "bg-surface-container-low border-outline-variant text-on-surface-variant"
            )}>
              {component.rejectionNumber || 'N/A'}
            </div>
          </div>
        </div>

        {/* Instrument / serial */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">Measuring Instrument Used</label>
            {needsInstrument ? (
              <>
                <input type="text" list={`instrument-options-${component.id}`} readOnly={readOnly} value={component.instrumentUsed || ''}
                  placeholder="e.g. GPM-QC-007"
                  onChange={(e) => onUpdateComponentField({ instrumentUsed: e.target.value })}
                  onBlur={(e) => { if (e.target.value.trim()) onRegisterInstrument(e.target.value); }}
                  className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10" />
                <datalist id={`instrument-options-${component.id}`}>
                  {instruments.map(inst => (
                    <option key={inst.id} value={inst.instrumentId}>{inst.name ? `${inst.instrumentId} — ${inst.name}` : inst.instrumentId}</option>
                  ))}
                </datalist>
              </>
            ) : (
              <div className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold text-on-surface-variant">N/A</div>
            )}
          </div>
        </div>

        {/* Serial Number — only shown at all when this component is configured as serialized. */}
        {component.requiresSerialNumber && (
          <div className="space-y-2">
            <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest">
              Serial Number <span className="text-error">*</span>
            </label>
            {(component.receivedQty ?? 0) > 1 ? (
              <div className="space-y-2">
                {(component.serialNumbers && component.serialNumbers.length > 0 ? component.serialNumbers : ['']).map((sn, idx) => {
                  const current = component.serialNumbers && component.serialNumbers.length > 0 ? component.serialNumbers : [''];
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-black text-on-surface-variant w-5 shrink-0">{idx + 1}.</span>
                      <input type="text" readOnly={readOnly} value={sn} placeholder="Enter Serial Number"
                        onChange={(e) => {
                          const next = [...current];
                          next[idx] = e.target.value;
                          onUpdateComponentField({ serialNumbers: next, serialNumber: next.filter(Boolean).join(', ') });
                        }}
                        className="flex-1 bg-surface-container-low border border-outline-variant rounded-xl p-2.5 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10" />
                      {!readOnly && current.length > 1 && (
                        <button type="button" onClick={() => {
                          const next = current.filter((_, i) => i !== idx);
                          onUpdateComponentField({ serialNumbers: next, serialNumber: next.filter(Boolean).join(', ') });
                        }} className="p-2 text-on-surface-variant hover:text-error transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {!readOnly && (component.serialNumbers?.length || 1) < (component.receivedQty ?? 0) && (
                  <button type="button"
                    onClick={() => onUpdateComponentField({ serialNumbers: [...(component.serialNumbers && component.serialNumbers.length > 0 ? component.serialNumbers : ['']), ''] })}
                    className="flex items-center gap-2 text-xs font-bold text-primary hover:underline">
                    <Plus className="w-3.5 h-3.5" /> Add Serial Number
                  </button>
                )}
                <p className="text-[10px] text-on-surface-variant font-medium">
                  {component.serialNumbers?.filter(s => s.trim()).length || 0} of {component.receivedQty} serial numbers recorded
                </p>
              </div>
            ) : (
              <input type="text" readOnly={readOnly} value={component.serialNumber || ''} placeholder="Enter Serial Number"
                onChange={(e) => onUpdateComponentField({ serialNumber: e.target.value })}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl p-3 text-sm font-bold outline-none focus:ring-4 focus:ring-primary/10" />
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" /> Component Remarks
            {componentRemarksRequired && <span className="text-error normal-case tracking-normal">· Required</span>}
          </label>
          {!readOnly && (
            <div className="flex flex-wrap gap-1.5">
              {REMARK_SUGGESTIONS.map(s => (
                <button key={s} type="button" onClick={() => addRemarkSuggestion(s)}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary transition-colors">
                  + {s}
                </button>
              ))}
            </div>
          )}
          <textarea readOnly={readOnly} value={component.remarks || ''}
            placeholder={componentRemarksRequired ? 'Explain the failure / mismatch (required)...' : 'Overall remarks for this component (optional)...'}
            onChange={(e) => onUpdateComponentField({ remarks: e.target.value })}
            className={cn(
              "w-full bg-surface-container-low border rounded-xl p-3 text-sm font-medium outline-none focus:ring-4 focus:ring-primary/10 resize-none min-h-[72px]",
              componentRemarksRequired && !component.remarks?.trim() ? "border-error/50" : "border-outline-variant"
            )} />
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
          <h4 className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em] px-1">Inspection Checklist</h4>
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

      {(onSaveDraft || onSaveComponent) && (
        // On mobile this is a true fixed bottom bar — always reachable while filling a
        // long checklist, without scrolling to the end — matching the sticky action
        // button pattern. On desktop (lg+) there's room to spare, so it reverts to a
        // normal static row at the end of the card, unchanged from before.
        <div className="fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-outline-variant p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:shadow-none lg:p-0">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row gap-3">
            {onSaveDraft && (
              <button onClick={onSaveDraft} disabled={isSaving}
                className="btn-press sm:flex-1 flex items-center justify-center gap-3 px-6 py-4 rounded-xl border-2 border-outline text-on-surface font-black uppercase tracking-widest text-sm hover:bg-surface-container transition-all active:scale-95 disabled:opacity-50">
                <Save className="w-5 h-5" />
                Save Draft
              </button>
            )}
            {onSaveComponent && (
              <button onClick={onSaveComponent} disabled={isSaving}
                className="btn-press sm:flex-[2] bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3 disabled:opacity-50">
                {isSaving ? <RotateCcw className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                Save &amp; Next Component
              </button>
            )}
          </div>
        </div>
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
  onEvidenceBrowse: (itemId: string, mode?: 'capture' | 'upload') => void;
  onRemoveEvidence: (itemId: string, imageId: string) => void;
  onUpdateEvidenceRemark: (itemId: string, imageId: string, remark: string) => void;
  onPreviewImage: (url: string) => void;
}) {
  const failed = isFailValue(item);
  const showRemarks = item.allowRemarks !== false;
  // "No Image" is a real checkpoint-level choice (set in the template builder) — honor
  // it by not offering evidence capture at all, not just skipping the Required mark.
  const showEvidence = item.type !== 'Media' && item.imageEvidencePolicy !== 'None';

  // Accordion: starts open on an unanswered checkpoint (ready to fill), collapsed once
  // answered, so a long checklist reads as a short scroll of completed summaries on
  // mobile instead of one giant form. A failed item (or one being jumped to via the
  // final-submission check) always forces itself open so nothing required is hidden.
  const [expanded, setExpanded] = useState(() => !isAnswered(item));
  const isOpen = expanded || failed || shaking;

  // Auto-collapse the moment a one-tap answer type is answered (Pass/Fail, Yes/No,
  // Checkbox, Dropdown, a captured photo) so the list visibly shrinks as the inspector
  // works through it. Text/Measurement are excluded — collapsing mid-keystroke while
  // typing would fight the input; those stay open until the inspector collapses them
  // (or the initial-mount state handles it next time the checkpoint is opened). A
  // failed answer ignores this entirely since `isOpen` forces itself open regardless.
  useEffect(() => {
    if (ONE_TAP_TYPES.includes(item.type) && isAnswered(item)) setExpanded(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.value]);

  return (
    <motion.div ref={setRef} animate={shaking ? { x: [0, -6, 6, -6, 6, 0] } : {}} transition={{ duration: 0.4 }}
      className={cn("bento-card group transition-shadow", shaking && "ring-2 ring-error/60 border-error/30", !shaking && failed && "border-error/40 bg-error/[0.03]")}>
      <button type="button" onClick={() => setExpanded(e => !e)} className="w-full flex items-start gap-4 text-left">
        <span className={cn("w-7 h-7 rounded-full flex items-center justify-center font-black text-xs border-2 shrink-0 uppercase",
          failed ? "bg-error text-white border-error" : isAnswered(item) ? "bg-primary text-white border-primary" : "border-outline text-outline")}>
          {letter}
        </span>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-bold text-on-surface leading-tight flex items-center gap-2 flex-wrap">
            {item.label}
            {item.required && <span className="text-error">*</span>}
            {/* Real IQC Log wording is often combined ("FUNCTIONAL TEST/VISUAL INSPECTION",
                a numbered "1. Visual inspection / 2. Function test", etc.) — split it into
                one badge per recognized type so nothing it names gets lost or merged away. */}
            {parseCheckTypes(item.checkType).map((t, i) => (
              <span key={i} className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full border border-outline-variant">
                {t}
              </span>
            ))}
            {failed && <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-error bg-error/10 border border-error/20 px-2 py-0.5 rounded-full"><XCircle className="w-3 h-3" /> Failed</span>}
          </h4>
          {!isOpen && <p className="text-xs font-semibold text-on-surface-variant mt-1 truncate">{answerPreview(item)}</p>}
        </div>
        <ChevronDown className={cn("w-4 h-4 text-on-surface-variant shrink-0 mt-1 transition-transform", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <div className="space-y-3 mt-3">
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
                        active && !isPositive && !isNegative && "bg-on-surface/10 border-on-surface-variant text-on-surface",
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
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => onEvidenceBrowse(item.id, 'capture')}
                      className="w-full border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 rounded-xl py-8 flex flex-col items-center gap-2 transition-colors">
                      <Camera className="w-7 h-7 text-outline opacity-40" />
                      <span className="text-xs font-bold text-on-surface">Capture Photo</span>
                    </button>
                    <button onClick={() => onEvidenceBrowse(item.id, 'upload')}
                      className="w-full border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 rounded-xl py-8 flex flex-col items-center gap-2 transition-colors">
                      <Upload className="w-7 h-7 text-outline opacity-40" />
                      <span className="text-xs font-bold text-on-surface">Upload Photo</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {(() => {
            const imageGrid = item.images && item.images.length > 0 && (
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
            );

            if (failed) {
              // Failed checkpoints get a single consolidated callout so the inspector sees
              // exactly what's required to clear the failure, instead of two plain fields.
              return (
                <div className="rounded-xl border-2 border-error/40 bg-error/5 p-4 space-y-4">
                  <div className="flex items-center gap-2">
                    <XCircle className="w-4 h-4 text-error" />
                    <span className="text-xs font-black uppercase tracking-widest text-error">Failed Item</span>
                  </div>

                  {showRemarks && (
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                        <MessageSquare className="w-3 h-3" /> Reason / Remarks
                        {item.requireRemarksOnFail && <span className="text-error normal-case tracking-normal">· Required</span>}
                      </label>
                      {readOnly ? (
                        item.comment ? <p className="text-xs text-on-surface-variant bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/50">{item.comment}</p>
                          : <p className="text-[11px] text-on-surface-variant/60 italic">No remarks entered.</p>
                      ) : (
                        <textarea value={item.comment || ''} onChange={(e) => onUpdateItem(item.id, { comment: e.target.value })}
                          placeholder={item.requireRemarksOnFail ? 'Explain the failure (required)...' : 'Add a remark (optional)...'}
                          className={cn("w-full bg-surface border rounded-lg p-2.5 text-xs font-medium focus:border-primary transition-all outline-none resize-none min-h-[52px]",
                            item.requireRemarksOnFail && !item.comment?.trim() ? "border-error/50" : "border-outline-variant")} />
                      )}
                    </div>
                  )}

                  {showEvidence && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                          <ImageIcon className="w-3 h-3" /> Photo Evidence
                          {evidenceRequired(item) && <span className="text-error normal-case tracking-normal">· Required</span>}
                        </span>
                        <span className="text-[9px] font-bold text-on-surface-variant uppercase">{item.images?.length || 0} attached</span>
                      </div>
                      {imageGrid}
                      {!readOnly && (
                        <div className="grid grid-cols-2 gap-2">
                          <button onClick={() => onEvidenceBrowse(item.id, 'capture')}
                            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 border-dashed border-error/40 hover:border-error hover:bg-error/5 transition-colors text-[11px] font-bold text-error">
                            <Camera className="w-3.5 h-3.5" /> Capture Photo
                          </button>
                          <button onClick={() => onEvidenceBrowse(item.id, 'upload')}
                            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 border-dashed border-error/40 hover:border-error hover:bg-error/5 transition-colors text-[11px] font-bold text-error">
                            <Upload className="w-3.5 h-3.5" /> Upload Photo
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <>
                {showRemarks && (
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
                      <MessageSquare className="w-3 h-3" /> Remarks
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
                    {imageGrid}
                    {!readOnly && (
                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => onEvidenceBrowse(item.id, 'capture')}
                          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 transition-colors text-[11px] font-bold text-on-surface-variant">
                          <Camera className="w-3.5 h-3.5" /> Capture Photo
                        </button>
                        <button onClick={() => onEvidenceBrowse(item.id, 'upload')}
                          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 transition-colors text-[11px] font-bold text-on-surface-variant">
                          <Upload className="w-3.5 h-3.5" /> Upload Photo
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}
    </motion.div>
  );
}

// ============================================================
// Create IQC Inspection — the With BOM / Without BOM form, using the field
// configuration of the Current Active (approved) IQC Inspection Template.
// ============================================================

function inspectionToForm(inspection: IQCInspection): Record<string, string> {
  const c = inspection.components[0];
  const str = (n?: number) => (n === undefined || n === null ? '' : String(n));
  return {
    inspectionDate: inspection.inspectionDate || '',
    grnNumber: inspection.grnNo || '',
    site: inspection.site || '',
    category: inspection.category || '',
    productProject: inspection.projectName || '',
    itemCode: c?.itemCode || '',
    component: c?.componentName || '',
    inspectionDetails: c?.inspectionDetails || '',
    uom: c?.uom || '',
    receivedQuantity: str(c?.receivedQty),
    acceptedQuantity: str(c?.acceptedQty),
    rejectedQuantity: str(c?.rejectedQty),
    reworkQuantity: str(c?.reworkQty),
    reworkReason: c?.reworkReason || '',
    reworkExpectedDate: c?.reworkExpectedDate || '',
    rejectionNumber: c?.rejectionNumber || '',
    inspectedBy: inspection.inspector || '',
    measuringInstrumentsUsed: c?.instrumentUsed || '',
    serialNumber: c?.serialNumber || '',
    supplierName: inspection.supplierName || '',
    remarks: c?.remarks || '',
  };
}

function IQCInspectionForm({ inspection, activeTemplate, latestTemplate, projects, users, isSaving, onBack, onSave }: {
  inspection: IQCInspection | null;
  activeTemplate: Template | null;
  latestTemplate: Template | null;
  projects: Project[];
  users: User[];
  isSaving: boolean;
  onBack: () => void;
  onSave: (status: 'Draft' | 'Completed', values: Record<string, string>, path: IQCPath, bomMeta: BomMeta, images: string[]) => void;
}) {
  const status = inspection?.status || 'Draft';
  // No review step: a record stays editable until it is completed.
  const editable = status !== 'Completed' && status !== 'Approved' && status !== 'Rejected';
  const templateName = inspection ? inspection.templateName : activeTemplate?.name;
  const templateRevision = inspection ? inspection.templateRevision : activeTemplate && (activeTemplate.revision || formatRevision(activeTemplate.revisionNumber || 1));
  // A new inspection is pre-filled from the approved template, or — until one is
  // approved — from the latest revision, so the template's values appear right away.
  const sourceTemplate = inspection ? null : activeTemplate || latestTemplate;

  // The approved template's field configuration drives the form (labels, required
  // flags, dropdown options). The standard 16-field order and keys are always kept,
  // and the Product / Inspected By lists stay live so new projects and users appear.
  const fields = useMemo(() => {
    const live = createIQCInspectionFields(users, projects);
    const approved = inspection?.components[0]?.templateFieldConfiguration || sourceTemplate?.iqcInspectionFields;
    const mapped = live.map(l => {
      const t = approved?.find(f => f.key === l.key);
      if (!t) return l;
      return { ...t, options: l.key === 'productProject' || l.key === 'inspectedBy' ? l.options : t.options };
    });
    // Site -> Category -> Project (existing project data, filtered by category).
    const site: IQCInspectionTemplateField[] = [
      { key: 'site', label: 'Site', inputType: 'Dropdown', options: IQC_SITES },
      { key: 'category', label: 'Category', inputType: 'Dropdown', options: IQC_CATEGORIES },
    ];
    const at = mapped.findIndex(f => f.key === 'productProject');
    return [...mapped.slice(0, at), ...site, ...mapped.slice(at)];
  }, [inspection, sourceTemplate, users, projects]);

  /** A project's category is its existing division (matched case-insensitively). */
  const categoryOf = (projectName?: string) => {
    const division = projects.find(p => p.name === projectName)?.division?.trim().toLowerCase();
    return IQC_CATEGORIES.find(c => c.toLowerCase() === division);
  };
  // Category decides the project list; Site never restricts it.
  const optionsFor = (key: string, form: Record<string, string>) =>
    key === 'productProject' && form.category
      ? [...new Set(projects.filter(p => categoryOf(p.name) === form.category).map(p => p.name))]
      : undefined;
  const adjust = (prev: Record<string, string>, next: Record<string, string>) => {
    let out = next;
    // Changing the category clears the project; it must be selected again.
    if (out.category !== prev.category && out.productProject === prev.productProject && out.productProject) out = { ...out, productProject: '' };
    // A project taken from the BOM fills in its category when none is chosen yet.
    if (out.productProject !== prev.productProject && out.productProject && !out.category) out = { ...out, category: categoryOf(out.productProject) || '' };
    return out;
  };

  return (
    <>
      <BackButton onClick={onBack} />
      <div className="flex items-center gap-4">
        <div>
          <h2 className="text-2xl font-black text-on-surface tracking-tight">{inspection ? `IQC Inspection ${inspection.inspectionCode}` : 'New IQC Inspection'}</h2>
          <p className="text-sm text-on-surface-variant font-medium">
            {!inspection ? 'Select how you want to create the inspection.'
              : editable ? 'Complete the inspection details, then complete the inspection.'
              : `${status} — read-only record in the IQC log.`}
          </p>
        </div>
      </div>

      {templateRevision && (
        <div className="flex justify-end">
          <label className="w-full sm:w-96 space-y-1">
            <span className="text-xs font-bold text-on-surface-variant">Template Revision</span>
            <div className="flex items-center justify-between gap-2 border border-outline-variant rounded-lg px-3 py-2 text-sm font-medium bg-surface-container text-on-surface-variant">
              <span>{`${templateName} – ${templateRevision} (Approved)`}</span>
              <Lock className="w-4 h-4 shrink-0" />
            </div>
          </label>
        </div>
      )}

      <IQCTwoPathForm
        fields={fields}
        projects={projects}
        subject="inspection"
        initialPath={inspection?.iqcCreationMode || null}
        initialValues={inspection ? inspectionToForm(inspection) : { ...sourceTemplate?.iqcTemplateValues, inspectionDate: sourceTemplate?.iqcTemplateValues?.inspectionDate || new Date().toISOString().split('T')[0] }}
        initialBomRevision={inspection?.bomRevision || undefined}
        lockPath={!!inspection}
        readOnly={!editable}
        optionsFor={optionsFor}
        adjust={adjust}
        footer={api => editable && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
            {api.isComplete && (
              <div className="flex items-center gap-3 rounded-lg border border-success/20 bg-success/5 px-4 py-2.5 text-success">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <p className="text-sm font-bold">Inspection Record Complete</p>
                  <p className="text-xs text-on-surface-variant">All required fields have been filled.</p>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-3 sm:ml-auto">
              <button onClick={() => api.validate(false) && onSave('Draft', api.form, api.path, api.bomMeta, api.images)} disabled={isSaving || !!api.quantityError}
                className="px-5 py-2.5 rounded-lg border border-outline-variant font-bold text-sm disabled:opacity-50">Save as Draft</button>
              <button onClick={() => api.validate(true) && onSave('Completed', api.form, api.path, api.bomMeta, api.images)} disabled={isSaving || !!api.quantityError}
                className="px-5 py-2.5 rounded-lg bg-success text-white font-bold text-sm disabled:opacity-50">Complete Inspection</button>
            </div>
          </div>
        )}
      />
    </>
  );
}
