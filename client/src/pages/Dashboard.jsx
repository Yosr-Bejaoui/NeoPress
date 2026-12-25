import React, { useState, useCallback, useEffect } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { contactService } from '../services/api';
import AdminSidebar from '../components/AdminSidebar';
import AdminOverviewView from '../components/AdminOverviewView';
import AdminStoriesView from '../components/AdminStoriesView';
import AdminSourcesView from '../components/AdminSourcesView';
import AdminMessagesView from '../components/AdminMessagesView';
import AdminManagement from '../components/AdminManagement';
import ArticlesView from '../components/ArticlesView';
import AnalyticsView from '../components/AnalyticsView';
import ArticleGeneration from '../components/ArticleGeneration';

const VIEW_LABELS = {
  overview: 'Overview',
  dashboard: 'Overview',
  stories: 'Stories',
  sources: 'Sources',
  messages: 'Messages',
  admins: 'Team',
  legacy: 'Legacy articles',
  articles: 'Legacy articles',
  analytics: 'Legacy analytics',
  generate: 'Draft generator'
};

const NeoPressDashboard = ({ currentUser, onLogout }) => {
  const { theme, toggleTheme } = useTheme();
  const [currentView, setCurrentView] = useState('overview');
  const [storyFilter, setStoryFilter] = useState(null);
  const [sourceFilter, setSourceFilter] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    let active = true;
    contactService
      .list('new')
      .then((list) => {
        if (active) setUnreadMessages(list.length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleNavigate = useCallback((view, filter = null) => {
    if (view === 'stories') {
      setStoryFilter(filter || null);
    } else if (view === 'sources') {
      setSourceFilter(filter || null);
    }
    setCurrentView(view);
  }, []);

  const clearStoryFilter = useCallback(() => setStoryFilter(null), []);
  const clearSourceFilter = useCallback(() => setSourceFilter(null), []);

  const handleGenerateArticle = () => setCurrentView('generate');

  const handleArticleGenerated = () => {
    setCurrentView('articles');
    setRefreshTrigger((prev) => prev + 1);
  };

  const renderLegacyArchive = () => {
    const mode = currentView === 'legacy' ? 'articles' : currentView;
    return (
      <div className="space-y-6">
        <div className="pb-5 border-b border-paper-line dark:border-ink-rule">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9]">
            {VIEW_LABELS[mode] || 'Archive tools'}
          </h1>
          <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mt-1">
            Separate from the live RSS pipeline. Retained for manual drafts and historical records.
          </p>
        </div>

        {mode === 'articles' && (
          <ArticlesView
            onGenerateArticle={handleGenerateArticle}
            refreshTrigger={refreshTrigger}
          />
        )}
        {mode === 'analytics' && <AnalyticsView />}
        {mode === 'generate' && (
          <ArticleGeneration
            onBack={() => setCurrentView('articles')}
            onArticleGenerated={handleArticleGenerated}
          />
        )}
      </div>
    );
  };

  const renderCurrentView = () => {
    switch (currentView) {
      case 'overview':
      case 'dashboard':
        return (
          <AdminOverviewView
            onNavigate={handleNavigate}
            unreadMessages={unreadMessages}
          />
        );
      case 'stories':
        return (
          <AdminStoriesView
            initialFilter={storyFilter}
            onConsumeFilter={clearStoryFilter}
          />
        );
      case 'sources':
        return (
          <AdminSourcesView
            initialFilter={sourceFilter}
            onConsumeFilter={clearSourceFilter}
          />
        );
      case 'messages':
        return <AdminMessagesView onUnreadChange={setUnreadMessages} />;
      case 'admins':
        return <AdminManagement currentUser={currentUser} />;
      case 'legacy':
      case 'articles':
      case 'analytics':
      case 'generate':
        return renderLegacyArchive();
      default:
        return (
          <AdminOverviewView
            onNavigate={handleNavigate}
            unreadMessages={unreadMessages}
          />
        );
    }
  };

  const activeLabel = VIEW_LABELS[currentView] || 'Overview';

  return (
    <div className="min-h-screen flex bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] transition-colors">
      <AdminSidebar
        currentView={currentView}
        onSelectView={handleNavigate}
        currentUser={currentUser}
        onLogout={onLogout}
        unreadCount={unreadMessages}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact sticky breadcrumb bar */}
        <header className="sticky top-0 z-30 h-14 bg-paper/95 dark:bg-ink-obsidian/95 backdrop-blur-md border-b border-paper-line dark:border-ink-rule px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] rounded-sm"
            >
              <Menu size={20} strokeWidth={1.75} />
            </button>
            <div className="flex items-center gap-2 text-[13px] min-w-0">
              <span className="text-ink-muted dark:text-[#9E988E] whitespace-nowrap">
                Newsroom
              </span>
              <span className="text-paper-line dark:text-ink-rule" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-ink dark:text-[#F2EFE9] truncate">
                {activeLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="lg:hidden p-2 text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] rounded-sm"
          >
            {theme === 'dark' ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8">
          {renderCurrentView()}
        </main>
      </div>
    </div>
  );
};

export default NeoPressDashboard;
