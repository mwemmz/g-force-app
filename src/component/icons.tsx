'use client';
// One place that defines the app's icons. Duotone Phosphor icons: a solid outline with a soft tinted fill.
// Names match the old icon set, so screens only changed their import line.
import React from 'react';
import {
  Phone as PhIcon, Warning, X as PhX, Siren as PhSiren, Microphone, ShieldWarning, PaperPlaneRight, SignOut, CalendarCheck as PhCalendarCheck,
  UserCircle, Square as PhSquare, Shield as PhShield, MapPin as PhMapPin, ClipboardText, Circle as PhCircle, Users as PhUsers, Trash, Sun as PhSun,
  ShieldSlash, ShieldCheck as PhShieldCheck, ArrowCounterClockwise, Broadcast, Printer as PhPrinter, Plus as PhPlus, PhoneX, PhoneCall as PhPhoneCall,
  Moon as PhMoon, MicrophoneSlash, ChatText, ChatCircle, List, CircleNotch, SquaresFour, House, Heartbeat, Flame as PhFlame, DownloadSimple,
  Copy as PhCopy, CaretDoubleRight, CaretDoubleLeft, CaretLeft, CheckCircle, Check as PhCheck, CalendarPlus as PhCalendarPlus, CalendarDots,
  Bell as PhBell, Pulse, Star as PhStar, MapPinLine, Gear, Buildings, MagnifyingGlass, PushPin, ChatsCircle, ArrowLeft as PhArrowLeft,
  Camera as PhCamera, FileText as PhFileText, MapTrifold,
} from '@phosphor-icons/react';
import type { IconProps, IconWeight } from '@phosphor-icons/react';

type P = IconProps & { strokeWidth?: number; fill?: string };

// Wraps a Phosphor icon so it takes the same props the screens already pass (size, className, aria-hidden).
const make = (I: React.ElementType, weight: IconWeight = 'duotone') => {
  const C = (props: P) => { const { fill, weight: w, ...rest } = props; delete rest.strokeWidth; return <I weight={fill ? 'fill' : w ?? weight} {...rest} />; };
  return C;
};

export const Phone = make(PhIcon), PhoneCall = make(PhPhoneCall), PhoneOff = make(PhoneX);
export const AlertTriangle = make(Warning), ShieldAlert = make(ShieldWarning), Siren = make(PhSiren), Flame = make(PhFlame), HeartPulse = make(Heartbeat);
export const Shield = make(PhShield), ShieldCheck = make(PhShieldCheck), ShieldOff = make(ShieldSlash);
export const Mic = make(Microphone), MicOff = make(MicrophoneSlash), Radio = make(Broadcast);
export const Send = make(PaperPlaneRight), MessageCircle = make(ChatCircle), MessageSquare = make(ChatText);
export const CalendarCheck = make(PhCalendarCheck), CalendarPlus = make(PhCalendarPlus), CalendarClock = make(CalendarDots);
export const UserRound = make(UserCircle), Users = make(PhUsers), LogOut = make(SignOut);
export const Home = make(House), LayoutDashboard = make(SquaresFour), Activity = make(Pulse), ClipboardList = make(ClipboardText), Bell = make(PhBell), MapPin = make(PhMapPin);
export const Menu = make(List, 'bold'), X = make(PhX, 'bold'), Plus = make(PhPlus, 'bold'), Check = make(PhCheck, 'bold'), CheckCircle2 = make(CheckCircle);
export const ChevronLeft = make(CaretLeft, 'bold'), ChevronsLeft = make(CaretDoubleLeft, 'bold'), ChevronsRight = make(CaretDoubleRight, 'bold');
export const Square = make(PhSquare, 'fill'), Circle = make(PhCircle, 'fill'), Loader2 = make(CircleNotch, 'bold');
export const Trash2 = make(Trash), Copy = make(PhCopy), Download = make(DownloadSimple), Printer = make(PhPrinter), RotateCcw = make(ArrowCounterClockwise, 'bold');
export const Sun = make(PhSun), Moon = make(PhMoon);
export const Star = make(PhStar), MapPinned = make(MapPinLine), Settings = make(Gear), Building2 = make(Buildings), Search = make(MagnifyingGlass, 'bold');
export const Pin = make(PushPin), Messages = make(ChatsCircle), ArrowLeft = make(PhArrowLeft, 'bold');
export const MapView = make(MapTrifold);
export const Camera = make(PhCamera), FileText = make(PhFileText);
