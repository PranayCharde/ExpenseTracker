import React, { useEffect, useState, useMemo } from 'react';
import {
  PiggyBank,
  Plus,
  Target,
  Calendar,
  Trash2,
  Edit3,
  X,
  CheckCircle2,
  Sparkles,
  TrendingUp,
  ArrowUpRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { twMerge } from 'tailwind-merge';
import {
  collection,
  query,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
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
  AnimatedNumber,
  AnimatedProgressBar
} from '../components/common/MotionPrimitives';

const GOAL_CATEGORIES = [
  { label: 'Emergency', color: '#ef4444' },
  { label: 'Travel', color: '#3b82f6' },
  { label: 'Gadget', color: '#8b5cf6' },
  { label: 'Vehicle', color: '#f59e0b' },
  { label: 'Education', color: '#10b981' },
  { label: 'Home', color: '#06b6d4' },
  { label: 'Other', color: '#64748b' }
];

const QUICK_PRESETS = [
  { title: 'Emergency Fund', category: 'Emergency', targetAmount: 100000 },
  { title: 'Goa / Vacation Trip', category: 'Travel', targetAmount: 25000 },
  { title: 'New Laptop / Phone', category: 'Gadget', targetAmount: 65000 },
  { title: 'Bike / Car Downpayment', category: 'Vehicle', targetAmount: 50000 }
];

export default function SavingsGoals() {
  const { user } = useAuth();
  const { formatCurrency, symbol: CURRENCY_SYMBOL } = useCurrency();

  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add / Edit Goal Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('0');
  const [category, setCategory] = useState('Emergency');
  const [deadline, setDeadline] = useState('');
  const [saving, setSaving] = useState(false);

  // Add Funds Modal
  const [fundingGoal, setFundingGoal] = useState(null);
  const [fundAmount, setFundAmount] = useState('');
  const [funding, setFunding] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users', user.uid, 'savings_goals'));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setGoals(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error('Savings goals listener error:', err);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [user]);

  const summary = useMemo(() => {
    const totalSaved = goals.reduce((s, g) => s + (Number(g.savedAmount) || 0), 0);
    const totalTarget = goals.reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);
    const overallPercent = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;
    const completedCount = goals.filter(
      (g) => (Number(g.savedAmount) || 0) >= (Number(g.targetAmount) || 1)
    ).length;
    return { totalSaved, totalTarget, overallPercent, completedCount };
  }, [goals]);

  const openAddModal = () => {
    setEditingGoal(null);
    setTitle('');
    setTargetAmount('');
    setSavedAmount('0');
    setCategory('Emergency');
    setDeadline('');
    setIsModalOpen(true);
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);
    setTitle(goal.title || '');
    setTargetAmount(String(goal.targetAmount || ''));
    setSavedAmount(String(goal.savedAmount || 0));
    setCategory(goal.category || 'Emergency');
    setDeadline(goal.deadline || '');
    setIsModalOpen(true);
  };

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    const targetNum = parseFloat(targetAmount);
    const savedNum = Math.max(0, parseFloat(savedAmount) || 0);
    if (!title.trim() || isNaN(targetNum) || targetNum <= 0 || !user) return;

    const catColor = GOAL_CATEGORIES.find((c) => c.label === category)?.color || '#3b82f6';
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        targetAmount: targetNum,
        savedAmount: savedNum,
        category,
        color: catColor,
        deadline: deadline || null,
        updatedAt: serverTimestamp()
      };

      if (editingGoal) {
        await updateDoc(doc(db, 'users', user.uid, 'savings_goals', editingGoal.id), payload);
      } else {
        await addDoc(collection(db, 'users', user.uid, 'savings_goals'), {
          ...payload,
          createdAt: serverTimestamp()
        });
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving savings goal:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleAddFunds = async (e) => {
    e.preventDefault();
    const addNum = parseFloat(fundAmount);
    if (!fundingGoal || isNaN(addNum) || addNum <= 0 || !user) return;

    setFunding(true);
    try {
      const nextSaved = (Number(fundingGoal.savedAmount) || 0) + addNum;
      await updateDoc(doc(db, 'users', user.uid, 'savings_goals', fundingGoal.id), {
        savedAmount: nextSaved,
        updatedAt: serverTimestamp()
      });
      setFundingGoal(null);
      setFundAmount('');
    } catch (err) {
      console.error('Error adding funds:', err);
    } finally {
      setFunding(false);
    }
  };

  const handleDeleteGoal = async (id) => {
    if (!user) return;
    if (window.confirm('Delete this savings goal?')) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savings_goals', id));
      } catch (err) {
        console.error('Error deleting goal:', err);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-3 border-brand-primary border-t-transparent"></div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Loading Goals...</p>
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
            Savings Goals & Sinking Funds
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-slate-400 font-medium mt-1">
            Set targets for emergencies, trips, or big purchases and watch your progress grow.
          </p>
        </div>
        <Button
          icon={Plus}
          onClick={openAddModal}
          className="rounded-xl shadow-md shadow-blue-100 dark:shadow-none text-xs sm:text-sm font-bold"
        >
          New Savings Goal
        </Button>
      </div>

      {/* Summary Cards */}
      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <StaggerItem>
          <MotionCard className="hover:border-emerald-200 dark:hover:border-emerald-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                <PiggyBank size={20} />
              </div>
              <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                {goals.length} Goals
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Saved</p>
            <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.totalSaved} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Across all active funds</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-blue-200 dark:hover:border-blue-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-xl flex items-center justify-center">
                <Target size={20} />
              </div>
              <span className="text-brand-primary dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Target
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Combined Target</p>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.totalTarget} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">
              {summary.completedCount} goal{summary.completedCount === 1 ? '' : 's'} reached
            </p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-purple-200 dark:hover:border-purple-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-xl flex items-center justify-center">
                <TrendingUp size={20} />
              </div>
              <span className="text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Progress
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Overall Completion</p>
            <h2 className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.overallPercent} formatter={(v) => `${v.toFixed(1)}%`} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Keep compounding</p>
          </MotionCard>
        </StaggerItem>
      </StaggerContainer>

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <Card className="py-16 text-center">
          <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <PiggyBank size={30} />
          </div>
          <h3 className="text-base font-bold text-gray-900 dark:text-white">No savings goals yet</h3>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Create your first sinking fund for an emergency reserve, vacation, or gadget upgrade.
          </p>
          <Button onClick={openAddModal} icon={Plus} className="mt-4 rounded-xl text-xs font-bold">
            Create First Goal
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {goals.map((goal) => {
            const saved = Number(goal.savedAmount) || 0;
            const target = Number(goal.targetAmount) || 1;
            const percent = Math.min(100, (saved / target) * 100);
            const isComplete = saved >= target;
            const remaining = Math.max(0, target - saved);

            return (
              <MotionCard key={goal.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <span
                        className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md mb-1.5"
                        style={{
                          backgroundColor: `${goal.color || '#3b82f6'}18`,
                          color: goal.color || '#3b82f6'
                        }}
                      >
                        {goal.category || 'Goal'}
                      </span>
                      <h3 className="text-base font-extrabold text-gray-900 dark:text-white leading-snug">
                        {goal.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(goal)}
                        className="p-1.5 text-gray-400 hover:text-gray-800 dark:hover:text-white rounded-lg"
                        title="Edit goal"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(goal.id)}
                        className="p-1.5 text-gray-400 hover:text-danger dark:hover:text-red-400 rounded-lg"
                        title="Delete goal"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between mt-3 mb-2">
                    <div>
                      <p className="text-xl font-black text-gray-900 dark:text-white">
                        {formatCurrency(saved)}
                      </p>
                      <p className="text-[11px] text-gray-400 font-medium">
                        of {formatCurrency(target)} target
                      </p>
                    </div>
                    <span
                      className={twMerge(
                        'text-xs font-black px-2 py-0.5 rounded-lg',
                        isComplete
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                          : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200'
                      )}
                    >
                      {percent.toFixed(0)}%
                    </span>
                  </div>

                  <AnimatedProgressBar
                    percent={percent}
                    className="h-2.5 w-full bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden"
                    barClassName={twMerge(
                      'h-full rounded-full',
                      isComplete ? 'bg-emerald-500' : 'bg-brand-primary'
                    )}
                  />

                  <div className="flex items-center justify-between text-[11px] text-gray-400 dark:text-slate-400 font-medium mt-2.5">
                    {isComplete ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                        <CheckCircle2 size={12} /> Goal Reached!
                      </span>
                    ) : (
                      <span>{formatCurrency(remaining)} left</span>
                    )}
                    {goal.deadline && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={11} /> {goal.deadline}
                      </span>
                    )}
                  </div>
                </div>

                {!isComplete && (
                  <button
                    type="button"
                    onClick={() => {
                      setFundingGoal(goal);
                      setFundAmount('');
                    }}
                    className="mt-4 w-full py-2.5 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ArrowUpRight size={14} />
                    Add Funds
                  </button>
                )}
              </MotionCard>
            );
          })}
        </div>
      )}

      {/* Add / Edit Goal Modal */}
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
                  <PiggyBank size={18} className="text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                    {editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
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

              <form onSubmit={handleSaveGoal} className="p-6 space-y-4">
                {!editingGoal && (
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Sparkles size={11} className="text-emerald-500" /> Quick Presets
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PRESETS.map((p) => (
                        <button
                          key={p.title}
                          type="button"
                          onClick={() => {
                            setTitle(p.title);
                            setCategory(p.category);
                            setTargetAmount(String(p.targetAmount));
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-gray-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-gray-700 dark:text-slate-200 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          {p.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Goal Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Emergency Fund, Goa Trip"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      Target ({CURRENCY_SYMBOL})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={targetAmount}
                      onChange={(e) => setTargetAmount(e.target.value)}
                      placeholder="50000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      Already Saved ({CURRENCY_SYMBOL})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={savedAmount}
                      onChange={(e) => setSavedAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {GOAL_CATEGORIES.map((c) => (
                        <option key={c.label} value={c.label}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Target Date (Optional)</label>
                    <input
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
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
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editingGoal ? 'Update Goal' : 'Create Goal'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Funds Modal */}
      <AnimatePresence>
        {fundingGoal && (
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
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                  Add Funds to {fundingGoal.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setFundingGoal(null)}
                  className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleAddFunds} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Amount to Add ({CURRENCY_SYMBOL})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    autoFocus
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    placeholder="2500"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-base font-black text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="flex gap-2">
                  {[500, 1000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setFundAmount(String(amt))}
                      className="flex-1 py-1.5 rounded-lg bg-gray-100 dark:bg-slate-800 text-xs font-bold text-gray-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-700"
                    >
                      +{CURRENCY_SYMBOL}{amt.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={funding}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/20 disabled:opacity-50"
                >
                  {funding ? 'Updating...' : 'Add to Goal'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

