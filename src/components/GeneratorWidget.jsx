import React, { useState, useEffect } from 'react';
import { RefreshCw, Copy, Check, X } from 'lucide-react';
import zxcvbn from 'zxcvbn';
import { motion } from 'framer-motion';

export default function GeneratorWidget({ onSelect, onClose }) {
  const [length, setLength] = useState(16);
  const [options, setOptions] = useState({
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  });
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const generate = () => {
    const charset = {
      uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      lowercase: 'abcdefghijklmnopqrstuvwxyz',
      numbers: '0123456789',
      symbols: '!@#$%^&*()_+~`|}{[]:;?><,./-='
    };

    let allowed = '';
    if (options.uppercase) allowed += charset.uppercase;
    if (options.lowercase) allowed += charset.lowercase;
    if (options.numbers) allowed += charset.numbers;
    if (options.symbols) allowed += charset.symbols;

    if (!allowed) {
      setPassword('');
      return;
    }

    let result = '';
    const array = new Uint32Array(length);
    window.crypto.getRandomValues(array);
    for (let i = 0; i < length; i++) {
      result += allowed[array[i] % allowed.length];
    }
    setPassword(result);
  };

  useEffect(() => {
    generate();
  }, [length, options]);

  const strength = password ? zxcvbn(password).score : 0; // 0-4
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-green-400', 'bg-[var(--color-neon)]'];

  const handleCopy = () => {
    navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-black/60 border border-white/10 rounded-2xl p-6 backdrop-blur-xl relative h-full flex flex-col justify-center">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {onClose && (
            <button onClick={onClose} className="p-2 -ml-2 hover:bg-white/10 rounded-full transition-colors text-gray-400 hover:text-white" title="Close Generator">
              <X className="w-5 h-5" />
            </button>
          )}
          <h3 className="font-bold text-white text-lg">Password Generator</h3>
        </div>
        <button onClick={generate} className="p-2 hover:bg-white/10 rounded-full transition-colors text-[var(--color-neon)]">
          <RefreshCw className="w-5 h-5" />
        </button>
      </div>

      <div className="relative mb-6">
        <div className="bg-black/40 border border-white/10 rounded-xl p-4 pr-12 text-center font-mono text-xl tracking-wider text-[var(--color-neon)] break-all">
          {password || 'Select options'}
        </div>
        <button onClick={handleCopy} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-colors">
          {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
        </button>
      </div>

      <div className="flex gap-1 h-1 mb-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className={`flex-1 rounded-full ${i < strength ? strengthColors[strength] : 'bg-white/10'}`} />
        ))}
      </div>

      <div className="mb-6">
        <div className="flex justify-between text-sm text-gray-400 mb-2">
          <span>Length: {length}</span>
        </div>
        <input 
          type="range" 
          min="8" max="64" 
          value={length} 
          onChange={(e) => setLength(Number(e.target.value))}
          className="w-full accent-[var(--color-neon)]"
        />
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6 text-sm text-gray-300">
        {Object.entries(options).map(([key, value]) => (
          <label key={key} className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
            <input 
              type="checkbox" 
              checked={value}
              onChange={() => setOptions(prev => ({ ...prev, [key]: !prev[key] }))}
              className="accent-[var(--color-neon)] w-4 h-4 cursor-pointer"
            />
            <span className="capitalize">{key}</span>
          </label>
        ))}
      </div>

      <motion.button 
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => onSelect(password)}
        className="w-full py-3 bg-[var(--color-emerald)] hover:bg-[var(--color-neon)] text-white hover:text-black font-bold rounded-xl transition-colors"
      >
        Use Password
      </motion.button>
    </div>
  );
}
