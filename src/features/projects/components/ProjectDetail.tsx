import React, { useState, useEffect, useMemo } from 'react';
import {
  Folder,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  CheckSquare,
  Trash2,
  Layers,
  Search,
  ExternalLink,
  X,
  Clock,
  PackageSearch,
  Eye,
  FileSpreadsheet
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import { Project, Checklist, ChecklistRecord, IQCInspection } from '@/src/types';
import { checklistService } from '@/src/features/checklists/services/checklistService';
import { recordService } from '@/src/features/records/services/recordService';
import { iqcService } from '@/src/features/iqc/services/iqcService';
import Avatar from '@/src/shared/components/ui/Avatar';
import BackButton from '@/src/shared/components/ui/BackButton';

interface ProjectDetailProps {
  project: Project;
  onBack: () => void;
  onEdit?: (project: Project) => void;
  onDelete?: (projectId: string) => void;
  onPageChange?: (page: any) => void;
}

export default function ProjectDetail({
  project,
  onBack,
  onDelete,
  onPageChange
}: ProjectDetailProps) {
  const [iqcInspections, setIqcInspections] = useState<IQCInspection[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [records, setRecords] = useState<ChecklistRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Inspection Filters
  const [searchInspection, setSearchInspection] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Modal to preview an IQC record detail
  const [selectedIQCRecord, setSelectedIQCRecord] = useState<IQCInspection | null>(null);

  useEffect(() => {
    loadProjectData();
  }, [project.id, project.name]);

  const loadProjectData = async () => {
    try {
      setLoading(true);
      const [chkData, recData, allIqc] = await Promise.all([
        checklistService.getChecklists(project.id).catch(() => []),
        recordService.getRecords(project.id).catch(() => []),
        iqcService.getIQCInspections().catch(() => [])
      ]);
      setChecklists(chkData || []);
      setRecords(recData || []);

      // Filter IQC inspections that match this project by id or by name
      const matchedIqc = (allIqc || []).filter(i =>
        i.projectId === project.id ||
        (i.projectName && i.projectName.trim().toLowerCase() === project.name.trim().toLowerCase())
      );
      setIqcInspections(matchedIqc);
    } catch (err) {
      console.error('Error loading project details:', err);
    } finally {
      setLoading(false);
    }
  };

  // Combined inspections list (IQC Inspections + Checklists + Records)
  const combinedInspections = useMemo(() => {
    const list: Array<{
      id: string;
      code: string;
      name: string;
      templateName: string;
      revision?: string;
      inspector: string;
      status: string;
      updatedAt: string;
      type: 'iqc' | 'checklist' | 'record';
      grnNo?: string;
      supplierName?: string;
      componentsCount?: number;
      rawIqc?: IQCInspection;
    }> = [];

    // 1. IQC Inspections
    iqcInspections.forEach(i => {
      list.push({
        id: i.id,
        code: i.inspectionCode || i.id,
        name: i.name || `IQC — ${i.projectName}`,
        templateName: i.templateName || 'IQC Log (General) (PDN)',
        revision: i.templateRevision,
        inspector: i.inspector || 'Inspector',
        status: i.status || 'Draft',
        updatedAt: i.updatedAt || i.createdAt,
        type: 'iqc',
        grnNo: i.grnNo,
        supplierName: i.supplierName,
        componentsCount: i.components?.length || 0,
        rawIqc: i
      });
    });

    // 2. Active Checklists
    checklists.forEach(c => {
      list.push({
        id: c.id,
        code: c.inspectionCode || c.id,
        name: c.name,
        templateName: c.templateName || c.name,
        revision: c.revision,
        inspector: c.assignedTo || 'Unassigned',
        status: c.status,
        updatedAt: c.updatedAt || c.createdAt,
        type: 'checklist'
      });
    });

    // 3. Inspection Records
    records.forEach(r => {
      list.push({
        id: r.id,
        code: r.inspectionCode || r.id,
        name: r.templateName,
        templateName: r.templateName,
        revision: r.revision,
        inspector: r.completedBy || 'Lead Inspector',
        status: 'Approved',
        updatedAt: r.createdAt,
        type: 'record'
      });
    });

    return list
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .filter(item => {
        const matchesSearch =
          item.name.toLowerCase().includes(searchInspection.toLowerCase()) ||
          item.code.toLowerCase().includes(searchInspection.toLowerCase()) ||
          item.inspector.toLowerCase().includes(searchInspection.toLowerCase()) ||
          (item.grnNo && item.grnNo.toLowerCase().includes(searchInspection.toLowerCase())) ||
          (item.supplierName && item.supplierName.toLowerCase().includes(searchInspection.toLowerCase()));

        if (!matchesSearch) return false;
        if (statusFilter !== 'All') {
          return item.status.toLowerCase() === statusFilter.toLowerCase();
        }
        return true;
      });
  }, [iqcInspections, checklists, records, searchInspection, statusFilter]);

  // KPI Calculations across all project inspections
  const totalInspections = iqcInspections.length + checklists.length + records.length;

  const approvedCount =
    iqcInspections.filter(i => i.status === 'Approved' || i.status === 'Completed').length +
    records.length;

  const inProgressCount =
    iqcInspections.filter(i => i.status === 'Draft' || i.status === 'Submitted').length +
    checklists.filter(c => c.status === 'Draft' || c.status === 'Review' || c.status === 'Submitted').length;

  const reworkCount =
    iqcInspections.filter(i => i.status === 'Rework' || i.status === 'Rejected').length +
    checklists.filter(c => c.status === 'Rework' || c.status === 'Rejected').length;

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'Approved':
      case 'Completed':
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20';
      case 'Submitted':
        return 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20';
      case 'Rework':
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20';
      case 'Rejected':
        return 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20';
      default:
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20';
    }
  };

  return (
    <div className="space-y-7 pb-16 animate-in fade-in slide-in-from-right-4 duration-200 ease-out">
      {/* Navigation Breadcrumb */}
      <div className="flex items-center justify-between">
        <BackButton onClick={onBack} />

        <div className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
          <span>Projects</span>
          <span>/</span>
          <span className="text-on-surface-variant/80">{project.division}</span>
          <span>/</span>
          <span className="text-primary font-bold">{project.name}</span>
        </div>
      </div>

      {/* Project Hero / Header Card (Clean Folder Representation) */}
      <div className="bg-surface-container-lowest border border-outline-variant/70 rounded-2xl p-6 sm:p-7 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-xs">
              <Folder className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/60 text-[10px] font-bold uppercase tracking-wider">
                  {project.division}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface text-[10px] font-mono font-bold border border-outline-variant/60">
                  {project.version}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
                {project.name}
              </h1>
            </div>
          </div>

          {onDelete && (
            <button
              onClick={() => onDelete(project.id)}
              className="self-start sm:self-auto p-2.5 rounded-xl border border-outline-variant/60 hover:border-rose-500/30 hover:bg-rose-500/10 text-on-surface-variant hover:text-rose-600 transition-all cursor-pointer shadow-2xs"
              title="Delete Project Folder"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Total Inspections */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-soft">
          <div className="flex items-center justify-between text-on-surface-variant mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Inspections</span>
            <span className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface">{totalInspections}</h3>
          <p className="text-[11px] text-on-surface-variant font-medium mt-1">Lifecycle checklist runs</p>
        </div>

        {/* 2. Approved / Passed */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-soft">
          <div className="flex items-center justify-between text-on-surface-variant mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Approved / Passed</span>
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400">{approvedCount}</h3>
          <p className="text-[11px] text-on-surface-variant font-medium mt-1">Verified audit records</p>
        </div>

        {/* 3. In-Progress Runs */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-soft">
          <div className="flex items-center justify-between text-on-surface-variant mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">In-Progress Runs</span>
            <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600 border border-blue-500/20">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface">{inProgressCount}</h3>
          <p className="text-[11px] text-on-surface-variant font-medium mt-1">Active field drafts</p>
        </div>

        {/* 4. Rework / Rejected */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-soft">
          <div className="flex items-center justify-between text-on-surface-variant mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Rework / Rejected</span>
            <span className={cn(
              "p-2 rounded-xl border",
              reworkCount > 0 ? "bg-rose-500/10 text-rose-600 border-rose-500/20" : "bg-surface-container text-on-surface-variant border-outline-variant/40"
            )}>
              <RotateCcw className="w-4 h-4" />
            </span>
          </div>
          <h3 className={cn(
            "text-2xl sm:text-3xl font-extrabold",
            reworkCount > 0 ? "text-rose-600" : "text-on-surface"
          )}>
            {reworkCount}
          </h3>
          <p className="text-[11px] text-on-surface-variant font-medium mt-1">Action items flagged</p>
        </div>
      </div>

      {/* Main Content: Inspection Records Master List */}
      <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl shadow-soft overflow-hidden">
        {/* Table Controls & Filter Bar */}
        <div className="p-4 sm:p-5 border-b border-outline-variant/60 bg-surface-container-low/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-on-surface">Inspection Records</h3>
              <p className="text-[11px] text-on-surface-variant font-medium">Master list of IQC and quality inspection records under {project.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-on-surface-variant/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by code, inspector, GRN..."
                value={searchInspection}
                onChange={(e) => setSearchInspection(e.target.value)}
                className="pl-9 pr-8 py-2 bg-surface-container-lowest border border-outline-variant/80 rounded-xl text-xs font-semibold text-on-surface outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all w-full placeholder:text-on-surface-variant/50 shadow-2xs"
              />
              {searchInspection && (
                <button
                  onClick={() => setSearchInspection('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2 bg-surface-container-lowest border border-outline-variant/80 rounded-xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer shadow-2xs"
            >
              <option value="All">All Status</option>
              <option value="Draft">Draft</option>
              <option value="Submitted">Submitted</option>
              <option value="Approved">Approved</option>
              <option value="Rework">Rework</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* Project Inspections Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-surface-container-low/70 border-b border-outline-variant/80 text-[11px] font-bold text-on-surface-variant uppercase tracking-wider select-none">
                <th className="py-3.5 pl-6 pr-3 w-16 text-center">Sl. No.</th>
                <th className="py-3.5 px-6 min-w-[280px]">Inspection Details</th>
                <th className="py-3.5 px-6 min-w-[180px]">Inspector</th>
                <th className="py-3.5 px-6 min-w-[140px]">Status</th>
                <th className="py-3.5 px-6 min-w-[130px]">Date</th>
                <th className="py-3.5 pl-4 pr-6 w-32 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 pl-6 pr-3 text-center">
                      <div className="w-7 h-7 mx-auto rounded-md bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-4 w-40 rounded bg-surface-container-high mb-1.5" />
                      <div className="h-3 w-24 rounded bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-4 w-28 rounded bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-6 w-20 rounded-full bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-4 w-20 rounded bg-surface-container-high" />
                    </td>
                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="h-8 w-16 rounded-lg bg-surface-container-high ml-auto" />
                    </td>
                  </tr>
                ))
              ) : combinedInspections.length > 0 ? (
                combinedInspections.map((item, index) => {
                  return (
                    <tr
                      key={item.id}
                      className="group hover:bg-surface-container-low/50 transition-colors duration-150"
                    >
                      {/* Sl No */}
                      <td className="py-4 pl-6 pr-3 text-center align-middle">
                        <span className="inline-flex items-center justify-center font-mono text-xs font-bold text-on-surface-variant/80 bg-surface-container/70 border border-outline-variant/60 rounded-md w-7 h-7 shadow-2xs select-none">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                      </td>

                      {/* Details */}
                      <td className="py-4 px-6 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                            {item.type === 'iqc' ? (
                              <PackageSearch className="w-4 h-4" />
                            ) : (
                              <CheckSquare className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                                {item.name}
                              </p>
                              {item.type === 'iqc' && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20 text-[9px] font-bold uppercase tracking-wider">
                                  IQC
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-mono font-bold text-primary bg-primary/5 px-1.5 py-0.2 rounded border border-primary/15">
                                {item.code}
                              </span>
                              {item.grnNo && (
                                <span className="text-[10px] font-mono text-on-surface-variant font-medium">
                                  GRN: {item.grnNo}
                                </span>
                              )}
                              {item.componentsCount !== undefined && item.componentsCount > 0 && (
                                <span className="text-[10px] text-on-surface-variant font-semibold">
                                  • {item.componentsCount} {item.componentsCount === 1 ? 'part' : 'parts'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Inspector */}
                      <td className="py-4 px-6 align-middle">
                        <div className="flex items-center gap-2">
                          <Avatar name={item.inspector} size="sm" />
                          <span className="text-xs font-bold text-on-surface">{item.inspector}</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-6 align-middle">
                        <span className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border",
                          getStatusBadgeClass(item.status)
                        )}>
                          <span className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            item.status === 'Approved' || item.status === 'Completed' ? 'bg-emerald-500' :
                            item.status === 'Submitted' ? 'bg-indigo-500' :
                            item.status === 'Rework' ? 'bg-amber-500' :
                            item.status === 'Rejected' ? 'bg-rose-500' : 'bg-blue-500'
                          )} />
                          <span>{item.status}</span>
                        </span>
                      </td>

                      {/* Date */}
                      <td className="py-4 px-6 align-middle text-xs font-medium text-on-surface-variant">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </td>

                      {/* Actions */}
                      <td className="py-4 pl-4 pr-6 align-middle text-right">
                        {item.type === 'iqc' && item.rawIqc ? (
                          <button
                            onClick={() => setSelectedIQCRecord(item.rawIqc || null)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-bold text-primary hover:bg-primary/10 hover:border-primary/30 transition-all cursor-pointer shadow-2xs"
                            title="View IQC Record Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              if (onPageChange) {
                                onPageChange(item.type === 'record' ? 'Records' : 'Checklists');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-bold text-primary hover:bg-primary/10 hover:border-primary/30 transition-all cursor-pointer shadow-2xs"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-16 px-6 text-center">
                    <div className="max-w-sm mx-auto flex flex-col items-center justify-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant flex items-center justify-center text-on-surface-variant/60 shadow-xs">
                        <CheckSquare className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-on-surface">No inspection records found</h4>
                      <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                        There are currently no inspection records recorded under this project folder.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* IQC Record Preview Modal */}
      {selectedIQCRecord && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest border border-outline-variant/80 w-full max-w-4xl rounded-2xl shadow-overlay overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[88vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-outline-variant/80 flex justify-between items-center bg-surface-container-low/50">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <PackageSearch className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-on-surface">
                      {selectedIQCRecord.inspectionCode}
                    </h3>
                    <span className={cn(
                      "px-2.5 py-0.5 rounded-full text-xs font-bold border",
                      getStatusBadgeClass(selectedIQCRecord.status)
                    )}>
                      {selectedIQCRecord.status}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant font-medium">
                    Project: <strong className="text-on-surface">{selectedIQCRecord.projectName}</strong>
                    {selectedIQCRecord.grnNo && ` · GRN: ${selectedIQCRecord.grnNo}`}
                    {selectedIQCRecord.supplierName && ` · Supplier: ${selectedIQCRecord.supplierName}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedIQCRecord(null)}
                className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Components Inspection Table */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="border border-outline-variant/70 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-container-low/70 border-b border-outline-variant/70 text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                      <th className="py-2.5 pl-4 pr-2 w-12 text-center">Sl.</th>
                      <th className="py-2.5 px-3">Item Code</th>
                      <th className="py-2.5 px-3 min-w-[160px]">Component</th>
                      <th className="py-2.5 px-3 text-right">Rec. Qty</th>
                      <th className="py-2.5 px-3 text-right text-emerald-600">Acc. Qty</th>
                      <th className="py-2.5 px-3 text-right text-rose-600">Rej. Qty</th>
                      <th className="py-2.5 px-3 text-right text-amber-600">Rework Qty</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pr-4 pl-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/50">
                    {selectedIQCRecord.components && selectedIQCRecord.components.length > 0 ? (
                      selectedIQCRecord.components.map((c, i) => (
                        <tr key={c.id || i} className="hover:bg-surface-container-low/40">
                          <td className="py-2.5 pl-4 pr-2 text-center font-mono font-bold text-on-surface-variant">
                            {c.slNo || i + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-primary">
                            {c.itemCode || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-on-surface">
                            {c.componentName || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">
                            {c.receivedQty ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600">
                            {c.acceptedQty ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600">
                            {c.rejectedQty ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600">
                            {c.reworkQty ?? '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                              c.disposition === 'Accepted' ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' :
                              c.disposition === 'Rejected' ? 'bg-rose-500/10 text-rose-700 border-rose-500/20' :
                              c.disposition === 'Partially Accepted' ? 'bg-amber-500/10 text-amber-700 border-amber-500/20' :
                              'bg-surface-container text-on-surface-variant border-outline-variant/60'
                            )}>
                              {c.disposition || 'Pending'}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 pl-3 text-on-surface-variant max-w-[200px] truncate">
                            {c.remarks || '—'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-on-surface-variant font-medium">
                          No line item component details recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 bg-surface-container-low/50 border-t border-outline-variant/80 flex items-center justify-between">
              <p className="text-xs text-on-surface-variant font-medium">
                Inspector: <strong className="text-on-surface">{selectedIQCRecord.inspector}</strong> · Date: {selectedIQCRecord.inspectionDate || new Date(selectedIQCRecord.createdAt).toLocaleDateString()}
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSelectedIQCRecord(null)}
                  className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-bold uppercase tracking-wider hover:bg-surface-container transition-all cursor-pointer"
                >
                  Close
                </button>
                {onPageChange && (
                  <button
                    onClick={() => {
                      setSelectedIQCRecord(null);
                      onPageChange('IQCActive');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-wider shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                  >
                    <span>Open in IQC Hub</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
