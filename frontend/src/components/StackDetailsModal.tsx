import React, { useState } from 'react';
import type { DeployedStack } from '../types';
import { X, Copy, Check, Terminal, Database, Server, AlertTriangle } from 'lucide-react';

interface StackDetailsModalProps {
  stack: DeployedStack | null;
  onClose: () => void;
  onDestroy: (stackId: string) => void;
}

export const StackDetailsModal: React.FC<StackDetailsModalProps> = ({
  stack,
  onClose,
  onDestroy,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'connection' | 'resources' | 'logs'>('connection');

  if (!stack) return null;

  const handleCopy = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <Server className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold text-white">{stack.name}</h3>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  {stack.status}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{stack.templateName} • {stack.region}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 px-6 bg-slate-950/30 text-xs font-medium">
          <button
            onClick={() => setActiveTab('connection')}
            className={`py-3 px-4 border-b-2 transition-all cursor-pointer ${
              activeTab === 'connection'
                ? 'border-cyan-500 text-cyan-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Connection & Endpoints
          </button>
          <button
            onClick={() => setActiveTab('resources')}
            className={`py-3 px-4 border-b-2 transition-all cursor-pointer ${
              activeTab === 'resources'
                ? 'border-cyan-500 text-cyan-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Resources & Topology ({stack.resources.length})
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`py-3 px-4 border-b-2 transition-all cursor-pointer ${
              activeTab === 'logs'
                ? 'border-cyan-500 text-cyan-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Terraform Logs
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {activeTab === 'connection' && (
            <div className="space-y-4">
              {/* SSH Command */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1.5 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                    <span>SSH Terminal Access</span>
                  </span>
                  <span className="text-[10px] text-slate-500">EC2 Default User: ec2-user</span>
                </label>
                <div className="relative group">
                  <pre className="p-3 bg-slate-950 border border-slate-800 rounded-xl font-mono text-cyan-300 text-xs overflow-x-auto select-all">
                    {stack.sshCommand}
                  </pre>
                  <button
                    onClick={() => handleCopy(stack.sshCommand, 'ssh')}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                    title="Copy to clipboard"
                  >
                    {copiedField === 'ssh' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* PostgreSQL Connection String (if Golang server) */}
              {stack.dbConnectionString && (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1.5 flex items-center justify-between">
                    <span className="flex items-center space-x-1.5">
                      <Database className="h-3.5 w-3.5 text-indigo-400" />
                      <span>PostgreSQL Database Connection URI</span>
                    </span>
                    <span className="text-[10px] text-slate-500">Port 5432 / DB: mydb</span>
                  </label>
                  <div className="relative group">
                    <pre className="p-3 bg-slate-950 border border-slate-800 rounded-xl font-mono text-indigo-300 text-xs overflow-x-auto select-all">
                      {stack.dbConnectionString}
                    </pre>
                    <button
                      onClick={() => handleCopy(stack.dbConnectionString!, 'db')}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                      title="Copy to clipboard"
                    >
                      {copiedField === 'db' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Network IP & Specs Table */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Public IPv4</span>
                  <span className="font-mono text-slate-200 font-medium">{stack.publicIp || '54.214.180.92'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Private IPv4</span>
                  <span className="font-mono text-slate-200 font-medium">{stack.privateIp || '10.0.4.118'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Instance ID</span>
                  <span className="font-mono text-slate-200 font-medium truncate block">{stack.instanceId || 'i-04fa38c829e1'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Workspace ID</span>
                  <span className="font-mono text-slate-200 font-medium">{stack.workspaceId}</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'resources' && (
            <div className="space-y-3">
              {stack.resources.map((res) => (
                <div key={res.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-cyan-400">
                      {res.type.includes('EC2') ? <Server className="h-4 w-4" /> : <Database className="h-4 w-4 text-indigo-400" />}
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-200">{res.name}</h4>
                      <p className="text-[11px] text-slate-400">{res.type} • Endpoint: {res.endpoint || 'Internal'}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {res.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 font-mono text-xs text-slate-300 space-y-1.5">
              {stack.logs && stack.logs.length > 0 ? (
                stack.logs.map((log, i) => (
                  <div key={i} className="flex items-start space-x-2">
                    <span className="text-slate-600 select-none">{i + 1}</span>
                    <span className={log.includes('error') ? 'text-red-400' : 'text-emerald-300/90'}>
                      {log}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-slate-500 italic">No provisioning logs recorded for this stack.</div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <button
            onClick={() => {
              if (confirm(`Are you sure you want to destroy ${stack.name}?`)) {
                onDestroy(stack.id);
                onClose();
              }
            }}
            className="px-4 py-2 rounded-xl bg-red-950/40 hover:bg-red-900/60 text-red-400 border border-red-500/30 transition-all font-medium text-xs flex items-center space-x-2 cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Destroy Stack</span>
          </button>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
