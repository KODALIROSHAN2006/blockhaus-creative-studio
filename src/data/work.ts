export const WORK_BASE = 'https://www.vividsites.app/media/flagship/blockhaus/work/';

export const ASSETS = {
  heroStill: 'https://www.vividsites.app/media/flagship/blockhaus/hero-still.jpg',
  finaleStill: 'https://www.vividsites.app/media/flagship/blockhaus/finale-still.jpg',
  reelPoster: 'https://www.vividsites.app/media/flagship/blockhaus/reel-poster.jpg',
  reelVideo:
    'https://zxdefgavgwfxastwmmjm.supabase.co/storage/v1/object/public/assets/flagship/blockhaus/reel.mp4',
  riderThumb: `${WORK_BASE}p2-s.jpg`,
  labThumb: `${WORK_BASE}p5-s.jpg`,
} as const;

export interface ProjectItem {
  id: string;
  name: string;
  disciplines: string;
  year: string;
  summary: string;
  client: string;
  deliverables: string;
  fallbackGradient: string;
  fallbackAccent: string;
}

export const WORK: ProjectItem[] = [
  {
    id: 'p1',
    name: 'Mosswick',
    disciplines: 'Brand world · WebGL · Physics',
    year: '2026',
    client: 'Mosswick Botanical Objects',
    deliverables: 'Interactive terrarium, soft-body moss shader, custom soundscape',
    summary:
      'A pocket glass dome holding a miniature moss hill, carved stone arch, and bouncy orange mushrooms you can tilt, shake, and poke in real time.',
    fallbackGradient: 'linear-gradient(145deg, #27382b 0%, #172119 55%, #3c4d35 100%)',
    fallbackAccent: '#FF5A1F',
  },
  {
    id: 'p2',
    name: 'Shoal Atlas',
    disciplines: 'Data story · Real-time 3D · Sound',
    year: '2026',
    client: 'Atlantic Marine Press',
    deliverables: 'Real-time current simulation, spatial audio, editorial web essay',
    summary:
      'Bioluminescent jellyfish drift over sculpted cobalt coral in an underwater diorama that turns five years of coastal sensor telemetry into a tactile dive.',
    fallbackGradient: 'linear-gradient(145deg, #0f294a 0%, #09172b 58%, #224f82 100%)',
    fallbackAccent: '#B8A6FF',
  },
  {
    id: 'p3',
    name: 'Kilnfest ’26',
    disciplines: 'Festival identity · Motion · Web',
    year: '2025',
    client: 'Lisbon Ceramic Week',
    deliverables: 'Dynamic identity system, tumbling vessel generator, schedule site',
    summary:
      'Glazed jugs and vessels in signal orange, warm bone, and cobalt tumble weightlessly through a sunlit gallery as visitors build their weekend route.',
    fallbackGradient: 'linear-gradient(145deg, #d8cfc0 0%, #b7aa96 55%, #8c7e6a 100%)',
    fallbackAccent: '#FF5A1F',
  },
  {
    id: 'p4',
    name: 'Owlhour FM',
    disciplines: 'App launch · Interactive 3D',
    year: '2025',
    client: 'Owlhour Radio',
    deliverables: 'Turntable microsite, audio-reactive reflections, launch film',
    summary:
      'A chrome crescent moon hovers above a piano-black turntable platter surrounded by warm listening orbs—scrub the groove to sample late-night shows.',
    fallbackGradient: 'linear-gradient(145deg, #1b1a24 0%, #0e0e13 60%, #2d2940 100%)',
    fallbackAccent: '#B8A6FF',
  },
  {
    id: 'p5',
    name: 'Pip & Stride',
    disciplines: 'Product launch · Exploded 3D',
    year: '2025',
    client: 'Pip & Stride Footwear',
    deliverables: 'Exploded 3D configurator, soft-body lace simulation, campaign stills',
    summary:
      'A chunky orange, lilac, and cream runner splits apart into foam soles, knit tongues, and springy laces so every cushion layer can be inspected at arm’s length.',
    fallbackGradient: 'linear-gradient(145deg, #dcd2f5 0%, #f1e8df 55%, #f3bfa8 100%)',
    fallbackAccent: '#FF5A1F',
  },
  {
    id: 'p6',
    name: 'Foldfare',
    disciplines: 'Fintech · Illustration · Web',
    year: '2024',
    client: 'Foldfare Treasury',
    deliverables: 'Origami 3D art direction, scroll-linked launch page, motion kit',
    summary:
      'Crisp paper planes and folded boats glide among matte clay clouds in a calm pastel sky, turning multi-currency transfers into tactile visual metaphors.',
    fallbackGradient: 'linear-gradient(145deg, #cddde9 0%, #e9e4db 58%, #d7cbe8 100%)',
    fallbackAccent: '#121212',
  },
  {
    id: 'p7',
    name: 'Coin-Op Nocturne',
    disciplines: 'Game launch · Interactive',
    year: '2024',
    client: 'Quarterdrop Games',
    deliverables: 'Playable WebGL lobby, clay cabinet assets, 30s teaser',
    summary:
      'Three matte-clay arcade cabinets in orange, coral, and lilac glow over a wet violet floor while instanced coins bounce and clatter at the flick of a cursor.',
    fallbackGradient: 'linear-gradient(145deg, #2d1c3d 0%, #160f22 60%, #4b275c 100%)',
    fallbackAccent: '#FF5A1F',
  },
  {
    id: 'p8',
    name: 'Saltlight',
    disciplines: 'Fragrance · CGI film',
    year: '2024',
    client: 'Maison Saltlight',
    deliverables: 'CGI launch film, refractive glass studies, retail loop',
    summary:
      'A faceted glass flacon crowned with a glossy orange cap rests on pale coastal sand beside a carved limestone ring, lit solely by shifting noon caustics.',
    fallbackGradient: 'linear-gradient(145deg, #e7e1d6 0%, #cfc6b8 60%, #a99d8b 100%)',
    fallbackAccent: '#FF5A1F',
  },
];
