import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Newspaper,
  Rss,
  Inbox,
  Users,
  Archive,
  ChevronDown,
  ExternalLink,
  Moon,
  Sun,
  LogOut,
  X
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { NeoPressWordmark } from './NeoPressMark';

const PRIMARY_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'stories', label: 'Stories', icon: Newspaper },
  { id: 'sources', label: 'Sources', icon: Rss },
  { id: 'messages', label: 'Messages', icon: Inbox },
  { id: 'admins', label: 'Team', icon: Users }
];

const ARCHIVE_ITEMS = [
  { id: 'articles', label: 'Legacy articles' },
  { id: 'analytics', label: 'Legacy analytics' },
  { id: 'generate', label: 'Draft generator' }
];

const isArchiveView = (view) =>
  ['legacy', 'articles', 'analytics', 'generate'].includes(view);

const AdminSidebar = ({
  currentView,
  onSelectView,
  currentUser,
  onLogout,
  unreadCount = 0,
  mobileOpen = false,
  onCloseMobile
}) => {
  const { theme, toggleTheme } = useTheme();
  const [archiveOpen, setArchiveOpen] = useState(() => isArchiveView(currentView));

  useEffect(() => {
    if (isArchiveView(currentView)) {
      setArchiveOpen(true);
    }
  }, [currentView]);

  const handleNav = (id) => {
    onSelectView(id);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-paper-tint dark:bg-ink-band border-r border-paper-line dark:border-ink-rule">
      {/* Brand header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-paper-line dark:border-ink-rule shrink-0">
        <button
          type="button"
          onClick={() => handleNav('overview')}
          className="flex flex-col items-start text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark rounded-sm"
          aria-label="NeoPress Newsroom Overview"
        >
          <NeoPressWordmark size="header" className="!text-[1.45rem]" />
          <span className="text-[11px] font-medium text-ink-muted dark:text-[#9E988E] leading-none mt-1">
            Newsroom
          </span>
        </button>

        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 text-ink-muted hover:text-ink dark:hover:text-[#F2EFE9] rounded-sm"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto flex flex-col justify-between" aria-label="Newsroom navigation">
        <div className="space-y-1">
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              currentView === item.id ||
              (item.id === 'overview' && currentView === 'dashboard');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-[13.5px] rounded-sm transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark ${
                  active
                    ? 'bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] font-semibold border border-paper-line dark:border-ink-rule'
                    : 'text-ink-soft dark:text-[#B8B2A8] hover:text-ink dark:hover:text-[#F2EFE9] hover:bg-paper-card/60 dark:hover:bg-ink-charcoal/60 border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={16}
                    strokeWidth={active ? 2 : 1.75}
                    className={
                      active
                        ? 'text-lapis dark:text-lapis-dark shrink-0'
                        : 'text-ink-muted dark:text-[#9E988E] shrink-0'
                    }
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'messages' && unreadCount > 0 && (
                  <span className="text-[11px] font-semibold tabular-nums text-lapis dark:text-lapis-dark shrink-0">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tucked-away archive tools */}
        <div className="pt-4 mt-6 border-t border-paper-line/80 dark:border-ink-rule/80">
          <button
            type="button"
            onClick={() => setArchiveOpen((prev) => !prev)}
            aria-expanded={archiveOpen}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9] transition-colors rounded-sm whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2">
              <Archive size={14} strokeWidth={1.75} />
              Archive tools
            </span>
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              className={`transition-transform duration-150 ${archiveOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {archiveOpen && (
            <div className="mt-1 space-y-0.5 pl-6">
              {ARCHIVE_ITEMS.map((sub) => {
                const subActive =
                  currentView === sub.id ||
                  (currentView === 'legacy' && sub.id === 'articles');
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleNav(sub.id)}
                    className={`w-full text-left px-2.5 py-1.5 text-[12.5px] rounded-sm transition-colors whitespace-nowrap ${
                      subActive
                        ? 'text-ink dark:text-[#F2EFE9] font-semibold bg-paper-card dark:bg-ink-charcoal'
                        : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* Bottom account & utility rail */}
      <div className="p-3 border-t border-paper-line dark:border-ink-rule space-y-2 shrink-0">
        {currentUser && (
          <div className="px-2.5 py-1.5 min-w-0">
            <p className="text-[13px] font-semibold text-ink dark:text-[#F2EFE9] truncate">
              {currentUser.fullName || 'Administrator'}
            </p>
            {currentUser.email && (
              <p className="text-[11px] text-ink-muted dark:text-[#9E988E] truncate">
                {currentUser.email}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-0.5 text-[12.5px]">
          <Link
            to="/"
            className="flex items-center gap-2.5 px-2.5 py-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark hover:bg-paper-card/60 dark:hover:bg-ink-charcoal/60 rounded-sm transition-colors whitespace-nowrap"
          >
            <ExternalLink size={14} strokeWidth={1.75} />
            View live site
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-2.5 px-2.5 py-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] hover:bg-paper-card/60 dark:hover:bg-ink-charcoal/60 rounded-sm transition-colors text-left whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <Sun size={14} strokeWidth={1.75} />
            ) : (
              <Moon size={14} strokeWidth={1.75} />
            )}
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (onCloseMobile) onCloseMobile();
              if (onLogout) onLogout();
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-red-700 dark:hover:text-red-400 hover:bg-paper-card/60 dark:hover:bg-ink-charcoal/60 rounded-sm transition-colors text-left whitespace-nowrap"
          >
            <LogOut size={14} strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed left sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Newsroom menu">
          <div
            className="fixed inset-0 bg-ink-obsidian/55 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

export default AdminSidebar;
