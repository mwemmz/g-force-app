'use client';

import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

export type Pin = { id: string; lat: number; lng: number; label: string; kind: 'site' | 'alert' | 'pick' | 'guard' | 'spare' };
export type Line = { points: [number, number][]; dashed?: boolean };

const LUSAKA: [number, number] = [-15.4167, 28.2833];
const COLOR = { site: '#f4b400', alert: '#e2231a', pick: '#ffffff', guard: '#2563eb', spare: '#7c8698' } as const;

/** Dark map. Pins are drawn with plain DOM nodes (no HTML strings), so site names can never inject markup. */
export default function SiteMap({ pins, lines, onPick, className = '', label }: { pins: Pin[]; lines?: Line[]; onPick?: (lat: number, lng: number) => void; className?: string; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ map?: import('leaflet').Map; layer?: import('leaflet').LayerGroup; L?: typeof import('leaflet') }>({});
  const pick = useRef(onPick);
  pick.current = onPick;
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const framed = useRef('');

  useEffect(() => {
    let dead = false;
    let watch: ResizeObserver | undefined;
    (async () => {
      const L = (await import('leaflet')).default;
      if (dead || !host.current || state.current.map) return;
      const map = L.map(host.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false }).setView(LUSAKA, 12);
      // OpenStreetMap tiles. Dark look comes from a CSS filter on the tile pane (see .gf-map in tailwind.css).
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      map.on('click', (e) => pick.current?.(e.latlng.lat, e.latlng.lng));
      state.current = { map, layer: L.layerGroup().addTo(map), L };
      framed.current = '';
      // Leaflet only notices window resizes. When the box itself changes (menu folded, page settling), redraw so no strips are left blank at the sides.
      watch = new ResizeObserver(() => map.invalidateSize());
      watch.observe(host.current);
      draw();
    })();
    return () => { dead = true; watch?.disconnect(); state.current.map?.remove(); state.current = {}; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = () => {
    const { map, layer, L } = state.current;
    if (!map || !layer || !L) return;
    layer.clearLayers();
    const pins = pinsRef.current;
    const paths = linesRef.current ?? [];
    paths.forEach((l) => L.polyline(l.points, { color: '#2563eb', weight: 5, opacity: 0.85, dashArray: l.dashed ? '8 10' : undefined, interactive: false }).addTo(layer));
    pins.forEach((p) => {
      const dot = document.createElement('span');
      dot.style.cssText = `display:block;width:18px;height:18px;border-radius:50%;background:${COLOR[p.kind]};border:3px solid #070d1b;box-shadow:0 0 0 ${p.kind === 'alert' ? '6px rgba(226,35,26,.35)' : '4px rgba(244,180,0,.25)'}`;
      const tip = document.createElement('span'); tip.textContent = p.label;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ html: dot, className: '', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false })
        .bindTooltip(tip, { direction: 'top', offset: [0, -10] }).addTo(layer);
    });
    // Re-frame only when what is shown changes, or something has moved off the screen: a map that jumps every few seconds is unusable.
    const all: [number, number][] = [...pins.map((p) => [p.lat, p.lng] as [number, number]), ...paths.flatMap((l) => l.points)];
    if (!all.length) return;
    const shown = pins.map((p) => p.id).join() + paths.length;
    if (shown === framed.current && pins.every((p) => map.getBounds().contains([p.lat, p.lng]))) return;
    framed.current = shown;
    if (all.length === 1) map.setView(all[0], 15);
    else map.fitBounds(L.latLngBounds(all), { padding: [50, 50], maxZoom: 16 });
  };
  useEffect(draw, [pins, lines]);

  return (
    // Leaflet stacks its layers very high; keeping them in their own context stops the map covering menus and dialogs.
    <div className={`isolate ${className}`}>
      <div ref={host} role="region" aria-label={label} className="gf-map absolute inset-0 bg-card" />
    </div>
  );
}
