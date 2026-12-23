import React, { useState, useEffect } from 'react';
import { ShieldAlert, ShieldCheck, Eye, EyeOff, Lock, AlertTriangle, CheckCircle2, Trash2, KeyRound, Loader2 } from 'lucide-react';
import zxcvbn from 'zxcvbn';
import {
  isDesktopBackendAvailable,
  getPanicStatus,
  setPanicPassword,
  disablePanicPassword,
} from '../services/PanicAuthService';
import { removePanicVault } from '../storage/VaultStore';

const COMMON_WEAK_CODES = new Set(['123456', '1234567', '12345678', '000000', '111111', 'password', 'admin1']);

export default function PanicPasswordManager({
  userId = 'default',
  isPanicMode = false,
  sessionToken = null,
  onVerifyMasterPassword,
  onReinitializeDecoyVault,
  t,
  language,
}) {
  const desktopSupported = isDesktopBackendAvailable();
  const [status, setStatus] = useState({ configured: false, updatedAt: null });
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [mode, setMode] = useState('view'); // 'view' | 'edit' | 'disable'

  const [currentMaster, setCurrentMaster] = useState('');
  const [newPanic, setNewPanic] = useState('');
  const [confirmPanic, setConfirmPanic] = useState('');

  const [showMaster, setShowMaster] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const clearSensitiveFields = () => {
    setCurrentMaster('');
    setNewPanic('');
    setConfirmPanic('');
    setShowMaster(false);
    setShowNew(false);
    setShowConfirm(false);
  };

  const refreshStatus = async () => {
    if (!desktopSupported || isPanicMode) {
      // Plausible Deniability: never reveal real panic configuration while inside decoy mode
      setStatus({ configured: false, updatedAt: null });
      setLoadingStatus(false);
      return;
    }
    try {
      setLoadingStatus(true);
      const res = await getPanicStatus(userId);
      setStatus({ configured: res.configured, updatedAt: res.updatedAt });
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    refreshStatus();
    return () => {
      clearSensitiveFields();
    };
  }, [userId, isPanicMode]);

  const strengthResult = newPanic ? zxcvbn(newPanic) : null;
  const strengthScore = strengthResult ? strengthResult.score : 0; // 0..4
  const isCommonCode = COMMON_WEAK_CODES.has(newPanic.trim().toLowerCase());

  const getStrengthMeta = (score) => {
    if (score <= 1) return { label: t('panic_strength_weak'), color: 'bg-red-500', text: 'text-red-400', width: '25%' };
    if (score === 2) return { label: t('panic_strength_fair'), color: 'bg-yellow-500', text: 'text-yellow-400', width: '50%' };
    if (score === 3) return { label: t('panic_strength_good'), color: 'bg-emerald-500', text: 'text-emerald-400', width: '75%' };
    return { label: t('panic_strength_strong'), color: 'bg-[var(--color-neon)]', text: 'text-[var(--color-neon)]', width: '100%' };
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!desktopSupported) {
      setErrorMsg(t('panic_err_desktop_only'));
      return;
    }
    if (newPanic.length < 6) {
      setErrorMsg(t('panic_err_min_length'));
      return;
    }
    if (newPanic !== confirmPanic) {
      setErrorMsg(t('panic_err_mismatch'));
      return;
    }
    if (newPanic === currentMaster) {
      setErrorMsg(t('panic_err_same_as_master'));
      return;
    }

    setSubmitting(true);
    try {
      const masterValid = onVerifyMasterPassword
        ? await onVerifyMasterPassword(userId, currentMaster)
        : false;
      if (!masterValid) {
        setErrorMsg(t('panic_err_master_invalid'));
        setSubmitting(false);
        return;
      }

      await setPanicPassword(userId, newPanic, sessionToken);
      if (onReinitializeDecoyVault) {
        await onReinitializeDecoyVault(userId, newPanic);
      }

      clearSensitiveFields();
      setMode('view');
      setSuccessMsg(t('panic_saved_success'));
      await refreshStatus();
    } catch (err) {
      setErrorMsg(typeof err === 'string' ? err : err?.message || 'Failed to save panic password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!desktopSupported) {
      setErrorMsg(t('panic_err_desktop_only'));
      return;
    }

    setSubmitting(true);
    try {
      const masterValid = onVerifyMasterPassword
        ? await onVerifyMasterPassword(userId, currentMaster)
        : false;
      if (!masterValid) {
        setErrorMsg(t('panic_err_master_invalid'));
        setSubmitting(false);
        return;
      }

      await disablePanicPassword(userId, sessionToken);
      await removePanicVault(userId);

      clearSensitiveFields();
      setMode('view');
      setSuccessMsg(t('panic_disabled_success'));
      await refreshStatus();
    } catch (err) {
      setErrorMsg(typeof err === 'string' ? err : err?.message || 'Failed to disable panic mode.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimestamp = (ts) => {
    if (!ts) return '';
    try {
      return new Date(ts * 1000).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return '';
    }
  };

  const strengthMeta = getStrengthMeta(strengthScore);

  return (
    <div className="bg-red-500/10 p-6 rounded-2xl border border-red-500/30 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-red-400 font-bold text-xl flex items-center gap-2">
          <AlertTriangle className="w-6 h-6 shrink-0" />
          <span>{t('panic_title')}</span>
        </h4>

        {!loadingStatus && desktopSupported && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 border ${
              status.configured
                ? 'bg-[var(--color-emerald)]/20 text-[var(--color-neon)] border-[var(--color-neon)]/40'
                : 'bg-white/5 text-gray-400 border-white/10'
            }`}
          >
            {status.configured ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            {status.configured ? t('panic_status_configured') : t('panic_status_not_configured')}
          </span>
        )}
      </div>

      <p className="text-gray-300 text-base leading-relaxed">
        {t('panic_desc1')} {t('panic_desc2')}
        <strong className="text-white block mt-2">{t('panic_desc3')}</strong>
        {t('panic_desc4')}
      </p>

      {!desktopSupported && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 text-yellow-300 p-4 rounded-xl text-sm flex items-center gap-3">
          <Lock className="w-5 h-5 shrink-0" />
          <span>{t('panic_err_desktop_only')}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-[var(--color-emerald)]/20 border border-[var(--color-neon)]/40 text-[var(--color-neon)] p-4 rounded-xl text-sm flex items-center gap-2 font-bold">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-500/20 border border-red-500/40 text-red-300 p-4 rounded-xl text-sm flex items-center gap-2 font-bold">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {desktopSupported && mode === 'view' && (
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
          <div className="text-xs text-gray-400">
            {status.configured && status.updatedAt
              ? `${t('panic_last_updated')}: ${formatTimestamp(status.updatedAt)}`
              : t('panic_storage_note')}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setSuccessMsg('');
                clearSensitiveFields();
                setMode('edit');
              }}
              className="px-5 py-2.5 rounded-xl bg-[var(--color-emerald)]/20 hover:bg-[var(--color-neon)] text-white hover:text-black border border-[var(--color-neon)]/40 font-bold transition-all flex items-center gap-2 text-sm cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{status.configured ? t('panic_change_btn') : t('panic_setup_btn')}</span>
            </button>

            {status.configured && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setSuccessMsg('');
                  clearSensitiveFields();
                  setMode('disable');
                }}
                className="px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 font-bold transition-all flex items-center gap-2 text-sm cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('panic_disable_btn')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {desktopSupported && mode === 'edit' && (
        <form onSubmit={handleSave} className="space-y-4 pt-3 border-t border-white/10">
          <div>
            <label className="block text-sm text-gray-300 font-bold mb-1.5">{t('panic_master_label')}</label>
            <div className="relative">
              <input
                type={showMaster ? 'text' : 'password'}
                required
                value={currentMaster}
                onChange={(e) => setCurrentMaster(e.target.value)}
                placeholder={t('panic_master_placeholder')}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowMaster(!showMaster)}
                className="absolute ltr:right-3 rtl:left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showMaster ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm text-gray-300 font-bold mb-1.5">{t('panic_new_label')}</label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                value={newPanic}
                onChange={(e) => setNewPanic(e.target.value)}
                placeholder={t('panic_new_placeholder')}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute ltr:right-3 rtl:left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {newPanic.length > 0 && (
              <div className="mt-2 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">{t('panic_strength_label')}</span>
                  <span className={`font-bold ${strengthMeta.text}`}>{strengthMeta.label}</span>
                </div>
                <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden">
                  <div className={`h-full transition-all duration-300 ${strengthMeta.color}`} style={{ width: strengthMeta.width }} />
                </div>
                {isCommonCode && (
                  <p className="text-xs text-yellow-400">{t('panic_warn_common')}</p>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm text-gray-300 font-bold mb-1.5">{t('panic_confirm_label')}</label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPanic}
                onChange={(e) => setConfirmPanic(e.target.value)}
                placeholder={t('panic_confirm_placeholder')}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute ltr:right-3 rtl:left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                clearSensitiveFields();
                setErrorMsg('');
                setMode('view');
              }}
              className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 font-bold text-sm cursor-pointer"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-[var(--color-neon)] hover:bg-[var(--color-emerald)] text-black hover:text-white font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('panic_save_btn')}</span>
            </button>
          </div>
        </form>
      )}

      {desktopSupported && mode === 'disable' && (
        <form onSubmit={handleDisable} className="space-y-4 pt-3 border-t border-white/10">
          <p className="text-sm text-red-300 font-bold">{t('panic_disable_confirm_desc')}</p>
          <div>
            <label className="block text-sm text-gray-300 font-bold mb-1.5">{t('panic_master_label')}</label>
            <div className="relative">
              <input
                type={showMaster ? 'text' : 'password'}
                required
                value={currentMaster}
                onChange={(e) => setCurrentMaster(e.target.value)}
                placeholder={t('panic_master_placeholder')}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-red-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowMaster(!showMaster)}
                className="absolute ltr:right-3 rtl:left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showMaster ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                clearSensitiveFields();
                setErrorMsg('');
                setMode('view');
              }}
              className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 font-bold text-sm cursor-pointer"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('panic_disable_btn')}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
