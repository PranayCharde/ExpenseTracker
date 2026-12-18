import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Search, 
  Bell, 
  ChevronDown, 
  Menu, 
  Settings as SettingsIcon, 
  LogOut, 
  Moon, 
  Sun, 
  CheckCircle2, 
  ShieldAlert,
  Wallet,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useNavigate } from 'react-router-dom';
import Logo from '../common/Logo';

const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { settings, toggleDarkMode } = useSettings();
  const navigate = useNavigate();

  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [txs, setTxs] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [bills, setBills] = useState([]);

  const profileRef = useRef(null);
  const notificationsRef = useRef(null);

  // Subscribe to live data for proactive budget & bill alerts
  useEffect(() => {
    if (!user) return;
    const unsubTx = onSnapshot(query(collection(db, 'users', user.uid, 'transactions')), (snap) => {
      setTxs(snap.docs.map((d) => d.data()));
    });
    const unsubB = onSnapshot(query(collection(db, 'users', user.uid, 'budgets')), (snap) => {
      setBudgets(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    const unsubR = onSnapshot(query(collection(db, 'users', user.uid, 'recurring_bills')), (snap) => {
      setBills(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => {
      unsubTx();
      unsubB();
      unsubR();
    };
  }, [user]);

  const liveAlerts = useMemo(() => {
    const alerts = [];
    const now = new Date();
    const yr = now.getFullYear();
    const mo = now.getMonth();
    const monthKey = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const todayDay = now.getDate();

    const catSpend = {};
    txs.forEach((t) => {
      if (t.amount >= 0) return;
      const d = t.date?.toDate ? t.date.toDate() : new Date(t.date || t.createdAt);
      if (d && !isNaN(d.getTime()) && d.getFullYear() === yr && d.getMonth() === mo) {
        const cat = t.category || 'Other';
        catSpend[cat] = (catSpend[cat] || 0) + Math.abs(t.amount);
      }
    });

    budgets.forEach((b) => {
      const limit = Number(b.goal || b.limit || b.amount) || 0;
      if (limit <= 0) return;
      const spent = catSpend[b.category] || 0;
      const pct = Math.round((spent / limit) * 100);
      if (pct >= 100) {
        alerts.push({
          id: `b_over_${b.id}`,
          type: 'danger',
          title: `Budget Exceeded: ${b.category}`,
          desc: `Used ${pct}% of your monthly ${b.category} budget.`,
          route: '/budgets'
        });
      } else if (pct >= 80) {
        alerts.push({
          id: `b_warn_${b.id}`,
          type: 'warning',
          title: `Budget Alert: ${b.category}`,
          desc: `Reached ${pct}% of your monthly limit.`,
          route: '/budgets'
        });
      }
    });

    bills.forEach((bill) => {
      if (bill.isActive === false || bill.lastPaidMonth === monthKey) return;
      const diff = (Number(bill.dueDay) || 1) - todayDay;
      if (diff < 0) {
        alerts.push({
          id: `r_over_${bill.id}`,
          type: 'danger',
          title: `Bill Overdue: ${bill.name}`,
          desc: `Was due ${Math.abs(diff)} day(s) ago.`,
          route: '/recurring'
        });
      } else if (diff <= 3) {
        alerts.push({
          id: `r_due_${bill.id}`,
          type: 'warning',
          title: `Upcoming Bill: ${bill.name}`,
          desc: diff === 0 ? 'Due today!' : `Due in ${diff} day(s).`,
          route: '/recurring'
        });
      }
    });

    return alerts;
  }, [txs, budgets, bills]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/transactions?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error("Failed to sign out", err);
    }
  };

  const userDisplayName = user?.displayName || user?.email?.split('@')[0] || 'User';
  const userInitial = userDisplayName.charAt(0).toUpperCase();

  return (
    <nav className="h-18 sm:h-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 flex items-center justify-between px-4 sm:px-6 lg:px-8 sticky top-0 z-30 transition-all">
      {/* Left: Mobile Menu Toggle & Search Bar */}
      <div className="flex items-center gap-3 sm:gap-4 flex-1 max-w-xl">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0"
          aria-label="Open sidebar"
        >
          <Menu size={22} />
        </button>

        <Logo size="sm" showText={false} to="/dashboard" className="lg:hidden shrink-0" />

        <form onSubmit={handleSearchSubmit} className="relative w-full group">
          <Search 
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500 group-focus-within:text-brand-primary dark:group-focus-within:text-blue-400 transition-colors" 
            size={18} 
          />
          <input 
            type="text" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search transactions, categories..." 
            className="w-full bg-gray-50/80 dark:bg-slate-800/80 border border-transparent dark:border-slate-700/60 rounded-xl py-2 pl-10 pr-4 text-xs sm:text-sm text-gray-800 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-200 transition-all"
          />
        </form>
      </div>

      {/* Right: Quick actions, notifications, user avatar */}
      <div className="flex items-center gap-2 sm:gap-4 ml-3">
        {/* Dark Mode Quick Toggle */}
        <button
          onClick={toggleDarkMode}
          title={settings.darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          className="p-2 sm:p-2.5 text-gray-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:text-brand-primary dark:hover:text-blue-400 rounded-xl transition-colors"
        >
          {settings.darkMode ? <Sun size={19} className="text-amber-500" /> : <Moon size={19} />}
        </button>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notificationsRef}>
          <button 
            onClick={() => setNotificationsOpen(prev => !prev)}
            className="p-2 sm:p-2.5 text-gray-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:text-gray-900 dark:hover:text-white rounded-xl relative transition-colors"
            aria-label="View notifications"
          >
            <Bell size={19} />
            {liveAlerts.length > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-danger text-white text-[10px] font-black rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                {liveAlerts.length}
              </span>
            ) : (
              <span className="absolute top-2 right-2 w-2 h-2 bg-brand-primary rounded-full ring-2 ring-white dark:ring-slate-900"></span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-88 max-w-sm bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 p-4 z-50 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800 mb-3">
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">Alerts & Notifications</h4>
                <span className="text-[10px] font-bold bg-blue-50 dark:bg-blue-950 text-brand-primary dark:text-blue-400 px-2 py-0.5 rounded-full uppercase">
                  {liveAlerts.length > 0 ? `${liveAlerts.length} Active` : 'All Clear'}
                </span>
              </div>
              <div className="space-y-2.5 max-h-72 overflow-y-auto no-scrollbar">
                {liveAlerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      navigate(al.route);
                    }}
                    className="w-full text-left flex items-start gap-3 p-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      al.type === 'danger'
                        ? 'bg-red-50 dark:bg-red-950/60 text-danger dark:text-red-400'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                    }`}>
                      {al.type === 'danger' ? <AlertTriangle size={16} /> : <Clock size={16} />}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-white">{al.title}</p>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">{al.desc}</p>
                    </div>
                  </button>
                ))}

                <div className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-green-50 dark:bg-green-950/60 text-green-600 dark:text-green-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 size={16} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-900 dark:text-white">Cloud Sync Active</p>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">Real-time sync with Google Firebase is connected.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="h-6 w-[1px] bg-gray-200 dark:bg-slate-800 hidden sm:block"></div>

        {/* Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button 
            onClick={() => setProfileOpen(prev => !prev)}
            className="flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-slate-800 p-1.5 sm:p-2 rounded-xl transition-all"
            aria-expanded={profileOpen}
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-brand-primary to-indigo-500 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-blue-100 ring-2 ring-blue-50 dark:ring-slate-800">
              {userInitial}
            </div>
            <div className="text-left hidden md:block">
              <h4 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white leading-tight">
                {userDisplayName}
              </h4>
              <p className="text-[10px] text-gray-400 dark:text-slate-400 font-medium truncate max-w-[120px]">
                {user?.email}
              </p>
            </div>
            <ChevronDown size={14} className="text-gray-400 dark:text-slate-400 transition-transform duration-200 hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-56 max-w-xs bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 p-2 z-50 animate-in fade-in zoom-in-95 duration-200">
              <div className="p-3 border-b border-gray-100 dark:border-slate-800 md:hidden">
                <p className="text-xs font-bold text-gray-900 dark:text-white">{userDisplayName}</p>
                <p className="text-[11px] text-gray-400 dark:text-slate-400 truncate">{user?.email}</p>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <SettingsIcon size={16} className="text-gray-400 dark:text-slate-400" />
                  Account Settings
                </button>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800 pt-1">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-danger dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
                >
                  <LogOut size={16} />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;