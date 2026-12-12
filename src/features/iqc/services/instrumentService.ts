import { localDb } from '@/src/shared/lib/localDb';
import { Instrument } from '@/src/types';

const COLLECTION_NAME = 'instruments';

/** Seeded so the selector isn't empty the first time a QC inspector opens it. */
const DEFAULT_INSTRUMENTS: Omit<Instrument, 'id' | 'createdAt'>[] = [
  { instrumentId: 'GPM-QC-007', name: 'Digital Vernier Caliper' },
  { instrumentId: 'GPM-QC-012', name: 'Digital Multimeter' },
  { instrumentId: 'GPM-QC-019', name: 'Micrometer' },
];

export const instrumentService = {
  async getInstruments(): Promise<Instrument[]> {
    const existing = localDb.readCollection<Instrument>(COLLECTION_NAME);
    if (existing.length > 0) return existing;
    const now = new Date().toISOString();
    const seeded = DEFAULT_INSTRUMENTS.map(d => ({ ...d, id: localDb.generateId('inst'), createdAt: now }));
    localDb.writeCollection(COLLECTION_NAME, seeded);
    return seeded;
  },

  /**
   * Registers a new instrument ID the first time an inspector uses it
   * (case-insensitive dedupe) — the selector is a growing registry, not a
   * fixed closed list, so a legitimately-calibrated instrument that isn't
   * seeded yet doesn't get rejected.
   */
  async registerInstrument(instrumentId: string): Promise<Instrument[]> {
    const trimmed = instrumentId.trim();
    if (!trimmed) return instrumentService.getInstruments();
    const instruments = await instrumentService.getInstruments();
    if (instruments.some(i => i.instrumentId.toLowerCase() === trimmed.toLowerCase())) return instruments;
    const next = [...instruments, { id: localDb.generateId('inst'), instrumentId: trimmed, createdAt: new Date().toISOString() }];
    localDb.writeCollection(COLLECTION_NAME, next);
    return next;
  },
};
