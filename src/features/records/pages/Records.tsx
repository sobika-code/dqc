import React, { useState, useEffect } from 'react';
import { 
  FileCheck, 
  Search, 
  Filter, 
  Download, 
  Eye, 
  Clock, 
  User, 
  ChevronRight,
  ShieldCheck,
  Layout,
  ExternalLink,
  CheckCircle2,
  Calendar,
  XCircle,
  MinusCircle
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import BackButton from '@/src/shared/components/ui/BackButton';
import { recordService } from '@/src/features/records/services/recordService';
import { ChecklistRecord } from '@/src/types';
import { motion, AnimatePresence } from 'framer-motion';
import DocumentHeader from '@/src/shared/components/ui/DocumentHeader';

export default function Records({ onBack }: { onBack?: () => void }) {
  const [records, setRecords] = useState<ChecklistRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<ChecklistRecord | null>(null);

  // Section/Main-Item rows are structural (never fillable) and must be
  // excluded from pass/fail counts and the item list — only leaf
  // checkpoints represent an actual inspection result.
  const selectedLeafItems = selectedRecord
    ? (selectedRecord.items || []).filter(item => !item.kind || item.kind === 'SubCheckpoint')
    : [];
  const selectedPassedCount = selectedLeafItems.filter(item => item.value === 'Pass' || item.value === 'Yes' || item.value === true || String(item.value).toLowerCase() === 'pass').length;
  const selectedTotalCount = selectedLeafItems.length;

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    setLoading(true);
    const data = await recordService.getRecords();
    setRecords(data);
    setLoading(false);
  };

  const filteredRecords = records.filter(r => 
    r.templateName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.projectName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-200 ease-out pb-20">
      {onBack && <BackButton onClick={onBack} />}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-3xl font-black text-on-surface tracking-tighter">Inspection Records</h1>
          <p className="text-on-surface-variant font-medium">Immutable audit trail of all approved inspections</p>
        </div>
        <button
          className="btn-press bg-primary hover:brightness-110 text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg text-xs uppercase tracking-widest min-h-[48px] shrink-0"
        >
          <Download className="w-4 h-4" />
          Export Ledger (CSV)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-3 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
          <input 
            type="text" 
            placeholder="Search records by name, project, or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-4 focus:ring-primary/10 transition-all"
          />
        </div>
        <button className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-outline-variant hover:bg-surface-container bg-surface text-xs font-black uppercase tracking-widest transition-all">
          <Filter className="w-4 h-4" />
          Filter Logs
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 bento-card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant">
                  <th className="px-6 py-4 text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Compliance Event</th>
                  <th className="px-6 py-4 text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Executed By</th>
                  <th className="px-6 py-4 text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Timestamp</th>
                  <th className="px-6 py-4 text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]">Status</th>
                  <th className="px-6 py-4 text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em]"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {filteredRecords.map((r) => (
                  <tr 
                    key={r.id} 
                    className={cn(
                      "group hover:bg-primary/5 transition-all cursor-pointer",
                      selectedRecord?.id === r.id && "bg-primary/10"
                    )}
                    onClick={() => setSelectedRecord(r)}
                  >
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary border border-outline-variant/50">
                          <FileCheck className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-black text-on-surface group-hover:text-primary transition-colors">{r.templateName}</p>
                          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{r.projectName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-outline" />
                        <span className="text-xs font-bold text-on-surface-variant">{r.completedBy}</span>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-outline" />
                        <span className="text-xs font-bold text-on-surface-variant">{new Date(r.createdAt).toLocaleDateString()}</span>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-50 text-green-700 border border-green-100 text-[10px] font-black uppercase tracking-widest">
                        <CheckCircle2 className="w-3 h-3" />
                        Verified
                      </div>
                    </td>
                    <td className="px-6 py-5 text-right text-outline">
                      <ChevronRight className="w-5 h-5 inline-block group-hover:translate-x-1 transition-transform" />
                    </td>
                  </tr>
                ))}
                {filteredRecords.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-20 text-center">
                      <Layout className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
                      <p className="text-on-surface-variant font-bold">No verified records found.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4">
          <AnimatePresence mode="wait">
            {selectedRecord ? (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bento-card bg-surface shadow-overlay border-primary/20 sticky top-4 space-y-6"
              >
                <DocumentHeader
                  compact
                  title={selectedRecord.templateName}
                  docNo={selectedRecord.docNo}
                  revInfo={`${selectedRecord.revision || '—'} / ${new Date(selectedRecord.createdAt).toLocaleDateString()}`}
                />

                <div className="flex justify-between items-center pb-4 border-b border-outline-variant">
                  <h3 className="text-xl font-black tracking-tight">Record Details</h3>
                  <button className="icon-glow p-2 hover:bg-surface-container rounded-full"><ExternalLink className="w-4 h-4 text-primary" /></button>
                </div>

                <div className="space-y-6">
                  <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant">
                    <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-2">Inspection ID</p>
                    <code className="text-[10px] break-all font-mono text-primary font-bold">
                      {selectedRecord.inspectionCode || selectedRecord.id.slice(0, 10).toUpperCase()}
                    </code>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Product</p>
                      <p className="text-sm font-black text-on-surface">{selectedRecord.productName || '—'}</p>
                    </div>
                    <div className="space-y-1 text-right">
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Product ID</p>
                      <p className="text-sm font-black text-on-surface">{selectedRecord.productId || '—'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Inspection Date</p>
                      <p className="text-sm font-black text-on-surface">{selectedRecord.inspectionDate || '—'}</p>
                    </div>
                    <div className="space-y-1 text-right">
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Inspector</p>
                      <p className="text-sm font-black text-on-surface">{selectedRecord.completedBy}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Approved By</p>
                      <p className="text-sm font-black text-on-surface">{selectedRecord.approvedByName || '—'}</p>
                    </div>
                    <div className="space-y-1 text-right">
                      <p className="text-[10px] font-bold text-outline uppercase tracking-widest">Items Verified</p>
                      <p className="text-sm font-black text-on-surface">{selectedTotalCount}</p>
                    </div>
                  </div>

                  <hr className="border-outline-variant/30" />

                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Inspection Results</p>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-700 dark:text-green-400 text-[10px] font-black tracking-widest uppercase shadow-sm">
                        {selectedPassedCount}/{selectedTotalCount} Passed
                      </div>
                    </div>
                    <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
                      {selectedLeafItems.map((item, i) => {
                        const isPass = item.value === 'Pass' || item.value === 'Yes' || item.value === true || String(item.value).toLowerCase() === 'pass';
                        const isFail = item.value === 'Fail' || item.value === 'No' || String(item.value).toLowerCase() === 'fail';

                        return (
                          <div key={i} className="flex gap-3 text-xs">
                            <div className="mt-1">
                              {isPass ? (
                                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                              ) : isFail ? (
                                <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                              ) : (
                                <MinusCircle className="w-4 h-4 text-outline shrink-0" />
                              )}
                            </div>
                            <div>
                              <p className="font-bold text-on-surface">{item.label}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className={cn(
                                  "text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded",
                                  isPass ? "bg-green-500/10 text-green-700 dark:text-green-400" :
                                  isFail ? "bg-red-500/10 text-red-600" : "bg-surface-container text-on-surface-variant"
                                )}>
                                  {item.value || 'N/A'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <button className="w-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface py-4 rounded-xl font-black text-sm uppercase tracking-widest transition-all mt-4 border border-outline-variant">
                    Download PDF Report
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="bento-card border-dashed py-24 text-center opacity-40">
                <ShieldCheck className="w-12 h-12 text-outline mx-auto mb-4" />
                <p className="text-on-surface-variant font-bold text-sm">Select a record to view detailed compliance data</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
