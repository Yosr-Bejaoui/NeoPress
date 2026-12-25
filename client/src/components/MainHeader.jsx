import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { Moon, Sun, Bookmark, Search } from 'lucide-react';
import { NeoPressWordmark } from './NeoPressMark';

const NAV_REGIONS = [
  { value: 'all', label: 'Front Page' },
  { value: 'tunisia', label: 'Tunisia' },
  { value: 'world', label: 'World' },
  { value: 'multi', label: 'Multi-Source' },
];

const Header = ({
  savedCount = 0,
  showSavedOnly = false,
  onToggleSaved,
  onLogoClick,
  selectedRegion = 'all',
  multiSourceOnly = false,
  onSelectNav,
  onOpenSearch,
}) => {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const activeNav = showSavedOnly
    ? 'saved'
    : multiSourceOnly
      ? 'multi'
      : selectedRegion || 'all';

  const handleLogo = () => {
    if (onLogoClick) {
      onLogoClick();
    } else {
      navigate('/');
    }
  };

  const handleNav = (value) => {
    if (onSelectNav) {
      onSelectNav(value);
    } else if (value === 'tunisia' || value === 'world') {
      navigate(`/?region=${value}`);
    } else {
      navigate('/');
    }
  };

  return (
    <header className="bg-paper/95 dark:bg-ink-obsidian/95 backdrop-blur-md border-b border-paper-line dark:border-ink-rule sticky top-0 z-40 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-6 h-14 sm:h-16">
          {/* Zone 1: Monogram + optical serif wordmark */}
          <button
            type="button"
            onClick={handleLogo}
            className="inline-flex items-center whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark rounded-sm transition-opacity hover:opacity-90"
            aria-label="NeoPress home"
          >
            <NeoPressWordmark size="header" />
          </button>

          {/* Zone 2: Clean typographic navigation links */}
          <nav
            className="hidden md:flex items-center gap-7 text-[13px] font-medium"
            aria-label="Edition sections"
          >
            {NAV_REGIONS.map((item) => {
              const isActive = activeNav === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => handleNav(item.value)}
                  className={`relative py-5 transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark ${
                    isActive
                      ? 'text-ink dark:text-[#F2EFE9] font-semibold'
                      : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-lapis dark:bg-lapis-dark"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Minimal utility controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="p-2 text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] transition-colors rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark"
                aria-label="Search stories"
                title="Search (/)"
              >
                <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>
            )}

            {onToggleSaved && (
              <button
                type="button"
                onClick={onToggleSaved}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark ${
                  showSavedOnly
                    ? 'text-lapis dark:text-lapis-dark font-semibold'
                    : 'text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9]'
                }`}
                aria-label="View saved articles"
              >
                <Bookmark
                  className={`w-[17px] h-[17px] ${showSavedOnly ? 'fill-current' : ''}`}
                  strokeWidth={1.75}
                />
                <span className="hidden sm:inline">Saved</span>
                {savedCount > 0 && (
                  <span className="tabular-nums text-xs text-ink-muted dark:text-[#9E988E]">
                    {savedCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] transition-colors rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;