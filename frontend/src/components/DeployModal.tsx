import React from 'react';
import type { DeploymentTemplate } from '../types';
import { Rocket, CheckCircle2, Loader2 } from 'lucide-react';

interface DeployModalProps {
  isOpen: boolean;
  template: DeploymentTemplate | null;
  currentStep: string;
  progressPercent: number;
}

export const DeployModal: React.FC<DeployModalProps> = ({
  isOpen,
  template,
  currentStep,
  progressPercent,
}) => {
  if (!isOpen || !template) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 relative overflow-hidden">
        {/* Glowing aura */}
        <div className="absolute top-0 right-0 w-40 h-40 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-center space-x-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-orange-500 to-cyan-500 p-0.5 flex items-center justify-center">
            <div className="h-full w-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Rocket className="h-5 w-5 text-cyan-400 animate-bounce" />
            </div>
          </div>
          <div>
            <h3 className="font-bold text-base text-white">Provisioning Infrastructure</h3>
            <p className="text-xs text-slate-400">{template.name}</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="space-y-2 mb-6">
          <div className="flex justify-between text-xs text-slate-400 font-mono">
            <span>Deploy Progress</span>
            <span className="text-cyan-400 font-bold">{progressPercent}%</span>
          </div>
          <div className="w-full bg-slate-950 rounded-full h-2.5 overflow-hidden p-0.5 border border-slate-800">
            <div
              className="bg-gradient-to-r from-orange-500 via-amber-400 to-cyan-400 h-full rounded-full transition-all duration-300 ease-out shadow-sm"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Live Step Status */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800/80 mb-4 flex items-start space-x-3">
          {progressPercent < 100 ? (
            <Loader2 className="h-5 w-5 text-cyan-400 animate-spin shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <span className="text-[10px] font-mono uppercase text-slate-500 block">Current Action</span>
            <p className="text-xs font-medium text-slate-200">{currentStep}</p>
          </div>
        </div>

        {/* Target Engine Details */}
        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 font-mono">
          <div className="p-2 rounded-lg bg-slate-950/40 border border-slate-800/50">
            Target: <span className="text-slate-200 font-semibold">MiniStack (:4566)</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-950/40 border border-slate-800/50">
            Engine: <span className="text-slate-200 font-semibold">Terraform v1.7+</span>
          </div>
        </div>
      </div>
    </div>
  );
};
