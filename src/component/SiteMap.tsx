'use client';

import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

export type Pin = { id: string; lat: number; lng: number; label: string; kind: 'site' | 'alert' | 'pick' };

const LUSAKA: [number, number] = [-15.4167, 28.2833];
const COLOR = { site: '#f4b400', alert: '#e2231a', pick: '#ffffff' } as const;

/** Dark map. Pins are drawn with plain DOM nodes (no HTML strings), so site names can never inject markup. */
export default function SiteMap({ pins, onPick, className = '', label }: { pins: Pin[]; onPick?: (lat: number, lng: number) => void; className?: string; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ map?: import('leaflet').Map; layer?: import('leaflet').LayerGroup; L?: typeof import('leaflet') }>({});
  const pick = useRef(onPick);
  pick.current = onPick;
  const pinsRef = useRef(pins);
  pinsRef.current = pins;

  useEffect(() => {
    let dead = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (dead || !host.current || state.current.map) return;
      const map = L.map(host.current, { zoomControl: false, attributionControl: false, scrollWheelZoom: false }).setView(LUSAKA, 12);
      // No outside map service: a drawn base (grid plus street-like lines) so nothing leaves the app. Pins use real coordinates.
      const base = L.gridLayer({ maxZoom: 19 });
      (base as unknown as { createTile: (c: { x: number; y: number; z: number }) => HTMLElement }).createTile = (c) => {
        const t = document.createElement('canvas'); t.width = t.height = 256;
        const g = t.getContext('2d'); if (!g) return t;
        const h = (n: number) => { const x = Math.sin(n * 127.1 + c.z * 311.7) * 43758.5453; return x - Math.floor(x); };
        g.fillStyle = '#0a1322'; g.fillRect(0, 0, 256, 256);
        g.strokeStyle = 'rgba(159,176,200,0.07)'; g.lineWidth = 1;
        for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
        g.strokeStyle = 'rgba(159,176,200,0.22)'; g.lineWidth = 2.5;
        const ry = 24 + h(c.y + 1) * 208, cx = 24 + h(c.x + 97) * 208;
        g.beginPath(); g.moveTo(0, ry); g.lineTo(256, ry); g.moveTo(cx, 0); g.lineTo(cx, 256); g.stroke();
        g.strokeStyle = 'rgba(159,176,200,0.11)'; g.lineWidth = 1.5;
        const ry2 = 24 + h(c.y + 531) * 208, cx2 = 24 + h(c.x + 733) * 208;
        g.beginPath(); g.moveTo(0, ry2); g.lineTo(256, ry2); g.moveTo(cx2, 0); g.lineTo(cx2, 256); g.stroke();
        return t;
      };
      base.addTo(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      map.on('click', (e) => pick.current?.(e.latlng.lat, e.latlng.lng));
      state.current = { map, layer: L.layerGroup().addTo(map), L };
      draw();
    })();
    return () => { dead = true; state.current.map?.remove(); state.current = {}; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = () => {
    const { map, layer, L } = state.current;
    if (!map || !layer || !L) return;
    layer.clearLayers();
    const pins = pinsRef.current;
    pins.forEach((p) => {
      const dot = document.createElement('span');
      dot.style.cssText = `display:block;width:18px;height:18px;border-radius:50%;background:${COLOR[p.kind]};border:3px solid #070d1b;box-shadow:0 0 0 ${p.kind === 'alert' ? '6px rgba(226,35,26,.35)' : '4px rgba(244,180,0,.25)'}`;
      const tip = document.createElement('span'); tip.textContent = p.label;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ html: dot, className: '', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false })
        .bindTooltip(tip, { direction: 'top', offset: [0, -10] }).addTo(layer);
    });
    if (pins.length === 1) map.setView([pins[0].lat, pins[0].lng], 15);
    else if (pins.length > 1) map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])), { padding: [60, 60], maxZoom: 16 });
  };
  useEffect(draw, [pins]);

  return (
    <div className={className}>
      <div ref={host} role="region" aria-label={label} className="gf-map absolute inset-0 bg-[#0a1322]" />
      <span className="pointer-events-none absolute bottom-1 right-2 z-[400] text-[10px] text-white/40">Schematic view, not a street map</span>
    </div>
  );
}
