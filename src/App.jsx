import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import LandingPage from './components/LandingPage';
import UserSelectionScreen from './components/UserSelectionScreen';
import LockScreen from './components/LockScreen';
import Dashboard from './components/Dashboard';
import { hasExistingVault, getOrInitializeSalt, getOrInitializePanicSalt, loadEncryptedVault, saveEncryptedVault, removeUserVaultData } from './storage/VaultStore';
import { verifyPanicPassword, deletePanicUser, resetCooldown, cancelActiveShares, beginAuthSession, endAuthSession, createDefaultFakeItems } from './services/PanicAuthService';
import { clearPendingClipboard } from './utils/clipboard';
import { deriveMasterKey, decryptVault, encryptVault } from './crypto/CryptoEngine';
import { useLanguage } from './LanguageContext';
import Lenis from '@studio-freight/lenis';
import { setupGlobalAudio } from './utils/audio';
import SettingsModal from './components/SettingsModal';

function App() {
  const [appState, setAppState] = useState('landing'); // 'landing', 'users', 'lock', 'dashboard'
  const [hasVault, setHasVault] = useState(false);
  const [cryptoKey, setCryptoKey] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [vaultItems, setVaultItems] = useState([]);
  const [vaultFolders, setVaultFolders] = useState([]);
  const [vaultFolderIcons, setVaultFolderIcons] = useState({});
  const [isPanicMode, setIsPanicMode] = useState(false);
  const [sessionToken, setSessionToken] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [autoLockMinutes, setAutoLockMinutes] = useState(() => {
    const saved = localStorage.getItem('vault_autolock');
    return saved !== null ? parseInt(saved) : 5;
  });
  const [isFullscreen, setIsFullscreen] = useState(() => {
    const saved = localStorage.getItem('vault_fullscreen');
    // Default to true (fullscreen) as in initial tauri.conf.json
    return saved !== null ? saved === 'true' : true;
  });
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const handleMinimize = async () => {
    if (window.__TAURI_INTERNALS__) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      getCurrentWindow().minimize();
    }
  };

  const handleMaximize = async () => {
    if (window.__TAURI_INTERNALS__) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      getCurrentWindow().toggleMaximize();
    }
  };

  const handleClose = () => {
    setShowExitConfirm(true);
  };

  const confirmExit = async () => {
    if (window.__TAURI_INTERNALS__) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      getCurrentWindow().close();
    } else {
      setShowExitConfirm(false);
    }
  };

  useEffect(() => {
    if (window.__TAURI_INTERNALS__) {
      Promise.all([
        import('@tauri-apps/api/window'),
        import('@tauri-apps/api/dpi')
      ]).then(async ([winModule, dpiModule]) => {
        const win = winModule.getCurrentWindow();
        await win.setFullscreen(isFullscreen);
        if (!isFullscreen) {
          const size = new dpiModule.LogicalSize(1200, 750);
          await win.setSize(size);
          await win.center();
        }
      });
    }
    localStorage.setItem('vault_fullscreen', isFullscreen.toString());
  }, [isFullscreen]);

  useEffect(() => {
    const cleanupAudio = setupGlobalAudio();

    // Apply saved zoom
    const savedZoom = localStorage.getItem('vault_app_zoom') ?? '100';
    document.body.style.zoom = `${savedZoom}%`;

    // Apply reduce motion
    const savedReduce = localStorage.getItem('vault_app_reduce_motion') === 'true';
    if (savedReduce) {
      document.body.classList.add('reduce-motion');
    } else {
      document.body.classList.remove('reduce-motion');
    }

    return () => {
      if (cleanupAudio) cleanupAudio();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('vault_autolock', autoLockMinutes.toString());
  }, [autoLockMinutes]);

  useEffect(() => {
    let timeoutId;

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (appState === 'dashboard' && autoLockMinutes > 0) {
        timeoutId = setTimeout(() => {
          handleLock();
        }, autoLockMinutes * 60 * 1000);
      }
    };

    if (appState === 'dashboard') {
      resetTimer();
      window.addEventListener('mousemove', resetTimer);
      window.addEventListener('keydown', resetTimer);
      window.addEventListener('click', resetTimer);
      window.addEventListener('scroll', resetTimer);
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('click', resetTimer);
      window.removeEventListener('scroll', resetTimer);
    };
  }, [appState, autoLockMinutes]);

  useEffect(() => {
    hasExistingVault().then(setHasVault);
  }, []);

  useEffect(() => {
    // Initialize Lenis Smooth Scrolling
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      direction: 'vertical',
      gestureDirection: 'vertical',
      smooth: true,
      smoothTouch: false,
    });

    let rafId;
    function raf(time) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  const handleStart = () => {
    setAppState('users');
  };

  const handleSelectUser = async (user) => {
    setCurrentUser(user);
    const userHasVault = await hasExistingVault(user.id);
    setHasVault(userHasVault);
    setAppState('lock');
  };

  const handleBackToUsers = () => {
    setAppState('users');
  };

  const parseDecryptedVault = (decrypted) => {
    if (Array.isArray(decrypted)) {
      return { items: decrypted, customFolders: [], folderIcons: {} };
    }
    return {
      items: decrypted?.items || [],
      customFolders: decrypted?.customFolders || [],
      folderIcons: decrypted?.folderIcons || {},
    };
  };

  const handleUnlock = async (password) => {
    try {
      const userId = currentUser ? currentUser.id : 'default';
      const salt = await getOrInitializeSalt(userId);
      
      if (!hasVault) {
        // Creating a brand-new vault: do NOT check panic mode or decrypt anything
        setIsPanicMode(false);
        const key = await deriveMasterKey(password, salt);
        setCryptoKey(key);
        setVaultItems([]);
        setVaultFolders([]);
        setVaultFolderIcons({});
        const newPayload = await encryptVault(
          { version: 2, items: [], customFolders: [], folderIcons: {} },
          key,
          `vault:${userId}:main`
        );
        await saveEncryptedVault(newPayload, false, userId);
        setHasVault(true);
        const token = await beginAuthSession(userId);
        setSessionToken(token);
        setAppState('dashboard');
        return true;
      }

      // Check Panic Mode against encrypted Tauri backend hash (existing vaults only)
      const isPanic = await verifyPanicPassword(userId, password);
      if (isPanic) {
        // PANIC TRIGGERED! Load the Fake Vault (Plausible Deniability)
        setIsPanicMode(true);
        setSessionToken(null);
        const panicSalt = await getOrInitializePanicSalt(userId);
        const panicKey = await deriveMasterKey(password, panicSalt);
        setCryptoKey(panicKey);
        
        const payload = await loadEncryptedVault(true, userId);
        if (payload) {
          try {
            const decrypted = await decryptVault(payload.ciphertext, payload.iv, panicKey, `vault:${userId}:alt`);
            const parsed = parseDecryptedVault(decrypted);
            setVaultItems(parsed.items);
            setVaultFolders(parsed.customFolders);
            setVaultFolderIcons(parsed.folderIcons);
          } catch (e) {
            setVaultItems([]);
            setVaultFolders([]);
            setVaultFolderIcons({});
          }
        } else {
          // Initialize Fake Vault with believable dummy data
          const fakeItems = createDefaultFakeItems();
          setVaultItems(fakeItems);
          setVaultFolders([]);
          setVaultFolderIcons({});
          const newPayload = await encryptVault(
            { version: 2, items: fakeItems, customFolders: [], folderIcons: {} },
            panicKey,
            `vault:${userId}:alt`
          );
          await saveEncryptedVault(newPayload, true, userId);
        }
        setAppState('dashboard');
        return true;
      }

      setIsPanicMode(false);
      const key = await deriveMasterKey(password, salt);
      setCryptoKey(key);

      // Load and decrypt normal vault
      const payload = await loadEncryptedVault(false, userId);
      const decrypted = await decryptVault(payload.ciphertext, payload.iv, key, `vault:${userId}:main`);
      const parsed = parseDecryptedVault(decrypted);

      // One-time migration of legacy unencrypted localStorage folders into encrypted vault
      const legacyFoldersRaw = localStorage.getItem('vault_custom_folders');
      const legacyIconsRaw = localStorage.getItem('vault_folder_icons');
      if (legacyFoldersRaw && parsed.customFolders.length === 0) {
        try {
          const legacyFolders = JSON.parse(legacyFoldersRaw);
          const legacyIcons = legacyIconsRaw ? JSON.parse(legacyIconsRaw) : {};
          if (Array.isArray(legacyFolders) && legacyFolders.length > 0) {
            parsed.customFolders = legacyFolders;
            parsed.folderIcons = legacyIcons;
            const migratedPayload = await encryptVault(
              { version: 2, ...parsed },
              key,
              `vault:${userId}:main`
            );
            await saveEncryptedVault(migratedPayload, false, userId);
          }
        } catch {}
        localStorage.removeItem('vault_custom_folders');
        localStorage.removeItem('vault_folder_icons');
      }

      setVaultItems(parsed.items);
      setVaultFolders(parsed.customFolders);
      setVaultFolderIcons(parsed.folderIcons);
      const token = await beginAuthSession(userId);
      setSessionToken(token);
      
      setAppState('dashboard');
      return true; // success
    } catch (err) {
      console.error(err);
      return false; // failure
    }
  };

  const handleVerifyPassword = async (userId, password, options = {}) => {
    try {
      const hasVaultForUser = await hasExistingVault(userId);
      if (!hasVaultForUser) return Boolean(options.allowEmptyVault);

      const salt = await getOrInitializeSalt(userId);
      const key = await deriveMasterKey(password, salt);
      const payload = await loadEncryptedVault(false, userId);
      if (!payload) return Boolean(options.allowEmptyVault);
      
      await decryptVault(payload.ciphertext, payload.iv, key, `vault:${userId}:main`);
      return true; // Successfully decrypted
    } catch (e) {
      return false; // Decryption failed
    }
  };

  const handleReinitializeDecoyVault = async (userId, newPanicPassword) => {
    const panicSalt = await getOrInitializePanicSalt(userId);
    const panicKey = await deriveMasterKey(newPanicPassword, panicSalt);
    const fakeItems = createDefaultFakeItems();
    const newPayload = await encryptVault(
      { version: 2, items: fakeItems, customFolders: [], folderIcons: {} },
      panicKey,
      `vault:${userId}:alt`
    );
    await saveEncryptedVault(newPayload, true, userId);
  };

  const handleLock = () => {
    setIsSettingsOpen(false);
    setIsPanicMode(false);
    setSessionToken(null);
    setCryptoKey(null);
    setVaultItems([]);
    setVaultFolders([]);
    setVaultFolderIcons({});
    clearPendingClipboard();
    cancelActiveShares();
    endAuthSession();
    setAppState('users');
  };

  const handleResetVault = async () => {
    const userId = currentUser ? currentUser.id : 'default';
    await deletePanicUser(userId);
    await resetCooldown(userId);
    await removeUserVaultData(userId);
    await endAuthSession();
    setSessionToken(null);
    setHasVault(false);
    setVaultItems([]);
    setVaultFolders([]);
    setVaultFolderIcons({});
    setCryptoKey(null);
    setIsPanicMode(false);
  };

  const saveItems = async (newItems, newFolders = vaultFolders, newFolderIcons = vaultFolderIcons) => {
    setVaultItems(newItems);
    setVaultFolders(newFolders);
    setVaultFolderIcons(newFolderIcons);
    if (cryptoKey) {
      const userId = currentUser ? currentUser.id : 'default';
      const aad = isPanicMode ? `vault:${userId}:alt` : `vault:${userId}:main`;
      const payload = await encryptVault(
        { version: 2, items: newItems, customFolders: newFolders, folderIcons: newFolderIcons },
        cryptoKey,
        aad
      );
      await saveEncryptedVault(payload, isPanicMode, userId);
    }
  };

  const { language } = useLanguage();

  return (
    <div className={`min-h-screen font-sans text-white transition-colors duration-300 relative z-0 ${language === 'ar' ? 'font-arabic' : ''}`}>
      <div className="fixed top-6 right-6 z-[9999] flex items-center gap-2 bg-black/40 p-1.5 rounded-full border border-white/5 backdrop-blur-md">
        {!isFullscreen && (
          <>
            <button 
              onClick={handleMinimize}
              className="p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-all cursor-pointer flex items-center justify-center w-8 h-8"
              title="Minimize"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            </button>
            <button 
              onClick={handleMaximize}
              className="p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-all cursor-pointer flex items-center justify-center w-8 h-8"
              title="Maximize"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              </svg>
            </button>
          </>
        )}
        <button 
          onClick={handleClose}
          className="p-2 rounded-full hover:bg-red-500/20 text-gray-400 hover:text-red-500 transition-all cursor-pointer flex items-center justify-center w-8 h-8"
          title="Close"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      {appState === 'landing' && <LandingPage onStart={handleStart} onOpenSettings={(tab) => { setSettingsTab(tab); setIsSettingsOpen(true); }} />}
      {appState === 'users' && (
        <UserSelectionScreen 
          onSelectUser={handleSelectUser} 
          onBack={() => setAppState('landing')} 
          onVerifyPassword={handleVerifyPassword}
        />
      )}
      {appState === 'lock' && (
        <LockScreen 
          onUnlock={handleUnlock} 
          user={currentUser} 
          isNewVault={!hasVault} 
          onReset={handleResetVault}
          onBack={handleBackToUsers}
        />
      )}
      {appState === 'dashboard' && <Dashboard onLock={handleLock} initialItems={vaultItems} initialFolders={vaultFolders} initialFolderIcons={vaultFolderIcons} onSaveItems={saveItems} onOpenSettings={(tab) => { setSettingsTab(tab); setIsSettingsOpen(true); }} />}
      
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        initialTab={settingsTab}
        autoLockMinutes={autoLockMinutes}
        setAutoLockMinutes={setAutoLockMinutes}
        isLoggedIn={appState === 'dashboard'}
        isFullscreen={isFullscreen}
        setIsFullscreen={setIsFullscreen}
        currentUser={currentUser}
        isPanicMode={isPanicMode}
        sessionToken={sessionToken}
        onVerifyMasterPassword={handleVerifyPassword}
        onReinitializeDecoyVault={handleReinitializeDecoyVault}
      />

      <AnimatePresence>
        {showExitConfirm && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c0c0c] border border-white/10 p-8 rounded-3xl text-center max-w-md w-full shadow-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 to-transparent"></div>
              <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-500 mx-auto mb-4 animate-pulse">
                <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
              <h3 className="text-2xl font-bold text-white mb-2">{language === 'ar' ? 'إغلاق البرنامج' : 'Exit Application'}</h3>
              <p className="text-gray-400 mb-8">{language === 'ar' ? 'هل أنت متأكد أنك تريد إغلاق البرنامج بالكامل؟' : 'Are you sure you want to close and exit the application?'}</p>
              <div className="flex gap-4">
                <button 
                  onClick={() => setShowExitConfirm(false)} 
                  className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl transition-colors border border-white/5 font-bold cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button 
                  onClick={confirmExit} 
                  className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-all font-bold cursor-pointer shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                >
                  {language === 'ar' ? 'إغلاق' : 'Exit'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
