import { useEffect, useState } from 'react';
import type { User, DeploymentTemplate, DeployedStack } from './types';
import { AuthService, StackService } from './services/api';
import { DEPLOYMENT_TEMPLATES } from './data/templates';
import { Navbar } from './components/Navbar';
import { Login } from './components/Login';
import { TemplateList } from './components/TemplateList';
import { DeployedStacksList } from './components/DeployedStacksList';
import { StackDetailsModal } from './components/StackDetailsModal';
import { Cloud, Shield, CheckCircle2, AlertCircle, Sparkles, Loader2 } from 'lucide-react';

export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(() => AuthService.getCurrentUser());
  const [stacks, setStacks] = useState<DeployedStack[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<DeploymentTemplate | null>(DEPLOYMENT_TEMPLATES[0]);
  
  const [deploymentsInProgress, setDeploymentsInProgress] = useState<
    Array<{ template: DeploymentTemplate; step: string; progress: number }>
  >([]);

  // Stack details modal state
  const [selectedStackDetails, setSelectedStackDetails] = useState<DeployedStack | null>(null);
  const [deletingStackId, setDeletingStackId] = useState<string | null>(null);

  // Toast notification state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!currentUser) return;
    StackService.getStacks()
      .then(setStacks)
      .catch(() => showToast('Unable to load deployed stacks.', 'error'));
  }, [currentUser]);

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    showToast(`Welcome back, ${user.name}! Connected to AWS MiniStack.`, 'success');
  };

  const handleLogout = async () => {
    await AuthService.logout();
    setCurrentUser(null);
    setStacks([]);
    setSelectedStackDetails(null);
  };

  const handleDeploy = async (template: DeploymentTemplate, customName: string) => {
    const updateProgress = (step: string, progress: number) => {
      setDeploymentsInProgress((current) => {
        const existing = current.find((deployment) => deployment.template.id === template.id);
        const next = { template, step, progress };
        return existing
          ? current.map((deployment) => deployment.template.id === template.id ? next : deployment)
          : [...current, next];
      });
    };
    updateProgress('Preparing deployment request...', 5);

    try {
      const newStack = await StackService.deployStack(template, customName, (step, progress) => {
        updateProgress(step, progress);
      });

      setStacks((current) => [newStack, ...current.filter((stack) => stack.id !== newStack.id)]);
      const completedStack = await StackService.waitForStack(newStack.id, (step, progress) => {
        updateProgress(step, progress);
      });
      setStacks((current) => [completedStack, ...current.filter((stack) => stack.id !== completedStack.id)]);
      showToast(`Successfully deployed "${completedStack.name}" to MiniStack!`, 'success');
    } catch (err) {
      showToast(`Deployment failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setDeploymentsInProgress((current) =>
        current.filter((deployment) => deployment.template.id !== template.id),
      );
    }
  };

  const handleDestroyStack = async (stackId: string) => {
    if (deletingStackId) return;
    setDeletingStackId(stackId);
    try {
      await StackService.deleteStack(stackId);
      setStacks((current) => current.filter((stack) => stack.id !== stackId));
      showToast('Stack destroyed and resources released.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to destroy stack.', 'error');
    } finally {
      setDeletingStackId(null);
    }
  };

  const handleRefresh = async () => {
    try {
      setStacks(await StackService.getStacks());
      showToast('Refreshed active stack status from MiniStack.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to refresh stacks.', 'error');
    }
  };

  if (!currentUser) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Navigation Header */}
      <Navbar
        user={currentUser}
        onLogout={handleLogout}
        stackCount={stacks.length}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* User Account / Environment Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-slate-950 border border-slate-800 p-6 sm:p-8 shadow-2xl">
          <div className="absolute top-0 right-0 -mt-8 -mr-8 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 -mb-8 w-64 h-64 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center space-x-2.5">
                <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-xs font-semibold">
                  <Shield className="h-3.5 w-3.5" />
                  <span>Developer Account: <strong className="font-mono">{currentUser.username}</strong></span>
                </div>
                <span className="text-xs text-slate-500">•</span>
                <span className="text-xs text-slate-400 font-mono">Region: us-east-1 (MiniStack)</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Self-Service Cloud Environment Dashboard
              </h1>
              <p className="text-sm text-slate-400 max-w-2xl">
                Provision isolated AWS development stacks on demand. Select one of the available templates below, click deploy, and inspect your running instances with direct SSH & database credentials.
              </p>
            </div>

            {/* Quick Metrics Cards */}
            <div className="grid grid-cols-2 gap-3 shrink-0">
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/80 text-center">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Templates
                </span>
                <span className="text-2xl font-bold text-white mt-0.5 block font-mono">
                  {DEPLOYMENT_TEMPLATES.length} Available
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/80 text-center">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Active Stacks
                </span>
                <span className="text-2xl font-bold text-emerald-400 mt-0.5 block font-mono">
                  {stacks.length} Running
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 1. Templates Section */}
        <TemplateList
          templates={DEPLOYMENT_TEMPLATES}
          selectedTemplate={selectedTemplate}
          onSelectTemplate={setSelectedTemplate}
          onDeploy={handleDeploy}
          deployingTemplateIds={new Set(deploymentsInProgress.map((deployment) => deployment.template.id))}
          deployedStacks={stacks}
        />

        {/* 2. Deployed Stacks Section (Below templates) */}
        <DeployedStacksList
          stacks={stacks}
          onSelectStack={setSelectedStackDetails}
          onDestroyStack={handleDestroyStack}
          onRefresh={handleRefresh}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-6 bg-slate-950 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-2">
            <Cloud className="h-4 w-4 text-orange-400" />
            <span>AWS Internal Developer Platform • Powered by MiniStack AWS Emulator</span>
          </div>
          <div className="flex items-center space-x-4">
            <span>MiniStack: <span className="text-emerald-400 font-mono">:4566</span></span>
            <span>Postgres: <span className="text-cyan-400 font-mono">:5432</span></span>
            <span>Redis: <span className="text-amber-400 font-mono">:6379</span></span>
          </div>
        </div>
      </footer>

      {/* Stack Details & Connection Modal */}
      <StackDetailsModal
        stack={selectedStackDetails}
        onClose={() => setSelectedStackDetails(null)}
        onDestroy={handleDestroyStack}
      />

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed right-6 z-50 ${deploymentsInProgress.length > 0 || deletingStackId ? 'bottom-24' : 'bottom-6'}`}>
          <div
            className={`flex items-center space-x-2.5 px-4 py-3 rounded-xl shadow-2xl border text-xs font-medium backdrop-blur-md ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 text-emerald-200 border-emerald-500/40 shadow-emerald-500/10'
                : toast.type === 'error'
                ? 'bg-red-950/90 text-red-200 border-red-500/40 shadow-red-500/10'
                : 'bg-slate-900/95 text-slate-200 border-slate-700'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />}
            {toast.type === 'info' && <Sparkles className="h-4 w-4 text-cyan-400 shrink-0" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {deploymentsInProgress.length > 0 && (
        <div className={`fixed bottom-6 right-6 z-40 space-y-2 ${deletingStackId ? 'bottom-24' : ''}`}>
          {deploymentsInProgress.map(({ template, step, progress }) => (
            <div key={template.id} className="w-80 rounded-xl border border-cyan-500/30 bg-slate-900/95 p-4 text-slate-200 shadow-2xl shadow-cyan-500/10 backdrop-blur-md" role="status" aria-live="polite">
              <div className="flex items-start gap-3">
                <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-cyan-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-white">Deploying stack</span>
                    <span className="font-mono text-xs text-cyan-300">{progress}%</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-400">{template.name}</p>
                  <p className="mt-3 text-xs text-slate-300">{step}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-700">
                    <div className="h-full rounded-full bg-cyan-400 transition-all duration-500" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {deletingStackId && (
        <div className="fixed bottom-6 right-6 z-40 flex items-center space-x-2.5 px-4 py-3 rounded-xl bg-slate-900/95 text-slate-200 border border-cyan-500/30 shadow-2xl shadow-cyan-500/10 text-xs font-medium backdrop-blur-md">
          <Loader2 className="h-4 w-4 text-cyan-400 animate-spin" />
          <span>Releasing stack resources...</span>
        </div>
      )}
    </div>
  );
}

export default App;
