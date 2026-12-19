'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from './api';
import { startMixedRecorder, uploadRecording, type Rec } from './recorder';

export type CallView = { id: string; status: 'ringing' | 'active'; initiatedBy: 'client' | 'staff'; alertId: string | null; mine: boolean; peer: string; clientId?: string; recorded?: boolean };
type Ice = { iceServers: RTCIceServer[]; relayOnly: boolean; fallbackPhone: string | null };
type Signals = { status: string; signals: { seq: number; kind: 'offer' | 'answer' | 'ice'; payload: string }[] };
export type Phase = 'idle' | 'calling' | 'connecting' | 'connected';
export type StartOpts = { clientId?: string; alertId?: string };

const ENDED: Record<string, string> = { ended: 'The call ended.', declined: 'The call was declined.', missed: 'No answer.' };

/** Browser side of an in-app voice call (WebRTC). The server only passes set-up messages; the audio goes straight between the two devices, or via a relay server when one is configured. */
export function useCall(side: 'client' | 'staff') {
  const [offers, setOffers] = useState<CallView[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [peer, setPeer] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [recorded, setRecorded] = useState(false);
  const [missed, setMissed] = useState<string | null>(null); // id of a call nobody answered, so the client can leave a message

  const pc = useRef<RTCPeerConnection | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const callId = useRef<string | null>(null);
  const caller = useRef(false);
  const seq = useRef(0);
  const haveRemote = useRef(false);
  const pending = useRef<RTCIceCandidateInit[]>([]);
  const busy = useRef(false);
  const ending = useRef(false);
  const ice = useRef<Ice | null>(null);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectedAt = useRef(0);
  const rec = useRef<Rec | null>(null);
  const remoteRef = useRef<MediaStream | null>(null);
  const recordedRef = useRef(false);

  const post = (kind: string, payload: string) => { const id = callId.current; if (id) api(`/calls/${id}/signals`, { body: { kind, payload } }).catch(() => null); };

  const cleanup = useCallback((message: string | null) => {
    // The control-room device keeps the recording of a recorded call and sends it when the call ends.
    const r = rec.current, cid = callId.current; rec.current = null;
    if (r && cid) void r.stop().then((f) => { if (f) void uploadRecording(f.blob, { kind: 'call', durationSeconds: f.seconds, callId: cid }).catch(() => null); });
    remoteRef.current = null; recordedRef.current = false; setRecorded(false);
    if (loop.current) clearInterval(loop.current);
    loop.current = null;
    pc.current?.close(); pc.current = null;
    mic.current?.getTracks().forEach((t) => t.stop()); mic.current = null;
    callId.current = null; seq.current = 0; haveRemote.current = false; pending.current = []; busy.current = false; connectedAt.current = 0;
    setRemote(null); setMuted(false); setSeconds(0); setPhase('idle'); setPeer(''); setNote(message);
  }, []);

  const phoneHint = async () => {
    if (!ice.current) ice.current = await api<Ice>('/calls/ice').catch(() => null);
    return ice.current?.fallbackPhone ? ` You can also call the control room on ${ice.current.fallbackPhone}.` : '';
  };

  async function getMic(): Promise<MediaStream | null> {
    if (!navigator.mediaDevices?.getUserMedia) { setNote('Calls need a secure connection and a browser that can use the microphone.' + (await phoneHint())); return null; }
    try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { setNote('The microphone is blocked. Allow it in your browser settings and try again.' + (await phoneHint())); return null; }
  }

  const maybeRecord = () => {
    if (side === 'staff' && recordedRef.current && !rec.current && connectedAt.current && mic.current && remoteRef.current) rec.current = startMixedRecorder(mic.current, remoteRef.current, 3600);
  };

  async function makePc() {
    ice.current ??= await api<Ice>('/calls/ice');
    const p = new RTCPeerConnection({ iceServers: ice.current.iceServers, iceTransportPolicy: ice.current.relayOnly ? 'relay' : 'all' });
    mic.current?.getTracks().forEach((t) => p.addTrack(t, mic.current!));
    p.onicecandidate = (e) => { if (e.candidate) post('ice', JSON.stringify(e.candidate.toJSON())); };
    p.ontrack = (e) => { const st = e.streams[0] ?? new MediaStream([e.track]); remoteRef.current = st; setRemote(st); maybeRecord(); };
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'connected') {
        connectedAt.current = Date.now(); setPhase('connected');
        maybeRecord();
      }
      if (p.connectionState === 'failed') { const id = callId.current; if (id) api(`/calls/${id}/end`, { body: {} }).catch(() => null); phoneHint().then((h) => cleanup('The connection failed.' + h)); }
    };
    pc.current = p;
    return p;
  }

  async function handle(s: Signals['signals'][number]) {
    const p = pc.current; if (!p) return;
    try {
      const data = JSON.parse(s.payload);
      if (s.kind === 'offer') {
        await p.setRemoteDescription(data); haveRemote.current = true;
        for (const c of pending.current.splice(0)) await p.addIceCandidate(c).catch(() => null);
        const a = await p.createAnswer(); await p.setLocalDescription(a);
        post('answer', JSON.stringify(p.localDescription));
      } else if (s.kind === 'answer') {
        await p.setRemoteDescription(data); haveRemote.current = true;
        for (const c of pending.current.splice(0)) await p.addIceCandidate(c).catch(() => null);
      } else if (haveRemote.current) await p.addIceCandidate(data).catch(() => null);
      else pending.current.push(data);
    } catch { /* a malformed message from the other side is ignored */ }
  }

  async function tick() {
    const id = callId.current; if (!id || busy.current) return;
    busy.current = true;
    try {
      const r = await api<Signals>(`/calls/${id}/signals?after=${seq.current}`);
      if (callId.current !== id) return;
      if (r.status !== 'ringing' && r.status !== 'active') {
        if (!ending.current) { if (r.status === 'missed' && side === 'client') setMissed(id); cleanup(ENDED[r.status] ?? 'The call ended.'); }
        return;
      }
      if (r.status === 'active' && caller.current && !pc.current) {
        setPhase('connecting');
        const p = await makePc();
        const o = await p.createOffer(); await p.setLocalDescription(o);
        post('offer', JSON.stringify(p.localDescription));
      }
      for (const s of r.signals) { seq.current = Math.max(seq.current, s.seq); await handle(s); }
    } catch { /* a missed poll is retried a second later */ }
    finally { busy.current = false; }
  }
  const startLoop = () => { if (loop.current) clearInterval(loop.current); loop.current = setInterval(tick, 1000); tick(); };

  const accept = useCallback(async (c: CallView, stream?: MediaStream | null) => {
    if (callId.current) return;
    setNote(null);
    const m = stream ?? (await getMic()); if (!m) return;
    mic.current = m;
    try {
      await api(`/calls/${c.id}/answer`, { body: {} });
      callId.current = c.id; caller.current = false; ending.current = false; setPeer(c.peer); setPhase('connecting');
      recordedRef.current = !!c.recorded; setRecorded(!!c.recorded);
      await makePc(); startLoop();
    } catch (e) { m.getTracks().forEach((t) => t.stop()); mic.current = null; callId.current = null; setPhase('idle'); setNote(errorText(e)); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(async (opts: StartOpts = {}) => {
    if (callId.current) return;
    setNote(null);
    const m = await getMic(); if (!m) return; // asked first, inside the tap, so the browser will show its microphone prompt
    mic.current = m;
    try {
      const c = await api<CallView>('/calls', { body: opts });
      if (c.initiatedBy !== side && c.status === 'ringing') { await accept(c, m); return; }
      callId.current = c.id; caller.current = c.initiatedBy === side; ending.current = false; setPeer(c.peer); setPhase(c.status === 'active' ? 'connecting' : 'calling');
      recordedRef.current = !!c.recorded; setRecorded(!!c.recorded); setMissed(null);
      startLoop();
    } catch (e) { m.getTracks().forEach((t) => t.stop()); mic.current = null; setNote(errorText(e) + (side === 'client' ? await phoneHint() : '')); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, accept]);

  const end = useCallback(async () => {
    const id = callId.current; ending.current = true;
    if (id) await api(`/calls/${id}/end`, { body: {} }).catch(() => null);
    cleanup(null); ending.current = false;
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    const t = mic.current?.getAudioTracks()[0]; if (!t) return;
    t.enabled = !t.enabled; setMuted(!t.enabled);
  }, []);

  // Who is calling us (and, after a reload, any call this device lost track of).
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await api<{ calls: CallView[] }>('/calls');
        if (!alive) return;
        setOffers(r.calls.filter((c) => c.status === 'ringing' && c.initiatedBy !== side));
        if (!callId.current && !busy.current) for (const c of r.calls) if (c.status === 'active' && c.mine) api(`/calls/${c.id}/end`, { body: {} }).catch(() => null);
      } catch { /* try again next time */ }
    };
    load();
    const t = setInterval(load, side === 'staff' ? 2500 : 3000);
    return () => { alive = false; clearInterval(t); };
  }, [side]);

  useEffect(() => {
    if (phase !== 'connected') return;
    const t = setInterval(() => setSeconds(Math.round((Date.now() - connectedAt.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => () => { rec.current?.cancel(); if (loop.current) clearInterval(loop.current); pc.current?.close(); mic.current?.getTracks().forEach((t) => t.stop()); }, []);

  const incoming = phase === 'idle' ? offers.filter((c) => !dismissed.includes(c.id)) : [];
  return { phase, peer, note, muted, seconds, remote, incoming, recorded, missed, clearMissed: () => setMissed(null), start, accept, end, toggleMute, dismiss: (id: string) => setDismissed((d) => [...d, id]),
    decline: async (id: string) => { await api(`/calls/${id}/end`, { body: {} }).catch(() => null); setDismissed((d) => [...d, id]); }, clearNote: () => setNote(null) };
}
