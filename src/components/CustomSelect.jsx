import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, HelpCircle } from 'lucide-react';

export default function CustomSelect({ value, options, onChange, label, infoText }) {
  const [isOpen, setIsOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setIsOpen(false);
        setShowInfo(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find(o => o.value === value) || options[0];

  return (
    <div className="relative w-full" ref={ref}>
      {(label || infoText) && (
        <div className="flex items-center gap-2 mb-1">
          {label && <label className="block text-sm text-gray-400">{label}</label>}
          {infoText && (
            <div className="relative">
              <button 
                type="button" 
                onClick={() => setShowInfo(!showInfo)}
                className="text-gray-500 hover:text-[var(--color-neon)] transition-colors"
                title="More info"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <AnimatePresence>
                {showInfo && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="absolute z-[100] w-64 p-3 mt-2 -left-32 bg-[#222] border border-white/10 rounded-xl shadow-xl text-sm text-gray-300 leading-relaxed font-sans"
                  >
                    {infoText}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-[#131313] border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[var(--color-neon)] transition-all flex justify-between items-center text-left"
      >
        <span className={selectedOption.colorClass || ''}>{selectedOption.label}</span>
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-300 shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className="absolute left-0 right-0 top-full mt-2 bg-[#1a1a1a] border border-[var(--color-neon-dim)] rounded-xl shadow-[0_5_20px_rgba(0,0,0,0.5)] overflow-hidden z-[100]"
          >
            {options.map(opt => (
              <div 
                key={opt.value}
                onClick={() => { onChange(opt.value); setIsOpen(false); }}
                className={`px-4 py-3 cursor-pointer transition-colors border-b border-white/5 last:border-0 font-medium ${value === opt.value ? 'bg-white/10 text-[var(--color-neon)]' : 'hover:bg-white/5'} ${opt.colorClass && value !== opt.value ? opt.colorClass : (value !== opt.value ? 'text-gray-200' : '')}`}
              >
                {opt.label}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
