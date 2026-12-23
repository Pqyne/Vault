import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, Upload, Check, ArrowLeft, Trash2, AlertTriangle, Pencil, Loader2, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../LanguageContext';
import Cropper from 'react-easy-crop';
import getCroppedImg from '../utils/cropImage';
import { deletePanicUser } from '../services/PanicAuthService';
import { removeUserVaultData } from '../storage/VaultStore';

const makeOfflineAvatar = (bg, accent, label) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="${bg}"/><circle cx="60" cy="46" r="22" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="3"/><path d="M24 102c6-20 22-30 36-30s30 10 36 30" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/><text x="60" y="53" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="#ffffff">${label}</text></svg>`
  )}`;

const predefinedAvatars = [
  makeOfflineAvatar('#101815', '#00ff41', 'A'),
  makeOfflineAvatar('#0f172a', '#10b981', 'F'),
  makeOfflineAvatar('#161224', '#22d3ee', 'N'),
  makeOfflineAvatar('#1f1318', '#f43f5e', 'J'),
  makeOfflineAvatar('#1c1917', '#eab308', 'M'),
  makeOfflineAvatar('#111827', '#a855f7', 'L'),
];

export default function UserSelectionScreen({ onSelectUser, onBack, onVerifyPassword }) {
  const { language, t } = useLanguage();
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [users, setUsers] = useState([]);
  
  const [isAdding, setIsAdding] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [newUserName, setNewUserName] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(predefinedAvatars[0]);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  
  // Cropper State
  const [imageSrc, setImageSrc] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [isCropping, setIsCropping] = useState(false);

  useEffect(() => {
    try {
      const storedUsers = localStorage.getItem('vault_users');
      if (storedUsers) {
        const parsed = JSON.parse(storedUsers);
        if (Array.isArray(parsed) && parsed.length > 0) {
          let migrated = false;
          const sanitized = parsed.map((u, idx) => {
            if (typeof u.avatar === 'string' && u.avatar.includes('dicebear.com')) {
              migrated = true;
              return { ...u, avatar: predefinedAvatars[idx % predefinedAvatars.length] };
            }
            return u;
          });
          setUsers(sanitized);
          if (migrated) {
            localStorage.setItem('vault_users', JSON.stringify(sanitized));
          }
          return;
        }
      }
    } catch {
      // Fall through to default user
    }
    const defaultUser = { id: 'default', name: 'Admin', avatar: predefinedAvatars[0], color: 'var(--color-neon)' };
    setUsers([defaultUser]);
    localStorage.setItem('vault_users', JSON.stringify([defaultUser]));
  }, []);

  const handleAddUser = (e) => {
    e.preventDefault();
    if (!newUserName.trim()) return;
    
    if (editingUserId) {
      const updatedUsers = users.map(u => 
        u.id === editingUserId ? { ...u, name: newUserName, avatar: selectedAvatar } : u
      );
      setUsers(updatedUsers);
      localStorage.setItem('vault_users', JSON.stringify(updatedUsers));
    } else {
      const newUser = {
        id: Date.now().toString(),
        name: newUserName,
        avatar: selectedAvatar,
        color: 'var(--color-emerald)'
      };
      const updatedUsers = [...users, newUser];
      setUsers(updatedUsers);
      localStorage.setItem('vault_users', JSON.stringify(updatedUsers));
    }
    
    // Reset
    setNewUserName('');
    setSelectedAvatar(predefinedAvatars[0]);
    setIsAdding(false);
    setEditingUserId(null);
  };

  const handleDeleteUser = async (id) => {
    setIsDeleting(true);
    setDeleteError(false);
    
    // Check password
    if (onVerifyPassword) {
      const isValid = await onVerifyPassword(id, deletePassword, { allowEmptyVault: true });
      if (!isValid) {
        setDeleteError(true);
        setIsDeleting(false);
        return;
      }
    }

    const updatedUsers = users.filter(u => u.id !== id);
    setUsers(updatedUsers);
    localStorage.setItem('vault_users', JSON.stringify(updatedUsers));
    // Also remove their specific vault data and encrypted panic record
    localStorage.removeItem(`vault_data_${id}`);
    await removeUserVaultData(id);
    await deletePanicUser(id);
    
    setDeleteConfirmId(null);
    setDeletePassword('');
    setIsDeleting(false);
    
    if (focusedIndex >= updatedUsers.length) {
      setFocusedIndex(Math.max(0, updatedUsers.length - 1));
    }
  };

  const onFileChange = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      let imageDataUrl = await readFile(file);
      setImageSrc(imageDataUrl);
      setIsCropping(true);
    }
  };

  const readFile = (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(reader.result), false);
      reader.readAsDataURL(file);
    });
  };

  const onCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const showCroppedImage = useCallback(async () => {
    try {
      const croppedImage = await getCroppedImg(imageSrc, croppedAreaPixels);
      setSelectedAvatar(croppedImage);
      setIsCropping(false);
      setImageSrc(null);
    } catch (e) {
      console.error(e);
    }
  }, [imageSrc, croppedAreaPixels]);

  return (
    <div className="flex flex-col items-center justify-center h-screen w-full bg-[#0a0a0a] text-white relative overflow-hidden z-10">
      {onBack && (
        <button 
          onClick={onBack}
          className="absolute top-8 left-8 bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/30 text-gray-400 hover:text-white flex items-center gap-3 transition-all duration-300 z-20 px-6 py-3 rounded-2xl shadow-xl backdrop-blur-sm"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="font-bold tracking-widest uppercase text-xs">{language === 'ar' ? 'الرئيسية' : 'Home'}</span>
        </button>
      )}
      
      {/* Xbox-style Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[var(--color-neon)] rounded-full blur-[250px] opacity-[0.05] pointer-events-none"></div>

      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-16 text-center z-10"
      >
        <h1 className="text-5xl font-black tracking-widest mb-4">
          {language === 'ar' ? 'اختر ملفك الشخصي' : 'Select your profile'}
        </h1>
        <p className="text-gray-400 text-lg">
          {language === 'ar' ? 'لفتح الخزنة الخاصة بك' : 'To unlock your vault'}
        </p>
      </motion.div>

      <div className="flex items-center justify-center gap-8 z-10 flex-wrap px-4">
        {users.map((user, idx) => {
          const isFocused = focusedIndex === idx;
          return (
            <motion.div
              key={user.id}
              onHoverStart={() => setFocusedIndex(idx)}
              onFocus={() => setFocusedIndex(idx)}
              tabIndex={0}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ 
                scale: isFocused ? 1.1 : 0.9, 
                opacity: isFocused ? 1 : 0.5 
              }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className={`relative flex flex-col items-center p-6 rounded-3xl outline-none transition-all ${isFocused ? 'ring-4 ring-[var(--color-neon)] bg-white/5 shadow-[0_0_50px_var(--color-neon-dim)]' : 'hover:bg-white/5'}`}
            >
              <button 
                onClick={() => onSelectUser(user)}
                className="flex flex-col items-center gap-6 w-full outline-none"
              >
                <div className={`w-40 h-40 rounded-full overflow-hidden border-4 bg-[#111] shadow-2xl transition-colors ${isFocused ? 'border-[var(--color-neon)]' : 'border-transparent'}`}>
                  <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                </div>
                <span className={`text-2xl font-bold tracking-wider ${isFocused ? 'text-white' : 'text-gray-500'}`}>{user.name}</span>
              </button>
              
              {/* Toolbar */}
              <div className="h-12 mt-4 flex items-center justify-center gap-2 transition-all duration-300" style={{ opacity: isFocused ? 1 : 0, pointerEvents: isFocused ? 'auto' : 'none' }}>
                <button
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    setEditingUserId(user.id);
                    setNewUserName(user.name);
                    setSelectedAvatar(user.avatar);
                    setIsAdding(true);
                  }}
                  className="bg-white/10 hover:bg-white/20 text-white rounded-full p-2 backdrop-blur-md border border-white/20 transition-all flex items-center justify-center shadow-lg group/btn"
                  title="Edit Profile"
                >
                  <Pencil className="w-5 h-5 text-gray-300 group-hover/btn:text-white" />
                </button>
                {users.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(user.id); }}
                    className="bg-red-500/10 hover:bg-red-500/30 text-red-500 hover:text-red-400 rounded-full p-2 backdrop-blur-md border border-red-500/30 transition-all flex items-center justify-center shadow-lg group/btn"
                    title="Delete Profile"
                  >
                    <Trash2 className="w-5 h-5 group-hover/btn:scale-110 transition-transform" />
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}

        {/* Add Profile Button (Max 8) */}
        {users.length < 8 && (
          <motion.button
          onHoverStart={() => setFocusedIndex(users.length)}
          onFocus={() => setFocusedIndex(users.length)}
          onClick={() => setIsAdding(true)}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ 
            scale: focusedIndex === users.length ? 1.1 : 0.9, 
            opacity: focusedIndex === users.length ? 1 : 0.5 
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className={`relative flex flex-col items-center gap-6 p-8 rounded-3xl outline-none transition-all ${focusedIndex === users.length ? 'ring-4 ring-gray-400 bg-white/5 shadow-xl' : 'hover:bg-white/5'}`}
        >
          <div className="w-40 h-40 rounded-full flex items-center justify-center bg-[#111] border-4 border-transparent shadow-2xl">
            <Plus className="w-16 h-16 text-gray-500" />
          </div>
          <span className={`text-2xl font-bold tracking-wider ${focusedIndex === users.length ? 'text-white' : 'text-gray-500'}`}>
            {language === 'ar' ? 'إضافة جديد' : 'Add New'}
          </span>
        </motion.button>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
              onClick={() => {
                setDeleteConfirmId(null);
                setDeletePassword('');
                setDeleteError(false);
              }}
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
                    {language === 'ar' ? 'حذف الملف الشخصي' : 'Delete Profile'}
                  </h2>
                  <p className="text-center text-gray-400 mb-6 leading-relaxed">
                    {language === 'ar' 
                      ? 'سيؤدي هذا إلى حذف الملف الشخصي وجميع كلمات المرور الخاصة به نهائياً. أدخل كلمة المرور الرئيسية لتأكيد الحذف.' 
                      : 'This will permanently delete this profile and all its saved passwords. Enter Master Password to confirm.'}
                  </p>

                  <div className="mb-6 relative">
                    <input 
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder={language === 'ar' ? 'كلمة المرور الرئيسية' : 'Master Password'}
                      className={`w-full bg-black/40 border ${deleteError ? 'border-red-500 shadow-[0_0_10px_rgba(255,0,0,0.5)]' : 'border-white/10 focus:border-red-500'} rounded-xl px-4 py-3 text-white placeholder-gray-500 outline-none transition-all text-center ${deletePassword ? 'tracking-widest font-mono' : 'tracking-normal font-sans'} font-bold`}
                      autoFocus
                    />
                    {deleteError && (
                      <div className="flex items-center justify-center gap-2 text-red-400 text-sm mt-2">
                        <ShieldAlert className="w-4 h-4" />
                        <span>{language === 'ar' ? 'كلمة المرور غير صحيحة' : 'Invalid Password'}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-4">
                    <button 
                      onClick={() => {
                        setDeleteConfirmId(null);
                        setDeletePassword('');
                        setDeleteError(false);
                      }}
                      className="flex-1 py-3 px-4 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors font-bold"
                    >
                      {language === 'ar' ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button 
                      onClick={() => handleDeleteUser(deleteConfirmId)}
                      disabled={isDeleting || deletePassword.length < 4}
                      className="flex-1 py-3 px-4 rounded-xl bg-red-500/20 text-red-500 border border-red-500/50 hover:bg-red-500 hover:text-white transition-all font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4" />
                          <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add User Modal */}
      <AnimatePresence>
        {isAdding && !isCropping && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setIsAdding(false)}
            ></motion.div>
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative z-10 w-full max-w-lg bg-[#131313] border border-white/10 p-8 rounded-3xl shadow-2xl"
            >
              <button 
                onClick={() => {
                  setIsAdding(false);
                  setEditingUserId(null);
                  setNewUserName('');
                  setSelectedAvatar(predefinedAvatars[0]);
                }}
                className="absolute top-4 right-4 text-gray-500 hover:text-white transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
              
              <h2 className="text-3xl font-black mb-6">
                {editingUserId 
                  ? (language === 'ar' ? 'تعديل الملف الشخصي' : 'Edit Profile') 
                  : (language === 'ar' ? 'ملف شخصي جديد' : 'New Profile')}
              </h2>
              
              <form onSubmit={handleAddUser} className="space-y-6">
                
                {/* Avatar Selection */}
                <div>
                  <label className="block text-sm text-gray-400 mb-4">
                    {language === 'ar' ? 'اختر صورة للملف' : 'Choose an Avatar'}
                  </label>
                  <div className="flex flex-wrap gap-4 mb-4">
                    {predefinedAvatars.map((av, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedAvatar(av)}
                        className={`w-16 h-16 rounded-full overflow-hidden border-2 transition-all ${selectedAvatar === av ? 'border-[var(--color-neon)] scale-110 shadow-[0_0_15px_var(--color-neon-dim)]' : 'border-transparent opacity-50 hover:opacity-100'}`}
                      >
                        <img src={av} alt="avatar" className="w-full h-full object-cover bg-[#111]" />
                      </button>
                    ))}
                    
                    {/* Upload Custom Avatar */}
                    <div className="relative w-16 h-16 rounded-full border-2 border-dashed border-gray-500 hover:border-white transition-all flex items-center justify-center cursor-pointer opacity-80 hover:opacity-100">
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={onFileChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        title={language === 'ar' ? 'رفع صورة' : 'Upload Image'}
                      />
                      <Upload className="w-6 h-6 text-gray-400" />
                    </div>
                  </div>
                  {/* Current Selected Avatar Preview if Custom */}
                  {!predefinedAvatars.includes(selectedAvatar) && (
                    <div className="flex items-center gap-4 mt-4">
                      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[var(--color-neon)] shadow-[0_0_15px_var(--color-neon-dim)]">
                        <img src={selectedAvatar} alt="Custom" className="w-full h-full object-cover" />
                      </div>
                      <span className="text-sm text-[var(--color-neon)]">Custom image selected</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-2">
                    {language === 'ar' ? 'اسم المستخدم' : 'Profile Name'}
                  </label>
                  <input 
                    type="text" 
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    required
                    placeholder={language === 'ar' ? 'مثال: Ahmed' : 'e.g. John'}
                    className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors"
                  />
                </div>
                
                <button 
                  type="submit"
                  className="w-full bg-[var(--color-neon)] text-black font-bold py-3 rounded-xl hover:bg-[var(--color-emerald)] transition-colors shadow-[0_0_15px_var(--color-neon-dim)]"
                >
                  {language === 'ar' ? 'إضافة الملف' : 'Add Profile'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cropper Modal */}
      <AnimatePresence>
        {isCropping && imageSrc && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-md"
            ></motion.div>
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="relative z-10 w-full max-w-2xl bg-[#131313] border border-white/10 p-6 rounded-3xl shadow-2xl flex flex-col"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold">
                  {language === 'ar' ? 'قص الصورة' : 'Crop Image'}
                </h2>
                <button 
                  onClick={() => { setIsCropping(false); setImageSrc(null); }}
                  className="text-gray-500 hover:text-white"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="relative w-full h-[400px] bg-black rounded-xl overflow-hidden mb-6">
                <Cropper
                  image={imageSrc}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  cropShape="round"
                  showGrid={false}
                  onCropChange={setCrop}
                  onCropComplete={onCropComplete}
                  onZoomChange={setZoom}
                />
              </div>

              <div className="flex items-center gap-4 mb-6">
                <span className="text-sm text-gray-400">Zoom</span>
                <input
                  type="range"
                  value={zoom}
                  min={1}
                  max={3}
                  step={0.1}
                  aria-labelledby="Zoom"
                  onChange={(e) => setZoom(e.target.value)}
                  className="w-full accent-[var(--color-neon)]"
                />
              </div>

              <button 
                onClick={showCroppedImage}
                className="w-full bg-[var(--color-neon)] text-black font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-[var(--color-emerald)] transition-colors"
              >
                <Check className="w-5 h-5" />
                <span>{language === 'ar' ? 'حفظ الصورة' : 'Save Image'}</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
