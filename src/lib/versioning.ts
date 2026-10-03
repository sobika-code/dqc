/**
 * Template revision-control helpers. A revision is only "real" once a
 * template has been Published — pre-publish draft iteration doesn't consume
 * a revision number, matching how QC controlled documents are numbered.
 */

export function formatRevision(revisionNumber: number): string {
  return `Rev ${String(revisionNumber).padStart(2, '0')}`;
}

/** Short acronym for an inspection code, e.g. "IPQC-EC" out of a longer template name. */
export function extractTemplateCode(templateName: string): string {
  const parenMatch = templateName.match(/\(([^)]+)\)/);
  if (parenMatch) return parenMatch[1].trim().toUpperCase();

  const acronym = templateName
    .split(/\s+/)
    .map(w => w.replace(/[^A-Za-z0-9]/g, ''))
    .filter(Boolean)
    .map(w => w[0])
    .join('')
    .toUpperCase();

  return (acronym || 'QC').slice(0, 8);
}

/** e.g. "IPQC-EC-2026-00021" — assigned once at checklist creation, permanent. */
export function generateInspectionCode(templateName: string, existingCodesThisYear: number): string {
  const year = new Date().getFullYear();
  const code = extractTemplateCode(templateName);
  const sequence = String(existingCodesThisYear + 1).padStart(5, '0');
  return `${code}-${year}-${sequence}`;
}

/** e.g. "IQC-2026-0007" — one code per multi-component IQC inspection. */
export function generateIQCCode(existingCodesThisYear: number): string {
  const year = new Date().getFullYear();
  const sequence = String(existingCodesThisYear + 1).padStart(4, '0');
  return `IQC-${year}-${sequence}`;
}

/** "Medical" -> "MD", "Cleantech" -> "CL" — first letter + first following consonant. */
export function divisionCode(division: string): string {
  const letters = division.toUpperCase().replace(/[^A-Z]/g, '');
  if (!letters) return 'GN';
  const first = letters[0];
  const rest = letters.slice(1);
  const nextConsonant = [...rest].find(ch => !'AEIOU'.includes(ch));
  const second = nextConsonant || rest[0] || first;
  return (first + second).slice(0, 2);
}

/**
 * e.g. "QC-PD-MD-RJN-2026-001" — assigned automatically the instant any
 * quantity is rejected on an IQC component; the inspector never types it.
 */
export function generateRejectionNumber(division: string, existingNumbersThisYear: number): string {
  const year = new Date().getFullYear();
  const sequence = String(existingNumbersThisYear + 1).padStart(3, '0');
  return `QC-PD-${divisionCode(division)}-RJN-${year}-${sequence}`;
}

/** The fixed, year-scoped prefix a generated rejection number for this division will share — used to count existing ones. */
export function rejectionNumberPrefix(division: string): string {
  const year = new Date().getFullYear();
  return `QC-PD-${divisionCode(division)}-RJN-${year}-`;
}
