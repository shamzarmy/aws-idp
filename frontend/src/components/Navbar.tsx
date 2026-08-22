import React from 'react';
import type { User } from '../types';
import { Cloud, Server, LogOut, Activity } from 'lucide-react';

interface NavbarProps {
  user: User;
  onLogout: () => void;
  stackCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({ user, onLogout, stackCount }) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo and Platform Name */}
        <div className="flex items-center space-x-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-cyan-500 p-0.5 flex items-center justify-center shadow-lg shadow-orange-500/20">
            <div className="h-full w-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Cloud className="h-5 w-5 text-orange-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-base tracking-tight text-white">AWS-IDP</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-400 border border-orange-500/20">
                MiniStack Cloud
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">Internal Developer Platform</p>
          </div>
        </div>

        {/* Center Stats */}
        <div className="hidden md:flex items-center space-x-6 text-xs text-slate-300">
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
            <Activity className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
            <span className="text-slate-400">MiniStack Gateway:</span>
            <span className="font-medium text-emerald-400">Online (:4566)</span>
          </div>

          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
            <Server className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-slate-400">Active Stacks:</span>
            <span className="font-semibold text-white">{stackCount}</span>
          </div>
        </div>

        {/* User Profile & Logout */}
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-3 bg-slate-900/90 py-1.5 px-3 rounded-full border border-slate-800">
            <div className="h-7 w-7 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 flex items-center justify-center text-xs font-bold text-white shadow-inner">
              {user.username.charAt(0).toUpperCase()}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-medium text-slate-200 leading-none">{user.name}</p>
              <p className="text-[10px] text-slate-400 font-mono leading-tight">@{user.username}</p>
            </div>
          </div>

          <button
            onClick={onLogout}
            title="Sign out of IDP"
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-red-950/40 text-slate-300 hover:text-red-400 border border-slate-800 hover:border-red-500/40 transition-all text-xs font-medium cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
};
