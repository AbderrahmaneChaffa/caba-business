import { useState } from 'react';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useTheme } from '../../shared/hooks/useTheme';
import { useRTL } from '../../shared/hooks/useRTL';
import { usePWA } from '../../services/pwa/PWAContext';
import { Button } from './Button';
import { ChevronDown, Sun, Moon, Monitor, Globe, Menu, Bell, User, LogOut, Settings, HelpCircle, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';

export function Header() {
  const { user, isAuthenticated, logout, updateProfile } = useAuth();
  const { currentWorkspace, workspaces, switchWorkspace } = useWorkspace();
  const { theme, setTheme, toggleTheme, resolvedTheme } = useTheme();
  const { locale, setLocale } = useRTL();
  const { needRefresh, offlineReady, isOnline } = usePWA();

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [localeMenuOpen, setLocaleMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
  };

  const locales = [
    { code: 'fr', name: 'Français', flag: '🇫🇷' },
    { code: 'ar', name: 'العربية', flag: '🇩🇿' },
    { code: 'en', name: 'English', flag: '🇺🇸' },
  ];

  return (
    <header className="h-16 px-4 sm:px-6 flex items-center justify-between">
      {/* Left Side - Workspace Switcher */}
      <div className="flex items-center gap-4">
        {/* Mobile Menu Button */}
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        {/* Workspace Selector */}
        <div className="relative">
          <Button
            variant="outline"
            size="sm"
            className="w-48 lg:w-56 truncate justify-start gap-2"
            onClick={() => setWorkspaceMenuOpen(!workspaceMenuOpen)}
            aria-haspopup="true"
            aria-expanded={workspaceMenuOpen}
          >
            <div className="flex-1 truncate font-medium">
              {currentWorkspace?.name || 'Sélectionner un espace'}
            </div>
            <ChevronDown className={clsx('h-4 w-4 transition-transform', workspaceMenuOpen && 'rotate-180')} />
          </Button>

          {workspaceMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setWorkspaceMenuOpen(false)} />
              <div className="fixed left-4 top-16 z-50 w-64 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700 shadow-lg py-2 animate-in">
                {workspaces.map((workspace) => (
                  <button
                    key={workspace.id}
                    onClick={() => {
                      switchWorkspace(workspace.id);
                      setWorkspaceMenuOpen(false);
                    }}
                    className={clsx(
                      'w-full px-4 py-2.5 text-left text-sm transition-colors',
                      currentWorkspace?.id === workspace.id
                        ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    )}
                  >
                    {workspace.name}
                  </button>
                ))}
                <hr className="my-2 border-neutral-200 dark:border-neutral-700" />
                <button
                  onClick={() => {
                    setWorkspaceMenuOpen(false);
                    // Navigate to workspace select page
                    window.location.href = '/workspace/select';
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-teal-600 dark:text-teal-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  + Créer un nouvel espace
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right Side - Actions */}
      <div className="flex items-center gap-2">
        {/* Theme Toggle */}
        <div className="relative">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={`Thème actuel: ${resolvedTheme}. Cliquer pour changer.`}
          >
            {resolvedTheme === 'dark' ? (
              <Moon className="h-5 w-5" />
            ) : (
              <Sun className="h-5 w-5" />
            )}
          </Button>

          {themeMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setThemeMenuOpen(false)} />
              <div className="fixed right-4 top-16 z-50 w-40 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700 shadow-lg py-2 animate-in">
                {['light', 'dark', 'system'].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setTheme(t as 'light' | 'dark' | 'system');
                      setThemeMenuOpen(false);
                    }}
                    className={clsx(
                      'w-full px-4 py-2 text-left text-sm transition-colors',
                      theme === t
                        ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    )}
                  >
                    {t === 'light' && '☀️ Clair'}
                    {t === 'dark' && '🌙 Sombre'}
                    {t === 'system' && '💻 Système'}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Locale Selector */}
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            className="hidden sm:flex gap-1"
            onClick={() => setLocaleMenuOpen(!localeMenuOpen)}
            aria-haspopup="true"
            aria-expanded={localeMenuOpen}
          >
            <span>{locales.find(l => l.code === locale)?.flag || '🌐'}</span>
            <span className="font-medium">{locales.find(l => l.code === locale)?.name || locale}</span>
            <ChevronDown className={clsx('h-4 w-4 transition-transform', localeMenuOpen && 'rotate-180')} />
          </Button>

          {localeMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setLocaleMenuOpen(false)} />
              <div className="fixed right-4 top-16 z-50 w-40 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700 shadow-lg py-2 animate-in">
                {locales.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => {
                      setLocale(l.code);
                      setLocaleMenuOpen(false);
                    }}
                    className={clsx(
                      'w-full px-4 py-2 text-left text-sm transition-colors flex items-center gap-2',
                      locale === l.code
                        ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    )}
                  >
                    <span>{l.flag}</span>
                    <span>{l.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Notifications */}
        <Button variant="ghost" size="icon" aria-label="Notifications">
          <Bell className="h-5 w-5" />
        </Button>

        {/* Online Status */}
        <Button
          variant="ghost"
          size="icon"
          disabled
          aria-label={isOnline ? 'En ligne' : 'Hors ligne'}
        >
          <span className={clsx('h-2 w-2 rounded-full', isOnline ? 'bg-profit-500' : 'bg-loss-500')} />
        </Button>

        {/* User Menu */}
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            className="flex items-center gap-2"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            aria-haspopup="true"
            aria-expanded={userMenuOpen}
          >
            <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
              <span className="text-sm font-medium text-teal-700 dark:text-teal-300">
                {user?.first_name?.[0]}{user?.last_name?.[0]}
              </span>
            </div>
            <span className="hidden sm:block text-sm font-medium text-neutral-700 dark:text-neutral-300 truncate max-w-[120px]">
              {user?.first_name} {user?.last_name}
            </span>
            <ChevronDown className={clsx('h-4 w-4 transition-transform', userMenuOpen && 'rotate-180')} />
          </Button>

          {userMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
              <div className="fixed right-4 top-16 z-50 w-56 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700 shadow-lg py-2 animate-in">
                <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-700">
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">
                    {user?.first_name} {user?.last_name}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                    {user?.email}
                  </p>
                </div>

                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    // Navigate to settings
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2"
                >
                  <Settings className="h-4 w-4" />
                  Paramètres
                </button>

                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    // Navigate to help
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2"
                >
                  <HelpCircle className="h-4 w-4" />
                  Aide
                </button>

                <hr className="my-2 border-neutral-200 dark:border-neutral-700" />

                <button
                  onClick={handleLogout}
                  className="w-full px-4 py-2.5 text-left text-sm text-loss-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2"
                >
                  <LogOut className="h-4 w-4" />
                  Déconnexion
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}