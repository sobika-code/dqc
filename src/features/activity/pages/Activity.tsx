import React, { useEffect, useState } from 'react';
import { activityService } from '@/src/features/activity/services/activityService';
import { Activity } from '@/src/types';
import { Clock, FileText, RefreshCw, Trash2, AlertCircle, ChevronRight, ArrowLeft } from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import BackButton from '@/src/shared/components/ui/BackButton';
import { motion, AnimatePresence } from 'framer-motion';

export default function ActivityView({ onBack }: { onBack?: () => void }) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const fetchActivities = async (isLoadMore = false) => {
    if (isLoadMore) setLoadingMore(true);
    else setLoading(true);

    const result = await activityService.getRecentActivities(20, isLoadMore ? offset : 0);

    if (isLoadMore) {
      setActivities(prev => [...prev, ...result.activities]);
    } else {
      setActivities(result.activities);
    }

    setOffset(result.nextOffset);
    setHasMore(result.activities.length === 20);

    if (isLoadMore) setLoadingMore(false);
    else setLoading(false);
  };

  useEffect(() => {
    fetchActivities();
  }, []);

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'Created': return <FileText className="w-5 h-5" />;
      case 'Updated': return <RefreshCw className="w-5 h-5" />;
      case 'Deleted': return <Trash2 className="w-5 h-5" />;
      case 'Rejected': return <AlertCircle className="w-5 h-5" />;
      default: return <Clock className="w-5 h-5" />;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'Created': return "bg-blue-50 text-blue-600 border-blue-100";
      case 'Updated': return "bg-amber-50 text-amber-600 border-amber-100";
      case 'Deleted': return "bg-red-50 text-red-600 border-red-100";
      case 'Rejected': return "bg-red-50 text-red-600 border-red-100";
      default: return "bg-primary/10 text-primary border-primary/20";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-200 ease-out">
      {onBack && <BackButton onClick={onBack} />}
      <div className="flex justify-between items-end">
        <div className="space-y-1">
          <h1 className="text-3xl font-black text-on-surface tracking-tighter">System Audit Log</h1>
          <p className="text-on-surface-variant font-medium">Traceable record of all enterprise operations</p>
        </div>
      </div>

      <div className="bento-card p-0 overflow-hidden shadow-soft">
        <div className="divide-y divide-outline-variant">
          {activities.length === 0 ? (
            <div className="py-24 text-center">
              <Clock className="w-12 h-12 text-outline mx-auto mb-4 opacity-20" />
              <p className="text-on-surface-variant font-bold">No activity history found</p>
            </div>
          ) : (
            activities.map((activity, index) => (
              <motion.div 
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.03 }}
                key={activity.id} 
                className="px-8 py-6 hover:bg-primary/5 transition-colors group flex items-start gap-6 border-l-4 border-l-transparent hover:border-l-primary"
              >
                <div className={cn(
                  "w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-110",
                  getActionColor(activity.action)
                )}>
                  {getActionIcon(activity.action)}
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex justify-between items-start">
                    <p className="text-sm font-bold text-on-surface">
                      {activity.userName}
                      <span className="font-medium text-on-surface-variant"> {activity.action.toLowerCase()} </span>
                      <span className="text-primary">{activity.targetName}</span>
                    </p>
                    <time className="text-xs text-outline font-bold">
                      {new Date(activity.createdAt).toLocaleString([], { 
                        month: 'short', 
                        day: 'numeric', 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}
                    </time>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-black uppercase tracking-[0.1em] text-outline-variant bg-surface-container py-0.5 px-2 rounded">
                      {activity.type}
                    </span>
                    <span className="text-[10px] text-outline font-bold">
                      ID: {activity.targetId.slice(0, 8)}...
                    </span>
                  </div>
                </div>

                <ChevronRight className="w-5 h-5 text-outline opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
              </motion.div>
            ))
          )}
        </div>

        {hasMore && (
          <div className="p-8 bg-surface-container-low/30 text-center border-t border-outline-variant">
            <button 
              onClick={() => fetchActivities(true)}
              disabled={loadingMore}
              className="px-8 py-3 bg-primary text-white rounded-full font-bold text-xs uppercase tracking-widest hover:brightness-110 disabled:opacity-50 transition-all shadow-md active:scale-95 flex items-center gap-2 mx-auto"
            >
              {loadingMore ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                "Load Older Activity"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
