import React, { useState, useEffect } from 'react';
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
  AlertCircle,
  ImageIcon,
  MoreVertical,
  History,
  CheckCircle,
  XCircle,
  RotateCcw,
  FileCheck,
  Layout,
  Plus,
  Search
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { checklistService } from '@/src/services/checklistService';
import { templateService } from '@/src/services/templateService';
import { Checklist, Template, WorkflowStatus, ChecklistItem } from '@/src/types';
import { auth } from '@/src/lib/firebase';
import { motion, AnimatePresence } from 'framer-motion';

type HubMode = 'list' | 'execution' | 'review';

export default function ChecklistHub() {
  const [mode, setMode] = useState<HubMode>('list');
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [selectedChecklist, setSelectedChecklist] = useState<Checklist | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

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
    setMode(checklist.status === 'Submitted' ? 'review' : 'execution');
  };

  const handleUpdateItemValue = (itemId: string, value: any) => {
    if (!selectedChecklist) return;
    const updatedItems = selectedChecklist.items.map(item => 
      item.id === itemId ? { ...item, value } : item
    );
    setSelectedChecklist({ ...selectedChecklist, items: updatedItems });
  };

  const handleSaveDraft = async () => {
    if (!selectedChecklist) return;
    setIsSaving(true);
    await checklistService.updateChecklist(selectedChecklist.id, { 
      items: selectedChecklist.items,
      status: 'Draft' 
    });
    setIsSaving(false);
    setMode('list');
    fetchChecklists();
  };

  const handleSubmit = async () => {
    if (!selectedChecklist) return;
    
    // Simple validation
    const unanswered = selectedChecklist.items.filter(i => i.required && (i.value === undefined || i.value === ''));
    if (unanswered.length > 0) {
      alert(`Please answer all required questions: ${unanswered.map(u => u.label).join(', ')}`);
      return;
    }

    setIsSaving(true);
    await checklistService.updateStatus(selectedChecklist.id, 'Submitted');
    await checklistService.updateChecklist(selectedChecklist.id, { items: selectedChecklist.items });
    setIsSaving(false);
    setMode('list');
    fetchChecklists();
  };

  const handleReviewAction = async (status: WorkflowStatus) => {
    if (!selectedChecklist) return;
    setIsSaving(true);
    await checklistService.updateStatus(selectedChecklist.id, status);
    setIsSaving(false);
    setMode('list');
    fetchChecklists();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (mode === 'list') {
    const filteredChecklists = checklists.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.assignedTo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.status.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
      <div className="space-y-8 animate-in fade-in duration-500 pb-20">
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredChecklists.map((c) => (
            <motion.div 
              key={c.id}
              className="bento-card group hover:border-primary/50 transition-all cursor-pointer relative overflow-hidden"
              onClick={() => handleStartChecklist(c)}
            >
              <div className="flex justify-between items-start mb-4">
                <div className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border",
                  c.status === 'Approved' ? "bg-green-50 text-green-700 border-green-100" : 
                  c.status === 'Rejected' ? "bg-red-50 text-red-700 border-red-100" :
                  c.status === 'Submitted' ? "bg-blue-50 text-blue-700 border-blue-100" :
                  "bg-primary/5 text-primary border-primary/10"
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
                <div className="flex items-center gap-2">
                  <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden flex-1 min-w-[60px]">
                    <div 
                      className="bg-primary h-full transition-all duration-1000" 
                      style={{ width: `${(c.items.filter(i => i.value !== undefined).length / c.items.length) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-black text-primary">
                    {Math.round((c.items.filter(i => i.value !== undefined).length / c.items.length) * 100)}%
                  </span>
                </div>
                <ChevronRight className="w-5 h-5 text-outline group-hover:translate-x-1 transition-transform" />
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
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-32 animate-in slide-in-from-bottom duration-500">
      <div className="flex justify-between items-center bg-surface-container shadow-sm p-6 rounded-3xl border border-outline-variant sticky top-4 z-50 backdrop-blur-md bg-opacity-80">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setMode('list')}
            className="p-2 hover:bg-surface rounded-full transition-colors"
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
                className="flex items-center gap-2 px-6 py-3 rounded-xl border border-outline text-sm font-bold hover:bg-surface transition-all uppercase tracking-widest"
              >
                <Save className="w-4 h-4" />
                Draft
              </button>
              <button 
                onClick={handleSubmit}
                disabled={isSaving}
                className="bg-primary hover:brightness-110 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg active:scale-95 text-sm uppercase tracking-widest"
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
                className="flex items-center gap-2 px-6 py-3 rounded-xl border border-red-200 text-red-600 bg-red-50 text-sm font-bold hover:bg-red-100 transition-all uppercase tracking-widest"
              >
                <RotateCcw className="w-4 h-4" />
                Need Rework
              </button>
              <button 
                onClick={() => handleReviewAction('Approved')}
                disabled={isSaving}
                className="bg-green-600 hover:bg-green-700 text-white px-8 py-3 rounded-xl font-black flex items-center gap-2 transition-all shadow-lg active:scale-95 text-sm uppercase tracking-widest"
              >
                <CheckCircle className="w-4 h-4" />
                Approve
              </button>
            </>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {selectedChecklist?.items.map((item, index) => (
          <div key={item.id} className="bento-card group">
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
              
              <div className="flex-1 space-y-4">
                <div>
                  <h4 className="text-lg font-bold text-on-surface leading-tight">
                    {item.label}
                    {item.required && <span className="text-red-500 ml-1">*</span>}
                  </h4>
                  {item.description && <p className="text-sm text-on-surface-variant mt-1">{item.description}</p>}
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
                            "flex-1 px-6 py-4 rounded-xl border-2 font-black transition-all flex items-center justify-center gap-3",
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
                        <div className="relative rounded-xl overflow-hidden group">
                          <img src={item.value} alt="evidence" className="w-full h-auto object-cover max-h-[400px]" />
                          <button 
                            onClick={() => handleUpdateItemValue(item.id, undefined)}
                            className="absolute top-4 right-4 bg-red-500 text-white p-2 rounded-full shadow-lg hover:scale-110 transition-transform"
                          >
                            <ImageIcon className="w-5 h-5" />
                          </button>
                        </div>
                      ) : (
                        <div className="border-2 border-dashed border-outline-variant rounded-2xl py-12 flex flex-col items-center justify-center gap-4 hover:border-primary transition-colors hover:bg-primary/5 cursor-pointer">
                          <ImageIcon className="w-12 h-12 text-outline opacity-30" />
                          <div className="text-center">
                            <p className="text-sm font-bold text-on-surface">Upload Evidence Image</p>
                            <p className="text-[10px] font-bold text-outline uppercase tracking-widest">JPG, PNG up to 10MB</p>
                          </div>
                          <button 
                            className="bg-primary/10 text-primary px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest"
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
          </div>
        ))}
      </div>

      <div className="text-center py-12 border-t border-outline-variant">
        <p className="text-on-surface-variant font-bold text-sm">
          End of protocol. Double check all answers before submission.
        </p>
      </div>
    </div>
  );
}
