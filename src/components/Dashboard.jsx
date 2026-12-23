import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Plus, Shield, Key, Settings, LogOut, Copy, ExternalLink, QrCode, Trash2, Globe, BookOpen, Info, Lock, Pencil, Eye, EyeOff, FileText, AlertTriangle, ChevronDown, Briefcase, CreditCard, Users, User, Folder, ShoppingCart, Gamepad2, Code } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { invoke } from '@tauri-apps/api/core';
import { useLanguage } from '../LanguageContext';
import AddPasswordModal from './AddPasswordModal';
import { secureCopy } from '../utils/clipboard';
import { cancelActiveShares } from '../services/PanicAuthService';
import { generateTOTP } from '../utils/totp';

export default function Dashboard({
  onLock,
  initialItems,
  initialFolders = [],
  initialFolderIcons = {},
  onSaveItems,
  onOpenSettings,
}) {
  const { t, language, changeLanguage } = useLanguage();
  
  const toggleLanguage = () => {
    changeLanguage(language === 'en' ? 'ar' : 'en');
  };
  const [search, setSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [items, setItems] = useState(initialItems || []);
  const [qrModalItem, setQrModalItem] = useState(null);
  const [qrCodeUrl, setQrCodeUrl] = useState("");
  const [qrCodeError, setQrCodeError] = useState("");
  const [itemToEdit, setItemToEdit] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [revealedPasswords, setRevealedPasswords] = useState(new Set());
  const [activeFilter, setActiveFilter] = useState('All');
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [customFolders, setCustomFolders] = useState(initialFolders);
  const [folderIcons, setFolderIcons] = useState(initialFolderIcons);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [showLockConfirm, setShowLockConfirm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderIcon, setNewFolderIcon] = useState('Folder');

  const allCategories = Array.from(new Set([
    'Personal', 'Work', 'Finance', 'Social',
    ...customFolders,
    ...items.map(i => i.category).filter(c => c && !['Personal', 'Work', 'Finance', 'Social', 'Health'].includes(c))
  ]));

  const getCategoryLabel = (cat) => {
    if (cat === 'All') return t('all_items');
    if (cat === 'Personal') return t('cat_personal');
    if (cat === 'Work') return t('cat_work');
    if (cat === 'Finance') return t('cat_finance');
    if (cat === 'Social') return t('cat_social');
    return cat;
  };

  const getCategoryIcon = (cat) => {
    if (cat === 'All') return <Folder className="w-5 h-5 text-[var(--color-neon)]" />;
    
    const iconName = folderIcons[cat] || (
      cat === 'Personal' ? 'User' :
      cat === 'Work' ? 'Briefcase' :
      cat === 'Finance' ? 'CreditCard' :
      cat === 'Social' ? 'Users' : 'Folder'
    );

    switch (iconName) {
      case 'Briefcase': return <Briefcase className="w-5 h-5" />;
      case 'CreditCard': return <CreditCard className="w-5 h-5" />;
      case 'Users': return <Users className="w-5 h-5" />;
      case 'User': return <User className="w-5 h-5" />;
      case 'Key': return <Key className="w-5 h-5" />;
      case 'ShoppingCart': return <ShoppingCart className="w-5 h-5" />;
      case 'Gamepad2': return <Gamepad2 className="w-5 h-5" />;
      case 'Code': return <Code className="w-5 h-5" />;
      case 'Folder':
      default:
        return <Folder className="w-5 h-5" />;
    }
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    const folderName = newFolderName.trim();
    if (!folderName) return;

    if (allCategories.includes(folderName)) {
      return;
    }

    const updatedFolders = [...customFolders, folderName];
    const updatedIcons = { ...folderIcons, [folderName]: newFolderIcon };
    setCustomFolders(updatedFolders);
    setFolderIcons(updatedIcons);

    if (onSaveItems) {
      await onSaveItems(items, updatedFolders, updatedIcons);
    }

    setNewFolderName('');
    setNewFolderIcon('Folder');
    setShowNewFolderModal(false);
    setActiveFilter(folderName);
  };

  const handleSaveItem = async (savedItem, newFolderMeta = null) => {
    let nextFolders = customFolders;
    let nextIcons = folderIcons;
    if (newFolderMeta && newFolderMeta.name) {
      nextFolders = customFolders.includes(newFolderMeta.name)
        ? customFolders
        : [...customFolders, newFolderMeta.name];
      nextIcons = { ...folderIcons, [newFolderMeta.name]: newFolderMeta.icon || 'Folder' };
      setCustomFolders(nextFolders);
      setFolderIcons(nextIcons);
    }

    let newItems;
    if (items.some(i => i.id === savedItem.id)) {
      newItems = items.map(i => i.id === savedItem.id ? savedItem : i);
    } else {
      newItems = [...items, savedItem];
    }
    setItems(newItems);
    if (onSaveItems) await onSaveItems(newItems, nextFolders, nextIcons);
  };

  const toggleReveal = (id) => {
    setRevealedPasswords(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleShareQr = async (item) => {
    setQrModalItem(item);
    setQrCodeUrl("");
    setQrCodeError("");
    
    if (item.protectionLevel === 'maximum') {
      try {
        const url = await invoke('share_password', { password: item.password });
        setQrCodeUrl(url);
      } catch (e) {
        console.error(e);
        setQrCodeError("Error: Must run inside the Tauri desktop app to use the local server sharing feature.");
      }
    } else {
      // Normal offline QR logic
      setQrCodeUrl(item.password);
    }
  };

  // Sync state if initialItems / folders change (e.g. fresh unlock)
  useEffect(() => {
    setItems(initialItems || []);
  }, [initialItems]);

  useEffect(() => {
    setCustomFolders(initialFolders || []);
  }, [initialFolders]);

  useEffect(() => {
    setFolderIcons(initialFolderIcons || {});
  }, [initialFolderIcons]);

  const openAddModal = () => {
    setItemToEdit(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (item) => {
    setItemToEdit(item);
    setIsAddModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsAddModalOpen(false);
    setTimeout(() => setItemToEdit(null), 300); // clear after animation
  };

  const handleDeleteItem = async (id) => {
    const newItems = items.filter(item => item.id !== id);
    setItems(newItems);
    if (onSaveItems) await onSaveItems(newItems, customFolders, folderIcons);
  };

  const filteredItems = items.filter(item => 
    (activeFilter === 'All' || item.category === activeFilter) &&
    ((item.title || '').toLowerCase().includes(search.toLowerCase()) || 
    (item.username || '').toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="flex h-screen w-full bg-transparent text-white overflow-hidden relative z-10">
      {/* Background glow effects */}
      <div className="absolute top-0 left-1/4 w-[800px] h-[400px] bg-[var(--color-neon)] rounded-full blur-[200px] opacity-[0.03] pointer-events-none"></div>
      <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-[var(--color-emerald)] rounded-full blur-[200px] opacity-[0.05] pointer-events-none"></div>

      {/* Sidebar */}
      <motion.aside 
        initial={{ x: -250 }}
        animate={{ x: 0 }}
        className="w-64 border-r border-white/5 bg-black/40 backdrop-blur-xl flex flex-col z-10"
      >
        <div className="p-6 flex items-center gap-3 border-b border-white/5">
          <Shield className="w-8 h-8 text-[var(--color-neon)]" />
          <h1 className="text-xl font-bold tracking-wider">{t('vault')}</h1>
        </div>
        
        <nav className="flex-1 overflow-y-auto pr-2 p-4 flex flex-col gap-6">
            <div className="flex items-center justify-between px-4 mb-3">
              <button
                onClick={() => setFoldersExpanded(!foldersExpanded)}
                className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest hover:text-white transition-colors"
              >
                <span>{t('folders')}</span>
                <motion.span
                  animate={{ rotate: foldersExpanded ? 0 : -90 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                </motion.span>
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); setShowNewFolderModal(true); }}
                className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-white hover:text-[var(--color-neon)] hover:border-[var(--color-neon)]/50 transition-all"
                title="Add Custom Folder"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <AnimatePresence initial={false}>
              {foldersExpanded ? (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden space-y-1"
                >
                  {['All', ...allCategories].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setActiveFilter(cat)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${
                        activeFilter === cat 
                          ? 'bg-[var(--color-neon)]/20 text-[var(--color-neon)] font-bold' 
                          : 'text-gray-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {getCategoryIcon(cat)}
                        <span className="truncate max-w-[120px] text-left">{getCategoryLabel(cat)}</span>
                      </div>
                      <span className="text-xs bg-white/10 px-2 py-1 rounded-full">
                        {cat === 'All' ? items.length : items.filter(i => i.category === cat).length}
                      </span>
                    </button>
                  ))}
                </motion.div>
              ) : (
                ['All', ...allCategories].includes(activeFilter) && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-1"
                  >
                    <button
                      onClick={() => setFoldersExpanded(true)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[var(--color-neon)]/20 text-[var(--color-neon)] font-bold border border-[var(--color-neon)]/30"
                    >
                      <div className="flex items-center gap-3">
                        {getCategoryIcon(activeFilter)}
                        <span className="truncate max-w-[120px] text-left">{getCategoryLabel(activeFilter)}</span>
                      </div>
                      <span className="text-xs bg-white/10 px-2 py-1 rounded-full">
                        {activeFilter === 'All' ? items.length : items.filter(i => i.category === activeFilter).length}
                      </span>
                    </button>
                  </motion.div>
                )
              )}
            </AnimatePresence>

          <div className="space-y-1">
            <div className="px-4 text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">{t('tools')}</div>
            <button
              onClick={() => setActiveFilter('Health')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                activeFilter === 'Health' 
                  ? 'bg-[var(--color-emerald)]/20 text-[var(--color-neon)] font-bold border border-[var(--color-neon)]/30' 
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Shield className="w-5 h-5" />
              <span>{t('password_health')}</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-white/5 space-y-2">
          <button 
            onClick={() => setShowLockConfirm(true)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-gray-400 hover:text-[var(--color-neon)] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <Users className="w-5 h-5" />
            <span>{language === 'ar' ? 'اختيار البروفايل' : 'Switch Profile'}</span>
          </button>
          <button 
            onClick={() => setShowLockConfirm(true)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span>{t('lock_vault')}</span>
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col z-10 overflow-hidden">
        {/* Header */}
        <header className="h-24 bg-black/20 border-b border-white/5 flex items-center justify-between px-8 gap-6">
          <div className="relative w-96">
            <Search className="absolute ltr:left-4 rtl:right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              type="text" 
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-full py-3 ltr:pl-12 rtl:pr-12 px-4 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
            />
          </div>
          
          <div className="flex items-center gap-4 pr-36">
            <button 
              onClick={toggleLanguage}
              className="p-2 rounded-full hover:bg-white/10 transition-colors text-gray-300 hover:text-white flex items-center justify-center bg-white/5"
              title="Change Language"
            >
              <Globe className="w-5 h-5" />
              <span className="ml-2 font-bold text-sm uppercase">{language}</span>
            </button>
            <button onClick={() => onOpenSettings && onOpenSettings('general')} className="p-2 text-gray-400 hover:text-white bg-white/5 rounded-full hover:bg-white/10 transition-colors" title={t('settings')}>
              <Settings className="w-5 h-5" />
            </button>
            <button onClick={() => onOpenSettings && onOpenSettings('guide')} className="p-2 text-gray-400 hover:text-white bg-white/5 rounded-full hover:bg-white/10 transition-colors" title={t('guide_tab')}>
              <BookOpen className="w-5 h-5" />
            </button>
            <button onClick={() => onOpenSettings && onOpenSettings('about')} className="p-2 text-gray-400 hover:text-white bg-white/5 rounded-full hover:bg-white/10 transition-colors" title={t('about_tab')}>
              <Info className="w-5 h-5" />
            </button>

            <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={openAddModal}
            className="flex items-center gap-2 bg-[var(--color-neon)] text-black px-6 py-3 rounded-xl font-bold hover:bg-[var(--color-emerald)] hover:text-white transition-colors shadow-[0_0_15px_var(--color-neon-dim)]"
          >
            <Plus className="w-5 h-5" />
            <span className="hidden sm:inline">{t('newItem')}</span>
          </motion.button>
          </div>
        </header>

        {/* Vault Grid */}
        <div className="flex-1 overflow-y-auto p-8 relative">
          {activeFilter === 'Health' ? (
            <HealthDashboard items={items} />
          ) : (
            <>
              {filteredItems.length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500">
                  <Key className="w-16 h-16 mb-4 opacity-20" />
                  <p>{t('empty_vault')}</p>
                </div>
              )}
              
              <motion.div 
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
              >
            <AnimatePresence>
              {filteredItems.map((item, idx) => (
                <motion.div 
                  key={item.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ delay: Math.min(idx * 0.05, 0.3) }}
                  whileHover={{ y: -5 }}
                  className="group relative bg-[#111] border border-white/5 hover:border-[var(--color-neon)] rounded-2xl p-6 transition-all duration-300 shadow-lg hover:shadow-[0_0_20px_var(--color-neon-dim)] flex flex-col h-[220px] overflow-hidden"
                >
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-xl font-semibold text-white tracking-wide flex items-center gap-2">
                      {item.type === 'note' && <FileText className="w-5 h-5 text-[var(--color-emerald)]" />}
                      {item.title}
                    </h3>
                    <span className="text-xs px-2 py-1 rounded-full bg-white/10 text-gray-300">{getCategoryLabel(item.category)}</span>
                  </div>
                  
                  {item.type === 'note' ? (
                    revealedPasswords.has(item.id) ? (
                      <p className="text-gray-300 text-xs font-mono mb-4 line-clamp-3 break-all">{item.password}</p>
                    ) : (
                      <p className="text-gray-500 text-sm italic mb-6">Encrypted Note</p>
                    )
                  ) : (
                    <>
                      <p className="text-gray-400 text-sm font-mono mb-2 truncate">{item.username}</p>
                      {revealedPasswords.has(item.id) && (
                        <p className="text-[var(--color-neon)] text-xs font-mono mb-2 truncate">{item.password}</p>
                      )}
                      {item.totpSecret && (
                        <TotpBadge secret={item.totpSecret} allowCopy={item.protectionLevel !== 'maximum'} />
                      )}
                      {item.backupCodes && revealedPasswords.has(item.id) && (
                        <div className="bg-black/40 border border-white/10 rounded-lg p-2 mb-2 text-[11px] font-mono text-gray-300 whitespace-pre-wrap break-all max-h-16 overflow-y-auto">
                          {item.backupCodes}
                        </div>
                      )}
                    </>
                  )}
                  
                  <div className="mt-auto flex justify-end gap-2 items-center opacity-0 group-hover:opacity-100 transition-opacity">
                    {item.protectionLevel !== 'maximum' && (
                      <>
                        <button
                          onClick={() => toggleReveal(item.id)}
                          title={revealedPasswords.has(item.id) ? "Hide" : "Reveal"}
                          className="text-gray-400 hover:text-[var(--color-neon)] p-2 rounded-lg hover:bg-white/5 transition-colors"
                        >
                          {revealedPasswords.has(item.id) ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button 
                          onClick={() => secureCopy(item.password)}
                          title={item.type === 'note' ? "Copy Note" : "Copy Password"}
                          className="text-gray-400 hover:text-[var(--color-neon)] p-2 rounded-lg hover:bg-white/5 transition-colors"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button 
                      onClick={() => openEditModal(item)}
                      title="Edit Item"
                      className="text-gray-400 hover:text-blue-400 p-2 rounded-lg hover:bg-white/5 transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleShareQr(item)}
                      title="Share via Local Network QR"
                      className="text-gray-400 hover:text-[var(--color-neon)] p-2 rounded-lg hover:bg-white/5 transition-colors"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => setDeleteConfirmId(item.id)}
                      title="Delete Item"
                      className="text-gray-400 hover:text-red-500 p-2 rounded-lg hover:bg-white/5 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        </>
      )}
        </div>
      </main>

      <AddPasswordModal 
        isOpen={isAddModalOpen} 
        onClose={handleCloseModal} 
        onSave={handleSaveItem}
        itemToEdit={itemToEdit}
        customFolders={customFolders}
        folderIcons={folderIcons}
      />

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
              onClick={() => setDeleteConfirmId(null)}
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
                
                <h2 className="text-2xl font-bold text-center text-white mb-2">
                  {language === 'ar' ? 'حذف العنصر' : 'Delete Item'}
                </h2>
                <p className="text-center text-gray-400 mb-8 leading-relaxed">
                  {language === 'ar' 
                    ? 'هل أنت متأكد؟ سيتم حذف هذا العنصر نهائياً ولا يمكن استرجاعه.' 
                    : 'Are you sure? This item will be permanently deleted and cannot be recovered.'}
                </p>

                <div className="flex gap-4">
                  <button 
                    onClick={() => setDeleteConfirmId(null)}
                    className="flex-1 py-3 px-4 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors font-bold"
                  >
                    {language === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button 
                    onClick={() => {
                      handleDeleteItem(deleteConfirmId);
                      setDeleteConfirmId(null);
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-red-500/20 text-red-500 border border-red-500/50 hover:bg-red-500 hover:text-white transition-all font-bold flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* QR Share Modal */}
      <AnimatePresence>
        {qrModalItem && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => { setQrModalItem(null); cancelActiveShares(); }}></motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative z-10 w-full max-w-sm bg-[#0a0a0a] border border-white/10 rounded-3xl p-8 flex flex-col items-center shadow-2xl transition-all duration-300">
              <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2 text-center">
                <QrCode className="w-6 h-6 text-[var(--color-neon)]" />
                {qrModalItem.protectionLevel === 'maximum' ? 'Local Network Share' : 'Scan Password'}
              </h3>
              <div className="bg-white p-4 rounded-xl mb-6 shadow-[0_0_20px_var(--color-neon-dim)]">
                {qrCodeError ? (
                  <div className="text-red-500 text-sm text-center font-semibold w-[200px]">{qrCodeError}</div>
                ) : qrCodeUrl ? (
                  <QRCodeSVG value={qrCodeUrl} size={200} bgColor={"transparent"} fgColor={"#000000"} />
                ) : (
                  <div className="text-[var(--color-neon)] text-sm text-center w-[200px] animate-pulse">Generating secure link...</div>
                )}
              </div>
              <p className="text-sm text-gray-400 text-center mb-6">
                {qrModalItem.protectionLevel === 'maximum' ? (
                  <>
                    Scan this code with a device on the <strong className="text-white">same Wi-Fi network</strong> to get the password. <br/><br/>
                    <span className="text-[var(--color-emerald)]">It will self-destruct after being viewed once!</span>
                  </>
                ) : (
                  "Scan this code with your phone's camera to securely copy the password offline."
                )}
              </p>
              <button 
                onClick={() => { setQrModalItem(null); cancelActiveShares(); }}
                className="w-full py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors border border-white/10"
              >
                Close
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* New Custom Folder Modal */}
      <AnimatePresence>
        {showNewFolderModal && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c0c0c] border border-white/10 p-6 rounded-3xl max-w-md w-full shadow-2xl relative"
            >
              <h3 className="text-xl font-bold text-white mb-4">
                {language === 'ar' ? 'إنشاء مجلد مخصص جديد' : 'Create New Custom Folder'}
              </h3>
              
              <form onSubmit={handleCreateFolder} className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">{language === 'ar' ? 'اسم المجلد' : 'Folder Name'}</label>
                  <input 
                    type="text" required
                    value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
                    placeholder={language === 'ar' ? 'مثال: الألعاب' : 'e.g. Gaming'}
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-2">{language === 'ar' ? 'أيقونة المجلد' : 'Folder Icon'}</label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Folder', comp: <Folder className="w-5 h-5" /> },
                      { name: 'Briefcase', comp: <Briefcase className="w-5 h-5" /> },
                      { name: 'CreditCard', comp: <CreditCard className="w-5 h-5" /> },
                      { name: 'Users', comp: <Users className="w-5 h-5" /> },
                      { name: 'User', comp: <User className="w-5 h-5" /> },
                      { name: 'Key', comp: <Key className="w-5 h-5" /> },
                      { name: 'ShoppingCart', comp: <ShoppingCart className="w-5 h-5" /> },
                      { name: 'Gamepad2', comp: <Gamepad2 className="w-5 h-5" /> },
                      { name: 'Code', comp: <Code className="w-5 h-5" /> }
                    ].map(icon => (
                      <button
                        key={icon.name}
                        type="button"
                        onClick={() => setNewFolderIcon(icon.name)}
                        className={`p-3 rounded-xl border transition-all ${newFolderIcon === icon.name ? 'bg-[var(--color-neon)]/20 border-[var(--color-neon)] text-[var(--color-neon)]' : 'bg-black/40 border-white/5 text-gray-400 hover:text-white'}`}
                      >
                        {icon.comp}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-4 pt-2">
                  <button 
                    type="button"
                    onClick={() => { setShowNewFolderModal(false); setNewFolderName(''); }}
                    className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl transition-colors border border-white/5 font-bold"
                  >
                    {language === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-3 bg-[var(--color-emerald)] hover:bg-[var(--color-neon)] text-white hover:text-black rounded-xl transition-all font-bold"
                  >
                    {language === 'ar' ? 'إنشاء المجلد' : 'Create Folder'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Lock Confirmation Modal */}
      <AnimatePresence>
        {showLockConfirm && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0c0c0c] border border-white/10 p-6 rounded-3xl max-w-sm w-full shadow-2xl text-center relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 to-transparent"></div>
              <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-500 mx-auto mb-4 animate-pulse">
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
              <h3 className="text-xl font-bold text-white mb-2">{language === 'ar' ? 'قفل الخزنة' : 'Lock Vault'}</h3>
              <p className="text-sm text-gray-400 mb-6">{language === 'ar' ? 'هل أنت متأكد أنك تريد قفل الخزنة والعودة لشاشة الملفات الشخصية؟' : 'Are you sure you want to lock the vault and return to profile selection?'}</p>
              <div className="flex gap-4">
                <button 
                  onClick={() => setShowLockConfirm(false)}
                  className="flex-1 py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl transition-colors border border-white/5 font-bold"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button 
                  onClick={() => { setShowLockConfirm(false); onLock(); }}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-all font-bold"
                >
                  {language === 'ar' ? 'قفل الخزنة' : 'Lock'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function HealthDashboard({ items }) {
  const { t } = useLanguage();
  const passwords = items.filter(i => i.type !== 'note');
  const strong = passwords.filter(i => i.strength === 'strong').length;
  const medium = passwords.filter(i => i.strength === 'medium').length;
  const weak = passwords.filter(i => i.strength === 'weak').length;
  const total = passwords.length;

  const weakItems = passwords.filter(i => i.strength === 'weak');

  const getPercentage = (count) => total === 0 ? 0 : Math.round((count / total) * 100);

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div className="border-b border-white/10 pb-6 mb-8">
        <h2 className="text-4xl font-black text-white tracking-widest uppercase">{t('health_title')}</h2>
        <p className="text-gray-400 mt-2">{t('health_desc')}</p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[#111] border border-white/5 rounded-3xl p-6 shadow-xl relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-neon)]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="text-gray-400 mb-2 font-bold tracking-widest uppercase text-xs">{t('health_strong')}</div>
          <div className="text-5xl font-black text-[var(--color-neon)] mb-4">{strong}</div>
          <div className="w-full bg-black/50 rounded-full h-2">
            <motion.div 
              initial={{ width: 0 }} animate={{ width: `${getPercentage(strong)}%` }} transition={{ duration: 1 }}
              className="bg-[var(--color-neon)] h-2 rounded-full shadow-[0_0_10px_var(--color-neon)]"
            ></motion.div>
          </div>
        </div>
        
        <div className="bg-[#111] border border-white/5 rounded-3xl p-6 shadow-xl relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="text-gray-400 mb-2 font-bold tracking-widest uppercase text-xs">{t('health_medium')}</div>
          <div className="text-5xl font-black text-yellow-500 mb-4">{medium}</div>
          <div className="w-full bg-black/50 rounded-full h-2">
            <motion.div 
              initial={{ width: 0 }} animate={{ width: `${getPercentage(medium)}%` }} transition={{ duration: 1 }}
              className="bg-yellow-500 h-2 rounded-full shadow-[0_0_10px_rgba(234,179,8,0.8)]"
            ></motion.div>
          </div>
        </div>

        <div className="bg-[#111] border border-white/5 rounded-3xl p-6 shadow-xl relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-red-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="text-gray-400 mb-2 font-bold tracking-widest uppercase text-xs">{t('health_weak')}</div>
          <div className="text-5xl font-black text-red-500 mb-4">{weak}</div>
          <div className="w-full bg-black/50 rounded-full h-2">
            <motion.div 
              initial={{ width: 0 }} animate={{ width: `${getPercentage(weak)}%` }} transition={{ duration: 1 }}
              className="bg-red-500 h-2 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.8)]"
            ></motion.div>
          </div>
        </div>
      </div>

      {weakItems.length > 0 ? (
        <div className="mt-12 bg-red-500/5 border border-red-500/20 rounded-3xl p-8 relative overflow-hidden">
          <div className="absolute -top-10 -right-10 opacity-5 text-red-500"><Shield className="w-64 h-64" /></div>
          <h3 className="text-2xl font-black text-red-400 mb-2 flex items-center gap-3">
            <Shield className="w-8 h-8" />
            {t('health_action_req')}
          </h3>
          <p className="text-gray-400 mb-8 max-w-xl">{t('health_action_desc')}</p>
          <div className="space-y-3 relative z-10">
            {weakItems.map(item => (
              <div key={item.id} className="flex justify-between items-center bg-[#0a0a0a] p-5 rounded-2xl border border-red-500/20 hover:border-red-500/50 transition-colors">
                <div className="flex flex-col">
                  <span className="font-bold text-white text-lg">{item.title}</span>
                  <span className="text-sm text-gray-500 font-mono mt-1">{item.username}</span>
                </div>
                <span className="px-4 py-2 bg-red-500/10 text-red-400 rounded-full text-xs font-black uppercase tracking-widest border border-red-500/20">
                  {t('health_compromised')}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-12 bg-[var(--color-emerald)]/10 border border-[var(--color-emerald)]/30 rounded-3xl p-8 text-center flex flex-col items-center">
          <div className="w-20 h-20 bg-[var(--color-emerald)]/20 rounded-full flex items-center justify-center mb-4">
            <Shield className="w-10 h-10 text-[var(--color-neon)]" />
          </div>
          <h3 className="text-2xl font-black text-[var(--color-neon)] mb-2">{t('health_secure')}</h3>
          <p className="text-gray-400">{t('health_secure_desc')}</p>
        </div>
      )}
    </div>
  );
}

function TotpBadge({ secret, allowCopy }) {
  const [totp, setTotp] = useState(null);

  useEffect(() => {
    let active = true;
    const tick = async () => {
      const res = await generateTOTP(secret);
      if (active) setTotp(res);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [secret]);

  if (!totp) return null;

  return (
    <div className="inline-flex items-center gap-2 bg-black/50 border border-[var(--color-neon)]/30 rounded-lg px-2.5 py-1 text-xs font-mono mb-2">
      <span className="text-[var(--color-neon)] font-bold tracking-widest">
        {totp.code.slice(0, 3)} {totp.code.slice(3)}
      </span>
      <span className={`text-[10px] ${totp.remaining <= 5 ? 'text-red-400 font-bold' : 'text-gray-400'}`}>
        {totp.remaining}s
      </span>
      {allowCopy && (
        <button
          type="button"
          onClick={() => secureCopy(totp.code)}
          title="Copy 2FA Code"
          className="text-gray-400 hover:text-[var(--color-neon)] transition-colors cursor-pointer"
        >
          <Copy className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

function SidebarItem({ icon, label, active, onClick }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${active ? 'bg-[var(--color-neon)]/20 text-[var(--color-neon)] font-bold' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}>
      {icon}
      <span>{label}</span>
    </button>
  );
}
