import { useEffect, useRef, useState } from 'react';

/** Beeps and vibrates for a new emergency until the guard answers. A web page can only do this while it is open. */
export function useAlarm(alertId: string | null) {
  const audio = useRef<AudioContext | null>(null);
  const [silenced, setSilenced] = useState<string | null>(null);
  useEffect(() => { setSilenced(sessionStorage.getItem('gf-alarm')); }, []);

  // Phones only allow sound after the page has been touched once, so it is readied on the first touch.
  useEffect(() => {
    const ready = () => { audio.current ??= new AudioContext(); void audio.current.resume(); };
    window.addEventListener('pointerdown', ready);
    return () => window.removeEventListener('pointerdown', ready);
  }, []);

  const ringing = !!alertId && alertId !== silenced;
  useEffect(() => {
    if (!ringing) return;
    const ring = () => {
      navigator.vibrate?.([400, 150, 400]);
      const a = audio.current;
      if (!a) return;
      [0, 0.3, 0.6].forEach((at) => {
        const tone = a.createOscillator(), volume = a.createGain();
        tone.type = 'square'; tone.frequency.value = 880; volume.gain.value = 0.25;
        tone.connect(volume).connect(a.destination);
        tone.start(a.currentTime + at); tone.stop(a.currentTime + at + 0.2);
      });
    };
    ring();
    const t = setInterval(ring, 2000);
    return () => clearInterval(t);
  }, [ringing]);

  return { ringing, stop: () => { if (alertId) { sessionStorage.setItem('gf-alarm', alertId); setSilenced(alertId); } } };
}
