import React, { useEffect, useRef, useState } from 'react';
import { Shield, ChevronDown, Heart, Globe2, X, ArrowRight, Upload, Settings, ShieldCheck, Database, Lock, AlertCircle, Unlock, Eye, EyeOff, Folder } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../LanguageContext';
import GlobeBackground from './GlobeBackground';
import zxcvbn from 'zxcvbn';
import { deriveMasterKey, decryptVault } from '../crypto/CryptoEngine';
import { importUserVaultBundle, decodeBase64ToBytes } from '../storage/VaultStore';

export const ShaderBackground = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function syncSize() {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }
    window.addEventListener('resize', syncSize);
    syncSize();

    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return;

    const vs = `attribute vec2 a_position;
varying vec2 v_texCoord;
void main() {
  v_texCoord = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;
    const fs = `precision highp float;
varying vec2 v_texCoord;
uniform float u_time;
uniform vec2 u_resolution;

void main() {
    vec2 uv = v_texCoord;
    float noise1 = sin(uv.x * 2.0 + u_time * 0.3) * cos(uv.y * 2.0 + u_time * 0.2);
    float noise2 = sin(uv.x * 3.5 - u_time * 0.4) * cos(uv.y * 1.5 + u_time * 0.5);
    vec3 color = vec3(0.02, 0.02, 0.02); // Dark obsidian base
    vec3 glowColor = vec3(0.0, 1.0, 0.25); // Neon green
    float glow = smoothstep(0.3, 0.8, noise1 * 0.5 + 0.5);
    float glow2 = smoothstep(0.4, 0.9, noise2 * 0.5 + 0.5);
    color = mix(color, glowColor * 0.1, glow);
    color = mix(color, glowColor * 0.05, glow2);
    float vignette = 1.0 - smoothstep(0.5, 1.5, length(uv - 0.5) * 1.5);
    color *= vignette;
    gl_FragColor = vec4(color, 1.0);
}`;

    function cs(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }

    const p = gl.createProgram();
    gl.attachShader(p, cs(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, cs(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    gl.useProgram(p);

    const pos = gl.getAttribLocation(p, 'a_position');
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(p, 'u_time');
    let start = Date.now();
    let frame;
    function render() {
      gl.uniform1f(uTime, (Date.now() - start) * 0.001);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      frame = requestAnimationFrame(render);
    }
    render();
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', syncSize); };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-60" />;
};

export default function LandingPage({ onStart, onOpenSettings }) {
  const { language, t, changeLanguage } = useLanguage();
  const [showWhyModal, setShowWhyModal] = useState(false);
  const [showHowModal, setShowHowModal] = useState(false);
  const [hasExistingUsers, setHasExistingUsers] = useState(false);
  const fileInputRef = useRef(null);

  const handleRestoreBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (data.vault_backup && Array.isArray(data.users) && data.vaults && typeof data.vaults === 'object') {
          const sanitizedUsers = data.users
            .filter(u => u && typeof u.id === 'string' && u.id.trim())
            .map(u => ({
              ...u,
              name: typeof u.name === 'string' ? u.name : (typeof u.username === 'string' ? u.username : 'User'),
              avatar: typeof u.avatar === 'string' && (u.avatar.startsWith('data:image/') || u.avatar.startsWith('/')) ? u.avatar : ''
            }));
          for (const [userId, bundle] of Object.entries(data.vaults)) {
            await importUserVaultBundle(userId, bundle);
          }
          localStorage.setItem('vault_users', JSON.stringify(sanitizedUsers));
          alert(t('restore_success'));
          onStart();
        } else {
          alert(t('restore_error'));
        }
      } catch (err) {
        console.error(err);
        alert(t('restore_error'));
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    try {
      const storedUsers = localStorage.getItem('vault_users');
      if (storedUsers) {
        const parsed = JSON.parse(storedUsers);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setHasExistingUsers(true);
        }
      }
    } catch {
      setHasExistingUsers(false);
    }
  }, []);

  const toggleLanguage = () => {
    changeLanguage(language === 'en' ? 'ar' : 'en');
  };

  return (
    <div className="min-h-screen text-white relative overflow-x-hidden" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      
      {/* Background Shader, Ambient Glows & Cyber Grid */}
      <div className="fixed inset-0 z-[-1] overflow-hidden">
        <div className="dotted-overlay absolute inset-0 opacity-[0.4]"></div>
        {/* Subtle Cyber Grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff02_1px,transparent_1px),linear-gradient(to_bottom,#ffffff02_1px,transparent_1px)] bg-[size:4rem_4rem] pointer-events-none" />
        {/* Soft Ambient Neon Glows on Edges */}
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[var(--color-neon)] opacity-[0.03] blur-[150px] rounded-full pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[var(--color-emerald)] opacity-[0.03] blur-[150px] rounded-full pointer-events-none" />
      </div>

      {/* TopNavBar */}
      <nav className="fixed z-50 bg-black/20 backdrop-blur-xl border border-white/10 shadow-lg shadow-[var(--color-neon-dim)] transition-all duration-300 ease-in-out mt-6 mx-auto rounded-full max-w-3xl left-4 right-4 md:left-0 md:right-0">
        <div className="flex justify-between items-center px-6 py-3 mx-auto">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-[var(--color-neon)]" />
            <span className="font-bold text-gray-500 text-xl tracking-wider uppercase">vault</span>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={toggleLanguage}
              className="p-2 rounded-full hover:bg-white/10 transition-colors text-gray-300 hover:text-white flex items-center justify-center"
              title="Change Language"
            >
              <Globe2 className="w-5 h-5" />
              <span className="ml-2 font-bold text-sm uppercase">{language}</span>
            </button>

            <button 
              onClick={() => onOpenSettings && onOpenSettings('display')}
              className="p-2 rounded-full hover:bg-white/10 transition-colors text-gray-300 hover:text-white flex items-center justify-center"
              title={t('settings')}
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Why Modal */}
      <AnimatePresence>
        {showWhyModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
              onClick={() => setShowWhyModal(false)}
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative z-10 w-full max-w-2xl glass-card border border-white/20 shadow-[0_0_40px_var(--color-neon-dim)] rounded-3xl overflow-hidden"
            >
              <button 
                onClick={() => setShowWhyModal(false)}
                className="absolute top-6 right-6 p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="p-10 md:p-14 text-center">
                <div className="w-20 h-20 bg-[var(--color-neon-dim)] rounded-full flex items-center justify-center mx-auto mb-8 border border-[var(--color-neon)] shadow-[0_0_20px_var(--color-neon-dim)]">
                  <Heart className="w-10 h-10 text-[var(--color-neon)]" />
                </div>
                
                <h2 className="text-3xl font-black text-white mb-8 tracking-wide">
                  {t('why_title')}
                </h2>
                
                <div className="space-y-6 text-lg md:text-xl text-gray-300 leading-relaxed max-w-xl mx-auto font-medium">
                  <p>{t('why_p1')}</p>
                  <p>{t('why_p2')}</p>
                  <p className="text-[var(--color-neon)] drop-shadow-[0_0_10px_var(--color-neon-dim)] font-bold">
                    {t('why_p3')}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* How it works Modal */}
      <AnimatePresence>
        {showHowModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
              onClick={() => setShowHowModal(false)}
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative z-10 w-full max-w-2xl glass-card border border-white/20 shadow-[0_0_40px_var(--color-neon-dim)] rounded-3xl overflow-hidden"
            >
              <button 
                onClick={() => setShowHowModal(false)}
                className="absolute top-6 right-6 p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="p-10 md:p-14 text-center">
                <div className="w-20 h-20 bg-[var(--color-neon-dim)] rounded-full flex items-center justify-center mx-auto mb-8 border border-[var(--color-neon)] shadow-[0_0_20px_var(--color-neon-dim)]">
                  <Shield className="w-10 h-10 text-[var(--color-neon)]" />
                </div>
                
                <h2 className="text-3xl font-black text-white mb-8 tracking-wide">
                  {t('how_title')}
                </h2>
                
                <div className="space-y-6 text-lg md:text-xl text-gray-300 leading-relaxed max-w-xl mx-auto font-medium">
                  <p>{t('how_p1')}</p>
                  <p className="text-[var(--color-neon)] drop-shadow-[0_0_10px_var(--color-neon-dim)] font-bold">
                    {t('how_p2')}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Hero Section */}
      <main className="relative min-h-screen flex items-center justify-center pt-24">
        
        <GlobeBackground />

        <div className="container mx-auto px-6 relative z-10 flex flex-col items-center text-center">
          
          {/* Static Centerpiece */}
          <div className="mb-8 relative flex flex-col items-center">
            <div className="rounded-full flex items-center justify-center relative z-10">
              <h1 className="font-bold text-[var(--color-neon)] tracking-widest text-7xl md:text-9xl uppercase">
                VAULT
              </h1>
            </div>
          </div>

          <h1 className="text-4xl md:text-6xl font-bold text-white mb-6 max-w-4xl leading-tight">
            {t('landing_subtitle_part1')} <span className="text-[var(--color-neon)]">{t('landing_subtitle_part2')}</span>
          </h1>
          

          {/* Main Action Buttons */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-6 mt-12 w-full max-w-md mx-auto"
          >
            <button 
              onClick={onStart}
              className="w-full sm:w-auto relative group flex items-center justify-center"
            >
              <div className="relative w-full sm:w-auto px-10 py-5 bg-[#050505] rounded-xl flex items-center justify-center gap-3 border border-white/10 group-hover:border-[var(--color-neon)]/50 transition-colors">
                <span className="text-xl font-bold tracking-widest uppercase text-white group-hover:text-[var(--color-neon)] transition-colors">
                  {hasExistingUsers ? t('landing_open_vault') : t('landing_start')}
                </span>
                <ArrowRight className="w-6 h-6 text-gray-500 group-hover:text-[var(--color-neon)] group-hover:translate-x-2 transition-all duration-300" />
              </div>
            </button>

            <button 
              onClick={() => fileInputRef.current.click()}
              className="w-full sm:w-auto relative group flex items-center justify-center"
            >
              <div className="relative w-full sm:w-auto px-10 py-5 bg-[#050505] rounded-xl flex items-center justify-center gap-3 border border-white/10 hover:border-white/30 hover:bg-white/5 transition-all text-gray-400 hover:text-white">
                <Upload className="w-6 h-6 text-gray-500 group-hover:text-white" />
                <span className="text-xl font-bold tracking-widest uppercase">
                  {t('landing_restore')}
                </span>
              </div>
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleRestoreBackup} 
              accept=".json" 
              className="hidden" 
            />
            
            <div className="flex gap-4 w-full sm:w-auto justify-center mt-4 sm:mt-0">
              <button 
                onClick={() => setShowWhyModal(true)}
                className="text-gray-400 hover:text-white border border-white/10 hover:border-white/30 hover:bg-white/5 px-6 py-2 rounded-full font-bold tracking-wider transition-all duration-300 flex items-center gap-2 shadow-lg"
              >
                <Heart className="w-4 h-4 text-[var(--color-neon)]" />
                {t('landing_why')}
              </button>

              <button 
                onClick={() => setShowHowModal(true)}
                className="text-gray-400 hover:text-white border border-white/10 hover:border-white/30 hover:bg-white/5 px-6 py-2 rounded-full font-bold tracking-wider transition-all duration-300 flex items-center gap-2 shadow-lg"
              >
                {t('landing_how_it_works')}
              </button>
            </div>
          </motion.div>

          <div className="flex flex-col items-center gap-2 text-gray-500 animate-bounce mt-16">
            <ChevronDown className="w-6 h-6 text-[var(--color-neon)]" />
          </div>
        </div>

      </main>

      {/* About Section */}
      <section className="relative min-h-screen flex items-center justify-center py-24 z-10">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            
            <div className="bg-black/60 backdrop-blur-2xl border border-white/10 p-10 rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.8)] relative overflow-hidden group hover:border-white/20 transition-all duration-500">
              <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--color-emerald)]/10 rounded-full blur-[80px] -mr-32 -mt-32"></div>
              
              <div className="w-16 h-16 bg-[var(--color-neon)]/10 rounded-2xl flex items-center justify-center mb-8 border border-[var(--color-neon)]/30 group-hover:scale-110 transition-transform duration-500">
                <Shield className="w-8 h-8 text-[var(--color-neon)]" />
              </div>
              
              <h2 className="text-3xl md:text-5xl font-bold text-white mb-6 leading-tight relative z-10">
                {language === 'ar' ? 'حماية بياناتك ليست خياراً، بل ضرورة.' : 'Protecting your data is not an option, it\'s a necessity.'}
              </h2>
              
              <p className="text-gray-400 text-lg leading-relaxed mb-8 relative z-10">
                {language === 'ar' 
                  ? 'برنامج Vault يوفر لك بيئة مشفرة بالكامل بالاعتماد على خوارزميات عسكرية. لا توجد خوادم سحابية، لا توجد اشتراكات، كل شيء يتم حفظه على جهازك حصرياً.'
                  : 'Vault provides you with a fully encrypted environment relying on military-grade algorithms. No cloud servers, no subscriptions, everything is saved exclusively on your device.'}
              </p>
            </div>

            <div className="space-y-6">
              {[
                { 
                  title: language === 'ar' ? 'تشفير AES-GCM' : 'AES-GCM Encryption', 
                  desc: language === 'ar' ? 'المعيار الذهبي عالمياً في حماية البيانات وصد الهجمات.' : 'The global gold standard in data protection and attack prevention.' 
                },
                { 
                  title: language === 'ar' ? 'لا يتصل بالإنترنت' : 'Offline First', 
                  desc: language === 'ar' ? 'بياناتك لا تغادر جهازك أبداً، مما يضمن أماناً بنسبة 100%.' : 'Your data never leaves your device, guaranteeing 100% security.' 
                },
                { 
                  title: language === 'ar' ? 'أداء فائق السرعة' : 'Ultra Fast Performance', 
                  desc: language === 'ar' ? 'تم بناؤه ليكون أخف وأسرع من أي تطبيق آخر.' : 'Built to be lighter and faster than any other application.' 
                }
              ].map((feature, idx) => (
                <div key={idx} className="bg-black/40 backdrop-blur-xl border border-white/5 hover:border-[var(--color-neon)]/50 p-6 rounded-2xl transition-all duration-300 hover:bg-white/5 hover:translate-x-2 cursor-default">
                  <h3 className="text-xl font-bold text-[var(--color-neon)] mb-2">{feature.title}</h3>
                  <p className="text-gray-300 leading-relaxed">{feature.desc}</p>
                </div>
              ))}
            </div>

          </div>
        </div>
      </section>

      {/* Interactive Tools Section */}
      <section className="relative py-24 border-t border-white/5 bg-black/10 z-10">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-black text-white mb-4 tracking-wide uppercase">
              {language === 'ar' ? 'أدوات الأمان التفاعلية' : 'Interactive Security Tools'}
            </h2>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">
              {language === 'ar' 
                ? 'اختبر قوة حمايتك وتحقق من سلامة نسخك الاحتياطية محلياً 100% دون مغادرة المتصفح.' 
                : 'Test your password strength and verify backup integrity completely locally in-memory.'}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-12 items-start">
            {/* Password Tester */}
            <div className="bg-black/60 backdrop-blur-2xl border border-white/10 p-8 rounded-3xl relative overflow-hidden flex flex-col h-[520px]">
              <div className="flex items-center gap-3 mb-6">
                <ShieldCheck className="w-8 h-8 text-[var(--color-neon)]" />
                <h3 className="text-2xl font-black text-white">
                  {language === 'ar' ? 'مقياس قوة كلمة المرور' : 'Password Strength Check'}
                </h3>
              </div>
              <p className="text-gray-400 mb-6 text-sm">
                {language === 'ar' 
                  ? 'اكتب كلمة مرور لاختبار مدى تعقيدها ومقاومتها لهجمات التخمين.' 
                  : 'Evaluate entropy and strength to ensure your master password is impossible to crack.'}
              </p>
              
              <PasswordTester language={language} />
            </div>

            {/* Backup Verifier */}
            <div className="bg-black/60 backdrop-blur-2xl border border-white/10 p-8 rounded-3xl relative overflow-hidden flex flex-col h-[520px]">
              <div className="flex items-center gap-3 mb-6">
                <Database className="w-8 h-8 text-[var(--color-emerald)]" />
                <h3 className="text-2xl font-black text-white">
                  {language === 'ar' ? 'فاحص النسخ الاحتياطية' : 'Backup Integrity Checker'}
                </h3>
              </div>
              <p className="text-gray-400 mb-6 text-sm">
                {language === 'ar' 
                  ? 'تحقق من سلامة ملف النسخ الاحتياطي المشفر الخاص بك وتأكد من محتوياته محلياً.' 
                  : 'Verify your encrypted JSON backup file and preview metadata locally before restoring.'}
              </p>

              <BackupValidator language={language} />
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}

function PasswordTester({ language }) {
  const [pwd, setPwd] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!pwd) {
      setResult(null);
      return;
    }
    const res = zxcvbn(pwd);
    setResult(res);
  }, [pwd]);

  const getStrengthLabel = (score) => {
    if (language === 'ar') {
      if (score >= 4) return { text: 'قوية جداً (مستوى عسكري)', color: 'text-[var(--color-neon)]', barColor: 'bg-[var(--color-neon)]' };
      if (score >= 3) return { text: 'قوية', color: 'text-emerald-400', barColor: 'bg-emerald-500' };
      if (score >= 2) return { text: 'متوسطة', color: 'text-yellow-400', barColor: 'bg-yellow-500' };
      return { text: 'ضعيفة جداً', color: 'text-red-400', barColor: 'bg-red-500' };
    } else {
      if (score >= 4) return { text: 'Military Grade Strength', color: 'text-[var(--color-neon)]', barColor: 'bg-[var(--color-neon)]' };
      if (score >= 3) return { text: 'Strong', color: 'text-emerald-400', barColor: 'bg-emerald-500' };
      if (score >= 2) return { text: 'Medium', color: 'text-yellow-400', barColor: 'bg-yellow-500' };
      return { text: 'Very Weak', color: 'text-red-400', barColor: 'bg-red-500' };
    }
  };

  const strength = result ? getStrengthLabel(result.score) : null;

  return (
    <div className="space-y-6 flex-1 flex flex-col justify-between">
      <div className="space-y-4">
        <input
          type="password"
          value={pwd}
          onChange={(e) => setPwd(e.target.value)}
          placeholder={language === 'ar' ? 'اكتب كلمة مرور للتجربة...' : 'Type a test password...'}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-colors font-mono"
        />

        {pwd && result && (
          <div className="space-y-4">
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-400">{language === 'ar' ? 'مستوى الحماية:' : 'Security level:'}</span>
              <span className={`font-bold ${strength.color}`}>{strength.text}</span>
            </div>
            
            <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
              <div className={`h-full ${strength.barColor} transition-all duration-300`} style={{ width: `${(result.score + 1) * 20}%` }}></div>
            </div>

            {result.feedback && (result.feedback.warning || result.feedback.suggestions.length > 0) && (
              <div className="bg-white/5 border border-white/5 p-4 rounded-xl text-xs space-y-2 text-start" dir={language === 'ar' ? 'rtl' : 'ltr'}>
                {result.feedback.warning && (
                  <p className="text-red-400 font-bold">⚠️ {result.feedback.warning}</p>
                )}
                {result.feedback.suggestions.map((s, idx) => (
                  <p key={idx} className="text-gray-400">• {s}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="text-xs text-gray-500 border-t border-white/5 pt-4">
        {language === 'ar' 
          ? 'تنبيه: يتم الحساب محلياً بالكامل على جهازك، لا يتم إرسال أو حفظ الكلمة في أي مكان.' 
          : 'Note: Evaluated completely locally on your device. Your entry is never sent or saved.'}
      </div>
    </div>
  );
}

function BackupValidator({ language }) {
  const [file, setFile] = useState(null);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [backupData, setBackupData] = useState(null);

  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    setError('');
    setResult(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (data.vault_backup && Array.isArray(data.users)) {
          setBackupData(data);
          setUsers(data.users);
          if (data.users.length > 0) {
            setSelectedUser(data.users[0].id);
          }
        } else {
          setError(language === 'ar' ? 'الملف غير صالح أو ليس نسخة احتياطية لبرنامج Vault.' : 'Invalid file. Not a valid Vault backup.');
        }
      } catch (err) {
        setError(language === 'ar' ? 'فشل قراءة الملف كصيغة JSON.' : 'Failed to parse file as JSON.');
      }
    };
    reader.readAsText(f);
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!backupData || !selectedUser || !password) return;
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const userObj = users.find(u => u.id === selectedUser);
      if (!userObj) throw new Error("Profile not found");

      const bundle = backupData.vaults?.[selectedUser];
      const saltStr = bundle?.salt || userObj.salt;
      if (!bundle?.vault?.ciphertext || !bundle?.vault?.iv || !saltStr) {
        throw new Error("Invalid backup bundle");
      }

      const saltBytes = typeof saltStr === 'string' ? decodeBase64ToBytes(saltStr) : new Uint8Array(saltStr);
      const key = await deriveMasterKey(password, saltBytes);
      const decrypted = await decryptVault(bundle.vault.ciphertext, bundle.vault.iv, key);
      const items = Array.isArray(decrypted) ? decrypted : (decrypted.items || []);

      const categories = Array.from(new Set(items.map(i => i.category))).filter(Boolean);
      
      setResult({
        success: true,
        profileName: userObj.name || userObj.username || selectedUser,
        itemCount: items.length,
        foldersCount: categories.length,
        exportDate: backupData.export_date
      });
    } catch (err) {
      console.error(err);
      setError(language === 'ar' ? 'كلمة المرور غير صحيحة أو البيانات تالفة!' : 'Incorrect password or corrupted data!');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 flex-1 flex flex-col justify-between">
      <div className="space-y-4">
        {!file ? (
          <div 
            onClick={() => fileInputRef.current.click()}
            className="border-2 border-dashed border-white/10 hover:border-[var(--color-neon)]/50 bg-white/5 rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center h-48"
          >
            <Upload className="w-10 h-10 text-gray-500 mb-3" />
            <span className="text-sm font-bold text-gray-300">
              {language === 'ar' ? 'اضغط لرفع ملف النسخ الاحتياطي (.json)' : 'Upload backup file (.json)'}
            </span>
            <input 
              type="file" ref={fileInputRef} onChange={handleFileChange} accept=".json" className="hidden" 
            />
          </div>
        ) : (
          <div className="bg-white/5 p-5 rounded-2xl border border-white/5 space-y-4">
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-400 font-bold truncate max-w-[200px]">{file.name}</span>
              <button 
                onClick={() => { setFile(null); setBackupData(null); setUsers([]); setResult(null); setError(''); }}
                className="text-red-400 hover:text-red-500 font-bold"
              >
                {language === 'ar' ? 'إلغاء' : 'Reset'}
              </button>
            </div>

            {users.length > 0 && !result && (
              <form onSubmit={handleVerify} className="space-y-3">
                {users.length > 1 && (
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">{language === 'ar' ? 'اختر الملف الشخصي:' : 'Select profile:'}</label>
                    <select 
                      value={selectedUser}
                      onChange={(e) => setSelectedUser(e.target.value)}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                    >
                      {users.map(u => (
                        <option key={u.id} value={u.id}>{u.name || u.username}</option>
                      ))}
                    </select>
                  </div>
                )}
                
                <div>
                  <label className="block text-xs text-gray-400 mb-1">{language === 'ar' ? 'كلمة المرور الرئيسية للملف الشخصي:' : 'Profile Master Password:'}</label>
                  <div className="relative">
                    <input 
                      type={showPassword ? "text" : "password"} required
                      value={password} onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3 py-2 text-sm text-white pr-10 outline-none focus:border-[var(--color-neon)]"
                      placeholder="••••••••"
                    />
                    <button 
                      type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit" disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-[var(--color-emerald)]/20 hover:bg-[var(--color-neon)] hover:text-black text-white font-bold text-sm transition-colors border border-[var(--color-neon)]/30 cursor-pointer"
                >
                  {loading ? (language === 'ar' ? 'جاري التحقق...' : 'Verifying...') : (language === 'ar' ? 'فك تشفير واختبار النسخة' : 'Decrypt & Verify')}
                </button>
              </form>
            )}
          </div>
        )}

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-5 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-white">
              <ShieldCheck className="w-5 h-5 text-[var(--color-neon)] animate-bounce" />
              <span>{language === 'ar' ? 'النسخة الاحتياطية صالحة تماماً!' : 'Backup is completely valid!'}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs text-gray-300 pt-2 border-t border-white/5 text-start" dir={language === 'ar' ? 'rtl' : 'ltr'}>
              <div>
                <span className="text-gray-500 block">{language === 'ar' ? 'الملف الشخصي:' : 'Profile name:'}</span>
                <strong className="text-white text-sm">{result.profileName}</strong>
              </div>
              <div>
                <span className="text-gray-500 block">{language === 'ar' ? 'تاريخ التصدير:' : 'Export date:'}</span>
                <strong className="text-white">{new Date(result.exportDate).toLocaleDateString()}</strong>
              </div>
              <div>
                <span className="text-gray-500 block">{language === 'ar' ? 'الحسابات المشفرة:' : 'Encrypted items:'}</span>
                <strong className="text-white text-sm">{result.itemCount} {language === 'ar' ? 'عنصر' : 'items'}</strong>
              </div>
              <div>
                <span className="text-gray-500 block">{language === 'ar' ? 'المجلدات الفرعية:' : 'Custom folders:'}</span>
                <strong className="text-white text-sm">{result.foldersCount} {language === 'ar' ? 'مجلد' : 'folders'}</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="text-xs text-gray-500 border-t border-white/5 pt-4">
        {language === 'ar' 
          ? 'أمان مطلق: تتم عملية فك التشفير بالكامل داخل ذاكرة جهازك المؤقتة ولا يتم رفع أي شيء للإنترنت.' 
          : 'Absolute Security: Decryption runs purely inside your local browser memory. No data is ever uploaded.'}
      </div>
    </div>
  );
}
