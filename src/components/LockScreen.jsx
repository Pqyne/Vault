import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, ShieldAlert, Loader2, AlertTriangle, Trash2, X, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../LanguageContext';
import zxcvbn from 'zxcvbn';
import {
  isDesktopBackendAvailable,
  getCooldownStatus,
  recordCooldownFailure,
  resetCooldown,
} from '../services/PanicAuthService';

export default function LockScreen({ onUnlock, isNewVault, onReset, onBack, user }) {
  const { t, language } = useLanguage();
  const [password, setPassword] = useState('');
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

  const minPasswordLength = isNewVault ? 10 : 4;
  const newVaultStrength = isNewVault && password ? zxcvbn(password).score : 0;

  useEffect(() => {
    let active = true;
    const userId = user ? user.id : 'default';
    setErrorMessage('');
    setIsError(false);
    if (!isNewVault && isDesktopBackendAvailable()) {
      getCooldownStatus(userId)
        .then((res) => {
          if (!active) return;
          setFailedAttempts(res.failedAttempts);
          setLockoutRemaining(res.remainingSeconds);
        })
        .catch(() => {});
    } else {
      setFailedAttempts(0);
      setLockoutRemaining(0);
    }
    return () => {
      active = false;
    };
  }, [user, isNewVault]);

  useEffect(() => {
    if (lockoutRemaining <= 0) return;

    const interval = setInterval(() => {
      setLockoutRemaining(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [lockoutRemaining]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isNewVault && lockoutRemaining > 0) {
      triggerError();
      return;
    }
    if (password.length < minPasswordLength) {
      triggerError(
        isNewVault
          ? (language === 'ar' ? 'يجب أن تكون كلمة المرور 10 أحرف على الأقل' : 'Password must be at least 10 characters')
          : ''
      );
      return;
    }
    
    setIsLoading(true);
    setErrorMessage('');
    setTimeout(async () => {
      const success = await onUnlock(password);
      if (!success) {
        setIsLoading(false);
        if (isNewVault) {
          triggerError(language === 'ar' ? 'حدث خطأ أثناء إنشاء الخزنة' : 'Failed to create vault');
        } else {
          await handleFailedAttempt();
        }
      } else {
        await handleSuccessUnlock();
      }
    }, 50);
  };

  const handleFailedAttempt = async () => {
    const userId = user ? user.id : 'default';
    if (isDesktopBackendAvailable()) {
      try {
        const res = await recordCooldownFailure(userId);
        if (res) {
          setFailedAttempts(res.failedAttempts);
          setLockoutRemaining(res.remainingSeconds);
          triggerError();
          return;
        }
      } catch (e) {
        console.error(e);
      }
    }
    const newAttempts = failedAttempts + 1;
    setFailedAttempts(newAttempts);
    const fallbackDuration = newAttempts <= 3 ? 0 : newAttempts === 4 ? 30 : newAttempts === 5 ? 120 : newAttempts === 6 ? 900 : 3600;
    if (fallbackDuration > 0) setLockoutRemaining(fallbackDuration);
    triggerError();
  };

  const handleSuccessUnlock = async () => {
    const userId = user ? user.id : 'default';
    if (isDesktopBackendAvailable()) {
      try {
        await resetCooldown(userId);
      } catch (e) {
        console.error(e);
      }
    }
    setFailedAttempts(0);
    setLockoutRemaining(0);
  };

  const triggerError = (customMsg = '') => {
    setErrorMessage(customMsg);
    setIsError(true);
    setTimeout(() => setIsError(false), 1500);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-transparent p-4 relative overflow-hidden z-10">
      {onBack && (
        <button 
          onClick={onBack}
          className="absolute top-8 left-8 bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/30 text-gray-400 hover:text-white flex items-center gap-3 transition-all duration-300 z-20 px-6 py-3 rounded-2xl shadow-xl backdrop-blur-sm"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="font-bold tracking-widest uppercase text-xs">{language === 'ar' ? 'الرئيسية' : 'Back'}</span>
        </button>
      )}
      
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[var(--color-neon)] rounded-full blur-[150px] opacity-10 pointer-events-none"></div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative z-10 w-full max-w-md glass-card p-10 flex flex-col items-center transition-all duration-300"
      >
        <motion.div
          animate={isError ? { x: [-10, 10, -10, 10, 0] } : {}}
          transition={{ duration: 0.4 }}
          className={`mb-8 ${user ? 'w-24 h-24' : 'p-5'} rounded-full bg-black/50 border ${user ? 'border-transparent' : 'border-[var(--color-neon)]'} shadow-[0_0_30px_var(--color-neon-dim)] overflow-hidden flex items-center justify-center`}
        >
          {isLoading ? (
            <Loader2 className="w-14 h-14 text-[var(--color-neon)] animate-spin" />
          ) : user ? (
            <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
          ) : (
            <Shield className={`w-14 h-14 text-[var(--color-neon)] ${password.length > 0 ? 'drop-shadow-[0_0_10px_var(--color-neon)]' : 'opacity-80'}`} />
          )}
        </motion.div>

        <h1 className="text-5xl font-black uppercase text-white mb-2 drop-shadow-md">
          {user ? user.name : "VAULT"}
        </h1>
        <p className="text-gray-400 mb-6 text-sm">
          {isNewVault ? t('create_vault') : t('enter_master')}
        </p>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4">
          <div className="relative">
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('master_pwd_placeholder')}
              disabled={isLoading || lockoutRemaining > 0}
              className={`w-full bg-black/40 border ${lockoutRemaining > 0 ? 'border-amber-500/50 bg-amber-500/5 cursor-not-allowed' : (isError ? 'border-red-500 shadow-[0_0_10px_rgba(255,0,0,0.5)]' : 'border-white/10 focus:border-[var(--color-neon)] focus:shadow-[0_0_10px_var(--color-neon-dim)]')} rounded-xl px-4 py-4 text-white placeholder-gray-500 outline-none transition-all duration-300 text-center ${password ? 'tracking-widest font-mono' : 'tracking-normal font-sans'} font-bold text-2xl disabled:opacity-50`}
              autoFocus
            />
          </div>

          {isNewVault && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-gray-400">
                <span>{language === 'ar' ? 'الحد الأدنى 10 أحرف' : 'Minimum 10 characters'}</span>
                {password.length > 0 && (
                  <span className={newVaultStrength >= 3 ? 'text-[var(--color-neon)] font-bold' : newVaultStrength >= 2 ? 'text-yellow-400 font-bold' : 'text-red-400 font-bold'}>
                    {newVaultStrength >= 3 ? (language === 'ar' ? 'قوية' : 'Strong') : newVaultStrength >= 2 ? (language === 'ar' ? 'متوسطة' : 'Fair') : (language === 'ar' ? 'ضعيفة' : 'Weak')}
                  </span>
                )}
              </div>
              {password.length > 0 && (
                <div className="w-full h-1.5 bg-black/50 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${newVaultStrength >= 3 ? 'bg-[var(--color-neon)]' : newVaultStrength >= 2 ? 'bg-yellow-500' : 'bg-red-500'}`}
                    style={{ width: `${(newVaultStrength + 1) * 20}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {!isNewVault && lockoutRemaining > 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl text-center space-y-1"
            >
              <div className="flex items-center justify-center gap-2 text-amber-400 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 animate-pulse" />
                <span>{language === 'ar' ? 'مهلة انتظار أمنية مفعّلة' : 'Security Cooldown Active'}</span>
              </div>
              <p className="text-xs text-gray-300">
                {language === 'ar' ? 'تجاوزت حد المحاولات. يرجى الانتظار:' : 'Too many failed attempts. Try again in:'}
              </p>
              <div className="text-2xl font-black text-amber-400 font-mono tracking-widest pt-1">
                {formatTime(lockoutRemaining)}
              </div>
            </motion.div>
          ) : isError ? (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-center gap-2 text-red-400 text-sm"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{errorMessage || (isNewVault ? (language === 'ar' ? 'حدث خطأ أثناء إنشاء الخزنة' : 'Failed to create vault') : t('invalid_pwd'))}</span>
            </motion.div>
          ) : !isNewVault && failedAttempts > 0 && (
            <div className="text-center text-xs text-gray-500">
              {language === 'ar' ? `محاولات خاطئة سابقة: ${failedAttempts}` : `Previous failed attempts: ${failedAttempts}`}
            </div>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={isLoading || lockoutRemaining > 0 || password.length < minPasswordLength}
            className="w-full mt-2 py-4 rounded-xl bg-[var(--color-emerald)] hover:bg-[var(--color-neon)] text-white hover:text-black font-bold text-lg transition-colors duration-300 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{isNewVault ? t('encrypting') : t('decrypting')}</span>
              </>
            ) : (
              <span>{isNewVault ? t('create_btn') : t('unlock')}</span>
            )}
          </motion.button>
        </form>

        <div className="mt-8 flex flex-col items-center gap-2 w-full pt-6 border-t border-white/10">
          {!isNewVault && (
            <button 
              onClick={(e) => { e.preventDefault(); setShowResetConfirm(true); }}
              className="text-sm font-bold text-[var(--color-emerald)] hover:text-[var(--color-neon)] hover:drop-shadow-[0_0_5px_var(--color-neon)] transition-all"
            >
              {t('forgot_pwd')}
            </button>
          )}
        </div>

      </motion.div>

      {/* Reset Confirmation Modal */}
      <AnimatePresence>
        {showResetConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
              onClick={() => setShowResetConfirm(false)}
            ></motion.div>

            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative z-10 w-full max-w-md bg-[#111] border border-red-500/30 shadow-[0_0_30px_rgba(239,68,68,0.15)] rounded-2xl overflow-hidden"
            >
              <div className="p-6">
                <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                  <AlertTriangle className="w-8 h-8 text-red-500" />
                </div>
                
                <h2 className="text-2xl font-bold text-center text-white mb-2">{t('factory_reset')}</h2>
                <p className="text-center text-gray-400 mb-8 leading-relaxed">
                  {t('reset_warning')}
                </p>

                <div className="flex gap-4">
                  <button 
                    onClick={() => setShowResetConfirm(false)}
                    className="flex-1 py-3 px-4 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors font-bold"
                  >
                    {t('cancel')}
                  </button>
                  <button 
                    onClick={onReset}
                    className="flex-1 py-3 px-4 rounded-xl bg-red-500/20 text-red-500 border border-red-500/50 hover:bg-red-500 hover:text-white transition-all font-bold flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t('delete_vault')}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
