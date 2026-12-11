import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Shield, Wand2, RotateCcw, Eye, EyeOff, Folder, Briefcase, CreditCard, Users, User, Key, ShoppingCart, Gamepad2, Code } from 'lucide-react';
import GeneratorWidget from './GeneratorWidget';
import CustomSelect from './CustomSelect';
import zxcvbn from 'zxcvbn';
import { useLanguage } from '../LanguageContext';

export default function AddPasswordModal({ isOpen, onClose, onSave, itemToEdit }) {
  const { t, language } = useLanguage();
  const [title, setTitle] = useState('');
  const [itemType, setItemType] = useState('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [passwordHistory, setPasswordHistory] = useState([]);
  const [category, setCategory] = useState('Personal');
  const [protectionLevel, setProtectionLevel] = useState('normal');
  const [showGenerator, setShowGenerator] = useState(false);
  const [showUsername, setShowUsername] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [customCategory, setCustomCategory] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('Folder');

  const getSelectOptions = () => {
    const customList = JSON.parse(localStorage.getItem('vault_custom_folders') || '[]');
    return [
      { value: 'Personal', label: t('cat_personal') },
      { value: 'Work', label: t('cat_work') },
      { value: 'Finance', label: t('cat_finance') },
      { value: 'Social', label: t('cat_social') },
      ...customList.map(folder => ({ value: folder, label: folder })),
      { value: 'Custom', label: language === 'ar' ? 'مجلد مخصص جديد...' : 'Create New Folder...' }
    ];
  };

  const popularServices = [
    "GitHub", "Google", "Facebook", "Twitter", "X (Twitter)", "LinkedIn", 
    "Instagram", "Netflix", "Spotify", "Amazon", "Microsoft", "Apple", 
    "Discord", "Slack", "Steam", "Epic Games", "Dropbox", "PayPal", 
    "Reddit", "Twitch", "Yahoo", "Outlook", "ProtonMail", "Binance", "Coinbase"
  ];

  useEffect(() => {
    if (itemToEdit && isOpen) {
      setTitle(itemToEdit.title || '');
      setItemType(itemToEdit.type || 'password');
      if (itemToEdit.type === 'note') {
        setNoteContent(itemToEdit.password || '');
        setPassword('');
        setUsername('');
      } else {
        setUsername(itemToEdit.username || '');
        setPassword('********'); // Fake password for UI
        setNoteContent('');
      }
      
      const defaultCats = ['Personal', 'Work', 'Finance', 'Social'];
      if (defaultCats.includes(itemToEdit.category)) {
        setCategory(itemToEdit.category || 'Personal');
        setCustomCategory('');
      } else {
        setCategory('Custom');
        setCustomCategory(itemToEdit.category || '');
        const iconsMap = JSON.parse(localStorage.getItem('vault_folder_icons') || '{}');
        setSelectedIcon(iconsMap[itemToEdit.category] || 'Folder');
      }
      
      setProtectionLevel(itemToEdit.protectionLevel || 'normal');
    } else if (isOpen) {
      setTitle('');
      setItemType('password');
      setUsername('');
      setPassword('');
      setNoteContent('');
      setCategory('Personal');
      setCustomCategory('');
      setSelectedIcon('Folder');
      setProtectionLevel('normal');
      setShowUsername(false);
      setShowPassword(false);
      setPasswordHistory([]);
      setSuggestions([]);
    }
  }, [itemToEdit, isOpen]);

  const generatePassword = () => {
    if (password && !itemToEdit) {
      setPasswordHistory(prev => [...prev, password]);
    }
    const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~`|}{[]:;?><,./-=";
    let newPassword = "";
    // Using Web Crypto for better randomness instead of Math.random
    const randomArray = new Uint32Array(24);
    window.crypto.getRandomValues(randomArray);
    for (let i = 0, n = charset.length; i < 24; ++i) {
      newPassword += charset.charAt(randomArray[i] % n);
    }
    setPassword(newPassword);
  };

  const undoPassword = () => {
    if (passwordHistory.length > 0) {
      const history = [...passwordHistory];
      const previous = history.pop();
      setPasswordHistory(history);
      setPassword(previous);
    }
  };

  if (!isOpen) return null;

  const handleSave = (e) => {
    e.preventDefault();
    if (!title) return;
    if (!itemToEdit && itemType === 'password' && !password) return;
    if (!itemToEdit && itemType === 'note' && !noteContent) return;
    
    let finalPassword = itemType === 'note' ? noteContent : password;
    let finalStrength = 'weak';

    if (itemToEdit) {
      finalPassword = itemType === 'note' ? noteContent : itemToEdit.password;
      finalStrength = itemToEdit.strength;
    } else if (itemType === 'password') {
      const strengthScore = zxcvbn(password).score;
      finalStrength = strengthScore >= 3 ? 'strong' : strengthScore >= 2 ? 'medium' : 'weak';
    }

    let finalCategory = category;
    if (category === 'Custom') {
      finalCategory = customCategory.trim() || 'Custom';
      
      const currentIcons = JSON.parse(localStorage.getItem('vault_folder_icons') || '{}');
      currentIcons[finalCategory] = selectedIcon;
      localStorage.setItem('vault_folder_icons', JSON.stringify(currentIcons));

      const customList = JSON.parse(localStorage.getItem('vault_custom_folders') || '[]');
      if (!customList.includes(finalCategory)) {
        customList.push(finalCategory);
        localStorage.setItem('vault_custom_folders', JSON.stringify(customList));
      }
    }

    onSave({
      id: itemToEdit ? itemToEdit.id : Date.now(),
      type: itemType,
      title,
      username: itemType === 'note' ? '' : username,
      password: finalPassword,
      category: finalCategory,
      protectionLevel,
      strength: itemType === 'note' ? 'none' : finalStrength
    });
    
    // Reset handled by useEffect on reopen
    setShowGenerator(false);
    onClose();
  };

  const generateAlias = () => {
    if (!title) return;
    
    let base = username || "myemail@gmail.com";
    const parts = base.split('@');
    if (parts.length !== 2) return;
    
    const namePart = parts[0].split('+')[0];
    const domain = parts[1];
    const safeAlias = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    
    if (safeAlias) {
      setUsername(`${namePart}+${safeAlias}@${domain}`);
    }
  };

  const handleTitleChange = (e) => {
    const val = e.target.value;
    setTitle(val);
    if (val.length > 0) {
      const matches = popularServices.filter(s => s.toLowerCase().includes(val.toLowerCase()) && s.toLowerCase() !== val.toLowerCase());
      setSuggestions(matches);
    } else {
      setSuggestions([]);
    }
  };

  const handleSelectSuggestion = (s) => {
    setTitle(s);
    setSuggestions([]);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          onClick={onClose}
        ></motion.div>

        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`relative z-10 w-full bg-[#0a0a0a] border border-white/10 rounded-3xl shadow-2xl flex flex-col md:flex-row transition-all duration-300 ${showGenerator ? 'max-w-4xl' : 'max-w-2xl'}`}
        >
          {/* Form Section */}
          <div className="flex-1 p-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                <Shield className="text-[var(--color-neon)]" />
                New Item
              </h2>
              <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex gap-2 p-1 bg-[#131313] border border-white/10 rounded-xl mb-4">
                <button 
                  type="button"
                  onClick={() => !itemToEdit && setItemType('password')}
                  className={`flex-1 py-2 text-center rounded-lg transition-colors ${itemType === 'password' ? 'bg-[var(--color-neon)] text-black font-bold shadow-md' : 'text-gray-400 hover:text-white'}`}
                >
                  {t('password_type')}
                </button>
                <button 
                  type="button"
                  onClick={() => !itemToEdit && setItemType('note')}
                  className={`flex-1 py-2 text-center rounded-lg transition-colors ${itemType === 'note' ? 'bg-[var(--color-emerald)] text-white font-bold shadow-md' : 'text-gray-400 hover:text-white'}`}
                >
                  {t('note_type')}
                </button>
              </div>

              <div className="relative">
                <label className="block text-sm text-gray-400 mb-1">{t('add_title')}</label>
                <input 
                  type="text" required
                  value={title} onChange={handleTitleChange}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
                  placeholder="e.g. GitHub"
                />
                <AnimatePresence>
                  {suggestions.length > 0 && (
                    <motion.ul 
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute left-0 right-0 top-full mt-2 bg-[#1a1a1a] border border-[var(--color-neon-dim)] rounded-xl shadow-[0_5_20px_rgba(0,0,0,0.5)] overflow-hidden z-50 max-h-48 overflow-y-auto"
                    >
                      {suggestions.map(s => (
                        <li 
                          key={s} 
                          onClick={() => handleSelectSuggestion(s)}
                          className="px-4 py-3 hover:bg-[var(--color-neon-dim)] cursor-pointer text-gray-200 transition-colors border-b border-white/5 last:border-0 font-medium"
                        >
                          {s}
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>

              {itemType === 'password' && (
                <>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">{t('add_user')}</label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input 
                          type={showUsername ? "text" : "password"} 
                          value={username} onChange={(e) => setUsername(e.target.value)}
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors pr-12"
                          placeholder="user@example.com"
                        />
                        <button 
                          type="button"
                          onClick={() => setShowUsername(!showUsername)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                          title="Toggle Visibility"
                        >
                          {showUsername ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                      <button 
                        type="button"
                        onClick={generateAlias}
                        title="Generate Plus-Alias (requires Title)"
                        className="p-3 rounded-xl border border-white/10 bg-white/5 text-gray-400 hover:text-white hover:border-[var(--color-neon)] transition-colors flex items-center justify-center shrink-0"
                      >
                        <Shield className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm text-gray-400 mb-1">{t('add_pwd')}</label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input 
                          type={itemToEdit ? "password" : (showPassword ? "text" : "password")} required
                          value={password} onChange={(e) => setPassword(e.target.value)}
                          disabled={!!itemToEdit}
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors font-mono pr-24 disabled:opacity-30 disabled:cursor-not-allowed"
                          placeholder="••••••••"
                        />
                        {!itemToEdit && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                            <button 
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="text-gray-400 hover:text-white transition-colors"
                              title="Toggle Visibility"
                            >
                              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                        )}
                      </div>
                      {!itemToEdit && passwordHistory.length > 0 && (
                        <button 
                          type="button"
                          onClick={undoPassword}
                          title="Undo Password"
                          className="p-3 rounded-xl border border-white/10 bg-white/5 text-gray-400 hover:text-white transition-colors flex items-center justify-center shrink-0"
                        >
                          <RotateCcw className="w-5 h-5" />
                        </button>
                      )}
                      {!itemToEdit && (
                        <button 
                          type="button"
                          onClick={() => setShowGenerator(!showGenerator)}
                          className={`p-3 rounded-xl border transition-colors flex items-center justify-center shrink-0 ${showGenerator ? 'bg-[var(--color-neon)] border-[var(--color-neon)] text-black' : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:border-[var(--color-neon)]'}`}
                        >
                          <Wand2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}

              {itemType === 'note' && (
                <div>
                  <label className="block text-sm text-gray-400 mb-1">{t('note_type')}</label>
                  <textarea 
                    required
                    value={noteContent} onChange={(e) => setNoteContent(e.target.value)}
                    disabled={!!itemToEdit}
                    className="w-full h-32 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors resize-none disabled:opacity-30 disabled:cursor-not-allowed"
                    placeholder="Enter your private notes or seed phrases here..."
                  />
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <CustomSelect 
                    label={t('add_category')}
                    value={category}
                    onChange={setCategory}
                    options={getSelectOptions()}
                  />
                </div>
                <div className="flex-1">
                  <CustomSelect 
                    label={t('add_security')}
                    value={protectionLevel}
                    onChange={setProtectionLevel}
                    infoText={t('prot_info')}
                    options={[
                      { value: 'normal', label: t('prot_normal') },
                      { value: 'maximum', label: t('prot_maximum') }
                    ]}
                  />
                </div>
              </div>

              {category === 'Custom' && (
                <div className="space-y-4 bg-white/5 p-5 rounded-2xl border border-white/5 mt-2">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">{language === 'ar' ? 'اسم المجلد المخصص' : 'Custom Folder Name'}</label>
                    <input 
                      type="text" required
                      value={customCategory} onChange={(e) => setCustomCategory(e.target.value)}
                      className="w-full bg-[#0d0d0d] border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
                      placeholder={language === 'ar' ? 'مثال: الألعاب' : 'e.g. Gaming'}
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
                          onClick={() => setSelectedIcon(icon.name)}
                          className={`p-3 rounded-xl border transition-all ${selectedIcon === icon.name ? 'bg-[var(--color-neon)]/20 border-[var(--color-neon)] text-[var(--color-neon)]' : 'bg-black/40 border-white/5 text-gray-400 hover:text-white'}`}
                        >
                          {icon.comp}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <button 
                type="submit"
                className="w-full mt-4 py-4 rounded-xl bg-[var(--color-emerald)] hover:bg-[var(--color-neon)] text-white hover:text-black font-bold text-lg transition-colors shadow-lg"
              >
                {t('save_item')}
              </button>
            </form>
          </div>

          {/* Generator Section (Slides in) */}
          <AnimatePresence>
            {showGenerator && (
              <motion.div 
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 350, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                className="hidden md:block bg-[#111] border-l border-white/5 rounded-r-3xl overflow-hidden"
              >
                <div className="p-8 w-[350px]">
                  <GeneratorWidget 
                    onClose={() => setShowGenerator(false)}
                    onSelect={(pwd) => { 
                      if (password) {
                        setPasswordHistory(prev => [...prev, password]);
                      }
                      setPassword(pwd); 
                      setShowGenerator(false); 
                    }} 
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mobile Generator Overlay */}
          <AnimatePresence>
            {showGenerator && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="md:hidden bg-[#111] border-t border-white/5 rounded-b-3xl overflow-hidden"
              >
                <div className="p-4">
                  <GeneratorWidget 
                    onClose={() => setShowGenerator(false)}
                    onSelect={(pwd) => { 
                      if (password) {
                        setPasswordHistory(prev => [...prev, password]);
                      }
                      setPassword(pwd); 
                      setShowGenerator(false); 
                    }} 
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

        </motion.div>
      </div>
    </AnimatePresence>
  );
}
