import React from 'react';
import type { DeploymentTemplate } from '../types';
import { Server, Database, Shield, CheckCircle, Terminal, Code2, Clock, Layers } from 'lucide-react';

interface TemplateCardProps {
  template: DeploymentTemplate;
  isSelected: boolean;
  onSelect: (template: DeploymentTemplate) => void;
  isAlreadyDeployed?: boolean;
}

export const TemplateCard: React.FC<TemplateCardProps> = ({
  template,
  isSelected,
  onSelect,
  isAlreadyDeployed = false,
}) => {
  return (
    <div
      onClick={() => onSelect(template)}
      className={`relative flex flex-col justify-between p-6 rounded-2xl border-2 transition-all duration-200 cursor-pointer overflow-hidden group ${
        isSelected
          ? 'bg-slate-900/95 border-cyan-500 shadow-xl shadow-cyan-500/10 ring-1 ring-cyan-500/50'
          : 'bg-slate-900/50 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80'
      }`}
    >
      {/* Background Accent Pill */}
      {isSelected && (
        <div className="absolute top-0 right-0 transform translate-x-4 -translate-y-4 w-28 h-28 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none" />
      )}

      <div>
        {/* Top Header: Category Badge & Select Indicator */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <span className={`text-[11px] font-semibold tracking-wider uppercase px-2.5 py-1 rounded-full border ${template.badgeColor}`}>
              {template.category}
            </span>
            {isAlreadyDeployed && (
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>Active Stack</span>
              </span>
            )}
          </div>

          <div
            className={`w-6 h-6 rounded-full border flex items-center justify-center transition-all ${
              isSelected
                ? 'bg-cyan-500 border-cyan-400 text-slate-950 scale-110 shadow-md shadow-cyan-500/40'
                : 'border-slate-700 bg-slate-950/60 text-transparent'
            }`}
          >
            <CheckCircle className="w-4 h-4 fill-current" />
          </div>
        </div>

        {/* Title & Icon */}
        <div className="flex items-start space-x-3.5 mb-3">
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-cyan-400 group-hover:scale-105 transition-transform shrink-0 shadow-inner">
            {template.id === 'golang-server' ? (
              <Terminal className="h-6 w-6 text-cyan-400" />
            ) : (
              <Code2 className="h-6 w-6 text-amber-400" />
            )}
          </div>
          <div>
            <h3 className="font-bold text-lg text-white group-hover:text-cyan-300 transition-colors">
              {template.name}
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {template.shortDescription}
            </p>
          </div>
        </div>

        {/* Resources Included Box */}
        <div className="my-4 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
            <Layers className="h-3 w-3 text-cyan-400" />
            <span>Provisioned Infrastructure ({template.resources.length} Components)</span>
          </p>
          <div className="space-y-1.5">
            {template.resources.map((res, idx) => (
              <div key={idx} className="flex items-center text-xs text-slate-300 space-x-2">
                {res.type === 'EC2' && <Server className="h-3.5 w-3.5 text-cyan-400 shrink-0" />}
                {res.type === 'PostgreSQL' && <Database className="h-3.5 w-3.5 text-indigo-400 shrink-0" />}
                {res.type === 'VPC' && <Shield className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                <span className="font-medium text-slate-200">{res.name}:</span>
                <span className="text-slate-400 truncate">{res.details}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Spec Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs mb-4">
          <div className="p-2 rounded-lg bg-slate-950/40 border border-slate-800/60">
            <span className="text-[10px] text-slate-500 uppercase block">Compute</span>
            <span className="font-medium text-slate-200 truncate block">{template.specs.compute}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-950/40 border border-slate-800/60">
            <span className="text-[10px] text-slate-500 uppercase block">Database</span>
            <span className="font-medium text-slate-200 truncate block">{template.specs.database || 'None'}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-950/40 border border-slate-800/60">
            <span className="text-[10px] text-slate-500 uppercase block">Est. Time</span>
            <span className="font-medium text-slate-200 flex items-center space-x-1">
              <Clock className="h-3 w-3 text-cyan-400" />
              <span>{template.specs.deployTime}</span>
            </span>
          </div>
          <div className="p-2 rounded-lg bg-slate-950/40 border border-slate-800/60">
            <span className="text-[10px] text-slate-500 uppercase block">Cost</span>
            <span className="font-medium text-emerald-400">{template.specs.estimatedCost}</span>
          </div>
        </div>
      </div>

      {/* Tags & Action Status */}
      <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {template.tags.map((tag) => (
            <span
              key={tag}
              className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono"
            >
              {tag}
            </span>
          ))}
        </div>
        <div className="text-xs font-semibold text-cyan-400">
          {isSelected ? 'Selected' : 'Click to select'}
        </div>
      </div>
    </div>
  );
};
