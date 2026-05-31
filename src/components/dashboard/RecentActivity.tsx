import React, { useEffect, useState } from 'react';
import { Check, Clock, ChevronRight, AlertCircle, RefreshCw, Trash2, FileText } from 'lucide-react';
import { activityService } from '@/src/services/activityService';
import { Activity } from '@/src/types';
import { cn } from '@/src/lib/utils';

interface RecentActivityProps {
  onViewAll?: () => void;
}

export default function RecentActivity({ onViewAll }: RecentActivityProps) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchActivities = async () => {
      setLoading(true);
      const { activities: data } = await activityService.getRecentActivities(8);
      setActivities(data);
      setLoading(false);
    };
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
      case 'Created': return "bg-blue-50 text-blue-600";
      case 'Updated': return "bg-amber-50 text-amber-600";
      case 'Deleted': return "bg-red-50 text-red-600";
      case 'Rejected': return "bg-red-50 text-red-600";
      default: return "bg-primary/10 text-primary";
    }
  };

  const formatRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="bento-card overflow-hidden flex flex-col p-0 shadow-soft">
      <div className="p-6 border-b border-outline-variant bg-surface-container-low/30">
        <h2 className="text-xl font-bold text-on-surface">Recent Activity</h2>
        <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest mt-1 opacity-70">Enterprise Operations Log</p>
      </div>
      
      <div className="flex-1 overflow-y-auto divide-y divide-outline-variant min-h-[300px]">
        {loading ? (
          <div className="flex items-center justify-center h-full py-12">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-12 px-8 text-center text-outline">
            <Clock className="w-10 h-10 mb-4 opacity-20" />
            <p className="text-sm font-medium">No activity recorded yet</p>
          </div>
        ) : (
          activities.map((activity) => (
            <div key={activity.id} className="p-4 hover:bg-primary/5 transition-colors cursor-pointer group flex items-start gap-4">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                getActionColor(activity.action)
              )}>
                {getActionIcon(activity.action)}
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                  <p className="text-sm font-bold text-on-surface truncate">
                    {activity.userName} <span className="font-medium text-on-surface-variant whitespace-pre"> {activity.action.toLowerCase()} </span> {activity.targetName}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] text-outline font-bold uppercase tracking-wider">
                    {activity.type} • {formatRelativeTime(activity.createdAt)}
                  </span>
                </div>
              </div>
              
              <ChevronRight className="w-4 h-4 text-outline group-hover:text-primary transition-colors opacity-0 group-hover:opacity-100" />
            </div>
          ))
        )}
      </div>
      
      <button 
        onClick={onViewAll}
        className="w-full p-4 text-center text-[10px] font-black text-primary hover:bg-primary/5 transition-colors border-t border-outline-variant uppercase tracking-[0.2em]"
      >
        View All Activity
      </button>
    </div>
  );
}
