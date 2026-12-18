import React, { useEffect, useState, useMemo } from 'react';
import {
  Landmark,
  CreditCard,
  Smartphone,
  Plus,
  ArrowLeftRight,
  Trash2,
  Edit3,
  X,
  Sparkles,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft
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
  AnimatedNumber
} from '../components/common/MotionPrimitives';

const ACCOUNT_TYPES = [
  { id: 'bank', label: 'Bank Account', icon: Landmark, color: '#3b82f6' },
  { id: 'upi_wallet', label: 'UPI / Digital Wallet', icon: Smartphone, color: '#10b981' },
  { id: 'credit_card', label: 'Credit Card', icon: CreditCard, color: '#8b5cf6' }
];

const PRESETS = [
  { name: 'HDFC Savings', type: 'bank', balance: 25000 },
  { name: 'SBI Savings', type: 'bank', balance: 15000 },
  { name: 'UPI Wallet', type: 'upi_wallet', balance: 3000 },
  { name: 'Credit Card', type: 'credit_card', balance: 0 }
];

export default function Accounts() {
  const { user } = useAuth();
  const { formatCurrency, symbol: CURRENCY_SYMBOL } = useCurrency();

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('bank');
  const [balance, setBalance] = useState('');
  const [last4, setLast4] = useState('');
  const [saving, setSaving] = useState(false);

  // Transfer Modal
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferring, setTransferring] = useState(false);

  // Quick Adjust Modal
  const [adjustAcc, setAdjustAcc] = useState(null);
  const [adjustMode, setAdjustMode] = useState('add'); // 'add' | 'sub'
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users', user.uid, 'accounts'));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setAccounts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error('Accounts listener error:', err);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [user]);

  const summary = useMemo(() => {
    const bankAndUpi = accounts
      .filter((a) => a.type !== 'credit_card')
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const cardBalances = accounts
      .filter((a) => a.type === 'credit_card')
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);
    return {
      bankAndUpi,
      cardBalances,
      totalAccounts: accounts.length,
      netDigital: bankAndUpi - cardBalances
    };
  }, [accounts]);

  const openAddModal = () => {
    setEditingAcc(null);
    setName('');
    setType('bank');
    setBalance('');
    setLast4('');
    setIsModalOpen(true);
  };

  const openEditModal = (acc) => {
    setEditingAcc(acc);
    setName(acc.name || '');
    setType(acc.type || 'bank');
    setBalance(String(acc.balance ?? 0));
    setLast4(acc.last4 || '');
    setIsModalOpen(true);
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    const balNum = parseFloat(balance) || 0;
    if (!name.trim() || !user) return;

    const typeMeta = ACCOUNT_TYPES.find((t) => t.id === type) || ACCOUNT_TYPES[0];
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        balance: balNum,
        last4: last4.trim().slice(-4),
        color: typeMeta.color,
        updatedAt: serverTimestamp()
      };

      if (editingAcc) {
        await updateDoc(doc(db, 'users', user.uid, 'accounts', editingAcc.id), payload);
      } else {
        await addDoc(collection(db, 'users', user.uid, 'accounts'), {
          ...payload,
          createdAt: serverTimestamp()
        });
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving account:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    const amt = parseFloat(transferAmount);
    if (!fromId || !toId || fromId === toId || isNaN(amt) || amt <= 0 || !user) return;

    const fromAcc = accounts.find((a) => a.id === fromId);
    const toAcc = accounts.find((a) => a.id === toId);
    if (!fromAcc || !toAcc) return;

    setTransferring(true);
    try {
      await Promise.all([
        updateDoc(doc(db, 'users', user.uid, 'accounts', fromAcc.id), {
          balance: (Number(fromAcc.balance) || 0) - amt,
          updatedAt: serverTimestamp()
        }),
        updateDoc(doc(db, 'users', user.uid, 'accounts', toAcc.id), {
          balance: (Number(toAcc.balance) || 0) + (toAcc.type === 'credit_card' ? -amt : amt),
          updatedAt: serverTimestamp()
        })
      ]);
      setIsTransferOpen(false);
      setTransferAmount('');
    } catch (err) {
      console.error('Transfer error:', err);
    } finally {
      setTransferring(false);
    }
  };

  const handleQuickAdjust = async (e) => {
    e.preventDefault();
    const amt = parseFloat(adjustAmount);
    if (!adjustAcc || isNaN(amt) || amt <= 0 || !user) return;

    setAdjusting(true);
    try {
      const curr = Number(adjustAcc.balance) || 0;
      const next = adjustMode === 'add' ? curr + amt : curr - amt;
      await updateDoc(doc(db, 'users', user.uid, 'accounts', adjustAcc.id), {
        balance: next,
        updatedAt: serverTimestamp()
      });
      setAdjustAcc(null);
      setAdjustAmount('');
    } catch (err) {
      console.error('Adjust error:', err);
    } finally {
      setAdjusting(false);
    }
  };

  const handleDeleteAccount = async (id) => {
    if (!user) return;
    if (window.confirm('Remove this account?')) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'accounts', id));
      } catch (err) {
        console.error('Delete account error:', err);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-3 border-brand-primary border-t-transparent"></div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Loading Accounts...</p>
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
            Bank & Card Accounts
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-slate-400 font-medium mt-1">
            Keep separate balances for your bank accounts, UPI wallets, and credit cards.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {accounts.length >= 2 && (
            <Button
              variant="secondary"
              icon={ArrowLeftRight}
              onClick={() => {
                setFromId(accounts[0].id);
                setToId(accounts[1].id);
                setTransferAmount('');
                setIsTransferOpen(true);
              }}
              className="rounded-xl text-xs sm:text-sm font-bold shadow-sm"
            >
              Transfer
            </Button>
          )}
          <Button
            icon={Plus}
            onClick={openAddModal}
            className="rounded-xl shadow-md shadow-blue-100 dark:shadow-none text-xs sm:text-sm font-bold"
          >
            Add Account
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <StaggerItem>
          <MotionCard className="hover:border-blue-200 dark:hover:border-blue-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-xl flex items-center justify-center">
                <Wallet size={20} />
              </div>
              <span className="text-brand-primary dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                {summary.totalAccounts} Accounts
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Net Digital Balance</p>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.netDigital} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Bank + UPI minus Card dues</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-emerald-200 dark:hover:border-emerald-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                <Landmark size={20} />
              </div>
              <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Liquid
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Bank & UPI Balance</p>
            <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.bankAndUpi} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Available funds</p>
          </MotionCard>
        </StaggerItem>

        <StaggerItem>
          <MotionCard className="hover:border-purple-200 dark:hover:border-purple-900/50 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="w-11 h-11 bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-xl flex items-center justify-center">
                <CreditCard size={20} />
              </div>
              <span className="text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                Cards
              </span>
            </div>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Credit Card Dues</p>
            <h2 className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 mt-1 whitespace-nowrap">
              <AnimatedNumber value={summary.cardBalances} formatter={formatCurrency} />
            </h2>
            <p className="text-[11px] text-gray-400 mt-1 font-medium">Tracked card balances</p>
          </MotionCard>
        </StaggerItem>
      </StaggerContainer>

      {/* Accounts Grid */}
      {accounts.length === 0 ? (
        <Card className="py-16 text-center">
          <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Landmark size={30} />
          </div>
          <h3 className="text-base font-bold text-gray-900 dark:text-white">No accounts added yet</h3>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Add your HDFC, SBI, UPI wallet, or credit cards to track balances separately.
          </p>
          <Button onClick={openAddModal} icon={Plus} className="mt-4 rounded-xl text-xs font-bold">
            Add First Account
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {accounts.map((acc) => {
            const typeMeta = ACCOUNT_TYPES.find((t) => t.id === acc.type) || ACCOUNT_TYPES[0];
            const Icon = typeMeta.icon;
            const isCard = acc.type === 'credit_card';

            return (
              <MotionCard key={acc.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${acc.color || typeMeta.color}18`, color: acc.color || typeMeta.color }}
                      >
                        <Icon size={20} />
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-gray-900 dark:text-white leading-tight">{acc.name}</h3>
                        <p className="text-[11px] text-gray-400 font-semibold mt-0.5">
                          {typeMeta.label} {acc.last4 ? `• •••• ${acc.last4}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(acc)}
                        className="p-1.5 text-gray-400 hover:text-gray-800 dark:hover:text-white rounded-lg"
                        title="Edit"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAccount(acc.id)}
                        className="p-1.5 text-gray-400 hover:text-danger dark:hover:text-red-400 rounded-lg"
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      {isCard ? 'Current Due / Spent' : 'Available Balance'}
                    </p>
                    <p className="text-2xl font-black text-gray-900 dark:text-white mt-0.5 whitespace-nowrap">
                      {formatCurrency(acc.balance)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-gray-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustAcc(acc);
                      setAdjustMode('add');
                      setAdjustAmount('');
                    }}
                    className="py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <ArrowUpRight size={13} /> {isCard ? '+ Charge' : '+ Deposit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustAcc(acc);
                      setAdjustMode('sub');
                      setAdjustAmount('');
                    }}
                    className="py-2 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <ArrowDownLeft size={13} /> {isCard ? '- Pay Bill' : '- Spend'}
                  </button>
                </div>
              </MotionCard>
            );
          })}
        </div>
      )}

      {/* Add / Edit Account Modal */}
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
                  <Landmark size={18} className="text-brand-primary dark:text-blue-400" />
                  <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                    {editingAcc ? 'Edit Account' : 'Add Account'}
                  </h3>
                </div>
                <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 text-gray-400">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveAccount} className="p-6 space-y-4">
                {!editingAcc && (
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Sparkles size={11} className="text-brand-primary" /> Quick Presets
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESETS.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          onClick={() => {
                            setName(p.name);
                            setType(p.type);
                            setBalance(String(p.balance));
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-gray-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-gray-700 dark:text-slate-200 rounded-lg"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Account Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., HDFC Savings, ICICI Credit Card"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1.5">Account Type</label>
                  <div className="grid grid-cols-3 gap-2">
                    {ACCOUNT_TYPES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setType(t.id)}
                        className={twMerge(
                          'py-2 px-2 rounded-xl text-[11px] font-bold border transition-all',
                          type === t.id
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700'
                        )}
                      >
                        {t.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                      {type === 'credit_card' ? `Current Due (${CURRENCY_SYMBOL})` : `Balance (${CURRENCY_SYMBOL})`}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={balance}
                      onChange={(e) => setBalance(e.target.value)}
                      placeholder="25000"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Last 4 Digits (Opt.)</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={last4}
                      onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
                      placeholder="4821"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                </div>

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
                    {saving ? 'Saving...' : editingAcc ? 'Update' : 'Save Account'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Transfer Modal */}
      <AnimatePresence>
        {isTransferOpen && (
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
                <h3 className="text-base font-extrabold text-gray-900 dark:text-white">Transfer Between Accounts</h3>
                <button type="button" onClick={() => setIsTransferOpen(false)} className="p-1 text-gray-400">
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleTransfer} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">From</label>
                  <select
                    value={fromId}
                    onChange={(e) => setFromId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">To</label>
                  <select
                    value={toId}
                    onChange={(e) => setToId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-900 dark:text-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Amount ({CURRENCY_SYMBOL})</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="2000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={transferring || fromId === toId}
                  className="w-full py-2.5 rounded-xl bg-brand-primary hover:bg-blue-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {transferring ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Adjust Modal */}
      <AnimatePresence>
        {adjustAcc && (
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
                  {adjustMode === 'add' ? 'Add to' : 'Deduct from'} {adjustAcc.name}
                </h3>
                <button type="button" onClick={() => setAdjustAcc(null)} className="p-1 text-gray-400">
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleQuickAdjust} className="space-y-4">
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  autoFocus
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder={`Amount (${CURRENCY_SYMBOL})`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-base font-black text-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={adjusting}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {adjusting ? 'Updating...' : 'Update Balance'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

