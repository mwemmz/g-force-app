'use client';

import React, { useEffect, useState } from 'react';
import { loadGoogleMaps, onGoogleRefused } from '@/lib/googleMaps';
import GoogleMap from './GoogleMap';
import LeafletMap from './LeafletMap';
import type { MapProps } from './mapTypes';

export type { Pin, Line } from './mapTypes';

/** Google Maps when the server has a key for it, otherwise OpenStreetMap. */
export default function SiteMap(props: MapProps) {
  const [google, setGoogle] = useState<boolean | null>(null);
  useEffect(() => {
    let dead = false;
    void loadGoogleMaps().then((ok) => { if (!dead) setGoogle(ok); });
    const off = onGoogleRefused(() => { if (!dead) setGoogle(false); });
    return () => { dead = true; off(); };
  }, []);
  if (google === null) return <div className={props.className}><div className="h-full w-full bg-muted" /></div>;
  return google ? <GoogleMap {...props} /> : <LeafletMap {...props} />;
}
