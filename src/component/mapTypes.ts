export type Pin = { id: string; lat: number; lng: number; label: string; kind: 'site' | 'alert' | 'pick' | 'guard' | 'spare' };
export type Line = { points: [number, number][]; dashed?: boolean; google?: boolean; faded?: boolean };

export const LUSAKA: [number, number] = [-15.4167, 28.2833];
export const COLOR = { site: '#f4b400', alert: '#e2231a', pick: '#ffffff', guard: '#2563eb', spare: '#7c8698' } as const;


export type MapProps = { pins: Pin[]; lines?: Line[]; onPick?: (lat: number, lng: number) => void; className?: string; label: string; follow?: { lat: number; lng: number } | null };
