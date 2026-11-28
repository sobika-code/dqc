export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar: string;
  status: 'Active' | 'Offline' | 'Suspended';
  permissions: string[];
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export type NotificationType = 'Approved' | 'Rejected' | 'Overdue' | 'Rework' | 'Created' | 'Updated' | 'Deleted' | 'Submitted';

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  projectId?: string;
  targetId?: string;
  read: boolean;
  createdAt: string;
}

export interface Activity {
  id: string;
  userId: string;
  userName: string;
  avatar?: string;
  action: string;
  targetId: string;
  targetName: string;
  type: 'Project' | 'Template' | 'Checklist' | 'Record' | 'Review' | 'BOM' | 'IQC';
  createdAt: string;
}

export type ProjectStatus = 'Pending' | 'Completed' | 'Rework' | 'Overdue';

export interface Project {
  id: string;
  name: string; // Sub Folder Name
  division: string; // Folder Name
  version: string;
  status: ProjectStatus;
  progress: number;
  deadline: string;
  team: { name: string; avatar: string }[];
  assigneeIds: string[];
  createdBy: string;
  createdAt: string;
}

export type WorkflowStatus = 'Draft' | 'Submitted' | 'Review' | 'Approved' | 'Rejected' | 'Rework' | 'Published' | 'Obsolete' | 'Completed';

export interface TemplateVersion {
  id: string;
  version: string;
  date: string;
  author: string;
  changes: string;
}

export interface Template {
  id: string;
  name: string;
  category: string;
  description: string;
  projectId?: string; // Optional linking to project
  items: ChecklistItem[];
  status: WorkflowStatus;
  versions: TemplateVersion[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  docNo?: string;   // Controlled-document number, e.g. "F/QC/MD/004B"
  revision?: string; // Display label, e.g. "Rev 01" — see formatRevision()
  revisionNumber?: number; // 0-indexed revision counter, bumped only on publish
  /**
   * Which inspection module this template belongs to. Absent/'IPQC' = the
   * existing in-process checklist library (unchanged default, so every
   * template created before this field existed keeps behaving exactly as
   * before). 'IQC' templates are per-component incoming-inspection
   * checklists, linked from a BOMComponent rather than run from a Project.
   */
  moduleType?: 'IPQC' | 'IQC';

  // --- IQC Component Template metadata (moduleType === 'IQC' only) ---
  // Descriptive context for which product/component this template was
  // designed against. Informational/traceability — the actual template↔
  // component link a BOM uses at inspection time is still BOMComponent.templateId.
  iqcProjectId?: string;
  iqcProjectName?: string;
  iqcBomRevision?: string;
  iqcItemCode?: string;
  iqcComponentName?: string;
  iqcUom?: string;
  iqcSpecification?: string;
  /** Fixed, approved field configuration for an IQC inspection record. */
  iqcInspectionFields?: IQCInspectionTemplateField[];
  /** Which creation path produced this template — BOM-derived or manually entered. */
  iqcCreationMode?: 'withBom' | 'withoutBom';
  /** Values entered on the Create IQC Inspection Template form, keyed by IQCInspectionTemplateField.key. */
  iqcTemplateValues?: Record<string, string>;
  // --- IQC revision audit trail (one common IQC template; each revision is its own record) ---
  // Workflow: Draft -> Submitted (for review) -> Review (reviewed) -> Approved; Rework = sent back.
  preparedByName?: string;
  submittedAt?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  approvedByName?: string;
  approvedAt?: string;
  changeRemarks?: string;
}

export type IQCInspectionFieldInputType = 'Text box' | 'Date picker' | 'Dropdown' | 'Number field' | 'Multi-line text box';

/** A versioned field definition; it describes a record field but never stores inspection values. */
export interface IQCInspectionTemplateField {
  key: string;
  label: string;
  inputType: IQCInspectionFieldInputType;
  optional?: boolean;
  options?: string[];
}

export type FieldType =
  | 'PassFailNA'  // PASS / FAIL / NA — the default QC response type
  | 'YesNoNA'
  | 'Checkbox'
  | 'Dropdown'
  | 'Text'
  | 'Measurement' // Numeric measurement, optionally with a unit
  | 'Media'       // Photo / Image
  | 'Custom';

/**
 * Section/MainItem entries are structural grouping rows (not fillable).
 * A `kind`-less item is a legacy flat checkpoint predating the hierarchy
 * feature, and is treated as an ungrouped SubCheckpoint for compatibility.
 */
export type ChecklistItemKind = 'Section' | 'MainItem' | 'SubCheckpoint';

/**
 * Template-time configuration of how photo evidence is handled for a
 * checkpoint during execution. 'MandatoryOnFail' only applies when the
 * response type can actually produce a Fail-like outcome (PASS/FAIL/NA,
 * Yes/No/NA) — see FAIL_CAPABLE_TYPES in Templates.tsx.
 */
export type ImageEvidencePolicy = 'None' | 'Optional' | 'Mandatory' | 'MandatoryOnFail';

/**
 * A single evidence photo captured against one specific checklist item
 * within one specific inspection (Checklist/ChecklistRecord) instance —
 * not a template-level field. Lives in `ChecklistItem.images[]`, so it
 * travels with that item's snapshot into the approved ChecklistRecord.
 */
export interface EvidenceImage {
  id: string;
  dataUrl: string;
  remark?: string;
  uploadedAt: string;
  uploadedBy?: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  value?: any;
  options?: string[]; // For dropdowns
  referenceImage?: string;
  image?: string; // User uploaded image
  comment?: string;
  kind?: ChecklistItemKind;
  sectionId?: string; // MainItem/SubCheckpoint: id of the parent Section item
  parentId?: string;  // SubCheckpoint: id of the parent MainItem item
  order?: number;      // sort key among siblings within the same scope
  unit?: string;                  // Measurement response type: e.g. "mm", "V", "A"
  referenceSpec?: string;         // Reference/specification text, e.g. "As per drawing GGTR-EL-004"
  nominalValue?: number;          // Dimensional checkpoints: target value, e.g. 40 (mm)
  tolerance?: number;             // Dimensional checkpoints: allowed +/- deviation, e.g. 0.5 — Pass if |measured - nominal| <= tolerance
  allowRemarks?: boolean;         // whether a Remarks field is offered during execution
  requireRemarksOnFail?: boolean; // force remarks entry when the response is Fail/No
  imageEvidencePolicy?: ImageEvidencePolicy; // template config: None/Optional/Mandatory/MandatoryOnFail
  images?: EvidenceImage[];       // execution: actual evidence photos captured for THIS item in THIS inspection
  /**
   * Free-text inspection-check category — e.g. "Visual Inspection",
   * "Dimensional Inspection", "Functional Inspection", "Power ON Test", or
   * any custom QA-defined category. Deliberately NOT an enum: the IQC
   * template builder offers those as suggestions, never as a closed list.
   */
  checkType?: string;
}

export interface Checklist {
  id: string;
  templateId: string;
  projectId: string;
  projectName: string;
  name: string;
  description: string;
  items: ChecklistItem[];
  status: WorkflowStatus;
  assignedTo: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  inspectionCode?: string; // human-readable id, e.g. "IPQC-2026-00021" — assigned once, never reused
  docNo?: string;          // frozen copy from the source template at creation time — the template
  revision?: string;       // may be revised later (e.g. Rev 02); this checklist keeps referencing
  templateName?: string;   // whatever revision was current when IT was created, permanently.
  productName?: string;    // filled in by the inspector, per unit under test
  productId?: string;      // filled in by the inspector, per unit under test
  inspectionDate?: string; // filled in by the inspector
  reviewedBy?: string;      // reviewer uid — captured automatically, never user-entered
  reviewedByName?: string;  // reviewer display name — captured automatically
  reviewedAt?: string;      // approval/rejection timestamp — captured automatically
  history?: {
    status: WorkflowStatus;
    userId: string;
    comment?: string;
    timestamp: string;
  }[];
}

export interface ChecklistRecord {
  id: string;
  checklistId: string;
  templateId: string;
  projectId: string;
  projectName: string;
  templateName: string;
  completedBy: string;
  approvedBy: string;
  items: ChecklistItem[];
  createdAt: string;
  inspectionCode?: string;
  docNo?: string;
  revision?: string;
  productName?: string;
  productId?: string;
  inspectionDate?: string;
  approvedByName?: string; // reviewer display name — captured automatically
  approvedAt?: string;     // approval timestamp — captured automatically
}

// ============================================================
// IQC (Incoming Quality Control) module
//
// Distinct from IPQC: one IQC Inspection covers MULTIPLE incoming
// components at once, and EACH component carries its own approved
// checklist (via BOMComponent.templateId) rather than one checklist per
// inspection. Reuses ChecklistItem/FieldType/EvidenceImage/WorkflowStatus
// so the same response engine, evidence handling and approval semantics
// apply — only the BOM + multi-component container are new concepts.
// ============================================================

/** One line of a BOM: an incoming component and its approved IQC checklist. */
export interface BOMComponent {
  id: string;
  name: string;         // e.g. "UPS", "MS Section", "Bearing", "Cable" — the IQC Log "Component" field
  itemCode?: string;     // internal SKU/item code — distinct from the manufacturer's part number
  partNumber?: string;
  category?: string;    // e.g. "Electrical", "Mechanical", "Electronic"
  uom?: string;          // default Unit of Measure, e.g. "Nos", "Kg", "Mtr" — copied onto each inspection, editable there
  specification?: string; // BOM spec, e.g. "40x40x4 MM MS", "IS 2062 Grade A" — shown on the component-selection screen when present
  templateId?: string;  // approved IQC Template.id for THIS component — determines its checklist fields
  defaultQty?: number;
  order?: number;
  requiresSerialNumber?: boolean; // whether this component is serialized — governs the IQC Log "Serial Number" field's visibility
}

export type BOMStatus = 'Draft' | 'Published';

export interface BOM {
  id: string;
  projectId: string;
  projectName: string;
  revision: string;        // "Rev 00", "Rev 01", ... — see formatRevision()
  revisionNumber: number;
  components: BOMComponent[];
  status: BOMStatus;       // Published BOMs are locked, same principle as Templates
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type QuantityDisposition = 'Pending' | 'Accepted' | 'Rejected' | 'Partially Accepted' | 'Accepted (Concession)';

/**
 * One component's inspection within a larger IQCInspection — one row of the
 * traditional IQC Log. Every field of that paper/Excel log is preserved
 * here: SL. No., Item Code, Component, UOM, Received/Accepted/Rejected Qty,
 * Rejection Number, Measuring Instruments Used, Serial Number, Remarks.
 * (Inspection Date, GRN No., Product/Project and Inspected By live once on
 * the parent IQCInspection since one inspection session covers them all;
 * Inspection Details is the structured `items` checklist below.)
 */
export interface IQCComponentInspection {
  id: string;
  slNo: number; // auto-generated, sequential across the whole IQC Log — never reused
  bomComponentId: string;
  componentName: string;   // IQC Log "Component"
  itemCode?: string;       // IQC Log "Item Code" — snapshotted from the BOM component at creation time
  partNumber?: string;
  uom?: string;             // IQC Log "UOM"
  specification?: string;   // BOM spec, snapshotted from the BOM component at creation time
  templateId?: string;
  templateName?: string;
  templateRevision?: string; // frozen at creation — later template revisions never retroactively change this
  templateFieldConfiguration?: IQCInspectionTemplateField[]; // frozen approved IQC field definition used to create this record
  items: ChecklistItem[];    // deep-copied from the linked template at creation time — the "Inspection Details"
  receivedQty?: number;
  acceptedQty?: number;
  rejectedQty?: number;
  reworkQty?: number;
  reworkReason?: string;
  reworkExpectedDate?: string;
  rejectionNumber?: string; // IQC Log "Rejection Number (If applicable)"
  disposition: QuantityDisposition;
  instrumentUsed?: string;
  requiresSerialNumber?: boolean; // snapshotted from the BOM component at creation time
  serialNumber?: string;          // IQC Log "Serial Number (If Applicable)" — kept in sync as a join of serialNumbers below
  serialNumbers?: string[];       // one entry per received unit, when requiresSerialNumber and Received Qty > 1
  remarks?: string;
  inspectionDetails?: string; // IQC Log "Inspection Details" — Visual / Dimension Visual / Functional Test
  status: 'Pending' | 'In Progress' | 'Completed';
  updatedAt: string;
}

export interface IQCInspection {
  id: string;
  inspectionCode: string; // e.g. "IQC-2026-0001" — assigned once, permanent
  projectId: string;
  projectName: string;     // IQC Log "Product ID / Project"
  bomId: string;
  bomRevision: string;    // frozen at creation, independent of later BOM revisions
  name: string;
  supplierName?: string;
  grnNo?: string;          // IQC Log "GRN No."
  inspectionDate?: string; // IQC Log "Inspection Date"
  inspector: string;       // IQC Log "Inspected By"
  // IQC template revision applied to this inspection — frozen at creation for traceability.
  templateId?: string;
  templateName?: string;
  templateRevision?: string;
  site?: string;            // Site of the inspection (CDAC, KSIDC, KINFRA)
  category?: string;        // Category (Cleantech, Medical) — the project's division
  /** Set when created on the With BOM / Without BOM form (one component); absent for legacy multi-component inspections. */
  iqcCreationMode?: 'withBom' | 'withoutBom';
  components: IQCComponentInspection[];
  status: WorkflowStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  // Submission audit trail — captured automatically the moment "Submit for Review"
  // succeeds (status -> 'Submitted'); never user-entered, never editable.
  submittedBy?: string;      // inspector's user ID (uid)
  submittedByName?: string;  // inspector's display name, frozen at submission time
  submittedAt?: string;      // ISO timestamp — source of both submission date and time
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  /** Base-64 data-URL images attached to this inspection record (e.g. defect photos). */
  images?: string[];
}

/**
 * A registered measuring/test instrument an inspector can select against a
 * dimensional or functional checkpoint — e.g. "GPM-QC-007" (a calibrated
 * vernier caliper). Deliberately minimal: this is a lightweight, growable
 * selector list, not a full calibration/asset management module.
 */
export interface Instrument {
  id: string;
  instrumentId: string; // e.g. "GPM-QC-007" — what gets displayed/selected
  name?: string;         // e.g. "Digital Vernier Caliper"
  createdAt: string;
}

export type PageType =
  | 'Dashboard' | 'Templates' | 'Projects' | 'Users' | 'Settings' | 'Activity' | 'Checklists' | 'Records'
  // IQC is a separate module with its own 4-route sidebar tree (Create / Active / Pending Review / Completed Records)
  | 'IQCCreate' | 'IQCActive' | 'IQCPendingReview' | 'IQCRecords';
