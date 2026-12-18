import React, { useEffect, useState, useMemo } from 'react';
import {
  Repeat,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  PauseCircle,
  PlayCircle,
  Trash2,
  Edit3,
  X,
  Calendar,
  CreditCard,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';
import {
  collection,
  query,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../hooks/useCurrency';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import {
  StaggerContainer,
  StaggerItem,
  MotionCard,
  AnimatedNumber
} from '../components/common/MotionPrimitives';

const CATEGORIES = [
  'Rent',
  'Utilities',
  'Entertainment',
  'EMI / Loan',
  'Insurance',
  'Education',
  'Transport',
  'Medical',
  'Other'
];

const PAYMENT_MODES = ['Online / UPI', 'Card', 'Net Banking', 'Cash'];

const QUICK_PRESETS = [
  { name: 'House Rent', category: 'Rent', amount: 15000, dueDay: 5 },
  { name: 'Wi-Fi / Broadband', category: 'Utilities', amount: 799, dueDay: 10 },
  { name: 'Netflix', category: 'Entertainment', amount: 649, dueDay: 15 },
  { name: 'Electricity Bill', category: 'Utilities', amount: 1500, dueDay: 12 },
  { name: 'Gym Membership', category: 'Other', amount: 1200, dueDay: 1 },
];

const getMonthlyEquivalent = (amount, frequency) => {
  const num = Number(amount) || 0;
  if (frequency === 'weekly') return num * 4.33;
  if (frequency === 'yearly') return num / 12;
  return num;
};

export default function RecurringBills() {
  const { user } = useAuth();
  const { formatCurrency, symbol: CURRENCY_SYMBOL } = useCurrency();

  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [payingId, setPayingId] = useState(null);

  // Form state
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [frequency, setFrequency] = useState('monthly');
  const [dueDay, setDueDay] = useState('5');
  const [paymentMethod, setPaymentMethod] = useState('Online / UPI');
  const [saving, setSaving] = useState(false);

  const currentMonthKey = format(new Date(), 'yyyy-MM');
  const currentMonthLabel = format(new Date(), 'MMMM yyyy');
  const todayDay = new Date().getDate();

  useEffect(() => {
    if (!user) return;

    const q = query(collection(db, 'users', user.uid, 'recurring_bills'));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setBills(list);
        setLoading(false);
      },
      (err) => {
        console.error('Recurring bills listener error:', err);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [user]);

  const openAddModal = () => {
    setEditingBill(null);
    setName('');
    setAmount('');
    setCategory('Utilities');
    setFrequency('monthly');
    setDueDay('5');
    setPaymentMethod('Online / UPI');
    setIsModalOpen(true);
  };

  const openEditModal = (bill) => {
    setEditingBill(bill);
    setName(bill.name || '');
    setAmount(String(bill.amount || ''));
    setCategory(bill.category || 'Utilities');
    setFrequency(bill.frequency || 'monthly');
    setDueDay(String(bill.dueDay || 1));
    setPaymentMethod(bill.paymentMethod || 'Online / UPI');
    setIsModalOpen(true);
  };

  const applyPreset = (preset) => {
    setName(preset.name);
    setAmount(String(preset.amount));
    setCategory(preset.category);
    setDueDay(String(preset.dueDay));
    setFrequency('monthly');
  };

  const handleSaveBill = async (e) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    const parsedDay = Math.min(31, Math.max(1, parseInt(dueDay, 10) || 1));
    if (!name.trim() || isNaN(numAmount) || numAmount <= 0 || !user) return;

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        amount: numAmount,
        category,
        frequency,
        dueDay: parsedDay,
        paymentMethod,
      };

      if (editingBill) {
        await updateDoc(doc(db, 'users', user.uid, 'recurring_bills', editingBill.id), payload);
      } else {
        await addDoc(collection(db, 'users', user.uid, 'recurring_bills'), {
          ...payload,
          isActive: true,
          lastPaidMonth: null,
          lastPaidAt: null,
          createdAt: serverTimestamp(),
        });
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Failed to save recurring bill:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async (bill) => {
    if (!user || payingId) return;
    setPayingId(bill.id);
    try {
      // 1. Log expense transaction into ledger
      await addDoc(collection(db, 'users', user.uid, 'transactions'), {
        userId: user.uid,
        amount: -Math.abs(Number(bill.amount) || 0),
        type: 'expense',
        category: bill.category || 'Utilities',
        paymentMethod: bill.paymentMethod || 'Online / UPI',
        description: `${bill.name} (Recurring)`,
        date: Timestamp.fromDate(new Date()),
        createdAt: serverTimestamp(),
        source: 'recurring_bill',
        recurringBillId: bill.id,
      });

      // 2. Mark current month as paid
      await updateDoc(doc(db, 'users', user.uid, 'recurring_bills', bill.id), {
        lastPaidMonth: currentMonthKey,
        lastPaidAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Error paying recurring bill:', err);
    } finally {
      setPayingId(null);
    }
  };

  const handleToggleActive = async (bill) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'recurring_bills', bill.id), {
        isActive: bill.isActive === false,
      });
    } catch (err) {
      console.error('Error toggling bill status:', err);
    }
  };

  const handleDeleteBill = async (id) => {
    if (!user) return;
    if (window.confirm('Delete this recurring bill? Past logged transactions will remain in your ledger.')) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'recurring_bills', id));
      } catch (err) {
        console.error('Error deleting bill:', err);
      }
    }
  };

  // Enrich & sort bills
  const enrichedBills = useMemo(() => {
    return bills
      .map((b) => {
        const isActive = b.isActive !== false;
        const isPaidThisMonth = b.lastPaidMonth === currentMonthKey;
        const due = Number(b.dueDay) || 1;
        const daysDiff = due - todayDay;

        let status = 'upcoming';
        if (!isActive) status = 'paused';
        else if (isPaidThisMonth) status = 'paid';
        else if (daysDiff < 0) status = 'overdue';
        else if (daysDiff <= 3) status = 'due_soon';

        return { ...b, isActive, isPaidThisMonth, daysDiff, status };
      })
      .sort((a, b) => {
        const order = { overdue: 0, due_soon: 1, upcoming: 2, paid: 3, paused: 4 };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        return (Number(a.dueDay) || 1) - (Number(b.dueDay) || 1);
      });
  }, [bills, currentMonthKey, todayDay]);

  const summary = useMemo(() => {
    const activeBills = enrichedBills.filter((b) => b.isActive);
    const monthlyCommitment = activeBills.reduce(
      (sum, b) => sum + getMonthlyEquivalent(b.amount, b.frequency),
      0
    );
    const paidThisMonth = activeBills
      .filter((b) => b.isPaidThisMonth)
      .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
    const remainingDue = activeBills
      .filter((b) => !b.isPaidThisMonth)
      .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

    return {
      monthlyCommitment,
      paidThisMonth,
      remainingDue,
      activeCount: activeBills.length,
    };
  }, [enrichedBills]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-3 border-brand-primary border-t-transparent"></div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Loading Subscriptions...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-tight">
            Recurring Bills & Subscriptions
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-slate-400 font-medium mt-1">
            Track fixed monthly bills, EMIs, and subscriptions for <span className="font-semibold text-gray-700 dark:text-slate-200">{currentMonthLabel}</span>.
          </p>
        </div>
        <Button
          icon={Plus}
          onClick={openAddModal}
          className="rounded-xl shadow-md shadow-blue-100 dark:shadow-none text-xs sm:text-sm font-bold"
        >
          Add Recurring Bill
        </Button>
      </div>

      {/* 3 Summary Cards */}
      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <StaggerItem>
          <MotionCard className="hover:border-blue-200 dark:hover:border-blue-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-xl flex items-center justify-center">
                <Repeat size={20} />
              </div>
              <span className="text-brand-primary dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                {summary.activeCount} Active
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Monthly Commitment</p>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.monthlyCommitment} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Estimated fixed spend / mo</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-green-200 dark:hover:border-green-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-green-50 dark:bg-green-950/60 text-green-600 dark:text-green-400 rounded-xl flex items-center justify-center">
                <CheckCircle2 size={20} />
              </div>
              <span className="text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Settled
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Paid This Month</p>
            <h2 className="text-2xl sm:text-3xl font-black text-green-600 dark:text-green-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.paidThisMonth} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Logged to ledger</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-amber-200 dark:hover:border-amber-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center">
                <Clock size={20} />
              </div>
              <span className="text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Pending
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Remaining Due</p>
            <h2 className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.remainingDue} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Due in {currentMonthLabel}</p>
          </MotionCard>
        </StaggerItem>
      </StaggerContainer>

      {/* Bills List */}
      <Card>
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-slate-800 mb-4">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">Scheduled Bills & Subscriptions</h3>
            <p className="text-xs text-gray-400 dark:text-slate-400 font-medium">
              Click &quot;Pay &amp; Log&quot; to record a due bill directly into your Transactions
            </p>
          </div>
        </div>

        {enrichedBills.length === 0 ? (
          <div className="py-14 text-center">
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Repeat size={28} />
            </div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">No recurring bills yet</h3>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Add your rent, Wi-Fi, Netflix, or EMIs so SpendWise tracks your monthly commitments automatically.
            </p>
            <Button onClick={openAddModal} icon={Plus} className="mt-4 rounded-xl text-xs font-bold">
              Add First Recurring Bill
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-slate-800">
            {enrichedBills.map((bill) => {
              const statusBadge = {
                overdue: {
                  label: `Overdue (${Math.abs(bill.daysDiff)}d ago)`,
                  cls: 'bg-red-50 dark:bg-red-950/60 text-danger dark:text-red-400 border-red-200/70 dark:border-red-900/50',
                  icon: AlertCircle
                },
                due_soon: {
                  label: bill.daysDiff === 0 ? 'Due Today' : `Due in ${bill.daysDiff}d`,
                  cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-900/50',
                  icon: Clock
                },
                upcoming: {
                  label: `Due ${bill.dueDay}${['st', 'nd', 'rd'][((bill.dueDay + 90) % 100 - 10) % 10 - 1] || 'th'}`,
                  cls: 'bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 border-blue-200/70 dark:border-blue-900/50',
                  icon: Calendar
                },
                paid: {
                  label: `Paid (${format(new Date(), 'MMM')})`,
                  cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-900/50',
                  icon: CheckCircle2
                },
                paused: {
                  label: 'Paused',
                  cls: 'bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 border-gray-200 dark:border-slate-700',
                  icon: PauseCircle
                }
              }[bill.status];

              const StatusIcon = statusBadge.icon;

              return (
                <div
                  key={bill.id}
                  className={twMerge(
                    'py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2 rounded-xl transition-colors hover:bg-gray-50/60 dark:hover:bg-slate-800/40',
                    !bill.isActive && 'opacity-60'
                  )}
                >
                  <div className="flex items-start sm:items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Repeat size={20} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-gray-900 dark:text-white">{bill.name}</h4>
                        <span className={twMerge('inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border', statusBadge.cls)}>
                          <StatusIcon size={11} />
                          {statusBadge.label}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-1 flex flex-wrap items-center gap-2">
                        <span className="capitalize font-semibold text-gray-700 dark:text-slate-300">{bill.frequency || 'monthly'}</span>
                        <span>•</span>
                        <span>{bill.category}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <CreditCard size={11} /> {bill.paymentMethod || 'Online / UPI'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-left sm:text-right mr-2">
                      <p className="text-base font-black text-gray-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(bill.amount)}
                      </p>
                      <p className="text-[10px] text-gray-400 font-semibold uppercase">
                        / {bill.frequency === 'yearly' ? 'year' : bill.frequency === 'weekly' ? 'week' : 'month'}
                      </p>
                    </div>

                    {bill.isActive && !bill.isPaidThisMonth && (
                      <button
                        type="button"
                        disabled={payingId === bill.id}
                        onClick={() => handleMarkPaid(bill)}
                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap"
                      >
                        {payingId === bill.id ? 'Logging...' : 'Pay & Log'}
                      </button>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(bill)}
                        className="p-2 text-gray-400 hover:text-brand-primary dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        title={bill.isActive ? 'Pause subscription' : 'Resume subscription'}
                      >
                        {bill.isActive ? <PauseCircle size={16} /> : <PlayCircle size={16} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(bill)}
                        className="p-2 text-gray-400 hover:text-gray-800 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        title="Edit bill"
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBill(bill.id)}
                        className="p-2 text-gray-400 hover:text-danger dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                        title="Delete bill"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Add / Edit Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Repeat size={18} className="text-brand-primary dark:text-blue-400" />
                  <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                    {editingBill ? 'Edit Recurring Bill' : 'New Recurring Bill'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-lg"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveBill} className="p-6 space-y-4">
                {!editingBill && (
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Sparkles size={11} className="text-brand-primary" /> Quick Presets
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PRESETS.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          onClick={() => applyPreset(p)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-gray-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-gray-700 dark:text-slate-200 hover:text-brand-primary rounded-lg transition-colors"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Bill / Subscription Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Netflix, House Rent, Car EMI"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Amount ({CURRENCY_SYMBOL})</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="649"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Due Day (1-31)</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      required
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Frequency</label>
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="weekly">Weekly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Payment Mode</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-brand-primary hover:bg-blue-600 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editingBill ? 'Update Bill' : 'Save Bill'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

