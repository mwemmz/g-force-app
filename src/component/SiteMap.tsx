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
      <div ref={host} role="region" aria-label={label} className="gf-map absolute inset-0 bg-card" />
    </div>
  );
}
