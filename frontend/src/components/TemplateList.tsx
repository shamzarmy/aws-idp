import React, { useState } from 'react';
import type { DeploymentTemplate, DeployedStack } from '../types';
import { TemplateCard } from './TemplateCard';
import { Rocket, Layers } from 'lucide-react';

interface TemplateListProps {
  templates: DeploymentTemplate[];
  selectedTemplate: DeploymentTemplate | null;
  onSelectTemplate: (template: DeploymentTemplate) => void;
  onDeploy: (template: DeploymentTemplate, customName: string) => void;
  deployingTemplateIds: Set<string>;
  deployedStacks: DeployedStack[];
}

export const TemplateList: React.FC<TemplateListProps> = ({
  templates,
  selectedTemplate,
  onSelectTemplate,
  onDeploy,
  deployingTemplateIds,
  deployedStacks,
}) => {
  const [customName, setCustomName] = useState('');

  const deployedTemplateIds = new Set(deployedStacks.map(s => s.templateId));
  const hasReachedStackLimit = deployedStacks.length >= 2;
  const selectedTemplateAlreadyDeployed = selectedTemplate
    ? deployedTemplateIds.has(selectedTemplate.id)
    : false;
  const deploymentBlocked = hasReachedStackLimit || selectedTemplateAlreadyDeployed;
  const selectedTemplateIsDeploying = selectedTemplate
    ? deployingTemplateIds.has(selectedTemplate.id)
    : false;

  const handleDeployClick = () => {
    if (!selectedTemplate || selectedTemplateIsDeploying || deploymentBlocked) return;
    onDeploy(selectedTemplate, customName);
  };

  return (
    <section className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-orange-500/10 text-orange-400 border border-orange-500/20">
              <Layers className="h-4 w-4" />
            </span>
            <h2 className="text-xl font-bold text-white tracking-tight">Available Deployment Templates</h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Choose a standardized infrastructure blueprint to deploy against the MiniStack AWS environment.
          </p>
        </div>

        <div className="text-xs text-slate-400 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800 self-start sm:self-auto">
          Policy: <span className="text-slate-200 font-medium">Max 2 stacks total, 1 per template</span>
        </div>
      </div>

      {/* Grid of 2 Templates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {templates.map((template) => (
          <TemplateCard
            key={template.id}
            template={template}
            isSelected={selectedTemplate?.id === template.id}
            onSelect={onSelectTemplate}
            isAlreadyDeployed={deployedTemplateIds.has(template.id)}
          />
        ))}
      </div>

      {/* Deployment Control & Trigger Box */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex-1 w-full md:w-auto">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Stack Environment Name (Optional)
          </label>
          <div className="relative">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={
                selectedTemplate
                  ? `e.g. ${selectedTemplate.id}-dev-${Math.floor(100 + Math.random() * 900)}`
                  : 'Select a template first...'
              }
              disabled={!selectedTemplate || selectedTemplateIsDeploying || deploymentBlocked}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto self-end">
          {selectedTemplate ? (
            <div className="text-xs text-slate-400 text-right hidden sm:block">
              Selected: <strong className="text-cyan-300">{selectedTemplate.name}</strong>
              <div className="text-[11px] text-slate-500 font-mono">{selectedTemplate.specs.compute}</div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 text-right hidden sm:block italic">
              Please click a template above
            </div>
          )}

          <button
            onClick={handleDeployClick}
            disabled={!selectedTemplate || selectedTemplateIsDeploying || deploymentBlocked}
            className={`w-full sm:w-auto flex items-center justify-center space-x-2.5 px-6 py-3 rounded-xl font-semibold text-sm transition-all shadow-lg cursor-pointer ${
              !selectedTemplate || selectedTemplateIsDeploying || deploymentBlocked
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
                : 'bg-gradient-to-r from-orange-500 via-amber-500 to-cyan-500 hover:from-orange-400 hover:to-cyan-400 text-slate-950 shadow-orange-500/20 hover:shadow-cyan-500/30'
            }`}
          >
            {selectedTemplateIsDeploying ? (
              <>
                <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                <span>Deploying Stack...</span>
              </>
            ) : (
              <>
                <Rocket className="h-4 w-4 fill-current" />
                <span>
                  {hasReachedStackLimit
                    ? 'Stack Limit Reached'
                    : selectedTemplateAlreadyDeployed
                      ? 'Template Already Deployed'
                      : 'Deploy Stack'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
