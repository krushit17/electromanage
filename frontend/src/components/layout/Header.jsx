import { Link, useNavigate } from 'react-router-dom';
import { Menu, ShoppingCart, LogOut, UserCheck, Languages } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function Header({ onMenuClick, pageTitle = 'Dashboard' }) {
  const { user, logout } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const toast = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    toast.info('Logged out successfully');
    navigate('/login');
  };

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-lg font-semibold text-slate-900 sm:text-xl">{pageTitle}</h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={toggleLang}
          title="Switch Language (English / ગુજરાતી)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Languages className="h-4 w-4 text-blue-600" />
          <span>{lang === 'en' ? 'EN / ગુજ' : 'ગુજ / EN'}</span>
        </button>

        <Link
          to="/pos"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
        >
          <ShoppingCart className="h-4 w-4" />
          <span className="hidden sm:inline">{t.newBillPos}</span>
          <span className="sm:hidden">{t.posShort}</span>
        </Link>

        <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 md:flex">
          <UserCheck className="h-4 w-4 text-emerald-600" />
          <span>{user?.name || t.shopOwner}</span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          title={t.logout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">{t.logout}</span>
        </button>
      </div>
    </header>
  );
}
