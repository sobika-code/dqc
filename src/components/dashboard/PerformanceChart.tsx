import React from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { Project } from '@/src/types';

interface PerformanceChartProps {
  projects: Project[];
}

export default function PerformanceChart({ projects }: PerformanceChartProps) {
  const chartData = [
    { name: 'Pending', value: projects.filter(p => p.status === 'Pending').length, color: '#3b82f6' },
    { name: 'Completed', value: projects.filter(p => p.status === 'Completed').length, color: '#10b981' },
    { name: 'Rework', value: projects.filter(p => p.status === 'Rework').length, color: '#f59e0b' },
    { name: 'Overdue', value: projects.filter(p => p.status === 'Overdue').length, color: '#ef4444' },
  ];

  return (
    <div className="bento-card lg:col-span-2">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-xl font-bold text-on-surface">Product Status Visualization</h2>
          <p className="text-sm text-on-surface-variant">Real-time inspection workload distribution</p>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-1.5 rounded-full bg-primary text-white text-xs font-bold shadow-sm">Real-time</button>
        </div>
      </div>
      
      <div className="h-64 mt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#54433a', fontSize: 10, fontWeight: 700 }}
              dy={10}
            />
            <YAxis hide />
            <Tooltip 
              cursor={{ fill: 'transparent' }}
              contentStyle={{ 
                borderRadius: '8px', 
                border: '1px solid #dac2b6',
                boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.05)',
                fontSize: '12px',
                fontWeight: 'bold'
              }}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} barSize={50}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
