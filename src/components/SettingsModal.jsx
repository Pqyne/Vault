import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings, Info, BookOpen, Globe, Monitor, ShieldAlert, AlertTriangle, Volume2 } from 'lucide-react';
import { useLanguage } from '../LanguageContext';
import CustomSelect from './CustomSelect';
import { getSfxVolume, setSfxVolume, getMusicVolume, setMusicVolume, isMusicEnabled, setMusicEnabled, playClick } from '../utils/audio';
import PanicPasswordManager from './PanicPasswordManager';
import { exportUserVaultBundle } from '../storage/VaultStore';

export default function SettingsModal({ 
  isOpen, 
  onClose, 
  initialTab = 'general', 
  autoLockMinutes, 
  setAutoLockMinutes, 
  isLoggedIn, 
  isFullscreen, 
  setIsFullscreen,
  currentUser,
  isPanicMode = false,
  onVerifyMasterPassword,
  onReinitializeDecoyVault
}) {
  const { changeLanguage, language: currentLang, t } = useLanguage();
  
  const [activeTab, setActiveTab] = useState(initialTab);
  const [language, setLanguage] = useState(currentLang);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setLanguage(currentLang);
    }
  }, [isOpen, initialTab, currentLang]);

  if (!isOpen) return null;

  const handleClose = () => {
    onClose();
  };

  const handleLanguageChange = (val) => {
    setLanguage(val);
    changeLanguage(val);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/80 backdrop-blur-md"
          onClick={handleClose}
        ></motion.div>

        <style>{`
          .no-scrollbar::-webkit-scrollbar {
            display: none;
          }
          .no-scrollbar {
            -ms-overflow-style: none;
            scrollbar-width: none;
          }
        `}</style>

        {/* Modal Container */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="relative z-10 w-full max-w-4xl h-[600px] bg-[#0a0a0a] border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row transition-all duration-300"
          dir="rtl"
          data-lenis-prevent
        >
          {/* Settings Sidebar */}
          <div className="w-full md:w-64 bg-black/40 border-l border-white/5 p-6 flex flex-col">
            <h2 className="text-2xl font-bold text-white mb-8 flex items-center gap-3">
              <Settings className="text-[var(--color-neon)]" />
              {t('settings')}
            </h2>
            
            <nav className="flex flex-col gap-2">
              <TabButton 
                active={activeTab === 'general'} 
                onClick={() => setActiveTab('general')}
                icon={<Globe className="w-5 h-5" />}
                label={t('general_tab')}
              />
              <TabButton 
                active={activeTab === 'audio'} 
                onClick={() => setActiveTab('audio')}
                icon={<Volume2 className="w-5 h-5" />}
                label={t('audio_tab')}
              />
              <TabButton 
                active={activeTab === 'display'} 
                onClick={() => setActiveTab('display')}
                icon={<Monitor className="w-5 h-5" />}
                label={t('display_tab')}
              />
              {isLoggedIn && (
                <TabButton 
                  active={activeTab === 'security'} 
                  onClick={() => setActiveTab('security')}
                  icon={<ShieldAlert className="w-5 h-5" />}
                  label={t('security_tab')}
                />
              )}
              <TabButton 
                active={activeTab === 'guide'} 
                onClick={() => setActiveTab('guide')}
                icon={<BookOpen className="w-5 h-5" />}
                label={t('guide_tab')}
              />
              <TabButton 
                active={activeTab === 'about'} 
                onClick={() => setActiveTab('about')}
                icon={<Info className="w-5 h-5" />}
                label={t('about_tab')}
              />
            </nav>
          </div>

          {/* Settings Content Area */}
          <div className="flex-1 p-8 overflow-y-auto relative bg-[#111] flex flex-col no-scrollbar">
            <button onClick={handleClose} className="absolute top-6 left-6 text-gray-400 hover:text-white transition-colors bg-white/5 p-2 rounded-full z-20">
              <X className="w-5 h-5" />
            </button>

            <div className="flex-1">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.2 }}
                >
                  {activeTab === 'general' && <GeneralSettings language={language} setLanguage={handleLanguageChange} t={t} autoLockMinutes={autoLockMinutes} setAutoLockMinutes={setAutoLockMinutes} isLoggedIn={isLoggedIn} />}
                  {activeTab === 'audio' && <AudioSettings t={t} />}
                  {activeTab === 'display' && <DisplaySettings t={t} isFullscreen={isFullscreen} setIsFullscreen={setIsFullscreen} />}
                  {activeTab === 'security' && (
                    <SecuritySettings
                      t={t}
                      language={language}
                      userId={currentUser ? currentUser.id : 'default'}
                      isPanicMode={isPanicMode}
                      onVerifyMasterPassword={onVerifyMasterPassword}
                      onReinitializeDecoyVault={onReinitializeDecoyVault}
                    />
                  )}
                  {activeTab === 'guide' && <GuideSettings t={t} />}
                  {activeTab === 'about' && <AboutSettings t={t} />}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

function TabButton({ active, onClick, icon, label }) {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all w-full text-right ${active ? 'bg-[var(--color-emerald)]/20 text-[var(--color-neon)] border border-[var(--color-neon)]/30' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
    >
      {icon}
      <span className="font-bold font-sans text-lg">{label}</span>
    </button>
  );
}

function GeneralSettings({ language, setLanguage, t, autoLockMinutes, setAutoLockMinutes, isLoggedIn }) {
  return (
    <div className="space-y-8 mt-4">
      <h3 className="text-3xl font-bold text-white border-b border-white/10 pb-4">{t('general_title')}</h3>
      
      <div className="space-y-4">
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pr-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('lang_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('lang_desc')}</p>
          </div>
          <div className="w-48 shrink-0">
            <CustomSelect 
              value={language}
              onChange={setLanguage}
              options={[
                { value: 'en', label: 'English (US)' },
                { value: 'ar', label: 'العربية (Arabic)' }
              ]}
            />
          </div>
        </div>

        {isLoggedIn && (
          <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
            <div className="flex-1 pr-4 text-right">
              <h4 className="text-white font-bold text-lg">{t('autolock_title')}</h4>
              <p className="text-sm text-gray-400 mt-1">{t('autolock_desc')}</p>
            </div>
            <div className="w-48 shrink-0">
              <CustomSelect 
                value={autoLockMinutes}
                onChange={(val) => setAutoLockMinutes(Number(val))}
                options={[
                  { value: 0, label: 'Never (Not Recommended)', colorClass: 'text-red-500 font-bold' },
                  { value: 1, label: '1 Minute' },
                  { value: 5, label: '5 Minutes' },
                  { value: 15, label: '15 Minutes' },
                  { value: 60, label: '1 Hour' }
                ]}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function GuideSettings({ t }) {
  return (
    <div className="space-y-6 mt-4">
      <h3 className="text-3xl font-bold text-white border-b border-white/10 pb-4">{t('guide_title')}</h3>
      
      <div className="space-y-4 text-gray-300 leading-relaxed font-sans text-lg">
        <div className="bg-white/5 p-5 rounded-2xl border border-white/5">
          <h4 className="text-[var(--color-neon)] font-bold mb-2 text-xl flex items-center gap-2">
            {t('guide_step1_title')}
          </h4>
          <p>{t('guide_step1_desc')}</p>
        </div>

        <div className="bg-white/5 p-5 rounded-2xl border border-white/5">
          <h4 className="text-[var(--color-neon)] font-bold mb-2 text-xl flex items-center gap-2">
            {t('guide_step2_title')}
          </h4>
          <p>{t('guide_step2_desc')}</p>
        </div>

        <div className="bg-red-500/10 p-5 rounded-2xl border border-red-500/30">
          <h4 className="text-red-400 font-bold mb-2 text-xl flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" />
            {t('guide_warning_title')}
          </h4>
          <p>{t('guide_warning_desc')}</p>
        </div>
      </div>
    </div>
  );
}

function AboutSettings({ t }) {
  return (
    <div className="space-y-8 mt-4 flex flex-col items-center justify-center text-center h-full pb-10">
      <div className="w-24 h-24 bg-[var(--color-emerald)]/20 rounded-3xl border border-[var(--color-neon)] flex items-center justify-center mb-4 shadow-[0_0_30px_var(--color-neon-dim)]">
        <ShieldAlert className="w-12 h-12 text-[var(--color-neon)]" />
      </div>
      
      <div>
        <h3 className="text-4xl font-bold text-white mb-2">vault</h3>
        <p className="text-gray-400 font-mono text-lg tracking-widest">v1.3.2</p>
      </div>

      <div className="max-w-md text-gray-400 space-y-4 text-lg">
        <p>{t('about_desc')}</p>
        <div className="flex flex-wrap justify-center gap-2 mt-6">
          <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-sm">Tauri V2</span>
          <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-sm">React 19</span>
          <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-sm">Argon2id</span>
          <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-sm">AES-256-GCM</span>
          <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-sm">Tailwind V4</span>
        </div>
      </div>
    </div>
  );
}

function SecuritySettings({
  t,
  language,
  userId,
  isPanicMode,
  onVerifyMasterPassword,
  onReinitializeDecoyVault,
}) {
  const handleExportBackup = async () => {
    try {
      const storedUsers = localStorage.getItem('vault_users');
      const users = storedUsers ? JSON.parse(storedUsers) : [];
      const vaults = {};

      if (isPanicMode) {
        const bundle = await exportUserVaultBundle(userId, true);
        if (bundle) {
          vaults[userId] = bundle;
        }
      } else {
        for (const user of users) {
          const bundle = await exportUserVaultBundle(user.id, false);
          if (bundle) {
            vaults[user.id] = bundle;
          }
        }
      }

      const backupObj = {
        vault_backup: true,
        version: "2.0.0",
        export_date: new Date().toISOString(),
        users: isPanicMode ? users.filter(u => u.id === userId) : users,
        vaults
      };

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupObj, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `vault_backup_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      alert(t('backup_success'));
    } catch (e) {
      console.error(e);
      alert("Error exporting backup.");
    }
  };

  return (
    <div className="space-y-6 mt-4">
      <h3 className="text-3xl font-bold text-white border-b border-white/10 pb-4 flex items-center gap-2">
        <ShieldAlert className="text-[var(--color-neon)]" /> {t('sec_title')}
      </h3>

      {/* Backup Section */}
      <div className="bg-white/5 p-6 rounded-2xl border border-white/5 space-y-4 mb-6">
        <h4 className="text-white font-bold text-xl flex items-center gap-2">
          {t('backup_title')}
        </h4>
        <p className="text-gray-300 text-lg leading-relaxed">
          {t('backup_desc')}
        </p>
        <button
          onClick={handleExportBackup}
          className="px-6 py-3 rounded-xl bg-[var(--color-emerald)]/20 hover:bg-[var(--color-neon)] text-white hover:text-black border border-[var(--color-neon)]/30 font-bold transition-all"
        >
          {t('export_backup')}
        </button>
      </div>
      
      <PanicPasswordManager
        userId={userId}
        isPanicMode={isPanicMode}
        onVerifyMasterPassword={onVerifyMasterPassword}
        onReinitializeDecoyVault={onReinitializeDecoyVault}
        t={t}
        language={language}
      />
    </div>
  );
}

function AudioSettings({ t }) {
  const [musicVal, setMusicVal] = useState(() => Math.round(getMusicVolume() * 100));
  const [sfxVal, setSfxVal] = useState(() => Math.round(getSfxVolume() * 100));
  const [musicOn, setMusicOn] = useState(isMusicEnabled);

  const handleMusicVolumeChange = (e) => {
    const val = parseInt(e.target.value);
    setMusicVal(val);
    setMusicVolume(val / 100);
  };

  const handleSfxVolumeChange = (e) => {
    const val = parseInt(e.target.value);
    setSfxVal(val);
    setSfxVolume(val / 100);
    playClick(); // Play a preview tick sound
  };

  const handleMusicToggle = () => {
    const newStatus = !musicOn;
    setMusicOn(newStatus);
    setMusicEnabled(newStatus);
  };

  return (
    <div className="space-y-8 mt-4" dir="rtl">
      <h3 className="text-3xl font-bold text-white border-b border-white/10 pb-4">{t('audio_title')}</h3>
      
      <div className="space-y-6">
        {/* Play Music Toggle */}
        <div className="flex justify-between items-center bg-white/5 p-5 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('enable_music')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('enable_music_desc')}</p>
          </div>
          <div>
            <button 
              onClick={handleMusicToggle}
              style={{ direction: 'ltr' }}
              className={`w-14 h-8 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 ${musicOn ? 'bg-[var(--color-neon)]' : 'bg-white/10'}`}
            >
              <div className={`bg-black w-6 h-6 rounded-full shadow-md transform transition-transform duration-300 ${musicOn ? 'translate-x-6' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>

        {/* Music Volume Slider */}
        <div className={`bg-white/5 p-5 rounded-2xl border border-white/5 space-y-4 transition-all duration-300 ${musicOn ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
          <div className="flex justify-between items-center">
            <span className="text-[var(--color-neon)] font-mono font-bold">{musicVal}%</span>
            <div>
              <h4 className="text-white font-bold text-lg">{t('music_vol')}</h4>
            </div>
          </div>
          <input 
            type="range" 
            min="0" 
            max="100" 
            value={musicVal}
            onChange={handleMusicVolumeChange}
            className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[var(--color-neon)]"
          />
        </div>
      </div>
    </div>
  );
}

function DisplaySettings({ t, isFullscreen, setIsFullscreen }) {
  const [zoom, setZoom] = useState(() => parseInt(localStorage.getItem('vault_app_zoom') ?? '100'));
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('vault_app_reduce_motion') === 'true');
  const [minimizeTray, setMinimizeTray] = useState(() => localStorage.getItem('vault_app_minimize_tray') === 'true');
  const [startBoot, setStartBoot] = useState(() => localStorage.getItem('vault_app_start_boot') === 'true');
  const [notifications, setNotifications] = useState(() => localStorage.getItem('vault_app_notifications') !== 'false');

  const handleZoomChange = (val) => {
    const numVal = parseInt(val);
    setZoom(numVal);
    localStorage.setItem('vault_app_zoom', numVal.toString());
    document.body.style.zoom = `${numVal}%`;
  };

  const toggleReduceMotion = () => {
    const next = !reduceMotion;
    setReduceMotion(next);
    localStorage.setItem('vault_app_reduce_motion', next.toString());
    if (next) {
      document.body.classList.add('reduce-motion');
    } else {
      document.body.classList.remove('reduce-motion');
    }
  };

  const toggleMinimizeTray = () => {
    const next = !minimizeTray;
    setMinimizeTray(next);
    localStorage.setItem('vault_app_minimize_tray', next.toString());
  };

  const toggleStartBoot = () => {
    const next = !startBoot;
    setStartBoot(next);
    localStorage.setItem('vault_app_start_boot', next.toString());
  };

  const toggleNotifications = () => {
    const next = !notifications;
    setNotifications(next);
    localStorage.setItem('vault_app_notifications', next.toString());
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  return (
    <div className="space-y-6 mt-4" dir="rtl">
      <h3 className="text-3xl font-bold text-white border-b border-white/10 pb-4">{t('display_title')}</h3>
      
      <div className="space-y-4">
        {/* Zoom Level */}
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('zoom_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('zoom_desc')}</p>
          </div>
          <div className="w-48 shrink-0">
            <CustomSelect 
              value={zoom}
              onChange={handleZoomChange}
              options={[
                { value: 80, label: '80%' },
                { value: 90, label: '90%' },
                { value: 100, label: '100% (Default)' },
                { value: 110, label: '110%' },
                { value: 120, label: '120%' },
                { value: 130, label: '130%' },
                { value: 140, label: '140%' },
                { value: 150, label: '150%' }
              ]}
            />
          </div>
        </div>

        {/* Window Mode (Fullscreen vs Windowed) */}
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('window_mode_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('window_mode_desc')}</p>
          </div>
          <div>
            <button 
              onClick={toggleFullscreen}
              style={{ direction: 'ltr' }}
              className={`w-14 h-8 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 ${isFullscreen ? 'bg-[var(--color-neon)]' : 'bg-white/10'}`}
            >
              <div className={`bg-black w-6 h-6 rounded-full shadow-md transform transition-transform duration-300 ${isFullscreen ? 'translate-x-6' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>

        {/* Reduce Motion */}
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('motion_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('motion_desc')}</p>
          </div>
          <div>
            <button 
              onClick={toggleReduceMotion}
              style={{ direction: 'ltr' }}
              className={`w-14 h-8 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 ${reduceMotion ? 'bg-[var(--color-neon)]' : 'bg-white/10'}`}
            >
              <div className={`bg-black w-6 h-6 rounded-full shadow-md transform transition-transform duration-300 ${reduceMotion ? 'translate-x-6' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>

        {/* Minimize to Tray */}
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('tray_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('tray_desc')}</p>
          </div>
          <div>
            <button 
              onClick={toggleMinimizeTray}
              style={{ direction: 'ltr' }}
              className={`w-14 h-8 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 ${minimizeTray ? 'bg-[var(--color-neon)]' : 'bg-white/10'}`}
            >
              <div className={`bg-black w-6 h-6 rounded-full shadow-md transform transition-transform duration-300 ${minimizeTray ? 'translate-x-6' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>

        {/* Start on Startup */}
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('startup_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('startup_desc')}</p>
          </div>
          <div>
            <button 
              onClick={toggleStartBoot}
              style={{ direction: 'ltr' }}
              className={`w-14 h-8 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 ${startBoot ? 'bg-[var(--color-neon)]' : 'bg-white/10'}`}
            >
              <div className={`bg-black w-6 h-6 rounded-full shadow-md transform transition-transform duration-300 ${startBoot ? 'translate-x-6' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>

        {/* System Notifications */}
        <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/5">
          <div className="flex-1 pl-4 text-right">
            <h4 className="text-white font-bold text-lg">{t('notify_title')}</h4>
            <p className="text-sm text-gray-400 mt-1">{t('notify_desc')}</p>
          </div>
          <div>
            <button 
              onClick={toggleNotifications}
              style={{ direction: 'ltr' }}
              className={`w-14 h-8 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 ${notifications ? 'bg-[var(--color-neon)]' : 'bg-white/10'}`}
            >
              <div className={`bg-black w-6 h-6 rounded-full shadow-md transform transition-transform duration-300 ${notifications ? 'translate-x-6' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


