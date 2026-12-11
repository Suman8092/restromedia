export interface HospitalityProject {
  id: string;
  index: string;
  title: string;
  venue: string;
  location: string;
  category: "Dining" | "Beverage" | "Architecture" | "Kitchen Film";
  format: string;
  year: string;
  lensSpec: string;
  image: string;
  summary: string;
  deliverables: string[];
  productionNotes: string;
}

export const STUDIO_CONFIG = {
  brandName: "KADRE",
  brandTagline: "Culinary & Hospitality Visual Studio",
  location: "Mumbai · Dubai · London",
  email: "bookings@kadrestudio.com",
  instagram: "@kadre.hospitality",
  heroCapture: {
    image: "/images/hero-dining.jpg",
    title: "Light, Steam & Table Culture.",
    subtitle:
      "Editorial stills and short-form motion films photographed during real dining service for restaurants, bars, and independent hotels.",
    cameraTelemetry: {
      lens: "50mm f/1.2",
      shutter: "1/250s",
      aperture: "f/1.4",
      iso: "ISO 400",
    },
  },
};

export const HOSPITALITY_PROJECTS: HospitalityProject[] = [
  {
    id: "atelier-ember",
    index: "01",
    title: "Candlelight & Umami",
    venue: "Atelier Ember",
    location: "South Mumbai",
    category: "Dining",
    format: "Stills + 4K Service Film",
    year: "2026",
    lensSpec: "50mm f/1.2 · Tungsten 3200K",
    image: "/images/work-plating.jpg",
    summary:
      "Autumn tasting menu photographed across three evening services, balancing existing hearth glow with soft directional overhead bounce.",
    deliverables: ["38 Retouched Plates", "45s Dining Room Study", "Menu & Press Archive"],
    productionNotes: "Shot tethered on location without interrupting evening covers.",
  },
  {
    id: "velvet-dram",
    index: "02",
    title: "Smoke Over Cut Crystal",
    venue: "The Velvet Dram",
    location: "DIFC, Dubai",
    category: "Beverage",
    format: "Motion Loops + Bar Stills",
    year: "2026",
    lensSpec: "85mm Macro · 120fps",
    image: "/images/work-cocktail.jpg",
    summary:
      "High-speed beverage study focusing on hand-carved crystal ice, citrus mist, and low-key brass bar backlighting.",
    deliverables: ["12 Pour & Garnish Loops", "Seasonal Menu Stills", "Editorial Press Pack"],
    productionNotes: "Backlit through frosted diffusion to preserve liquid amber clarity.",
  },
  {
    id: "casa-solstice",
    index: "03",
    title: "Limestone At Blue Hour",
    venue: "Casa Solstice",
    location: "Alibaug Coast",
    category: "Architecture",
    format: "Architectural Essay + Film",
    year: "2025",
    lensSpec: "24mm Tilt-Shift · Natural Dusk",
    image: "/images/work-hotel.jpg",
    summary:
      "Two-day architectural and courtyard commission documenting limestone arches, linen terraces, and transition from twilight into evening.",
    deliverables: ["Suite & Courtyard Series", "90s Property Essay", "Direct Web Assets"],
    productionNotes: "Natural twilight exposure blended with warm architectural sconces.",
  },
  {
    id: "hearth-line",
    index: "04",
    title: "Twelve Seconds Over Woodfire",
    venue: "Hearth & Marrow",
    location: "Soho, London",
    category: "Kitchen Film",
    format: "35mm Anamorphic Reel",
    year: "2025",
    lensSpec: "35mm T1.8 · Handheld Pass",
    image: "/images/work-kitchen.jpg",
    summary:
      "Intimate pass-line documentary tracking chef plating rhythms, ember sparks, and plated warmth in an open wood-fire kitchen.",
    deliverables: ["60s Chef Portrait Film", "Behind-the-Pass Essay", "Ambient Kitchen Audio"],
    productionNotes: "Captured handheld with compact prime glass and live room sound.",
  },
];

export const CLIENT_VENUES = [
  "Atelier Ember",
  "Casa Solstice",
  "The Velvet Dram",
  "Hearth & Marrow",
  "Saffron & Salt",
  "Villa Vespera",
  "Osteria Nori",
  "Palazzo Brera",
];

export const SHOOT_PACKAGES = [
  {
    code: "01",
    name: "Culinary Stills & Menu Archive",
    duration: "Full Day · On Location",
    desc: "Tethered food and drink photography alongside natural dining room details, delivered color-graded for menus, press, and digital.",
    specs: ["25–45 Graded Stills", "Live Tethered Chef Review", "Print + Web Masters"],
  },
  {
    code: "02",
    name: "Service & Motion Reels",
    duration: "1–2 Days · Kitchen & Bar",
    desc: "Cinema-camera motion studies capturing plating choreography, cocktail pours, flame, and guest atmosphere with authentic room audio.",
    specs: ["45–60s Hero Film", "6x Vertical Motion Studies", "Location Sound Design"],
  },
  {
    code: "03",
    name: "Hotel & Venue Launch Residency",
    duration: "3 Days · Complete Property",
    desc: "Dawn-to-midnight visual documentation covering architecture, suites, kitchen craft, and hospitality portraiture for flagship openings.",
    specs: ["Architecture + Culinary + Portraits", "Full Digital Library", "Multi-Market Licensing"],
  },
];
