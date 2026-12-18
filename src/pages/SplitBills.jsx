import React, { useEffect, useState, useMemo } from 'react';
import {
  Users,
  Plus,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
  Trash2,
  X,
  Scale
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

const CATEGORIES = ['Dining', 'Travel', 'Utilities', 'Entertainment', 'Shopping', 'Groceries', 'Other'];

export default function SplitBills() {
  const { user } = useAuth();
  const { formatCurrency, symbol: CURRENCY_SYMBOL } = useCurrency();

  const [splits, setSplits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('pending'); // 'pending' | 'settled' | 'all'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [settlingSplit, setSettlingSplit] = useState(null);
  const [settleMethod, setSettleMethod] = useState('Online / UPI');
  const [settling, setSettling] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [friendName, setFriendName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [splitWays, setSplitWays] = useState(2); // 2, 3, 4, or 0 for custom
  const [customShare, setCustomShare] = useState('');
  const [direction, setDirection] = useState('owed_to_me'); // 'owed_to_me' | 'i_owe'
  const [category, setCategory] = useState('Dining');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users', user.uid, 'split_bills'));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setSplits(list);
        setLoading(false);
      },
      (err) => {
        console.error('Split bills listener error:', err);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [user]);

  const summary = useMemo(() => {
    const pending = splits.filter((s) => !s.isSettled);
    const owedToMe = pending
      .filter((s) => s.direction === 'owed_to_me')
      .reduce((sum, s) => sum + (Number(s.splitAmount) || 0), 0);
    const iOwe = pending
      .filter((s) => s.direction === 'i_owe')
      .reduce((sum, s) => sum + (Number(s.splitAmount) || 0), 0);
    return {
      owedToMe,
      iOwe,
      netBalance: owedToMe - iOwe,
      pendingCount: pending.length
    };
  }, [splits]);

  const filteredSplits = useMemo(() => {
    if (filterTab === 'pending') return splits.filter((s) => !s.isSettled);
    if (filterTab === 'settled') return splits.filter((s) => s.isSettled);
    return splits;
  }, [splits, filterTab]);

  const computedShare = useMemo(() => {
    const total = parseFloat(totalAmount) || 0;
    if (splitWays === 0) return parseFloat(customShare) || 0;
    return total > 0 ? Math.round((total / splitWays) * 100) / 100 : 0;
  }, [totalAmount, splitWays, customShare]);

  const handleCreateSplit = async (e) => {
    e.preventDefault();
    const totalNum = parseFloat(totalAmount);
    const shareNum = computedShare;
    if (!title.trim() || !friendName.trim() || isNaN(totalNum) || totalNum <= 0 || shareNum <= 0 || !user) {
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, 'users', user.uid, 'split_bills'), {
        title: title.trim(),
        friendName: friendName.trim(),
        totalAmount: totalNum,
        splitAmount: shareNum,
        direction,
        category,
        isSettled: false,
        settledAt: null,
        paymentMethod: null,
        createdAt: serverTimestamp()
      });
      setIsModalOpen(false);
      setTitle('');
      setFriendName('');
      setTotalAmount('');
      setCustomShare('');
      setSplitWays(2);
    } catch (err) {
      console.error('Error creating split bill:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleSettleUp = async () => {
    if (!settlingSplit || !user || settling) return;
    setSettling(true);
    try {
      const share = Number(settlingSplit.splitAmount) || 0;
      const isReceiving = settlingSplit.direction === 'owed_to_me';

      // Log settlement into Transactions ledger
      await addDoc(collection(db, 'users', user.uid, 'transactions'), {
        userId: user.uid,
        amount: isReceiving ? Math.abs(share) : -Math.abs(share),
        type: isReceiving ? 'income' : 'expense',
        category: settlingSplit.category || 'Other',
        paymentMethod: settleMethod,
        description: isReceiving
          ? `Settled from ${settlingSplit.friendName}: ${settlingSplit.title}`
          : `Paid ${settlingSplit.friendName}: ${settlingSplit.title}`,
        date: Timestamp.fromDate(new Date()),
        createdAt: serverTimestamp(),
        source: 'split_settlement',
        splitBillId: settlingSplit.id
      });

      await updateDoc(doc(db, 'users', user.uid, 'split_bills', settlingSplit.id), {
        isSettled: true,
        settledAt: serverTimestamp(),
        paymentMethod: settleMethod
      });

      setSettlingSplit(null);
    } catch (err) {
      console.error('Error settling split:', err);
    } finally {
      setSettling(false);
    }
  };

  const handleDeleteSplit = async (id) => {
    if (!user) return;
    if (window.confirm('Delete this split bill record?')) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'split_bills', id));
      } catch (err) {
        console.error('Error deleting split:', err);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-3 border-brand-primary border-t-transparent"></div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Loading Split Bills...</p>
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
            Split Bills & Shared IOUs
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-slate-400 font-medium mt-1">
            Split group expenses with friends and settle balances in one click.
          </p>
        </div>
        <Button
          icon={Plus}
          onClick={() => setIsModalOpen(true)}
          className="rounded-xl shadow-md shadow-blue-100 dark:shadow-none text-xs sm:text-sm font-bold"
        >
          New Split Bill
        </Button>
      </div>

      {/* Summary Cards */}
      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <StaggerItem>
          <MotionCard className="hover:border-emerald-200 dark:hover:border-emerald-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                <ArrowDownLeft size={20} />
              </div>
              <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Receivable
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">You Are Owed</p>
            <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.owedToMe} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Pending from friends</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-rose-200 dark:hover:border-rose-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-red-50 dark:bg-red-950/60 text-danger dark:text-red-400 rounded-xl flex items-center justify-center">
                <ArrowUpRight size={20} />
              </div>
              <span className="text-danger dark:text-red-400 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Payable
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">You Owe</p>
            <h2 className="text-2xl sm:text-3xl font-black text-danger dark:text-red-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.iOwe} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">To settle with others</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-blue-200 dark:hover:border-blue-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-xl flex items-center justify-center">
                <Scale size={20} />
              </div>
              <span className="text-brand-primary dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                {summary.pendingCount} Open
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Net Split Balance</p>
            <h2
              className={twMerge(
                'text-2xl sm:text-3xl font-black mt-1 whitespace-nowrap',
                summary.netBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-danger dark:text-red-400'
              )}
            >
              <AnimatedNumber value={summary.netBalance} formatter={(v) => formatCurrency(v, { showSign: true })} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Overall position</p>
          </MotionCard>
        </StaggerItem>
      </StaggerContainer>

      {/* Split List Card */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800 mb-4">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">Shared Expenses</h3>
            <p className="text-xs text-gray-400 dark:text-slate-400 font-medium">
              Settling automatically logs the payment into your Transactions ledger
            </p>
          </div>

          <div className="flex items-center bg-gray-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
            {[
              { id: 'pending', label: 'Pending' },
              { id: 'settled', label: 'Settled' },
              { id: 'all', label: 'All' }
            ].map((t) => {
              const isActive = filterTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTab(t.id)}
                  className={twMerge(
                    'relative px-3 py-1.5 text-xs font-bold rounded-lg transition-colors',
                    isActive ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-slate-400'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="splitTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-white dark:bg-slate-700 rounded-lg shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredSplits.length === 0 ? (
          <div className="py-14 text-center">
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Users size={28} />
            </div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">No {filterTab === 'all' ? '' : filterTab} split bills</h3>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Add a shared dinner, trip, or utility bill to keep track of who owes whom.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-slate-800">
            {filteredSplits.map((s) => {
              const isReceiving = s.direction === 'owed_to_me';
              return (
                <div
                  key={s.id}
                  className={twMerge(
                    'py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2 rounded-xl transition-colors hover:bg-gray-50/60 dark:hover:bg-slate-800/40',
                    s.isSettled && 'opacity-65'
                  )}
                >
                  <div className="flex items-start sm:items-center gap-3.5">
                    <div
                      className={twMerge(
                        'w-11 h-11 rounded-2xl flex items-center justify-center shrink-0',
                        s.isSettled
                          ? 'bg-gray-100 dark:bg-slate-800 text-gray-500'
                          : isReceiving
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-50 dark:bg-red-950/60 text-danger dark:text-red-400'
                      )}
                    >
                      {s.isSettled ? <CheckCircle2 size={20} /> : isReceiving ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-gray-900 dark:text-white">{s.title}</h4>
                        <span
                          className={twMerge(
                            'px-2 py-0.5 rounded-lg text-[10px] font-bold border',
                            s.isSettled
                              ? 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                              : isReceiving
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-900/50'
                              : 'bg-red-50 dark:bg-red-950/60 text-danger dark:text-red-400 border-red-200/70 dark:border-red-900/50'
                          )}
                        >
                          {s.isSettled
                            ? `Settled (${s.paymentMethod || 'Done'})`
                            : isReceiving
                            ? `${s.friendName} owes you`
                            : `You owe ${s.friendName}`}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-1">
                        {s.category || 'Shared'} • Total bill: {formatCurrency(s.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-left sm:text-right mr-2">
                      <p
                        className={twMerge(
                          'text-base font-black whitespace-nowrap',
                          s.isSettled
                            ? 'text-gray-500 dark:text-slate-400 line-through'
                            : isReceiving
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-danger dark:text-red-400'
                        )}
                      >
                        {isReceiving ? '+' : '-'}
                        {formatCurrency(s.splitAmount)}
                      </p>
                      <p className="text-[10px] text-gray-400 font-semibold uppercase">Split Share</p>
                    </div>

                    {!s.isSettled && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettlingSplit(s);
                          setSettleMethod('Online / UPI');
                        }}
                        className="px-3 py-2 bg-brand-primary hover:bg-blue-600 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap"
                      >
                        Settle Up
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteSplit(s.id)}
                      className="p-2 text-gray-400 hover:text-danger dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* New Split Bill Modal */}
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
                  <Users size={18} className="text-brand-primary dark:text-blue-400" />
                  <h3 className="text-base font-extrabold text-gray-900 dark:text-white">New Split Bill</h3>
                </div>
                <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreateSplit} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-2 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setDirection('owed_to_me')}
                    className={twMerge(
                      'py-2 text-xs font-bold rounded-lg transition-all',
                      direction === 'owed_to_me'
                        ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-gray-500 dark:text-slate-400'
                    )}
                  >
                    I Paid (They owe me)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirection('i_owe')}
                    className={twMerge(
                      'py-2 text-xs font-bold rounded-lg transition-all',
                      direction === 'i_owe'
                        ? 'bg-white dark:bg-slate-700 text-danger dark:text-red-400 shadow-xs'
                        : 'text-gray-500 dark:text-slate-400'
                    )}
                  >
                    Friend Paid (I owe)
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Description</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Dinner at Barbeque, Goa Cab"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Friend Name</label>
                    <input
                      type="text"
                      required
                      value={friendName}
                      onChange={(e) => setFriendName(e.target.value)}
                      placeholder="e.g., Rahul"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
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
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Total Bill Amount ({CURRENCY_SYMBOL})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    placeholder="1200"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1.5">Split Method</label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { ways: 2, label: '÷ 2 (50%)' },
                      { ways: 3, label: '÷ 3' },
                      { ways: 4, label: '÷ 4' },
                      { ways: 0, label: 'Custom' }
                    ].map((opt) => (
                      <button
                        key={opt.ways}
                        type="button"
                        onClick={() => setSplitWays(opt.ways)}
                        className={twMerge(
                          'py-2 rounded-xl text-xs font-bold border transition-all',
                          splitWays === opt.ways
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {splitWays === 0 ? (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      Share Amount ({CURRENCY_SYMBOL})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={customShare}
                      onChange={(e) => setCustomShare(e.target.value)}
                      placeholder="400"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-700 dark:text-slate-200">
                      {direction === 'owed_to_me' ? `${friendName || 'Friend'} owes you:` : `Your share to pay:`}
                    </span>
                    <span className="text-sm font-black text-brand-primary dark:text-blue-400">
                      {formatCurrency(computedShare)}
                    </span>
                  </div>
                )}

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-brand-primary hover:bg-blue-600 text-white text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Split'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settle Up Modal */}
      <AnimatePresence>
        {settlingSplit && (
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
                <h3 className="text-base font-extrabold text-gray-900 dark:text-white">Settle Split Bill</h3>
                <button type="button" onClick={() => setSettlingSplit(null)} className="p-1 text-gray-400">
                  <X size={18} />
                </button>
              </div>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {settlingSplit.direction === 'owed_to_me'
                  ? `Confirm receiving ${formatCurrency(settlingSplit.splitAmount)} from ${settlingSplit.friendName}?`
                  : `Confirm paying ${formatCurrency(settlingSplit.splitAmount)} to ${settlingSplit.friendName}?`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {['Online / UPI', 'Cash'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSettleMethod(mode)}
                    className={twMerge(
                      'py-2 rounded-xl text-xs font-bold border',
                      settleMethod === mode
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700'
                    )}
                  >
                    {mode === 'Cash' ? '💵 Cash' : '⚡ Online / UPI'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={settling}
                onClick={handleSettleUp}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/20 disabled:opacity-50"
              >
                {settling ? 'Settling...' : 'Confirm & Log Settlement'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

