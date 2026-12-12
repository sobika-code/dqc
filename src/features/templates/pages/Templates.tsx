import React, { useState, useEffect, useMemo } from 'react';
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
  ChevronUp,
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
  X,
  Layers,
  ListChecks,
  Copy,
  SlidersHorizontal,
  Ruler,
  XCircle,
  Archive,
  FileText,
  Hourglass,
  Check
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import { templateService } from '@/src/features/templates/services/templateService';
import { projectService } from '@/src/features/projects/services/projectService';
import { userService } from '@/src/features/users/services/userService';
import { Template, ChecklistItem, FieldType, ImageEvidencePolicy, Project, User, WorkflowStatus, TemplateVersion, IQCInspectionTemplateField } from '@/src/types';
import { currentUser } from '@/src/features/auth/services/session';
import { motion, AnimatePresence, Reorder, useDragControls } from 'framer-motion';
import { toast } from '@/src/shared/lib/toast';
import Dropdown from '@/src/shared/components/ui/Dropdown';
import BackButton from '@/src/shared/components/ui/BackButton';
import { genId, toLetter, countCheckpoints, groupChecklistItems, pluralize, parseCheckTypes } from '@/src/features/checklists/utils/checklistHierarchy';
import { formatRevision } from '@/src/shared/lib/versioning';
import IQCTwoPathForm, { createIQCInspectionFields, IQC_INPUT_CLASS, IQCFormApi } from '@/src/features/iqc/components/IQCTwoPathForm';

type ViewMode = 'list' | 'editor';

export default function Templates({ onBack }: { onBack?: () => void }) {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingTemplate, setEditingTemplate] = useState<Partial<Template> | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [isLockedView, setIsLockedView] = useState(false);
  const [revisingFrom, setRevisingFrom] = useState<Template | null>(null);

  const { sections, ungrouped } = useMemo(
    () => groupChecklistItems(editingTemplate?.items || []),
    [editingTemplate?.items]
  );
  const totalCheckpoints = useMemo(() => countCheckpoints(editingTemplate?.items), [editingTemplate?.items]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const [tData, pData, uData] = await Promise.all([
      templateService.getTemplates(),
      projectService.getProjects(),
      userService.getUsers(),
    ]);
    setTemplates(tData);
    setProjects(pData);
    setUsers(uData);
    setLoading(false);
  };

  const handleCreateNew = () => {
    // The IQC template is ONE common document: once any revision exists, open
    // the revision in progress (or the latest one) instead of starting a second template.
    const iqcRevisions = sortIQCRevisions(templates.filter(t => t.moduleType === 'IQC'));
    if (iqcRevisions.length) {
      const target = iqcRevisions.find(t => IQC_IN_PROGRESS.includes(t.status)) || iqcRevisions[0];
      toast.info('There is one common IQC template', `Opened ${target.revision || formatRevision(target.revisionNumber ?? 1)}.`);
      handleEdit(target);
      return;
    }
    setEditingTemplate({
      name: '',
      category: 'General',
      description: '',
      items: [],
      status: 'Draft',
      revisionNumber: 1,
      revision: formatRevision(1),
      // Defaults straight to IQC while this build is IQC-only (see Module toggle below,
      // which hides the IPQC option for new templates the same way).
      moduleType: 'IQC',
      iqcInspectionFields: createIQCInspectionFields(users, projects),
    });
    setIsLockedView(false);
    setRevisingFrom(null);
    setViewMode('editor');
  };

  const handleEdit = (template: Template) => {
    setEditingTemplate(template);
    // Published templates are locked — opening one shows a read-only view
    // with a "Create New Revision" action instead of the editable form, so
    // existing inspections that reference this exact revision can never be
    // silently altered by editing it in place.
    // IQC revisions render read-only inside their own editor (with revision history) instead.
    setIsLockedView(template.moduleType !== 'IQC' && (template.status === 'Published' || template.status === 'Obsolete'));
    setRevisingFrom(null);
    setViewMode('editor');
  };

  const handleStartNewRevision = () => {
    if (!editingTemplate || !editingTemplate.id) return;
    const original = editingTemplate as Template;
    setRevisingFrom(original);
    // Publishing this draft must create a NEW template record — the
    // published revision it's based on is never overwritten in place, so
    // historical inspections keep referencing exactly what they were
    // created against. Dropping `id` is what routes handleSave to
    // createTemplate instead of updateTemplate.
    const { id, createdAt, updatedAt, ...draft } = original;
    setEditingTemplate({ ...draft, status: 'Draft', revisionNumber: (original.revisionNumber ?? 0) + 1 });
    setIsLockedView(false);
  };

  /**
   * Obsolete is a one-way deprecation, not a delete: the record (and every
   * past inspection that referenced it) is untouched and still viewable, it
   * just drops out of every "Published templates" list a new inspection
   * could pick it from — see the IQC template dropdown and BOM component
   * selection screen in IQCHub.tsx, both of which only consider 'Published'.
   */
  const handleMarkObsolete = async (template: Template) => {
    if (!confirm(`Mark "${template.name}" (${template.revision || formatRevision(template.revisionNumber ?? 0)}) as obsolete? It will no longer be usable for new inspections.`)) return;
    await templateService.updateStatus(template.id, 'Obsolete');
    toast.success('Template marked obsolete', template.name);
    setEditingTemplate({ ...template, status: 'Obsolete' });
    fetchData();
  };

  const handleDelete = async (id: string, name: string) => {
    const target = templates.find(t => t.id === id);
    if (target?.moduleType === 'IQC' && target.status !== 'Draft') {
      toast.error('IQC template revisions cannot be deleted', 'Only an unsubmitted Draft revision can be deleted — submitted and approved revisions are controlled records.');
      return;
    }
    if (confirm(`Are you sure you want to delete "${name}"?`)) {
      await templateService.deleteTemplate(id, name);
      toast.success('Template deleted', `${name} was removed.`);
      fetchData();
    }
  };

  /**
   * Opens a not-yet-approved revision for editing in place (it has not consumed a
   * revision number yet). Submitted/Reviewed revisions return to Draft when saved.
   */
  const openIQCRevisionEditable = (t: Template) => {
    setEditingTemplate({ ...t, status: t.status === 'Rework' ? 'Rework' : 'Draft', revision: t.revision || formatRevision(t.revisionNumber || 1) });
    setIsLockedView(false);
    setRevisingFrom(null);
    setViewMode('editor');
  };

  /** Editing an approved IQC revision: starts the next revision as a new Draft record (Rev 01 -> Rev 02 ...). */
  const handleNewIQCRevision = (from: Template) => {
    const iqcRevisions = templates.filter(t => t.moduleType === 'IQC');
    const open = iqcRevisions.find(t => IQC_IN_PROGRESS.includes(t.status));
    if (open) {
      toast.info('A revision is already in progress', `Opened ${open.revision || formatRevision(open.revisionNumber || 1)} for editing.`);
      openIQCRevisionEditable(open);
      return;
    }
    const next = Math.max(...iqcRevisions.map(t => t.revisionNumber ?? 0)) + 1;
    const { id, createdAt, updatedAt, createdBy, preparedByName, reviewedByName, reviewedAt, approvedByName, approvedAt, changeRemarks, ...rest } = from;
    setEditingTemplate({ ...rest, status: 'Draft', revisionNumber: next, revision: formatRevision(next) });
    setIsLockedView(false);
    setRevisingFrom(null);
  };

  /** IQC revision workflow: Draft -> Submitted -> Review (reviewed) -> Approved; Rework = sent back. */
  const handleIQCSave = async (status: WorkflowStatus, overrides: Partial<Template> = {}) => {
    const draft = { ...editingTemplate, ...overrides } as Partial<Template>;
    const me = currentUser.displayName || 'User';
    // Document control: each step is signed by the person holding that role in Users & Roles.
    const holderOf = (role: string) => users.find(u => u.role === role && u.status !== 'Inactive')?.name || me;
    const preparer = holderOf(IQC_TEMPLATE_DOC.preparedBy);
    const qualityHead = holderOf(IQC_TEMPLATE_DOC.reviewedBy);
    const now = new Date().toISOString();
    const revisionNumber = draft.revisionNumber || 1;
    const revision = formatRevision(revisionNumber);
    const stamp: Partial<Template> =
      status === 'Draft' ? { preparedByName: preparer }
      : status === 'Submitted' ? { preparedByName: preparer, submittedAt: now, reviewedByName: undefined, reviewedAt: undefined, approvedByName: undefined, approvedAt: undefined }
      : status === 'Review' ? { reviewedByName: qualityHead, reviewedAt: now }
      : status === 'Approved' ? { approvedByName: qualityHead, approvedAt: now }
      : {};
    const versions = status === 'Approved'
      ? [...(draft.versions || []), { id: `v-${Date.now()}`, version: revision, date: now, author: me, changes: draft.changeRemarks || 'Initial release' }]
      : draft.versions;

    setIsSaving(true);
    try {
      const data = { ...draft, ...stamp, status, revisionNumber, revision, items: draft.items || [], versions } as Template;
      let id = draft.id;
      if (id) await templateService.updateTemplate(id, data);
      else id = await templateService.createTemplate(data);
      if (status !== 'Draft') await templateService.updateStatus(id, status);
      if (status === 'Approved') await templateService.obsoletePreviousIQCRevisions(id);

      const messages: Partial<Record<WorkflowStatus, string>> = {
        Draft: 'Draft saved', Submitted: 'Submitted for review', Review: 'Marked as reviewed',
        Approved: 'Approved — now the Current Active IQC Template', Rework: 'Sent back to preparer',
      };
      toast.success(messages[status] || 'Template saved', `IQC Inspection Template ${revision}`);
      setViewMode('list');
      fetchData();
    } catch (e: any) {
      toast.error('Error saving template', e?.message || 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (status: WorkflowStatus = 'Draft', overrides?: Partial<Template>) => {
    const draft = overrides ? { ...editingTemplate, ...overrides } : editingTemplate;
    if (!draft?.name) {
      toast.error('Template name is required');
      return;
    }
    
    setIsSaving(true);
    try {
      let finalProjectId = draft.projectId;
      
      // Handle on-the-fly project creation if requested
      if (finalProjectId === 'create') {
        const newProject = await projectService.createProject({
          name: `${draft.name} Project`,
          division: draft.category || 'General',
          version: 'V1.0',
          deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          status: 'Pending'
        });
        finalProjectId = newProject;
      }

      // Revision numbers only advance on Publish — pre-publish draft
      // iteration doesn't consume a revision. Publishing a template that was
      // already Published (i.e. via "Create New Revision") bumps the
      // counter; a first-time publish just locks in the current number.
      let updatedVersions = draft.versions || [];
      let revisionNumber = draft.revisionNumber ?? 0;
      let revisionLabel = draft.revision;
      const isPublishing = status === 'Published';
      // A new-revision draft already carries its bumped number (see
      // handleStartNewRevision), so this still holds when it is approved
      // later, after revisingFrom is gone.
      const isNewRevisionPublish = isPublishing && (!!revisingFrom || revisionNumber > 0);

      if (isPublishing) {
        if (revisingFrom) {
          revisionNumber = (revisingFrom.revisionNumber ?? 0) + 1;
        }
        revisionLabel = formatRevision(revisionNumber);

        const newVersion: TemplateVersion = {
          id: `v-${Date.now()}`,
          version: revisionLabel,
          date: new Date().toISOString(),
          author: currentUser.displayName || 'Alex Rivera',
          changes: isNewRevisionPublish ? `Published ${revisionLabel} (new revision)` : `Initial publication (${revisionLabel})`
        };
        updatedVersions = [...updatedVersions, newVersion];
      }

      const data = {
        ...draft,
        ...(draft.moduleType === 'IQC' ? {
          iqcInspectionFields: draft.iqcInspectionFields || createIQCInspectionFields(users, projects),
        } : {}),
        projectId: finalProjectId,
        status,
        items: draft.items || [],
        versions: updatedVersions,
        revisionNumber,
        revision: revisionLabel,
      } as any;

      if (draft.id) {
        await templateService.updateTemplate(draft.id, data);
      } else {
        await templateService.createTemplate(data);
      }

      toast.success(
        status === 'Published' ? `Template published (${revisionLabel})` : 'Template saved',
        draft.name
      );
      setRevisingFrom(null);
      setViewMode('list');
      fetchData();
    } catch (e) {
      toast.error('Error saving template', 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const nextOrder = (items: ChecklistItem[], predicate: (i: ChecklistItem) => boolean) => {
    const siblings = items.filter(predicate);
    return siblings.length ? Math.max(...siblings.map(i => i.order ?? 0)) + 1 : 0;
  };

  const handleAddSection = () => {
    setEditingTemplate(prev => {
      const items = prev?.items || [];
      const newSection: ChecklistItem = {
        id: genId('sec'),
        label: 'New Section',
        type: 'Custom',
        required: false,
        kind: 'Section',
        order: nextOrder(items, i => i.kind === 'Section'),
      };
      return { ...prev, items: [...items, newSection] };
    });
  };

  const handleAddMainItem = (sectionId: string) => {
    setEditingTemplate(prev => {
      const items = prev?.items || [];
      const newMain: ChecklistItem = {
        id: genId('main'),
        label: 'New Main Item',
        type: 'Custom',
        required: false,
        kind: 'MainItem',
        sectionId,
        order: nextOrder(items, i => i.kind === 'MainItem' && i.sectionId === sectionId),
      };
      return { ...prev, items: [...items, newMain] };
    });
  };

  const handleAddSubCheckpoint = (sectionId: string, mainItemId: string) => {
    setEditingTemplate(prev => {
      const items = prev?.items || [];
      const newSub: ChecklistItem = {
        id: genId('sub'),
        label: 'New checkpoint',
        type: 'PassFailNA',
        required: false,
        kind: 'SubCheckpoint',
        sectionId,
        parentId: mainItemId,
        allowRemarks: true,
        requireRemarksOnFail: false,
        imageEvidencePolicy: 'None',
        order: nextOrder(items, i => i.kind === 'SubCheckpoint' && i.parentId === mainItemId),
      };
      return { ...prev, items: [...items, newSub] };
    });
  };

  const handleAddUngrouped = (type: FieldType) => {
    const newItem: ChecklistItem = {
      id: genId('item'),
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

  const handleUpdateItem = (id: string, updates: Partial<ChecklistItem>) => {
    setEditingTemplate(prev => ({
      ...prev,
      items: prev?.items?.map(item => item.id === id ? { ...item, ...updates } : item)
    }));
  };

  const handleRemoveUngrouped = (id: string) => {
    setEditingTemplate(prev => ({
      ...prev,
      items: prev?.items?.filter(item => item.id !== id)
    }));
  };

  const handleDeleteItem = (item: ChecklistItem) => {
    setEditingTemplate(prev => {
      const items = prev?.items || [];
      const idsToRemove = new Set([item.id]);

      if (item.kind === 'Section') {
        items.filter(i => i.kind === 'MainItem' && i.sectionId === item.id).forEach(m => idsToRemove.add(m.id));
        items.filter(i => i.kind === 'SubCheckpoint' && i.sectionId === item.id).forEach(s => idsToRemove.add(s.id));
      } else if (item.kind === 'MainItem') {
        items.filter(i => i.kind === 'SubCheckpoint' && i.parentId === item.id).forEach(s => idsToRemove.add(s.id));
      }

      if (idsToRemove.size > 1 && !confirm(`Delete "${item.label}" and its ${idsToRemove.size - 1} nested item(s)?`)) {
        return prev;
      }

      return { ...prev, items: items.filter(i => !idsToRemove.has(i.id)) };
    });
  };

  const handleDuplicateItem = (item: ChecklistItem) => {
    setEditingTemplate(prev => {
      const items = prev?.items || [];
      const additions: ChecklistItem[] = [];

      if (item.kind === 'Section') {
        const newSectionId = genId('sec');
        additions.push({ ...item, id: newSectionId, label: `${item.label} (Copy)`, order: (item.order ?? 0) + 0.5 });
        items.filter(i => i.kind === 'MainItem' && i.sectionId === item.id).forEach(main => {
          const newMainId = genId('main');
          additions.push({ ...main, id: newMainId, sectionId: newSectionId });
          items.filter(i => i.kind === 'SubCheckpoint' && i.parentId === main.id).forEach(sub => {
            additions.push({ ...sub, id: genId('sub'), sectionId: newSectionId, parentId: newMainId });
          });
        });
      } else if (item.kind === 'MainItem') {
        const newMainId = genId('main');
        additions.push({ ...item, id: newMainId, label: `${item.label} (Copy)`, order: (item.order ?? 0) + 0.5 });
        items.filter(i => i.kind === 'SubCheckpoint' && i.parentId === item.id).forEach(sub => {
          additions.push({ ...sub, id: genId('sub'), parentId: newMainId });
        });
      } else {
        additions.push({ ...item, id: genId('sub'), order: (item.order ?? 0) + 0.5 });
      }

      return { ...prev, items: [...items, ...additions] };
    });
  };

  const applyReorder = (reordered: ChecklistItem[]) => {
    const orderById = new Map(reordered.map((item, index) => [item.id, index]));
    setEditingTemplate(prev => ({
      ...prev,
      items: prev?.items?.map(item => orderById.has(item.id) ? { ...item, order: orderById.get(item.id) } : item)
    }));
  };

  const toggleSectionCollapsed = (id: string) => {
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (viewMode === 'list') {
    const iqcRevisions = sortIQCRevisions(templates.filter(t => t.moduleType === 'IQC'));
    // Current = latest approved revision; until one is approved, the latest revision.
    const current = iqcRevisions.find(isApprovedIQCRevision) || iqcRevisions[0] || null;
    const currentApproved = !!current && isApprovedIQCRevision(current);
    const docFields: { label: string; value: React.ReactNode }[] = current ? [
      { label: 'Template Name', value: IQC_TEMPLATE_DOC.name },
      { label: 'Document No.', value: current.docNo || IQC_TEMPLATE_DOC.docNo },
      { label: 'Current Revision', value: <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-black border bg-info-container text-info border-info/20">{current.revision || formatRevision(current.revisionNumber || 1)}</span> },
      { label: 'Status', value: <IQCStatusBadge template={current} /> },
      { label: 'Effective Date', value: currentApproved ? formatDocDate(current.approvedAt || current.updatedAt) : '—' },
      { label: 'Prepared By', value: <SignatoryCell role={IQC_TEMPLATE_DOC.preparedBy} name={current.preparedByName} /> },
      { label: 'Reviewed By', value: <SignatoryCell role={IQC_TEMPLATE_DOC.reviewedBy} name={current.reviewedByName} /> },
      { label: 'Approved By', value: <SignatoryCell role={IQC_TEMPLATE_DOC.approvedBy} name={current.approvedByName} /> },
    ] : [];

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-200 ease-out">
        {onBack && <BackButton onClick={onBack} />}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <span className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><FileText className="w-7 h-7" /></span>
            <div>
              <h1 className="text-3xl font-black text-on-surface tracking-tighter">IQC Inspection Templates</h1>
              <p className="text-sm text-on-surface-variant font-medium">Manage the controlled IQC inspection template and its revisions.</p>
            </div>
          </div>
          <button
            onClick={handleCreateNew}
            className="btn-press bg-primary hover:primary-container text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg text-sm min-h-[48px] shrink-0"
          >
            <PlusIcon className="w-4 h-4" />
            Create IQC Inspection Template
          </button>
        </div>

        <section className="bento-card !p-0 overflow-hidden">
          <div className="flex items-center gap-3 px-6 py-4 border-b border-outline-variant">
            <span className="w-9 h-9 rounded-xl bg-success/10 text-success flex items-center justify-center"><FileText className="w-5 h-5" /></span>
            <h2 className="text-lg font-bold text-on-surface">Current IQC Template</h2>
          </div>
          {current ? (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-5 px-6 py-5">
                {docFields.map(f => (
                  <div key={f.label} className="space-y-1 min-w-0">
                    <dt className="text-xs font-semibold text-on-surface-variant">{f.label}</dt>
                    <dd className="text-sm font-bold text-on-surface break-words">{f.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap justify-end gap-3 px-6 py-4 border-t border-outline-variant">
                <button onClick={() => handleEdit(current)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low transition-colors">
                  <Eye className="w-4 h-4" /> View
                </button>
                <button onClick={() => { if (currentApproved) handleNewIQCRevision(current); else openIQCRevisionEditable(current); setViewMode('editor'); }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low transition-colors">
                  <Edit className="w-4 h-4" /> Edit as New Revision
                </button>
              </div>
            </>
          ) : (
            <p className="px-6 py-10 text-center text-sm font-bold text-on-surface-variant">No IQC template yet. Create the IQC Inspection Template to get started.</p>
          )}
        </section>

        {iqcRevisions.length > 0 && <IQCRevisionHistory revisions={iqcRevisions} onOpen={handleEdit} />}
      </div>
    );
  }

  if (isLockedView && editingTemplate) {
    return (
      <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-right-4 duration-200 ease-out">
        <BackButton onClick={() => setViewMode('list')} />
        <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
          <div className="flex items-center gap-6">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-3xl font-black text-on-surface tracking-tighter">{editingTemplate.name}</h2>
                <span className={cn(
                  "px-3 py-1 rounded-full text-xs font-black uppercase tracking-widest border",
                  editingTemplate.status === 'Obsolete' ? "bg-outline/10 text-outline border-outline/20" : "bg-success/10 text-success border-success/20"
                )}>
                  {editingTemplate.revision || formatRevision(editingTemplate.revisionNumber ?? 0)} &middot; {editingTemplate.status}
                </span>
              </div>
              <p className="text-on-surface-variant font-medium">
                {editingTemplate.status === 'Obsolete'
                  ? 'Obsolete — cannot be used for new inspections. View only.'
                  : 'Locked, published revision — view only.'}
              </p>
            </div>
          </div>
          <div className="flex gap-3 shrink-0">
            {editingTemplate.status === 'Published' && (
              <button
                onClick={() => handleMarkObsolete(editingTemplate as Template)}
                className="border border-outline-variant text-on-surface-variant hover:bg-surface-container px-6 py-3 rounded-xl font-black flex items-center gap-2 transition-all text-sm uppercase tracking-widest"
              >
                <Archive className="w-4 h-4" />
                Mark Obsolete
              </button>
            )}
            <button
              onClick={handleStartNewRevision}
              className="bg-primary hover:brightness-110 text-white px-6 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg text-sm uppercase tracking-widest"
            >
              <History className="w-4 h-4" />
              Create New Revision
            </button>
          </div>
        </div>

        <div className="bg-warning/5 border border-warning/20 rounded-2xl p-4 flex items-start gap-3 text-warning">
          <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm font-bold">
            {editingTemplate.status === 'Obsolete'
              ? 'This template is obsolete and can no longer be assigned to a BOM component or used to start a new inspection. Inspections already created from it keep working exactly as before — this record itself is still permanent.'
              : 'Published templates cannot be edited directly — inspections already created from this exact revision permanently reference it. To make changes, create a new revision; the current one stays intact.'}
          </p>
        </div>

        <div className="grid grid-cols-12 gap-8">
          <div className="col-span-12 lg:col-span-8 flex flex-col gap-8">
            <section className="bento-card">
              <div className="flex items-center gap-2 mb-6 text-primary">
                <InfoIcon className="w-5 h-5" />
                <h3 className="text-lg font-bold">General Information</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Module</span>
                  <p className="text-sm font-bold text-on-surface">{editingTemplate.moduleType === 'IQC' ? 'IQC (Incoming)' : 'IPQC (In-Process)'}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Template Name</span>
                  <p className="text-sm font-bold text-on-surface">{editingTemplate.name}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Category</span>
                  <p className="text-sm font-bold text-on-surface">{editingTemplate.category}</p>
                </div>
                {editingTemplate.moduleType === 'IQC' && (
                  <>
                    {editingTemplate.iqcItemCode && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Item Code</span>
                        <p className="text-sm font-bold text-on-surface">{editingTemplate.iqcItemCode}</p>
                      </div>
                    )}
                    {editingTemplate.iqcComponentName && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Component</span>
                        <p className="text-sm font-bold text-on-surface">{editingTemplate.iqcComponentName}</p>
                      </div>
                    )}
                    {editingTemplate.iqcUom && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">UOM</span>
                        <p className="text-sm font-bold text-on-surface">{editingTemplate.iqcUom}</p>
                      </div>
                    )}
                    {editingTemplate.iqcSpecification && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">BOM Specification</span>
                        <p className="text-sm font-bold text-on-surface">{editingTemplate.iqcSpecification}</p>
                      </div>
                    )}
                    {editingTemplate.iqcProjectName && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Product / Project</span>
                        <p className="text-sm font-bold text-on-surface">{editingTemplate.iqcProjectName}</p>
                      </div>
                    )}
                    {editingTemplate.iqcBomRevision && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">BOM Revision</span>
                        <p className="text-sm font-bold text-on-surface">{editingTemplate.iqcBomRevision}</p>
                      </div>
                    )}
                  </>
                )}
                {editingTemplate.description && (
                  <div className="col-span-full flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Description</span>
                    <p className="text-sm font-medium text-on-surface-variant">{editingTemplate.description}</p>
                  </div>
                )}
              </div>
            </section>

            <section className="bento-card">
              <div className="flex justify-between items-center mb-8">
                <div className="flex items-center gap-2 text-primary">
                  <CheckSquareIcon className="w-5 h-5" />
                  <h3 className="text-lg font-bold">Checklist Definition</h3>
                </div>
                <span className="bg-primary/10 text-primary px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                  {pluralize(countCheckpoints(editingTemplate.items), 'Checkpoint')}
                </span>
              </div>
              <ProtocolStructureView items={editingTemplate.items || []} />
            </section>
          </div>

          <div className="col-span-12 lg:col-span-4 flex flex-col gap-8">
            <section className="bento-card">
              <h3 className="text-lg font-bold mb-6 flex items-center gap-2 text-primary">
                <History className="w-5 h-5" />
                Version History
              </h3>
              <div className="relative border-l-2 border-outline-variant/50 ml-4 pl-6 space-y-6">
                {(editingTemplate.versions || []).slice().reverse().map((ver, index) => (
                  <div key={ver.id || index} className="relative">
                    <div className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-surface border-4 border-primary flex items-center justify-center shadow-sm" />
                    <div className="space-y-1 text-left">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-primary px-2 py-0.5 bg-primary/10 rounded">
                          {ver.version}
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
          </div>
        </div>
      </div>
    );
  }

  // IQC Component Templates get a wholly separate builder — different
  // fields, flat checkpoints instead of the IPQC Section/MainItem hierarchy.
  // The IPQC editor below this branch is completely untouched.
  if ((editingTemplate?.moduleType || 'IPQC') === 'IQC') {
    return (
      <IQCTemplateEditor
        editingTemplate={editingTemplate!}
        setEditingTemplate={setEditingTemplate}
        projects={projects}
        users={users}
        isSaving={isSaving}
        onSave={handleIQCSave}
        onBack={() => setViewMode('list')}
        iqcRevisions={sortIQCRevisions(templates.filter(t => t.moduleType === 'IQC'))}
        onOpenRevision={handleEdit}
        onNewRevision={handleNewIQCRevision}
        revisingFrom={revisingFrom}
      />
    );
  }

  return (
    <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-right-4 duration-200 ease-out">
      <BackButton onClick={() => setViewMode('list')} />
      <div className="flex justify-between items-end">
        <div className="flex items-center gap-6">
          <div>
            <h2 className="text-3xl font-black text-on-surface tracking-tighter">
              {revisingFrom ? `New Revision — ${formatRevision((revisingFrom.revisionNumber ?? 0) + 1)}` : editingTemplate?.id ? 'Edit Template' : 'Create Template'}
            </h2>
            <p className="text-on-surface-variant font-medium">
              {revisingFrom
                ? `Editing a copy of ${revisingFrom.revision || formatRevision(revisingFrom.revisionNumber ?? 0)} — publishing will lock in the next revision.`
                : 'Design and configure inspection logic'}
            </p>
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
              <div className="col-span-full flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Module</label>
                <div className="flex gap-2">
                  {/* IPQC is only offered here for an existing IPQC draft already being edited —
                      hidden as a choice for new templates while this build is IQC-only. */}
                  {(editingTemplate?.moduleType === 'IPQC' ? (['IPQC', 'IQC'] as const) : (['IQC'] as const)).map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEditingTemplate(prev => ({ ...prev!, moduleType: m }))}
                      className={cn(
                        "flex-1 px-4 py-3 rounded-xl border-2 text-sm font-black uppercase tracking-widest transition-all",
                        (editingTemplate?.moduleType || 'IPQC') === m
                          ? "bg-primary/10 border-primary text-primary"
                          : "bg-surface-container-low border-outline-variant text-on-surface-variant hover:border-outline"
                      )}
                    >
                      {m === 'IPQC' ? 'IPQC (In-Process)' : 'IQC (Incoming)'}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-on-surface-variant font-medium">
                  {editingTemplate?.moduleType === 'IQC'
                    ? 'A per-component incoming-inspection checklist — link it to a BOM component.'
                    : 'A general in-process inspection checklist, run against a Project.'}
                </p>
              </div>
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
                {pluralize(totalCheckpoints, 'Checkpoint')}
              </span>
            </div>

            <div className="space-y-6">
              <button
                onClick={handleAddSection}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-primary/40 hover:border-primary hover:bg-primary/5 transition-all text-sm font-black text-primary"
              >
                <Layers className="w-4 h-4" />
                Add Section
              </button>

              {sections.length > 0 && (
                <Reorder.Group as="div" axis="y" values={sections.map(s => s.section)} onReorder={applyReorder} className="space-y-4">
                  {sections.map((s) => (
                    <SectionCard
                      key={s.section.id}
                      section={s.section}
                      mainItems={s.mainItems}
                      collapsed={collapsedSections.has(s.section.id)}
                      onToggleCollapsed={toggleSectionCollapsed}
                      onUpdateItem={handleUpdateItem}
                      onDeleteItem={handleDeleteItem}
                      onDuplicateItem={handleDuplicateItem}
                      onAddMainItem={handleAddMainItem}
                      onAddSubCheckpoint={handleAddSubCheckpoint}
                      onReorderMain={applyReorder}
                      onReorderSub={applyReorder}
                    />
                  ))}
                </Reorder.Group>
              )}

              {sections.length === 0 && ungrouped.length === 0 && (
                <div className="text-center py-16 border-2 border-dashed border-outline-variant rounded-2xl">
                  <Layers className="w-10 h-10 text-outline mx-auto mb-3 opacity-20" />
                  <p className="text-sm text-on-surface-variant font-bold">No sections yet. Start with "Add Section" (e.g. "UI Chamber"), then add Main Items and Sub-checkpoints inside it.</p>
                </div>
              )}

              {ungrouped.length > 0 && (
                <div className="pt-6 border-t border-outline-variant space-y-4">
                  <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">
                    Ungrouped Items {sections.length > 0 && '(legacy)'}
                  </p>
                  {ungrouped.map((item, index) => (
                    <div key={item.id} className="group/item flex gap-4 items-start bg-surface-container-low/50 p-6 rounded-2xl border border-outline-variant hover:border-primary/50 transition-all relative">
                      <div className="mt-1 flex flex-col items-center gap-2">
                        <GripVertical className="text-outline w-5 h-5 opacity-30" />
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
                            onChange={(e) => handleUpdateItem(item.id, { label: e.target.value })}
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
                            onClick={() => handleRemoveUngrouped(item.id)}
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
                              onChange={(e) => handleUpdateItem(item.id, { options: e.target.value.split(',').map(s => s.trim()) })}
                              className="w-full bg-transparent border-b border-outline-variant p-1 text-sm font-bold focus:border-primary transition-all outline-none"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  <div className="pt-2">
                    <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em] text-center mb-4">Add Ungrouped Item</p>
                    <div className="flex flex-wrap justify-center gap-4">
                      {[
                        { icon: Type, label: 'Text' as FieldType },
                        { icon: CheckCircle2, label: 'Checkbox' as FieldType },
                        { icon: ChevronDown, label: 'Dropdown' as FieldType },
                        { icon: ImageIcon, label: 'Media' as FieldType },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          onClick={() => handleAddUngrouped(btn.label)}
                          className="flex items-center gap-3 px-6 py-3 rounded-xl border-2 border-outline-variant hover:border-primary hover:text-primary transition-all text-xs font-black text-on-surface-variant bg-surface group"
                        >
                          <btn.icon className="w-5 h-5 group-hover:scale-110 transition-transform" />
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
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
                <span className="text-outline font-bold">Total Checkpoints</span>
                <span className="font-black">{totalCheckpoints}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Creator</span>
                <span className="font-black text-primary">{currentUser.displayName || 'You'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Current State</span>
                <span className="font-black px-2 py-0.5 bg-primary/10 text-primary rounded">{editingTemplate?.status || 'Draft'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">{revisingFrom ? 'Publishing As' : 'Revision'}</span>
                <span className="font-black text-primary">
                  {revisingFrom
                    ? formatRevision((revisingFrom.revisionNumber ?? 0) + 1)
                    : formatRevision(editingTemplate?.revisionNumber ?? 0)}
                </span>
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
                          {ver.version}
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

function DragHandle({ controls }: { controls: ReturnType<typeof useDragControls> }) {
  return (
    <div
      onPointerDown={(e) => controls.start(e)}
      className="cursor-grab active:cursor-grabbing text-outline hover:text-primary transition-colors touch-none shrink-0"
      title="Drag to reorder"
    >
      <GripVertical className="w-5 h-5" />
    </div>
  );
}

const FIELD_TYPE_BUTTONS: { icon: any; label: FieldType }[] = [
  { icon: Type, label: 'Text' },
  { icon: CheckCircle2, label: 'Checkbox' },
  { icon: ChevronDown, label: 'Dropdown' },
  { icon: ImageIcon, label: 'Media' },
];

/** Full response-type set for a QC checkpoint. PASS/FAIL/NA is the QC default. */
const RESPONSE_TYPES: { value: FieldType; label: string; icon: any }[] = [
  { value: 'PassFailNA', label: 'PASS / FAIL / NA', icon: CheckCircle2 },
  { value: 'YesNoNA', label: 'Yes / No / NA', icon: CheckCircle },
  { value: 'Checkbox', label: 'Checkbox', icon: CheckSquareIcon },
  { value: 'Dropdown', label: 'Dropdown', icon: ChevronDown },
  { value: 'Text', label: 'Text', icon: Type },
  { value: 'Measurement', label: 'Numeric Measurement', icon: Ruler },
  { value: 'Media', label: 'Photo / Image', icon: ImageIcon },
];

function responseTypeLabel(type: FieldType): string {
  return RESPONSE_TYPES.find(r => r.value === type)?.label || type;
}

/** Response types where a "Fail" outcome is possible, enabling fail-conditional rules. */
// Measurement is fail-capable only once a Nominal Value is configured (dimensionalResult);
// for templates that never set one — all existing IPQC ones — this stays inert.
const FAIL_CAPABLE_TYPES: FieldType[] = ['PassFailNA', 'YesNoNA', 'Measurement'];

/** Image evidence policy choices. 'MandatoryOnFail' is only offered for fail-capable response types. */
const IMAGE_EVIDENCE_POLICIES: { value: ImageEvidencePolicy; label: string }[] = [
  { value: 'None', label: 'No Image' },
  { value: 'Optional', label: 'Optional Image' },
  { value: 'Mandatory', label: 'Mandatory Image' },
  { value: 'MandatoryOnFail', label: 'Mandatory on Fail' },
];

/** Read-only Section → Main Item → Sub-checkpoint renderer, shared by Quick View and the locked-revision view. */
function ProtocolStructureView({ items }: { items: ChecklistItem[] }) {
  const { sections: psSections, ungrouped: psUngrouped } = groupChecklistItems(items);

  if (psSections.length === 0 && psUngrouped.length === 0) {
    return (
      <div className="text-center py-8 bg-surface-container-low rounded-xl border border-dashed border-outline-variant">
        <p className="text-sm text-on-surface-variant italic">This template has no questions defined yet.</p>
      </div>
    );
  }

  const renderItemRow = (item: ChecklistItem, prefix: string) => (
    <div key={item.id} className="flex gap-4 items-start bg-surface-container-low/30 p-4 rounded-xl border border-outline-variant/50 hover:bg-surface-container-low/50 transition-colors">
      <span className="text-[10px] font-black text-outline bg-surface rounded-lg w-6 h-6 flex items-center justify-center border border-outline-variant shrink-0 mt-0.5 uppercase">
        {prefix}
      </span>
      <div className="flex-1 space-y-1">
        <p className="text-sm font-bold text-on-surface leading-tight">{item.label}</p>
        <div className="flex items-center gap-2 text-primary text-[10px] font-extrabold tracking-wide uppercase flex-wrap">
          {(() => {
            const Icon = RESPONSE_TYPES.find(r => r.value === item.type)?.icon || CheckCircle2;
            return <Icon className="w-3.5 h-3.5" />;
          })()}
          <span>{responseTypeLabel(item.type)}</span>
          {parseCheckTypes(item.checkType).map((t, i) => (
            <span key={i} className="text-on-surface-variant font-extrabold text-[9px] uppercase tracking-wider bg-surface-container px-1.5 py-0.5 rounded border border-outline-variant">{t}</span>
          ))}
          {item.required && <span className="text-red-500 font-extrabold text-[9px] uppercase tracking-wider ml-1 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/10">* Required</span>}
          {item.requireRemarksOnFail && <span className="text-error font-extrabold text-[9px] uppercase tracking-wider bg-error/10 px-1.5 py-0.5 rounded border border-error/10">Remarks on Fail</span>}
          {item.imageEvidencePolicy && item.imageEvidencePolicy !== 'None' && (
            <span className="text-error font-extrabold text-[9px] uppercase tracking-wider bg-error/10 px-1.5 py-0.5 rounded border border-error/10">
              {IMAGE_EVIDENCE_POLICIES.find(p => p.value === item.imageEvidencePolicy)?.label}
            </span>
          )}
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
  );

  return (
    <div className="space-y-5">
      {psSections.map(s => (
        <div key={s.section.id} className="space-y-3">
          <h5 className="text-xs font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> {s.section.label}
          </h5>
          {s.mainItems.map((m, mi) => (
            <div key={m.main.id} className="pl-2 space-y-2">
              <p className="text-sm font-bold text-on-surface">{mi + 1}. {m.main.label}</p>
              <div className="space-y-2 pl-4 border-l-2 border-outline-variant/40">
                {m.subItems.map((item, si) => renderItemRow(item, `${toLetter(si)}.`))}
              </div>
            </div>
          ))}
        </div>
      ))}

      {psUngrouped.length > 0 && (
        <div className="space-y-3">
          {psSections.length > 0 && (
            <h5 className="text-xs font-black text-on-surface-variant uppercase tracking-widest">Other Items</h5>
          )}
          {psUngrouped.map((item, index) => renderItemRow(item, String(index + 1)))}
        </div>
      )}
    </div>
  );
}

function TogglePill({ active, onLabel, offLabel, onClick, tone = 'primary' }: {
  active: boolean;
  onLabel: string;
  offLabel: string;
  onClick: () => void;
  tone?: 'primary' | 'error';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all shrink-0",
        active
          ? tone === 'error' ? "bg-error/10 text-error border-error/20" : "bg-primary/10 text-primary border-primary/20"
          : "bg-surface-container text-on-surface-variant border-outline-variant"
      )}
    >
      {active ? onLabel : offLabel}
    </button>
  );
}

function SubCheckpointCard({
  item, letter, onUpdate, onDelete, onDuplicate,
}: {
  key?: string;
  item: ChecklistItem;
  letter: string;
  onUpdate: (id: string, updates: Partial<ChecklistItem>) => void;
  onDelete: (item: ChecklistItem) => void;
  onDuplicate: (item: ChecklistItem) => void;
}) {
  const controls = useDragControls();
  const [configOpen, setConfigOpen] = useState(false);
  const failCapable = FAIL_CAPABLE_TYPES.includes(item.type);

  return (
    <Reorder.Item as="div" value={item} dragListener={false} dragControls={controls}
      className="group/sub flex gap-3 items-start bg-surface p-4 rounded-xl border border-outline-variant hover:border-primary/40 transition-all"
    >
      <DragHandle controls={controls} />
      <span className="text-[10px] font-black text-outline bg-surface-container rounded w-6 h-6 flex items-center justify-center border border-outline-variant shrink-0 mt-0.5 uppercase">
        {letter}
      </span>
      <div className="flex-1 min-w-0 space-y-2">
        <input
          type="text"
          value={item.label}
          onChange={(e) => onUpdate(item.id, { label: e.target.value })}
          placeholder="Checklist description"
          className="w-full border-none bg-transparent text-sm font-bold p-0 focus:ring-0 text-on-surface placeholder:opacity-30"
        />
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex items-center gap-1.5 text-primary text-[10px] font-extrabold tracking-wide uppercase bg-primary/5 border border-primary/10 rounded-full pl-2.5 pr-1">
            {(() => {
              const Icon = RESPONSE_TYPES.find(r => r.value === item.type)?.icon || CheckCircle2;
              return <Icon className="w-3.5 h-3.5 shrink-0" />;
            })()}
            <select
              value={item.type}
              onChange={(e) => onUpdate(item.id, { type: e.target.value as FieldType })}
              className="bg-transparent border-none outline-none focus:ring-0 text-[10px] font-extrabold tracking-wide uppercase text-primary py-1 pr-1 appearance-none cursor-pointer"
            >
              {RESPONSE_TYPES.map(rt => (
                <option key={rt.value} value={rt.value}>{rt.label}</option>
              ))}
            </select>
          </div>
          <TogglePill
            active={item.required}
            onLabel="Required"
            offLabel="Optional"
            tone="error"
            onClick={() => onUpdate(item.id, { required: !item.required })}
          />
          <button
            type="button"
            onClick={() => setConfigOpen(v => !v)}
            className={cn(
              "flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all",
              configOpen ? "bg-primary text-white border-primary" : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary hover:text-primary"
            )}
            title="Configure checkpoint"
          >
            <SlidersHorizontal className="w-3 h-3" />
            Configure
          </button>
        </div>

        {item.type === 'Dropdown' && (
          <input
            type="text"
            value={item.options?.join(', ') || ''}
            onChange={(e) => onUpdate(item.id, { options: e.target.value.split(',').map(s => s.trim()) })}
            placeholder="Option 1, Option 2, ..."
            className="w-full bg-surface-container-low border-b border-outline-variant p-1.5 rounded text-xs font-bold focus:border-primary transition-all outline-none"
          />
        )}

        {item.type === 'Measurement' && (
          <input
            type="text"
            value={item.unit || ''}
            onChange={(e) => onUpdate(item.id, { unit: e.target.value })}
            placeholder="Unit (e.g. mm, V, A)"
            className="w-full bg-surface-container-low border-b border-outline-variant p-1.5 rounded text-xs font-bold focus:border-primary transition-all outline-none"
          />
        )}

        {configOpen && (
          <div className="space-y-3 bg-surface-container-low/60 border border-outline-variant/50 rounded-xl p-3 mt-1">
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-outline uppercase tracking-widest">Reference / Specification</label>
              <input
                type="text"
                value={item.referenceSpec || ''}
                onChange={(e) => onUpdate(item.id, { referenceSpec: e.target.value })}
                placeholder='e.g. "As per drawing GGTR-EL-004" or "7A slow-blow fuse spec"'
                className="w-full bg-surface border border-outline-variant rounded-lg p-2 text-xs font-medium focus:border-primary transition-all outline-none"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[9px] font-bold text-outline uppercase tracking-widest mr-1">During Inspection</span>
              <TogglePill
                active={!!item.allowRemarks}
                onLabel="Remarks: On"
                offLabel="Remarks: Off"
                onClick={() => onUpdate(item.id, { allowRemarks: !item.allowRemarks })}
              />
            </div>

            <div className="space-y-1.5 pt-2 border-t border-outline-variant/40">
              <span className="text-[9px] font-bold text-outline uppercase tracking-widest flex items-center gap-1">
                <ImageIcon className="w-3 h-3" /> Image Evidence
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {IMAGE_EVIDENCE_POLICIES
                  .filter(p => p.value !== 'MandatoryOnFail' || failCapable)
                  .map(p => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => onUpdate(item.id, { imageEvidencePolicy: p.value })}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all",
                        (item.imageEvidencePolicy || 'None') === p.value
                          ? p.value === 'None'
                            ? "bg-primary/10 text-primary border-primary/20"
                            : "bg-error/10 text-error border-error/20"
                          : "bg-surface-container text-on-surface-variant border-outline-variant"
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
              </div>
            </div>

            {failCapable && (
              <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-outline-variant/40">
                <span className="text-[9px] font-bold text-error uppercase tracking-widest mr-1 flex items-center gap-1">
                  <XCircle className="w-3 h-3" /> If Marked Fail
                </span>
                <TogglePill
                  active={!!item.requireRemarksOnFail}
                  onLabel="Require Remarks"
                  offLabel="Remarks Not Required"
                  tone="error"
                  onClick={() => onUpdate(item.id, { requireRemarksOnFail: !item.requireRemarksOnFail })}
                />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1 opacity-0 group-hover/sub:opacity-100 transition-opacity shrink-0">
        <button onClick={() => onDuplicate(item)} className="p-1.5 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors" title="Duplicate checkpoint">
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => onDelete(item)} className="p-1.5 hover:bg-red-50 hover:text-red-500 rounded-lg text-outline transition-colors" title="Delete checkpoint">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </Reorder.Item>
  );
}

function MainItemCard({
  main, subItems, number, onUpdateItem, onDeleteItem, onDuplicateItem, onAddSubCheckpoint, onReorderSub,
}: {
  key?: string;
  main: ChecklistItem;
  subItems: ChecklistItem[];
  number: number;
  onUpdateItem: (id: string, updates: Partial<ChecklistItem>) => void;
  onDeleteItem: (item: ChecklistItem) => void;
  onDuplicateItem: (item: ChecklistItem) => void;
  onAddSubCheckpoint: (sectionId: string, mainItemId: string) => void;
  onReorderSub: (items: ChecklistItem[]) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item as="div" value={main} dragListener={false} dragControls={controls}
      className="group/main bg-surface-container-low/50 rounded-2xl border border-outline-variant p-5 space-y-4"
    >
      <div className="flex items-start gap-3">
        <DragHandle controls={controls} />
        <span className="text-xs font-black text-primary bg-primary/10 rounded-lg w-7 h-7 flex items-center justify-center border border-primary/20 shrink-0">
          {number}
        </span>
        <input
          type="text"
          value={main.label}
          onChange={(e) => onUpdateItem(main.id, { label: e.target.value })}
          placeholder="Main item name"
          className="flex-1 border-none bg-transparent text-base font-black p-0 focus:ring-0 text-on-surface placeholder:opacity-30"
        />
        <div className="flex gap-1 opacity-0 group-hover/main:opacity-100 transition-opacity shrink-0">
          <button onClick={() => onDuplicateItem(main)} className="p-1.5 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors" title="Duplicate main item">
            <Copy className="w-4 h-4" />
          </button>
          <button onClick={() => onDeleteItem(main)} className="p-1.5 hover:bg-red-50 hover:text-red-500 rounded-lg text-outline transition-colors" title="Delete main item">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {subItems.length > 0 && (
        <Reorder.Group as="div" axis="y" values={subItems} onReorder={onReorderSub} className="space-y-2 pl-4 border-l-2 border-outline-variant/40">
          {subItems.map((sub, i) => (
            <SubCheckpointCard
              key={sub.id}
              item={sub}
              letter={`${toLetter(i)}.`}
              onUpdate={onUpdateItem}
              onDelete={onDeleteItem}
              onDuplicate={onDuplicateItem}
            />
          ))}
        </Reorder.Group>
      )}

      <div className="pl-4">
        <button
          onClick={() => onAddSubCheckpoint(main.sectionId!, main.id)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-outline-variant hover:border-primary hover:text-primary transition-all text-[10px] font-black text-on-surface-variant bg-surface"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          Add Checkpoint
        </button>
      </div>
    </Reorder.Item>
  );
}

function SectionCard({
  section, mainItems, collapsed, onToggleCollapsed, onUpdateItem, onDeleteItem, onDuplicateItem,
  onAddMainItem, onAddSubCheckpoint, onReorderMain, onReorderSub,
}: {
  key?: string;
  section: ChecklistItem;
  mainItems: { main: ChecklistItem; subItems: ChecklistItem[] }[];
  collapsed: boolean;
  onToggleCollapsed: (id: string) => void;
  onUpdateItem: (id: string, updates: Partial<ChecklistItem>) => void;
  onDeleteItem: (item: ChecklistItem) => void;
  onDuplicateItem: (item: ChecklistItem) => void;
  onAddMainItem: (sectionId: string) => void;
  onAddSubCheckpoint: (sectionId: string, mainItemId: string) => void;
  onReorderMain: (items: ChecklistItem[]) => void;
  onReorderSub: (items: ChecklistItem[]) => void;
}) {
  const controls = useDragControls();
  const checkpointCount = mainItems.reduce((sum, m) => sum + m.subItems.length, 0);

  return (
    <Reorder.Item as="div" value={section} dragListener={false} dragControls={controls}
      className="bg-surface rounded-2xl border-2 border-outline-variant overflow-hidden"
    >
      <div className="group/section flex items-center gap-3 p-5 bg-primary/5">
        <DragHandle controls={controls} />
        <button
          type="button"
          onClick={() => onToggleCollapsed(section.id)}
          className="p-1 hover:bg-primary/10 rounded-lg text-primary transition-colors shrink-0"
          title={collapsed ? 'Expand section' : 'Collapse section'}
        >
          <ChevronDown className={cn("w-5 h-5 transition-transform", collapsed && "-rotate-90")} />
        </button>
        <Layers className="w-4 h-4 text-primary shrink-0" />
        <input
          type="text"
          value={section.label}
          onChange={(e) => onUpdateItem(section.id, { label: e.target.value })}
          placeholder="Section name"
          className="flex-1 border-none bg-transparent text-lg font-black p-0 focus:ring-0 text-on-surface placeholder:opacity-30"
        />
        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest shrink-0 hidden sm:inline">
          {pluralize(mainItems.length, 'item')} &middot; {pluralize(checkpointCount, 'checkpoint')}
        </span>
        <div className="flex gap-1 opacity-0 group-hover/section:opacity-100 transition-opacity shrink-0">
          <button onClick={() => onDuplicateItem(section)} className="p-2 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors" title="Duplicate section">
            <Copy className="w-4 h-4" />
          </button>
          <button onClick={() => onDeleteItem(section)} className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-outline transition-colors" title="Delete section">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-5 space-y-4">
          {mainItems.length > 0 && (
            <Reorder.Group as="div" axis="y" values={mainItems.map(m => m.main)} onReorder={onReorderMain} className="space-y-4">
              {mainItems.map((m, i) => (
                <MainItemCard
                  key={m.main.id}
                  main={m.main}
                  subItems={m.subItems}
                  number={i + 1}
                  onUpdateItem={onUpdateItem}
                  onDeleteItem={onDeleteItem}
                  onDuplicateItem={onDuplicateItem}
                  onAddSubCheckpoint={onAddSubCheckpoint}
                  onReorderSub={onReorderSub}
                />
              ))}
            </Reorder.Group>
          )}

          <button
            onClick={() => onAddMainItem(section.id)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-outline-variant hover:border-primary hover:text-primary transition-all text-xs font-black text-on-surface-variant"
          >
            <ListChecks className="w-4 h-4" />
            Add Main Item
          </button>
        </div>
      )}
    </Reorder.Item>
  );
}

// ============================================================
// IQC Component Template builder — a deliberately separate, simpler editor
// for component-level incoming-inspection templates. Flat checkpoints (no
// Section/MainItem hierarchy — IQC checklists are short), each tagged with
// a free-text Check Type (Visual/Dimensional/Functional/Power ON/custom —
// never a closed list) instead of being organized into sections.
// ============================================================

const CHECK_TYPE_SUGGESTIONS = ['Visual Inspection', 'Dimensional Inspection', 'Functional Inspection', 'Power ON Test'];

/** IQC revisions still moving through Draft -> Submitted -> Reviewed -> Approved (only one at a time). */
const IQC_IN_PROGRESS: WorkflowStatus[] = ['Draft', 'Submitted', 'Review', 'Rework'];
const IQC_STATUS_LABEL: Partial<Record<WorkflowStatus, string>> = {
  Submitted: 'Submitted for Review', Review: 'Reviewed', Rework: 'Sent Back', Published: 'Approved',
};
/** Fixed document-control identity of the one common IQC template. */
const IQC_TEMPLATE_DOC = {
  name: 'Incoming Quality Control (IQC) Template',
  docNo: 'F/QC/MD/003',
  preparedBy: 'QARA Engineer',
  reviewedBy: 'Quality Head',
  approvedBy: 'Quality Head',
};
const isApprovedIQCRevision = (t: Template) => t.status === 'Approved' || t.status === 'Published';
const DOC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "04 Oct 2026" — fixed three-letter months (locale formats vary, e.g. "Sept"). */
const formatDocDate = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')} ${DOC_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

function IQCStatusBadge({ template }: { template: Template }) {
  const tone = isApprovedIQCRevision(template) ? 'bg-success/10 text-success border-success/20'
    : template.status === 'Obsolete' ? 'bg-error/10 text-error border-error/20'
    : template.status === 'Draft' ? 'bg-info-container text-info border-info/20'
    : 'bg-warning-container text-amber-700 border-warning/30';
  return <span className={cn('inline-block px-2.5 py-0.5 rounded-full text-xs font-black border whitespace-nowrap', tone)}>{IQC_STATUS_LABEL[template.status] || template.status}</span>;
}

/** Document role, with the person who actually signed off that step (when recorded) underneath. */
function SignatoryCell({ role, name }: { role: string; name?: string }) {
  return (
    <div className="leading-tight">
      <div>{role}</div>
      {name && <div className="text-xs text-on-surface-variant">{name}</div>}
    </div>
  );
}

type WorkflowStepState = 'done' | 'current' | 'returned' | 'pending';

/**
 * Read-only progress view of a revision's document-control workflow:
 * QARA Engineer (prepared/submitted) -> Quality Head (review) -> Quality Head (approval).
 * Purely derived from the revision's status and audit fields — it changes nothing.
 */
function IQCApprovalWorkflow({ template }: { template: Partial<Template> }) {
  const status = template.status || 'Draft';
  const approved = status === 'Approved' || status === 'Published' || status === 'Obsolete';
  const reviewed = approved || status === 'Review';
  const submitted = reviewed || status === 'Submitted';
  const when = (iso?: string) => {
    if (!iso) return undefined;
    const d = new Date(iso);
    return `${formatDocDate(iso)}, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  const steps: { role: string; name?: string; state: WorkflowStepState; label: string; date?: string }[] = [
    {
      role: IQC_TEMPLATE_DOC.preparedBy,
      name: template.preparedByName,
      state: submitted ? 'done' : status === 'Rework' ? 'returned' : 'current',
      label: submitted ? 'Submitted for Review' : status === 'Rework' ? 'Sent back for correction' : 'Draft in preparation',
      date: submitted ? when(template.submittedAt) : undefined,
    },
    {
      role: `${IQC_TEMPLATE_DOC.reviewedBy} (Reviewer)`,
      name: reviewed ? template.reviewedByName : undefined,
      state: reviewed ? 'done' : status === 'Submitted' ? 'current' : 'pending',
      label: reviewed ? 'Reviewed' : status === 'Submitted' ? 'Under Review' : 'Pending Review',
      date: reviewed ? when(template.reviewedAt) : undefined,
    },
    {
      role: `${IQC_TEMPLATE_DOC.approvedBy} (Approver)`,
      name: approved ? template.approvedByName : undefined,
      state: approved ? 'done' : status === 'Review' ? 'current' : 'pending',
      label: approved ? 'Approved' : 'Pending Approval',
      date: approved ? when(template.approvedAt) : undefined,
    },
  ];
  const doneCount = steps.filter(s => s.state === 'done').length;

  const marker = (state: WorkflowStepState, n: number) => {
    if (state === 'done') return <span className="w-10 h-10 rounded-full bg-success text-white flex items-center justify-center shadow-sm"><Check className="w-5 h-5" strokeWidth={3} /></span>;
    if (state === 'current') return (
      <span className="relative w-10 h-10 rounded-full bg-warning/15 text-warning border-2 border-warning flex items-center justify-center">
        <span className="absolute inset-0 rounded-full border-2 border-warning animate-ping opacity-30" />
        <Hourglass className="w-5 h-5" />
      </span>
    );
    if (state === 'returned') return <span className="w-10 h-10 rounded-full bg-error/10 text-error border-2 border-error flex items-center justify-center"><RotateCcw className="w-5 h-5" /></span>;
    return <span className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant border-2 border-outline-variant flex items-center justify-center font-black">{n}</span>;
  };
  const labelTone: Record<WorkflowStepState, string> = {
    done: 'text-success', current: 'text-warning', returned: 'text-error', pending: 'text-on-surface-variant',
  };

  return (
    <section className="bento-card !p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-outline-variant">
        <h3 className="text-lg font-bold text-on-surface">Approval Workflow</h3>
        <span className={cn('px-3 py-1 rounded-full text-xs font-black border',
          doneCount === 3 ? 'bg-success/10 text-success border-success/20' : 'bg-warning/10 text-warning border-warning/20')}>
          {doneCount === 3 ? 'Completed' : `${doneCount} of 3 steps completed`}
        </span>
      </div>
      <ol className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-0 px-6 py-6">
        {steps.map((step, i) => (
          <li key={step.role} className="relative flex md:flex-col items-start md:items-center gap-4 md:gap-3 md:text-center">
            {/* connector to the next step */}
            {i < steps.length - 1 && (
              <span aria-hidden className={cn('absolute md:top-5 md:left-[calc(50%+1.75rem)] md:right-[calc(-50%+1.75rem)] md:h-0.5 md:w-auto left-5 top-12 -bottom-6 w-0.5 md:bottom-auto',
                step.state === 'done' ? 'bg-success' : 'bg-outline-variant')} />
            )}
            <span className="relative z-10 shrink-0">{marker(step.state, i + 1)}</span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-bold text-on-surface">{step.role}</p>
              {step.name && <p className="text-xs text-on-surface-variant">{step.name}</p>}
              <p className={cn('text-sm font-bold', labelTone[step.state])}>{step.label}</p>
              {step.date && <p className="text-xs text-on-surface-variant">{step.date}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Revision History — every revision of the common IQC template; a row opens that revision. */
function IQCRevisionHistory({ revisions, onOpen, highlightId }: { revisions: Template[]; onOpen: (template: Template) => void; highlightId?: string }) {
  return (
    <section className="bento-card !p-0 overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-outline-variant">
        <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><History className="w-5 h-5" /></span>
        <h2 className="text-lg font-bold text-on-surface">Revision History</h2>
      </div>
      <div className="overflow-x-auto p-4">
        <table className="w-full text-sm border border-outline-variant rounded-lg">
          <thead className="text-left bg-surface-container-low text-on-surface-variant">
            <tr>{['Revision', 'Date', 'Status', 'Prepared By', 'Reviewed By', 'Approved By', 'Change Remarks'].map(h => <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody>
            {revisions.map(t => (
              <tr key={t.id} onClick={() => onOpen(t)}
                className={cn('border-t border-outline-variant cursor-pointer hover:bg-surface-container-low', t.id === highlightId && 'bg-primary/5')}>
                <td className="px-4 py-3 font-bold whitespace-nowrap">{t.revision || formatRevision(t.revisionNumber || 1)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{formatDocDate(t.approvedAt || t.reviewedAt || t.updatedAt)}</td>
                <td className="px-4 py-3"><IQCStatusBadge template={t} /></td>
                <td className="px-4 py-3"><SignatoryCell role={IQC_TEMPLATE_DOC.preparedBy} name={t.preparedByName} /></td>
                <td className="px-4 py-3"><SignatoryCell role={IQC_TEMPLATE_DOC.reviewedBy} name={t.reviewedByName} /></td>
                <td className="px-4 py-3"><SignatoryCell role={IQC_TEMPLATE_DOC.approvedBy} name={t.approvedByName} /></td>
                <td className="px-4 py-3">{t.changeRemarks || (t === revisions[revisions.length - 1] || (t.revisionNumber || 1) <= 1 ? 'Initial release' : '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const sortIQCRevisions = (revisions: Template[]) =>
  [...revisions].sort((a, b) => (b.revisionNumber ?? 0) - (a.revisionNumber ?? 0) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

function IQCTemplateEditor({
  editingTemplate, setEditingTemplate, projects, users, isSaving, onSave, onBack, revisingFrom,
  iqcRevisions, onOpenRevision, onNewRevision,
}: {
  iqcRevisions: Template[];
  onOpenRevision: (template: Template) => void;
  onNewRevision: (from: Template) => void;
  editingTemplate: Partial<Template>;
  setEditingTemplate: React.Dispatch<React.SetStateAction<Partial<Template> | null>>;
  projects: Project[];
  users: User[];
  isSaving: boolean;
  onSave: (status: WorkflowStatus, overrides?: Partial<Template>) => void;
  onBack: () => void;
  revisingFrom: Template | null;
}) {
  const updateField = (updates: Partial<Template>) => setEditingTemplate(prev => ({ ...prev!, ...updates }));
  return <React.Fragment key={editingTemplate.id || `new-${editingTemplate.revisionNumber}`}><IQCTemplateCreationFlow editingTemplate={editingTemplate} users={users} projects={projects} isSaving={isSaving} onSave={onSave} onBack={onBack}
    iqcRevisions={iqcRevisions} onOpenRevision={onOpenRevision} onNewRevision={onNewRevision} /></React.Fragment>;

  /* Legacy IQC checkpoint editor retained below for historical drafts. */
  // Retained for legacy IQC drafts that may still carry the former free-form
  // checklist data. The current IQC editor renders only the fixed field list.
  const fields = editingTemplate.iqcInspectionFields || createIQCInspectionFields(users, projects);
  const checks: ChecklistItem[] = [];
  const updateCheck = () => undefined;
  const deleteCheck = () => undefined;
  const duplicateCheck = () => undefined;
  const moveCheck = () => undefined;
  const addCheck = () => undefined;
  const handleSelectProject = (_projectId: string) => undefined;

  return (
    <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-right-4 duration-200 ease-out">
      <datalist id="iqc-check-type-suggestions">
        {CHECK_TYPE_SUGGESTIONS.map(s => <option key={s} value={s} />)}
      </datalist>

      <BackButton onClick={onBack} />
      <div className="flex justify-between items-end flex-wrap gap-4">
        <div className="flex items-center gap-6">
          <div>
            <h2 className="text-3xl font-black text-on-surface tracking-tighter">
              {revisingFrom ? `New Revision — ${formatRevision((revisingFrom.revisionNumber ?? 0) + 1)}` : editingTemplate.id ? 'Edit IQC Component Template' : 'Create IQC Component Template'}
            </h2>
            <p className="text-on-surface-variant font-medium">Component-level incoming inspection checklist</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={() => onSave('Draft')} disabled={isSaving}
            className="flex items-center gap-2 px-6 py-3 rounded-xl border border-outline-variant bg-surface text-sm font-bold text-on-surface hover:bg-surface-container transition-all uppercase tracking-widest shadow-sm">
            <Save className="w-4 h-4" />
            Save Draft
          </button>
          <button onClick={() => onSave('Published' as any)} disabled={isSaving}
            className="bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg active:scale-95 text-sm uppercase tracking-widest">
            {isSaving ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Publish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-8">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-8">
          <section className="bento-card space-y-6">
            <div className="flex items-center gap-2 text-primary">
              <Layers className="w-5 h-5" />
              <h3 className="text-lg font-bold">IQC Inspection Field Configuration</h3>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Module</label>
              <div className="flex gap-2">
                {/* This editor only ever renders for moduleType IQC already, and IPQC isn't
                    offered as a module to switch into while this build is IQC-only. */}
                <button type="button" disabled
                  className="flex-1 px-4 py-3 rounded-xl border-2 text-sm font-black uppercase tracking-widest bg-primary/10 border-primary text-primary cursor-default">
                  IQC (Incoming)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Template Name</label>
              <input type="text" value={editingTemplate.name || ''} onChange={(e) => updateField({ name: e.target.value })}
                placeholder="e.g. UPS Incoming Check"
                className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none bg-surface-container-low" />
            </div>

            <div className="divide-y divide-outline-variant border border-outline-variant rounded-xl overflow-hidden">
              {fields.map((field, index) => (
                <div key={field.key} className="grid grid-cols-[2.25rem_minmax(0,1fr)] sm:grid-cols-[2.25rem_minmax(0,1fr)_10rem] gap-x-3 gap-y-1 p-4 bg-surface-container-low/40">
                  <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary text-xs font-black flex items-center justify-center border border-primary/20 row-span-2">{index + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-on-surface">{field.label}</p>
                    {field.options && field.options.length > 0 && <p className="text-xs text-on-surface-variant mt-1">{field.options.join(' · ')}</p>}
                  </div>
                  <span className="sm:justify-self-end self-start text-[10px] font-black uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 rounded-full px-2.5 py-1">{field.inputType}</span>
                  {field.optional && <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Optional</p>}
                </div>
              ))}
            </div>

            {false && <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Product / Project</label>
                <select value={editingTemplate.iqcProjectId || ''} onChange={(e) => handleSelectProject(e.target.value)}
                  className="w-full border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low appearance-none">
                  <option value="">Select a project…</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.division} — {p.name}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">BOM Revision</label>
                <input type="text" value={editingTemplate.iqcBomRevision || ''} onChange={(e) => updateField({ iqcBomRevision: e.target.value })}
                  placeholder="e.g. Rev 00"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low outline-none" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Item Code</label>
                <input type="text" value={editingTemplate.iqcItemCode || ''} onChange={(e) => updateField({ iqcItemCode: e.target.value })}
                  placeholder="e.g. ICMD E371"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low outline-none" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Component</label>
                <input type="text" value={editingTemplate.iqcComponentName || ''} onChange={(e) => updateField({ iqcComponentName: e.target.value })}
                  placeholder="e.g. UPS"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low outline-none" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">UOM</label>
                <input type="text" value={editingTemplate.iqcUom || ''} onChange={(e) => updateField({ iqcUom: e.target.value })}
                  placeholder="e.g. NOS"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low outline-none" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">BOM Specification / Reference</label>
                <input type="text" value={editingTemplate.iqcSpecification || ''} onChange={(e) => updateField({ iqcSpecification: e.target.value })}
                  placeholder="e.g. 40x40x4 MM MS"
                  className="border border-outline-variant rounded-xl p-4 text-sm font-bold focus:ring-4 focus:ring-primary/10 bg-surface-container-low outline-none" />
              </div>
            </div>}
          </section>

          {false && <section className="bento-card space-y-5">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2 text-primary">
                <CheckSquareIcon className="w-5 h-5" />
                <h3 className="text-lg font-bold">Inspection Checks</h3>
              </div>
              <span className="bg-primary/10 text-primary px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                {pluralize(checks.length, 'Checkpoint')}
              </span>
            </div>

            <div className="space-y-3">
              {checks.map((item, i) => (
                <IQCCheckRow key={item.id} item={item} index={i} total={checks.length}
                  onUpdate={updateCheck} onDelete={deleteCheck} onDuplicate={duplicateCheck} onMove={moveCheck} />
              ))}
              {checks.length === 0 && (
                <div className="text-center py-12 border-2 border-dashed border-outline-variant rounded-2xl">
                  <CheckSquareIcon className="w-10 h-10 text-outline mx-auto mb-3 opacity-20" />
                  <p className="text-sm text-on-surface-variant font-bold">No checkpoints yet. Add Visual, Dimensional, Functional, Power ON, or any custom check.</p>
                </div>
              )}
            </div>

            <button onClick={addCheck}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-primary/40 hover:border-primary hover:bg-primary/5 transition-all text-sm font-black text-primary">
              <PlusIcon className="w-4 h-4" />
              Add Checkpoint
            </button>
          </section>}
        </div>

        <div className="col-span-12 lg:col-span-4 flex flex-col gap-8">
          <section className="bento-card bg-surface-container text-on-surface border-2 border-primary/20">
            <h4 className="text-xl font-bold mb-4">Submission Summary</h4>
            <div className="space-y-3 mb-8">
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Total Checkpoints</span>
                <span className="font-black">{fields.length}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Creator</span>
                <span className="font-black text-primary">{currentUser.displayName || 'You'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-outline font-bold">Current State</span>
                <span className="font-black px-2 py-0.5 bg-primary/10 text-primary rounded">{editingTemplate.status || 'Draft'}</span>
              </div>
            </div>
            <button onClick={() => onSave('Published' as any)}
              className="w-full bg-primary hover:brightness-110 text-white py-4 rounded-xl font-black shadow-xl active:scale-95 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3">
              <Send className="w-5 h-5" />
              Finalize &amp; Publish
            </button>
          </section>

          {editingTemplate.id && (
            <section className="bento-card">
              <h3 className="text-lg font-bold mb-6 flex items-center gap-2 text-primary">
                <History className="w-5 h-5" />
                Version History
              </h3>
              <div className="relative border-l-2 border-outline-variant/50 ml-4 pl-6 space-y-6">
                {(editingTemplate.versions || []).slice().reverse().map((ver, index) => (
                  <div key={ver.id || index} className="relative">
                    <div className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-surface border-4 border-primary flex items-center justify-center shadow-sm" />
                    <div className="space-y-1 text-left">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-primary px-2 py-0.5 bg-primary/10 rounded">v{ver.version}</span>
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
                        <p className="text-[11px] text-on-surface-variant font-medium bg-surface-container-low p-2 rounded-lg border border-outline-variant/30 mt-1">{ver.changes}</p>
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

function IQCTemplateCreationFlow({ editingTemplate, users, projects, isSaving, onSave, onBack, iqcRevisions, onOpenRevision, onNewRevision }: {
  editingTemplate: Partial<Template>;
  users: User[];
  projects: Project[];
  isSaving: boolean;
  onSave: (status: WorkflowStatus, overrides?: Partial<Template>) => void;
  onBack: () => void;
  iqcRevisions: Template[];
  onOpenRevision: (template: Template) => void;
  onNewRevision: (from: Template) => void;
}) {
  const fields = useMemo(() => createIQCInspectionFields(users, projects), [users, projects]);
  const status = editingTemplate.status || 'Draft';
  // Only a Draft or a Sent Back revision is editable; every other revision is read-only.
  const isReadOnly = status !== 'Draft' && status !== 'Rework';
  const revisionLabel = editingTemplate.revision || formatRevision(editingTemplate.revisionNumber || 1);
  const isRevision = (editingTemplate.revisionNumber || 1) > 1;
  const activeRevision = iqcRevisions.find(t => t.status === 'Approved' || t.status === 'Published');
  const isActive = !!editingTemplate.id && editingTemplate.id === activeRevision?.id;
  const [changeRemarks, setChangeRemarks] = useState(editingTemplate.changeRemarks || '');

  const save = (status: WorkflowStatus, { form, path, bomMeta, validate }: IQCFormApi) => {
    if (!validate(status === 'Submitted')) return;
    if (status === 'Submitted' && isRevision && !changeRemarks.trim()) {
      toast.error('Change Remarks are required', `Describe what changed in ${revisionLabel}.`);
      return;
    }
    const project = projects.find(p => p.name === form.productProject);
    onSave(status, {
      // One common template for every product/BOM/component — the name never varies by item.
      name: 'IQC Inspection Template',
      changeRemarks: isRevision ? changeRemarks.trim() : 'Initial release',
      iqcCreationMode: path,
      iqcTemplateValues: form,
      iqcInspectionFields: fields,
      iqcProjectId: project?.id,
      iqcProjectName: form.productProject || undefined,
      iqcItemCode: form.itemCode || undefined,
      iqcComponentName: form.component || undefined,
      iqcUom: form.uom || undefined,
      iqcBomRevision: path === 'withBom' ? bomMeta.revision : undefined,
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-20 animate-in fade-in slide-in-from-right-4 duration-200 ease-out">
      <BackButton onClick={onBack} />
      <div className="flex items-center gap-4">
        <div>
          <h2 className="text-2xl font-black text-on-surface flex items-center gap-3 flex-wrap">
            {editingTemplate.id || isRevision ? 'IQC Inspection Template' : 'Create IQC Inspection Template'}
            <span className="px-3 py-1 rounded-full text-xs font-black border bg-info-container text-info border-info/20">{revisionLabel}</span>
            <span className={cn('px-3 py-1 rounded-full text-xs font-black border',
              isActive ? 'bg-success/10 text-success border-success/20' : status === 'Obsolete' ? 'bg-outline/10 text-outline border-outline/20' : status === 'Draft' ? 'bg-info-container text-info border-info/20' : 'bg-warning-container text-amber-700 border-warning/30')}>
              {isActive ? 'Current Active' : IQC_STATUS_LABEL[status] || status}
            </span>
          </h2>
          <p className="text-sm text-on-surface-variant">
            {status === 'Submitted' ? 'Submitted for review — the reviewer marks it Reviewed or sends it back.'
              : status === 'Review' ? 'Reviewed — the approver approves it or sends it back.'
              : status === 'Obsolete' ? 'Obsolete revision — superseded by a later approved revision. Read-only.'
              : isActive ? 'Approved revision used by every new IQC inspection. Read-only — editing creates a new revision.'
              : isReadOnly ? 'Read-only revision.'
              : isRevision ? `Editing ${revisionLabel} — becomes active only after review and approval.`
              : 'Select how you want to create the template.'}
          </p>
        </div>
      </div>

      <IQCApprovalWorkflow template={editingTemplate} />

      <IQCTwoPathForm
        fields={fields}
        projects={projects}
        subject="template"
        initialPath={editingTemplate.iqcCreationMode || (isReadOnly ? 'withoutBom' : null)}
        initialValues={editingTemplate.iqcTemplateValues}
        initialBomRevision={editingTemplate.iqcBomRevision}
        lockPath={!!editingTemplate.iqcCreationMode}
        readOnly={isReadOnly}
        footer={api => (
          <>
            {isRevision && (
              <label className="block space-y-1">
                <span className="text-xs font-bold text-on-surface">Change Remarks<span className="text-error"> *</span></span>
                <textarea className={cn(IQC_INPUT_CLASS, 'min-h-16 resize-y', api.showErrors && !changeRemarks.trim() && 'border-error')} value={changeRemarks}
                  disabled={isReadOnly} placeholder={`What changed in ${revisionLabel}?`} onChange={e => setChangeRemarks(e.target.value)} />
              </label>
            )}
            <div className="flex justify-end gap-3 pt-2">
              {status === 'Submitted' || status === 'Review' ? (
                <>
                  <button onClick={() => onSave('Rework')} disabled={isSaving}
                    className="px-5 py-2.5 rounded-lg border border-error/30 text-error bg-error/5 font-bold text-sm disabled:opacity-50">Send Back</button>
                  <button onClick={() => onSave(status === 'Submitted' ? 'Review' : 'Approved')} disabled={isSaving}
                    className="px-5 py-2.5 rounded-lg bg-success text-white font-bold text-sm disabled:opacity-50">{status === 'Submitted' ? 'Mark as Reviewed' : 'Approve'}</button>
                </>
              ) : isReadOnly ? (
                isActive && (
                  <button onClick={() => onNewRevision(editingTemplate as Template)} disabled={isSaving}
                    className="px-5 py-2.5 rounded-lg bg-primary text-white font-bold text-sm disabled:opacity-50">
                    Edit — creates {formatRevision(Math.max(...iqcRevisions.map(t => t.revisionNumber ?? 0)) + 1)}
                  </button>
                )
              ) : (
                <>
                  <button onClick={() => save('Draft', api)} disabled={isSaving || !!api.quantityError}
                    className="px-5 py-2.5 rounded-lg border border-outline-variant font-bold text-sm disabled:opacity-50">Save as Draft</button>
                  <button onClick={() => save('Submitted', api)} disabled={isSaving || !!api.quantityError}
                    className={cn('px-5 py-2.5 rounded-lg text-white font-bold text-sm disabled:opacity-50', api.path === 'withBom' ? 'bg-primary' : 'bg-success')}>Submit for Review</button>
                </>
              )}
            </div>
          </>
        )}
      />

      {iqcRevisions.length > 0 && <IQCRevisionHistory revisions={iqcRevisions} onOpen={onOpenRevision} highlightId={editingTemplate.id} />}
    </div>
  );
}

function IQCCheckRow({
  item, index, total, onUpdate, onDelete, onDuplicate, onMove,
}: {
  key?: string;
  item: ChecklistItem;
  index: number;
  total: number;
  onUpdate: (id: string, updates: Partial<ChecklistItem>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (item: ChecklistItem) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  const [configOpen, setConfigOpen] = useState(false);
  const failCapable = FAIL_CAPABLE_TYPES.includes(item.type);

  return (
    <div className="bg-surface-container-low/50 p-5 rounded-2xl border border-outline-variant space-y-3">
      <div className="flex items-start gap-3">
        <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary font-black text-xs flex items-center justify-center border border-primary/20 shrink-0 mt-0.5">
          {index + 1}
        </span>
        <input type="text" value={item.label} onChange={(e) => onUpdate(item.id, { label: e.target.value })}
          placeholder="Checkpoint name (e.g. Width)"
          className="flex-1 border-none bg-transparent text-base font-bold p-0 focus:ring-0 text-on-surface placeholder:opacity-30 mt-1" />
        <div className="flex gap-0.5 shrink-0">
          <button onClick={() => onMove(item.id, -1)} disabled={index === 0}
            className="p-1.5 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors disabled:opacity-30 disabled:hover:bg-transparent">
            <ChevronUp className="w-4 h-4" />
          </button>
          <button onClick={() => onMove(item.id, 1)} disabled={index === total - 1}
            className="p-1.5 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors disabled:opacity-30 disabled:hover:bg-transparent">
            <ChevronDown className="w-4 h-4" />
          </button>
          <button onClick={() => setConfigOpen(o => !o)}
            className={cn("p-1.5 hover:bg-primary/10 hover:text-primary rounded-lg transition-colors", configOpen ? "bg-primary/10 text-primary" : "text-outline")}
            title="Configure">
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button onClick={() => onDuplicate(item)} className="p-1.5 hover:bg-primary/10 hover:text-primary rounded-lg text-outline transition-colors" title="Duplicate">
            <Copy className="w-4 h-4" />
          </button>
          <button onClick={() => onDelete(item.id)} className="p-1.5 hover:bg-red-50 hover:text-red-500 rounded-lg text-outline transition-colors" title="Delete">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-10">
        <input type="text" list="iqc-check-type-suggestions" value={item.checkType || ''} onChange={(e) => onUpdate(item.id, { checkType: e.target.value })}
          placeholder="Check type (e.g. Visual Inspection)"
          className="flex-1 min-w-[180px] bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all" />

        <select value={item.type} onChange={(e) => onUpdate(item.id, { type: e.target.value as FieldType })}
          className="bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/10 appearance-none">
          {RESPONSE_TYPES.map(rt => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
        </select>

        <button type="button" onClick={() => onUpdate(item.id, { required: !item.required })}
          className={cn(
            "px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all shrink-0",
            item.required ? "bg-error/10 text-error border-error/20" : "bg-surface-container text-on-surface-variant border-outline-variant"
          )}>
          {item.required ? 'Required' : 'Optional'}
        </button>
      </div>

      {item.type === 'Dropdown' && (
        <div className="pl-10">
          <input type="text" value={item.options?.join(', ') || ''} onChange={(e) => onUpdate(item.id, { options: e.target.value.split(',').map(s => s.trim()) })}
            placeholder="Options (comma separated)"
            className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all" />
        </div>
      )}

      {item.type === 'Measurement' && (
        <div className="pl-10 grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <label className="text-[9px] font-bold text-outline uppercase tracking-widest">Nominal Value</label>
            <input type="number" value={item.nominalValue ?? ''} onChange={(e) => onUpdate(item.id, { nominalValue: e.target.value === '' ? undefined : Number(e.target.value) })}
              placeholder="e.g. 40"
              className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all" />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-bold text-outline uppercase tracking-widest">Tolerance (±)</label>
            <input type="number" value={item.tolerance ?? ''} onChange={(e) => onUpdate(item.id, { tolerance: e.target.value === '' ? undefined : Number(e.target.value) })}
              placeholder="if applicable"
              className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all" />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-bold text-outline uppercase tracking-widest">Unit</label>
            <input type="text" value={item.unit || ''} onChange={(e) => onUpdate(item.id, { unit: e.target.value })}
              placeholder="e.g. mm"
              className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all" />
          </div>
        </div>
      )}

      {configOpen && (
        <div className="ml-10 space-y-3 bg-surface-container-low/60 border border-outline-variant/50 rounded-xl p-3">
          <div className="space-y-1">
            <label className="text-[9px] font-bold text-outline uppercase tracking-widest">Reference / Specification</label>
            <input type="text" value={item.referenceSpec || ''} onChange={(e) => onUpdate(item.id, { referenceSpec: e.target.value })}
              placeholder='e.g. "40 mm" or "As per drawing GGTR-EL-004"'
              className="w-full bg-surface border border-outline-variant rounded-lg p-2 text-xs font-medium focus:border-primary transition-all outline-none" />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[9px] font-bold text-outline uppercase tracking-widest mr-1">During Inspection</span>
            <TogglePill active={!!item.allowRemarks} onLabel="Remarks: On" offLabel="Remarks: Off"
              onClick={() => onUpdate(item.id, { allowRemarks: !item.allowRemarks })} />
          </div>

          <div className="space-y-1.5 pt-2 border-t border-outline-variant/40">
            <span className="text-[9px] font-bold text-outline uppercase tracking-widest flex items-center gap-1">
              <ImageIcon className="w-3 h-3" /> Photo Evidence
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {IMAGE_EVIDENCE_POLICIES
                .filter(p => p.value !== 'MandatoryOnFail' || failCapable)
                .map(p => (
                  <button key={p.value} type="button" onClick={() => onUpdate(item.id, { imageEvidencePolicy: p.value })}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all",
                      (item.imageEvidencePolicy || 'None') === p.value
                        ? p.value === 'None' ? "bg-primary/10 text-primary border-primary/20" : "bg-error/10 text-error border-error/20"
                        : "bg-surface-container text-on-surface-variant border-outline-variant"
                    )}>
                    {p.label}
                  </button>
                ))}
            </div>
          </div>

          {failCapable && (
            <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-outline-variant/40">
              <span className="text-[9px] font-bold text-error uppercase tracking-widest mr-1 flex items-center gap-1">
                <XCircle className="w-3 h-3" /> If Marked Fail
              </span>
              <TogglePill active={!!item.requireRemarksOnFail} onLabel="Require Remarks" offLabel="Remarks Not Required" tone="error"
                onClick={() => onUpdate(item.id, { requireRemarksOnFail: !item.requireRemarksOnFail })} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
