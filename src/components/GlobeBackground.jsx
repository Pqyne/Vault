import React, { useEffect, useRef } from 'react';
import createGlobe from 'cobe';

export default function GlobeBackground() {
  const canvasRef = useRef();
  const pointerInteracting = useRef(null);
  const pointerInteractionStart = useRef(0);
  const rRef = useRef(0);
  
  useEffect(() => {
    let phi = 0;
    let width = 0;
    
    const onResize = () => {
      if (canvasRef.current) {
        width = canvasRef.current.offsetWidth;
      }
    };
    window.addEventListener('resize', onResize);
    onResize();

    const globe = createGlobe(canvasRef.current, {
      devicePixelRatio: 2,
      width: 1200 * 2,
      height: 1200 * 2,
      phi: 0,
      theta: 0.15, // Slightly tilted for a better 3D look
      dark: 1,
      diffuse: 1.2,
      mapSamples: 16000,
      mapBrightness: 6,
      baseColor: [0.22, 1.0, 0.08], // Neon green dots
      markerColor: [1, 1, 1],
      glowColor: [0.08, 0.25, 0.08],
      markers: [],
      onRender: (state) => {
        if (!pointerInteracting.current) {
          phi += 0.002; // Slow auto rotation
        }
        state.phi = phi + rRef.current;
      }
    });

    return () => {
      globe.destroy();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    // Set pointer-events-auto on the wrapper so that mouse gestures are registered correctly
    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[40%] w-[1200px] h-[1200px] max-w-[120vw] max-h-[120vw] z-0 flex items-center justify-center pointer-events-auto">
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          pointerInteracting.current = e.clientX - pointerInteractionStart.current;
          canvasRef.current.style.cursor = 'grabbing';
        }}
        onPointerUp={() => {
          pointerInteracting.current = null;
          canvasRef.current.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          pointerInteracting.current = null;
          canvasRef.current.style.cursor = 'grab';
        }}
        onPointerMove={(e) => {
          if (pointerInteracting.current !== null) {
            const delta = e.clientX - pointerInteracting.current;
            pointerInteractionStart.current = delta;
            rRef.current = delta / 150; // Sensitivity factor
          }
        }}
        className="opacity-95 relative z-10 mix-blend-screen cursor-grab active:cursor-grabbing"
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </div>
  );
}
