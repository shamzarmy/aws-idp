import React, { useState } from 'react';
import type { DeployedStack } from '../types';
import { Server, Database, Terminal, Trash2, ExternalLink, RefreshCw, Check, Clock } from 'lucide-react';

interface DeployedStacksListProps {
  stacks: DeployedStack[];
  onSelectStack: (stack: DeployedStack) => void;
  onDestroyStack: (stackId: string) => void;
  onRefresh: () => void;
}

export const DeployedStacksList: React.FC<DeployedStacksListProps> = ({
  stacks,
  onSelectStack,
  onDestroyStack,
  onRefresh,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (e: React.MouseEvent, text: string, id: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <section className="space-y-4 pt-6 border-t border-slate-800">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Server className="h-4 w-4" />
          </span>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Already Deployed Stacks ({stacks.length})
          </h2>
        </div>

        <button
          onClick={onRefresh}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-medium transition-all self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Stacks</span>
        </button>
      </div>

      {stacks.length === 0 ? (
        /* Empty State */
        <div className="p-12 text-center rounded-2xl bg-slate-900/40 border border-dashed border-slate-800">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-950 flex items-center justify-center text-slate-500 mb-3 border border-slate-800">
            <Server className="h-6 w-6" />
          </div>
          <h3 className="font-semibold text-slate-300 text-sm">No Active Stacks Deployed</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            You do not have any active environments running right now. Choose a template above and click "Deploy Stack" to launch one.
          </p>
        </div>
      ) : (
        /* Stacks Grid/List */
        <div className="grid grid-cols-1 gap-4">
          {stacks.map((stack) => {
            const isGolang = stack.templateId === 'golang-server';
            const formattedDate = new Date(stack.createdAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={stack.id}
                onClick={() => onSelectStack(stack)}
                className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 hover:bg-slate-900 transition-all cursor-pointer group shadow-lg"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left info: Name, Template, Status, Badges */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-bold text-base text-white group-hover:text-cyan-300 transition-colors">
                        {stack.name}
                      </h3>

                      {/* Status indicator */}
                      <span className="flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span>{stack.status}</span>
                      </span>

                      {/* Template type badge */}
                      <span
                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md border ${
                          isGolang
                            ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {stack.templateName}
                      </span>
                    </div>

                    {/* Resources Pills */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
                        <Server className="h-3.5 w-3.5 text-cyan-400" />
                        <span className="font-mono text-slate-300">{stack.instanceId || 'i-ec2-dev'}</span>
                        <span className="text-slate-500">({stack.instanceType || 't2.micro'})</span>
                      </div>

                      {stack.publicIp && (
                        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-mono uppercase">IPv4:</span>
                          <span className="font-mono text-cyan-300">{stack.publicIp}</span>
                        </div>
                      )}

                      {isGolang && (
                        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
                          <Database className="h-3.5 w-3.5 text-indigo-400" />
                          <span className="text-indigo-300">PostgreSQL (Port 5432)</span>
                        </div>
                      )}

                      <div className="flex items-center space-x-1 text-slate-500 text-[11px] ml-1">
                        <Clock className="h-3 w-3" />
                        <span>Deployed {formattedDate}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right side actions */}
                  <div className="flex items-center space-x-3 self-end lg:self-center">
                    {/* Quick copy SSH */}
                    <button
                      onClick={(e) => handleCopy(e, stack.sshCommand, stack.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-mono text-slate-300 flex items-center space-x-1.5 transition-all cursor-pointer"
                      title="Copy SSH Command"
                    >
                      {copiedId === stack.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Copied SSH</span>
                        </>
                      ) : (
                        <>
                          <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                          <span>Copy SSH</span>
                        </>
                      )}
                    </button>

                    {/* View Details Button */}
                    <button
                      onClick={() => onSelectStack(stack)}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center space-x-1.5 transition-all cursor-pointer"
                    >
                      <span>Details</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </button>

                    {/* Delete Button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Destroy stack "${stack.name}"?`)) {
                          onDestroyStack(stack.id);
                        }
                      }}
                      className="p-1.5 rounded-lg bg-slate-950 hover:bg-red-950/40 text-slate-500 hover:text-red-400 border border-slate-800 hover:border-red-500/30 transition-all cursor-pointer"
                      title="Destroy Stack"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
