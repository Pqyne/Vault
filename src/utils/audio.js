import { useEffect } from 'react';

// Audio Context for Web Audio API SFX synthesis
let audioCtx = null;
let bgMusic = null;

// Default volumes (0.0 to 1.0)
let sfxVolume = parseFloat(localStorage.getItem('vault_sfx_volume') ?? '0.5');
let musicVolume = parseFloat(localStorage.getItem('vault_music_volume') ?? '0.5');
let musicEnabled = localStorage.getItem('vault_music_enabled') !== 'false';

/**
 * Initialize background music.
 * Music file is expected at `public/bg_music.mp3` or similar.
 */
export function initBackgroundMusic() {
  if (typeof window === 'undefined') return;

  if (!bgMusic) {
    bgMusic = new Audio('/bg_music.mp3');
    bgMusic.loop = true;
    bgMusic.volume = musicVolume;
    
    // Automatically attempt play if enabled
    if (musicEnabled) {
      const startMusic = () => {
        bgMusic.play().catch(() => {
          // Browser requires user interaction before audio plays
          console.log("Waiting for user interaction to start background music.");
        });
      };
      
      window.addEventListener('click', startMusic, { once: true });
      window.addEventListener('keydown', startMusic, { once: true });
    }
  }
}

/**
 * Getters & Setters for volumes
 */
export function getSfxVolume() {
  return sfxVolume;
}

export function setSfxVolume(volume) {
  sfxVolume = Math.max(0, Math.min(1, volume));
  localStorage.setItem('vault_sfx_volume', sfxVolume.toString());
}

export function getMusicVolume() {
  return musicVolume;
}

export function setMusicVolume(volume) {
  musicVolume = Math.max(0, Math.min(1, volume));
  localStorage.setItem('vault_music_volume', musicVolume.toString());
  if (bgMusic) {
    bgMusic.volume = musicVolume;
  }
}

export function isMusicEnabled() {
  return musicEnabled;
}

export function setMusicEnabled(enabled) {
  musicEnabled = enabled;
  localStorage.setItem('vault_music_enabled', enabled.toString());
  
  if (bgMusic) {
    if (enabled) {
      bgMusic.play().catch(e => console.log("Music play blocked: ", e));
    } else {
      bgMusic.pause();
    }
  }
}

/**
 * Empty click handler (SFX removed by user request)
 */
export function playClick() {
  // Click SFX disabled
}

/**
 * Global setup function to start background music automatically
 */
export function setupGlobalAudio() {
  if (typeof window === 'undefined') return;

  // Initialize music element
  initBackgroundMusic();
  
  return () => {};
}
