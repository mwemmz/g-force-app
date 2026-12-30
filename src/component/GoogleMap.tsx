'use client';

import React, { useEffect, useRef, useState } from 'react';
import { COLOR, LUSAKA, type MapProps } from './mapTypes';

/** The same pins and lines as the other map, drawn by Google Maps. */
export default function GoogleMap({ pins, lines, onPick, className = '', label }: MapProps) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const drawn = useRef<any[]>([]);
  const framed = useRef('');
  const pick = useRef(onPick);
  pick.current = onPick;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const g = (window as any).google.maps;
    map.current = new g.Map(host.current, { center: { lat: LUSAKA[0], lng: LUSAKA[1] }, zoom: 12, disableDefaultUI: true, zoomControl: true, gestureHandling: 'cooperative', clickableIcons: false });
    map.current.addListener('click', (e: any) => pick.current?.(e.latLng.lat(), e.latLng.lng()));
    framed.current = '';
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const g = (window as any).google.maps;
    drawn.current.forEach((o) => o.setMap(null));
    const paths = lines ?? [];
    drawn.current = [
      ...paths.map((l) => new g.Polyline({
        map: map.current, path: l.points.map(([lat, lng]) => ({ lat, lng })), clickable: false, strokeColor: '#2563eb', strokeWeight: 5,
        strokeOpacity: l.dashed ? 0 : 0.85, icons: l.dashed ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.85, scale: 4 }, offset: '0', repeat: '18px' }] : undefined,
      })),
      ...pins.map((p) => new g.Marker({
        map: map.current, position: { lat: p.lat, lng: p.lng }, title: p.label,
        icon: { path: g.SymbolPath.CIRCLE, scale: p.kind === 'alert' ? 11 : 9, fillColor: COLOR[p.kind], fillOpacity: 1, strokeColor: '#070d1b', strokeWeight: 3 },
      })),
    ];
    // Re-frame only when what is shown changes, or something has moved off the screen.
    const all = [...pins.map((p) => ({ lat: p.lat, lng: p.lng })), ...paths.flatMap((l) => l.points.map(([lat, lng]) => ({ lat, lng })))];
    if (!all.length) return;
    const shown = pins.map((p) => p.id).join() + paths.length;
    const view = map.current.getBounds();
    if (shown === framed.current && view && pins.every((p) => view.contains({ lat: p.lat, lng: p.lng }))) return;
    framed.current = shown;
    if (all.length === 1) { map.current.setCenter(all[0]); map.current.setZoom(16); return; }
    const box = new g.LatLngBounds();
    all.forEach((p) => box.extend(p));
    map.current.fitBounds(box, 50);
  }, [ready, pins, lines]);

  return (
    <div className={`isolate ${className}`}>
      <div ref={host} role="region" aria-label={label} className="absolute inset-0 bg-card" />
    </div>
  );
}
