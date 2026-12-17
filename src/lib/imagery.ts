// One place that says which photograph belongs to which part of the product, so the look stays consistent.
// Files live in /public/images (about 100 to 200 KB each). To change a picture, replace the file with the same name.
export const IMG = {
  signIn: { src: '/images/lusaka-dusk.jpg', position: 'center 60%' },     // Lusaka suburb at dusk: the city you protect
  mfa: { src: '/images/lusaka-night.jpg', position: 'center 55%' },
  mapBackdrop: { src: '/images/lusaka-night.jpg', position: 'center' },   // behind the map until it loads or when no pin exists
  bookings: { src: '/images/site-gate.jpg', position: '70% 55%' },         // a client's site: wall, gate, floodlight
  guard: { src: '/images/guard-post.jpg', position: '75% 35%' },           // the guard at a gate post
  alerts: { src: '/images/control-room.jpg', position: '70% 40%' },        // the control room that answers alerts
  profile: { src: '/images/lusaka-jacaranda.jpg', position: 'center 55%' },
  opsBoard: { src: '/images/control-wall.jpg', position: '65% 40%' },
  guards: { src: '/images/guard-gate.jpg', position: '70% 40%' },
  users: { src: '/images/control-room.jpg', position: '70% 40%' },
  audit: { src: '/images/control-wall.jpg', position: '65% 40%' },
  notFound: { src: '/images/lusaka-night.jpg', position: 'center' },
} as const;
export type Img = { src: string; position: string };
