import React, { useState, useRef } from 'react';
import { Upload, CheckCircle2, ChevronLeft, ChevronRight, FileText, FilePlus, Image as ImageIcon, X, Camera, Trash2, ZoomIn } from 'lucide-react';
import * as XLSX from 'xlsx';
import { cn } from '@/src/shared/lib/utils';
import { toast } from '@/src/shared/lib/toast';
import { IQCInspectionTemplateField, Project, User } from '@/src/types';

// ============================================================
// The With BOM / Without BOM IQC form — shared by the IQC Inspection
// Template editor (Templates.tsx) and Create IQC Inspection (IQCHub.tsx).
// Owns BOM upload/parsing, component selection, the IQC fields and the
// quantity validation; the caller supplies the header and the action buttons.
// ============================================================

export type IQCPath = 'withBom' | 'withoutBom';
export type BomMeta = { productProject?: string; revision?: string };
type BomRow = { itemCode: string; component: string; uom: string };

/** The IQC fields, in form order — each appears exactly once. */
export function createIQCInspectionFields(users: User[] = [], projects: Project[] = []): IQCInspectionTemplateField[] {
  return [
    { key: 'inspectionDate', label: 'Inspection Date', inputType: 'Date picker' },
    { key: 'grnNumber', label: 'GRN Number', inputType: 'Text box' },
    { key: 'productProject', label: 'Product ID / Project', inputType: 'Dropdown', options: [...new Set(projects.map(p => p.name))] },
    { key: 'itemCode', label: 'Item Code', inputType: 'Text box' },
    { key: 'component', label: 'Component', inputType: 'Text box' },
    { key: 'inspectionDetails', label: 'Inspection Details', inputType: 'Dropdown', options: ['Visual Inspection', 'Dimension Visual Inspection', 'Functional Test'] },
    { key: 'uom', label: 'UOM', inputType: 'Dropdown', options: ['NOS', 'MTR', 'UNIT'] },
    { key: 'receivedQuantity', label: 'Received Quantity', inputType: 'Number field' },
    { key: 'acceptedQuantity', label: 'Accepted Quantity', inputType: 'Number field' },
    { key: 'rejectedQuantity', label: 'Rejected Quantity', inputType: 'Number field' },
    { key: 'reworkQuantity', label: 'Rework Quantity', inputType: 'Number field', optional: true },
    { key: 'rejectionNumber', label: 'Rejection Number', inputType: 'Text box', optional: true },
    { key: 'inspectedBy', label: 'Inspected By', inputType: 'Dropdown', options: users.map(user => user.name) },
    { key: 'measuringInstrumentsUsed', label: 'Measuring Instruments Used', inputType: 'Text box' },
    { key: 'serialNumber', label: 'Serial Number (If Applicable)', inputType: 'Text box', optional: true },
    { key: 'supplierName', label: 'Supplier Name', inputType: 'Text box' },
    { key: 'remarks', label: 'Remarks', inputType: 'Multi-line text box' },
  ];
}

export const IQC_INPUT_CLASS = 'w-full border border-outline-variant rounded-lg px-3 py-2 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/15 bg-surface-container-lowest disabled:bg-surface-container disabled:text-on-surface-variant disabled:cursor-not-allowed';

/** Fields that come straight from the selected BOM line and are never retyped. */
const BOM_DERIVED_KEYS = ['itemCode', 'component', 'uom'];
const BOM_PAGE_SIZE = 10;

const normalizeHeader = (value: unknown) => String(value ?? '').toLowerCase().replace(/[^a-z]/g, '');
const BOM_HEADER_ALIASES: Record<'itemCode' | 'component' | 'uom' | 'productProject' | 'revision', string[]> = {
  itemCode: ['itemcode', 'partcode', 'partnumber', 'partno', 'item'],
  component: ['component', 'componentname', 'description', 'itemdescription', 'partname'],
  uom: ['uom', 'unit', 'units', 'unitofmeasure'],
  productProject: ['productidproject', 'productproject', 'productid', 'project', 'product'],
  revision: ['bomrevision', 'bomrev', 'revision', 'rev'],
};

/**
 * Reads the first sheet of an uploaded BOM. The component table is located by
 * its header row (Item Code + Component/UOM). Product/Project and BOM Revision
 * are picked up either from "Label : value" lines above that table or from a
 * column inside it — whichever the BOM provides.
 */
function parseBomSheet(sheet: XLSX.WorkSheet): { rows: BomRow[]; meta: BomMeta } {
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const findColumn = (headers: string[], key: keyof typeof BOM_HEADER_ALIASES) => {
    for (const alias of BOM_HEADER_ALIASES[key]) {
      const index = headers.indexOf(alias);
      if (index >= 0) return index;
    }
    return -1;
  };
  const headerIndex = grid.findIndex(row => {
    const headers = row.map(normalizeHeader);
    return findColumn(headers, 'itemCode') >= 0 && (findColumn(headers, 'component') >= 0 || findColumn(headers, 'uom') >= 0);
  });
  if (headerIndex < 0) throw new Error('No BOM components found. The BOM must include Item Code, Component and UOM columns.');

  const headers = grid[headerIndex].map(normalizeHeader);
  const columns = {
    itemCode: findColumn(headers, 'itemCode'),
    component: findColumn(headers, 'component'),
    uom: findColumn(headers, 'uom'),
    productProject: findColumn(headers, 'productProject'),
    revision: findColumn(headers, 'revision'),
  };
  const cell = (row: unknown[], index: number) => (index >= 0 ? String(row[index] ?? '').trim() : '');
  const body = grid.slice(headerIndex + 1);
  const rows = body
    .map(row => ({ itemCode: cell(row, columns.itemCode), component: cell(row, columns.component), uom: cell(row, columns.uom) }))
    .filter(row => row.itemCode || row.component);
  if (!rows.length) throw new Error('No BOM components found below the Item Code / Component / UOM header row.');

  const meta: BomMeta = {};
  for (const row of grid.slice(0, headerIndex)) {
    row.forEach((raw, i) => {
      const text = String(raw ?? '').trim();
      if (!text) return;
      const colon = text.indexOf(':');
      const label = normalizeHeader(colon >= 0 ? text.slice(0, colon) : text);
      const inline = colon >= 0 ? text.slice(colon + 1).trim() : '';
      const value = inline || String(row.slice(i + 1).find(v => String(v ?? '').replace(':', '').trim()) ?? '').replace(/^:\s*/, '').trim();
      if (!value) return;
      if (!meta.productProject && BOM_HEADER_ALIASES.productProject.includes(label)) meta.productProject = value;
      if (!meta.revision && BOM_HEADER_ALIASES.revision.includes(label)) meta.revision = value;
    });
  }
  meta.productProject ||= body.map(row => cell(row, columns.productProject)).find(Boolean) || undefined;
  meta.revision ||= body.map(row => cell(row, columns.revision)).find(Boolean) || undefined;
  return { rows, meta };
}

export interface IQCFormApi {
  form: Record<string, string>;
  path: IQCPath;
  bomMeta: BomMeta;
  quantityError: string;
  showErrors: boolean;
  /** Every required field filled and the quantities valid. */
  isComplete: boolean;
  /** Blocks on invalid quantities always, and on empty required fields when `requireAll`. */
  validate: (requireAll: boolean) => boolean;
  /** Base-64 data-URL images attached by the user. */
  images: string[];
}

export default function IQCTwoPathForm({
  fields, projects, subject, initialPath = null, initialValues = {}, initialBomRevision, lockPath = false, readOnly = false, footer, optionsFor, adjust,
}: {
  fields: IQCInspectionTemplateField[];
  projects: Project[];
  /** What is being created — only changes wording. */
  subject: 'template' | 'inspection';
  initialPath?: IQCPath | null;
  initialValues?: Record<string, string>;
  initialBomRevision?: string;
  /** Hide the With BOM / Without BOM choice (a saved record keeps the path it was created with). */
  lockPath?: boolean;
  readOnly?: boolean;
  footer: (api: IQCFormApi) => React.ReactNode;
  /** Dropdown options that depend on other values (e.g. projects of the chosen category); undefined = the field's own options. */
  optionsFor?: (key: string, form: Record<string, string>) => string[] | undefined;
  /** Keeps dependent values consistent after any change (e.g. clears the project when the category changes). */
  adjust?: (prev: Record<string, string>, next: Record<string, string>) => Record<string, string>;
}) {
  const noun = subject === 'template' ? 'IQC Inspection Template' : 'IQC Inspection';
  const [path, setPath] = useState<IQCPath | null>(initialPath);
  const [rows, setRows] = useState<BomRow[]>([]);
  const [page, setPage] = useState(0);
  const [bomMeta, setBomMeta] = useState<BomMeta>({ revision: initialBomRevision });
  const [selectedRow, setSelectedRow] = useState<BomRow | null>(
    initialPath === 'withBom' && (initialValues.itemCode || initialValues.component)
      ? { itemCode: initialValues.itemCode || '', component: initialValues.component || '', uom: initialValues.uom || '' }
      : null
  );
  const [form, setForm] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(fields.map(f => [f.key, ''])),
    ...initialValues,
  }));
  const [uploadError, setUploadError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Image attachments
  const [images, setImages] = useState<string[]>([]);
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const camInputRef = useRef<HTMLInputElement>(null);

  const addImages = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach(file => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = e => {
        const src = e.target?.result as string;
        if (src) setImages(prev => [...prev, src]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (idx: number) => setImages(prev => prev.filter((_, i) => i !== idx));

  const applyForm = (change: (current: Record<string, string>) => Record<string, string>) =>
    setForm(current => { const next = change(current); return adjust ? adjust(current, next) : next; });
  const update = (key: string, value: string) => applyForm(current => ({ ...current, [key]: value }));
  const projectNameFor = (name?: string) => projects.find(p => name && p.name.trim().toLowerCase() === name.trim().toLowerCase())?.name;

  const quantityError = (() => {
    const { receivedQuantity, acceptedQuantity, rejectedQuantity, reworkQuantity } = form;
    const [received, accepted, rejected, rework] = [receivedQuantity, acceptedQuantity, rejectedQuantity, reworkQuantity].map(v => (v ? Number(v) : 0));
    if ([received, accepted, rejected, rework].some(n => !Number.isFinite(n) || n < 0)) return 'Quantities must be zero or more.';
    if (!receivedQuantity) return '';
    if (accepted > received) return 'Accepted Quantity cannot be greater than Received Quantity.';
    if (rejected > received) return 'Rejected Quantity cannot be greater than Received Quantity.';
    if (accepted + rejected > received) return 'Accepted Quantity + Rejected Quantity cannot be greater than Received Quantity.';
    return '';
  })();

  const validate = (requireAll: boolean) => {
    if (quantityError) { toast.error('Check the quantities', quantityError); return false; }
    if (Number(form.reworkQuantity || 0) > 0 && (!form.reworkReason?.trim() || !form.reworkExpectedDate)) {
      setShowErrors(true);
      toast.error('Complete the rework details', 'Reason and Expected Date are required when Rework Quantity is greater than zero.');
      return false;
    }
    const missingFields = fields.filter(f => !f.optional && !String(form[f.key] ?? '').trim());
    if (requireAll && missingFields.length) {
      setShowErrors(true);
      toast.error('Complete the required fields', missingFields.map(f => f.label).join(', '));
      return false;
    }
    return true;
  };

  const selectPath = (next: IQCPath) => {
    if (next === path) return;
    setPath(next);
    setRows([]);
    setPage(0);
    setBomMeta({});
    setSelectedRow(null);
    setUploadError('');
    setShowErrors(false);
    applyForm(current => ({ ...current, itemCode: initialValues.itemCode || '', component: initialValues.component || '', uom: initialValues.uom || '' }));
  };

  const uploadBom = async (file?: File) => {
    if (!file) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const { rows: parsed, meta } = parseBomSheet(workbook.Sheets[workbook.SheetNames[0]]);
      setRows(parsed);
      setPage(0);
      setBomMeta(meta);
      setSelectedRow(null);
      setUploadError('');
      applyForm(current => ({ ...current, itemCode: '', component: '', uom: '', productProject: projectNameFor(meta.productProject) || current.productProject }));
    } catch (error: any) {
      setRows([]);
      setBomMeta({});
      setUploadError(error?.message || 'Unable to read this BOM file.');
    }
  };

  const selectRow = (row: BomRow) => {
    setSelectedRow(row);
    applyForm(current => ({
      ...current,
      itemCode: row.itemCode,
      component: row.component,
      uom: row.uom,
      productProject: projectNameFor(bomMeta.productProject) || current.productProject,
    }));
  };

  const renderField = (field: IQCInspectionTemplateField) => {
    const bomDerived = path === 'withBom' && BOM_DERIVED_KEYS.includes(field.key);
    const invalid = showErrors && !field.optional && !String(form[field.key] ?? '').trim();
    const className = cn(IQC_INPUT_CLASS, bomDerived && 'bg-surface-container text-on-surface-variant cursor-not-allowed', invalid && 'border-error');
    const value = form[field.key] ?? '';
    let control: React.ReactNode;
    if (field.inputType === 'Multi-line text box') {
      control = <textarea className={cn(className, 'min-h-24 resize-y')} value={value} disabled={readOnly} onChange={e => update(field.key, e.target.value)} />;
    } else if (field.inputType === 'Dropdown' && !bomDerived) {
      const base = optionsFor?.(field.key, form) ?? field.options ?? [];
      const options = value && !base.includes(value) ? [value, ...base] : base;
      control = (
        <select className={className} value={value} disabled={readOnly} onChange={e => update(field.key, e.target.value)}>
          <option value="">Select…</option>
          {options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      );
    } else {
      const type = field.inputType === 'Date picker' ? 'date' : field.inputType === 'Number field' ? 'number' : 'text';
      control = (
        <input className={className} type={type} min={type === 'number' ? 0 : undefined} value={value}
          readOnly={bomDerived} disabled={readOnly} onChange={e => update(field.key, e.target.value)} />
      );
    }
    return (
      <label key={field.key} className={cn('space-y-1', field.inputType === 'Multi-line text box' && 'sm:col-span-2 lg:col-span-3')}>
        <span className="text-xs font-bold text-on-surface">
          {field.label}{!field.optional && <span className="text-error"> *</span>}
        </span>
        {control}
      </label>
    );
  };

  const stepHeader = (step: number, title: string, subtitle: string, tone: 'primary' | 'success' = 'primary') => (
    <div className={cn('flex items-start gap-3 px-5 py-4 border-b border-outline-variant', tone === 'primary' ? 'bg-primary/5' : 'bg-success/5')}>
      <span className={cn('w-8 h-8 shrink-0 rounded-full text-white font-black flex items-center justify-center', tone === 'primary' ? 'bg-primary' : 'bg-success')}>{step}</span>
      <div>
        <h3 className="font-bold text-on-surface">{title}</h3>
        <p className="text-xs text-on-surface-variant">{subtitle}</p>
      </div>
    </div>
  );

  const pathOption = (value: IQCPath, title: string, subtitle: string, Icon: typeof FileText) => {
    const active = path === value;
    const tone = value === 'withBom' ? 'primary' : 'success';
    return (
      <button type="button" onClick={() => selectPath(value)}
        className={cn('flex items-center gap-4 text-left p-5 rounded-xl border-2 transition-all',
          tone === 'primary' ? 'bg-primary/5 hover:border-primary' : 'bg-success/5 hover:border-success',
          active ? (tone === 'primary' ? 'border-primary' : 'border-success') : 'border-outline-variant')}>
        <Icon className={cn('w-9 h-9 shrink-0', tone === 'primary' ? 'text-primary' : 'text-success')} />
        <span className={cn('w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center', tone === 'primary' ? 'border-primary' : 'border-success')}>
          {active && <span className={cn('w-2.5 h-2.5 rounded-full', tone === 'primary' ? 'bg-primary' : 'bg-success')} />}
        </span>
        <span>
          <span className="block font-black text-on-surface">{title}</span>
          <span className="block text-sm text-on-surface-variant">{subtitle}</span>
        </span>
      </button>
    );
  };

  const pageRows = rows.slice(page * BOM_PAGE_SIZE, (page + 1) * BOM_PAGE_SIZE);
  const pageCount = Math.max(1, Math.ceil(rows.length / BOM_PAGE_SIZE));
  const showForm = path === 'withoutBom' || (path === 'withBom' && !!selectedRow);
  const showBomSteps = path === 'withBom' && !readOnly;
  const formStep = showBomSteps ? 3 : 1;

  return (
    <>
      {!lockPath && !readOnly && (
        <div className="grid sm:grid-cols-2 gap-5">
          {pathOption('withBom', 'With BOM', 'Upload BOM and select component from the list', FileText)}
          {pathOption('withoutBom', 'Without BOM', `Create ${subject} manually for items not in BOM`, FilePlus)}
        </div>
      )}

      {showBomSteps && (
        <>
          <section className="bento-card !p-0 overflow-hidden">
            {stepHeader(1, 'Upload BOM', 'Upload the approved BOM file to load components.')}
            <div className="grid md:grid-cols-2 gap-4 p-5">
              <label
                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => { e.preventDefault(); setIsDragging(false); uploadBom(e.dataTransfer.files?.[0]); }}
                className={cn('block border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors', isDragging ? 'border-primary bg-primary/5' : 'border-outline-variant hover:border-primary')}>
                <input className="hidden" type="file" accept=".xlsx,.xls" onChange={e => { uploadBom(e.target.files?.[0]); e.target.value = ''; }} />
                <Upload className="w-6 h-6 mx-auto text-on-surface-variant" />
                <p className="text-sm text-on-surface mt-2">Drag and drop BOM file here</p>
                <p className="text-xs text-on-surface-variant">or</p>
                <span className="inline-block mt-1 px-4 py-1.5 rounded-lg border border-primary/40 text-sm font-bold text-primary">Choose File</span>
                <p className="text-xs text-on-surface-variant mt-2">Supported format: Excel (.xlsx, .xls)</p>
              </label>
              <div className="space-y-3">
                <p className="text-sm font-bold text-on-surface">BOM Details (After Upload)</p>
                {rows.length > 0 || selectedRow ? (
                  <>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm rounded-lg bg-surface-container-low p-4">
                      {bomMeta.productProject && <><dt className="text-on-surface-variant">Product / Project</dt><dd className="font-bold text-on-surface">{bomMeta.productProject}</dd></>}
                      {bomMeta.revision && <><dt className="text-on-surface-variant">BOM Revision</dt><dd className="font-bold text-on-surface">{bomMeta.revision}</dd></>}
                      {rows.length > 0 && <><dt className="text-on-surface-variant">Total Components</dt><dd className="font-bold text-on-surface">{rows.length}</dd></>}
                    </dl>
                    {rows.length > 0 && (
                      <p className="flex items-center gap-2 text-sm font-bold text-success bg-success/5 border border-success/20 rounded-lg px-4 py-2.5">
                        <CheckCircle2 className="w-4 h-4" /> BOM uploaded successfully
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-on-surface-variant rounded-lg bg-surface-container-low p-4">No BOM uploaded yet.</p>
                )}
                {uploadError && <p className="text-xs font-bold text-error">{uploadError}</p>}
              </div>
            </div>
          </section>

          {rows.length > 0 && (
            <section className="bento-card !p-0 overflow-hidden">
              {stepHeader(2, 'Select Component from BOM', `Select the component for which you want to create the ${subject === 'template' ? 'IQC template' : 'IQC inspection'}.`)}
              <div className="p-5 space-y-3">
                <div className="overflow-x-auto border border-outline-variant rounded-lg">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-container-low text-left">
                      <tr><th className="p-3 w-20">Select</th><th className="p-3">Item Code</th><th className="p-3">Component</th><th className="p-3">UOM</th></tr>
                    </thead>
                    <tbody>
                      {pageRows.map((row, index) => {
                        const checked = selectedRow?.itemCode === row.itemCode && selectedRow?.component === row.component && selectedRow?.uom === row.uom;
                        return (
                          <tr key={`${row.itemCode}-${page}-${index}`} onClick={() => selectRow(row)}
                            className={cn('border-t border-outline-variant cursor-pointer hover:bg-surface-container-low', checked && 'bg-primary/5')}>
                            <td className="p-3"><input type="radio" name="bom-component" checked={checked} onChange={() => selectRow(row)} /></td>
                            <td className="p-3">{row.itemCode}</td>
                            <td className="p-3">{row.component}</td>
                            <td className="p-3">{row.uom}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {rows.length > BOM_PAGE_SIZE && (
                  <div className="flex items-center justify-end gap-3 text-sm text-on-surface-variant">
                    <span>{page * BOM_PAGE_SIZE + 1}–{Math.min(rows.length, (page + 1) * BOM_PAGE_SIZE)} of {rows.length}</span>
                    <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} className="p-1.5 rounded-lg border border-outline-variant disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
                    <button onClick={() => setPage(p => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1} className="p-1.5 rounded-lg border border-outline-variant disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {showForm && path && (
        <section className="bento-card !p-0 overflow-hidden">
          {stepHeader(
            formStep,
            `${noun} (${path === 'withBom' ? 'With BOM' : 'Without BOM'})`,
            path === 'withBom'
              ? `Item Code, Component and UOM are taken from the selected BOM component${bomMeta.revision ? ` (BOM ${bomMeta.revision})` : ''}.`
              : 'Enter the item details manually for an incoming item not linked to a BOM.',
            path === 'withBom' ? 'primary' : 'success'
          )}
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {fields.map(renderField)}
              {Number(form.reworkQuantity || 0) > 0 && (
                <>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-xs font-bold text-on-surface">Rework Reason <span className="text-error">*</span></span>
                    <textarea className={cn(IQC_INPUT_CLASS, 'min-h-20 resize-y', showErrors && !form.reworkReason?.trim() && 'border-error')} value={form.reworkReason || ''} disabled={readOnly} onChange={e => update('reworkReason', e.target.value)} />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-on-surface">Expected Date <span className="text-error">*</span></span>
                    <input className={cn(IQC_INPUT_CLASS, showErrors && !form.reworkExpectedDate && 'border-error')} type="date" value={form.reworkExpectedDate || ''} disabled={readOnly} onChange={e => update('reworkExpectedDate', e.target.value)} />
                  </label>
                </>
              )}
            </div>
            {quantityError && <p className="text-sm font-bold text-error">{quantityError}</p>}

            {/* ── Image Attachments ──────────────────────────── */}
            <div className="border border-outline-variant rounded-xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-4 py-3 bg-surface-container-low border-b border-outline-variant">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <ImageIcon className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-on-surface">Inspection Photos</p>
                    <p className="text-[10px] text-on-surface-variant font-medium">Attach defect photos or reference images</p>
                  </div>
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-2">
                    {/* Camera capture */}
                    <button
                      type="button"
                      onClick={() => camInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-bold text-on-surface hover:border-primary hover:text-primary transition-all cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Capture
                    </button>
                    <input ref={camInputRef} type="file" accept="image/*" capture="environment" className="hidden"
                      onChange={e => { addImages(e.target.files); e.target.value = ''; }} />
                    {/* Browse files */}
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 bg-primary/5 text-xs font-bold text-primary hover:bg-primary/10 transition-all cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload
                    </button>
                    <input ref={imgInputRef} type="file" accept="image/*" multiple className="hidden"
                      onChange={e => { addImages(e.target.files); e.target.value = ''; }} />
                  </div>
                )}
              </div>

              {/* Drop zone + thumbnails */}
              <div
                className="p-4"
                onDragOver={e => { if (readOnly) return; e.preventDefault(); setIsDraggingImg(true); }}
                onDragLeave={() => setIsDraggingImg(false)}
                onDrop={e => { e.preventDefault(); setIsDraggingImg(false); if (!readOnly) addImages(e.dataTransfer.files); }}
              >
                {images.length === 0 ? (
                  <div className={cn(
                    'flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed rounded-xl text-center transition-colors cursor-pointer',
                    isDraggingImg ? 'border-primary bg-primary/5' : 'border-outline-variant hover:border-primary/50 hover:bg-surface-container-low/50',
                    readOnly && 'pointer-events-none opacity-60'
                  )}
                    onClick={() => !readOnly && imgInputRef.current?.click()}
                  >
                    <ImageIcon className="w-8 h-8 text-on-surface-variant/40" />
                    <p className="text-sm font-semibold text-on-surface-variant">
                      {readOnly ? 'No photos attached' : 'Drag & drop photos here, or click to browse'}
                    </p>
                    {!readOnly && <p className="text-xs text-on-surface-variant/60">Supports JPG, PNG, WEBP, GIF</p>}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {images.map((src, idx) => (
                      <div key={idx} className="relative group rounded-xl overflow-hidden border border-outline-variant shadow-sm aspect-square">
                        <img src={src} alt={`Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                        {/* Overlay on hover */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setLightboxSrc(src)}
                            className="p-1.5 rounded-lg bg-white/20 hover:bg-white/40 text-white transition-all cursor-pointer"
                            title="View full size"
                          >
                            <ZoomIn className="w-4 h-4" />
                          </button>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => removeImage(idx)}
                              className="p-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-600 text-white transition-all cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        {/* Index badge */}
                        <span className="absolute top-1.5 left-1.5 bg-black/50 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md">
                          {idx + 1}
                        </span>
                      </div>
                    ))}
                    {/* Add more tile */}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => imgInputRef.current?.click()}
                        className="aspect-square rounded-xl border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary/5 flex flex-col items-center justify-center gap-1 text-on-surface-variant hover:text-primary transition-all cursor-pointer"
                      >
                        <Upload className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Add More</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Count footer */}
              {images.length > 0 && (
                <div className="px-4 py-2 bg-surface-container-low/50 border-t border-outline-variant flex items-center justify-between">
                  <span className="text-[11px] text-on-surface-variant font-medium">
                    {images.length} photo{images.length !== 1 ? 's' : ''} attached
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setImages([])}
                      className="text-[11px] text-rose-500 hover:text-rose-700 font-bold transition-colors cursor-pointer"
                    >
                      Remove all
                    </button>
                  )}
                </div>
              )}
            </div>
            {/* ──────────────────────────────────────────────── */}

            {footer({ form, path, bomMeta, quantityError, showErrors, validate, images,
              isComplete: !quantityError && fields.every(f => f.optional || !!String(form[f.key] ?? '').trim()) && (Number(form.reworkQuantity || 0) <= 0 || (!!form.reworkReason?.trim() && !!form.reworkExpectedDate)) })}
          </div>

          {/* Lightbox */}
          {lightboxSrc && (
            <div
              className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setLightboxSrc(null)}
            >
              <button
                type="button"
                className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                onClick={() => setLightboxSrc(null)}
              >
                <X className="w-6 h-6" />
              </button>
              <img
                src={lightboxSrc}
                alt="Full size preview"
                className="max-h-[90vh] max-w-full rounded-xl shadow-2xl object-contain"
                onClick={e => e.stopPropagation()}
              />
            </div>
          )}
        </section>
      )}
    </>
  );
}
