const PREFIX = 'qc_automate_';

function readCollection<T>(name: string): T[] {
  try {
    const raw = localStorage.getItem(PREFIX + name);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeCollection<T>(name: string, items: T[]): void {
  localStorage.setItem(PREFIX + name, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(`localdb_${name}_changed`));
}

function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const localDb = { readCollection, writeCollection, generateId };
