import { ChecklistItem } from '@/src/types';

/**
 * Shared Section → Main Item → Sub-checkpoint grouping logic, used by both
 * the Template Builder (Templates.tsx) and the inspection execution page
 * (ChecklistHub.tsx) so the two never drift out of sync on how the flat
 * `items[]` array is interpreted as a hierarchy.
 */

export function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const toLetter = (index: number) => String.fromCharCode(97 + (index % 26));

export function countCheckpoints(items: ChecklistItem[] = []): number {
  return items.filter(i => !i.kind || i.kind === 'SubCheckpoint').length;
}

/** "1 Checkpoint" / "2 Checkpoints" — keeps counters grammatically correct. */
export function pluralize(count: number, noun: string, plural = `${noun}s`): string {
  return `${count} ${count === 1 ? noun : plural}`;
}

export interface GroupedMainItem {
  main: ChecklistItem;
  subItems: ChecklistItem[];
}

export interface GroupedSection {
  section: ChecklistItem;
  mainItems: GroupedMainItem[];
}

/**
 * Items stay a flat array (matches how templates/checklists are stored and
 * read everywhere else); Section/MainItem/SubCheckpoint rows are grouped
 * for display via `sectionId`/`parentId`. Items without a `kind` are
 * pre-hierarchy legacy checkpoints and surface as "ungrouped".
 */
export function groupChecklistItems(items: ChecklistItem[] = []): { sections: GroupedSection[]; ungrouped: ChecklistItem[] } {
  const byOrder = (a: ChecklistItem, b: ChecklistItem) => (a.order ?? 0) - (b.order ?? 0);

  const sections: GroupedSection[] = items
    .filter(i => i.kind === 'Section')
    .sort(byOrder)
    .map(section => ({
      section,
      mainItems: items
        .filter(i => i.kind === 'MainItem' && i.sectionId === section.id)
        .sort(byOrder)
        .map(main => ({
          main,
          subItems: items
            .filter(i => i.kind === 'SubCheckpoint' && i.parentId === main.id)
            .sort(byOrder),
        })),
    }));

  const ungrouped = items
    .filter(i => (!i.kind || i.kind === 'SubCheckpoint') && !i.parentId && !i.sectionId)
    .sort(byOrder);

  return { sections, ungrouped };
}

/** Whether a leaf checkpoint has been answered (used for progress counts). */
export function isAnswered(item: ChecklistItem): boolean {
  return item.value !== undefined && item.value !== '';
}

/**
 * Dimensional checkpoints (Measurement type with a configured nominal value)
 * auto-derive their own PASS/FAIL from the measured value vs. tolerance —
 * no manual Pass/Fail entry needed. Returns null when not applicable (no
 * nominal value configured, or nothing measured yet), matching every other
 * untouched IPQC Measurement item that never sets `nominalValue`.
 */
export function dimensionalResult(item: ChecklistItem): 'Pass' | 'Fail' | null {
  if (item.type !== 'Measurement' || item.nominalValue === undefined) return null;
  if (item.value === undefined || item.value === '') return null;
  const measured = Number(item.value);
  if (Number.isNaN(measured)) return null;
  return Math.abs(measured - item.nominalValue) <= (item.tolerance ?? 0) ? 'Pass' : 'Fail';
}

/** A "Fail"-like outcome is only meaningful for these response types. */
export function isFailValue(item: ChecklistItem): boolean {
  if (item.type === 'PassFailNA' || item.type === 'Checkbox') return item.value === 'Fail';
  if (item.type === 'YesNoNA') return item.value === 'No';
  if (item.type === 'Measurement') return dimensionalResult(item) === 'Fail';
  return false;
}

/** Whether photo evidence is required for this item's current state. */
export function evidenceRequired(item: ChecklistItem): boolean {
  if (item.imageEvidencePolicy === 'Mandatory') return true;
  if (item.imageEvidencePolicy === 'MandatoryOnFail') return isFailValue(item);
  return false;
}

/** Whether a remark is required for this item's current state. */
export function remarksRequired(item: ChecklistItem): boolean {
  return !!item.requireRemarksOnFail && isFailValue(item);
}

export interface ChecklistStats {
  total: number;
  completed: number;
  pending: number;
  pass: number;
  fail: number;
  na: number;
  completionPct: number;
}

/**
 * Live inspection stats used for automation: Total/Completed/Pending and a
 * PASS/FAIL/NA breakdown (only meaningful for tri-state response types).
 * Non-fillable Section/MainItem rows are excluded.
 */
export function computeChecklistStats(items: ChecklistItem[] = []): ChecklistStats {
  const leaves = items.filter(i => !i.kind || i.kind === 'SubCheckpoint');
  const total = leaves.length;
  const completed = leaves.filter(isAnswered).length;
  const pending = total - completed;

  let pass = 0, fail = 0, na = 0;
  for (const item of leaves) {
    if (item.type === 'PassFailNA' || item.type === 'Checkbox') {
      if (item.value === 'Pass') pass++;
      else if (item.value === 'Fail') fail++;
      else if (item.value === 'N/A') na++;
    } else if (item.type === 'YesNoNA') {
      if (item.value === 'Yes') pass++;
      else if (item.value === 'No') fail++;
      else if (item.value === 'N/A') na++;
    } else if (item.type === 'Measurement') {
      const result = dimensionalResult(item);
      if (result === 'Pass') pass++;
      else if (result === 'Fail') fail++;
    }
  }

  return { total, completed, pending, pass, fail, na, completionPct: total > 0 ? Math.round((completed / total) * 100) : 0 };
}
