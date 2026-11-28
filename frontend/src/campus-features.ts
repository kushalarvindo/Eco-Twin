import data from "./campus-geographic.json";

export type Viewpoint = {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
};

export const campusViewpoints: Viewpoint[] = [
  {
    id: "overview",
    label: "Campus overview",
    position: [65, 65, 80],
    target: [-5, 0, -2],
    zoom: 8,
  },
  {
    id: "admin",
    label: "Admin Quadrangle",
    position: [-20, 14, -23],
    target: [-34.8, 1.0, -11.0],
    zoom: 16,
  },
  {
    id: "cse",
    label: "CSE Block",
    position: [8, 14, -36],
    target: [-4.9, 1.0, -24.1],
    zoom: 16,
  },
  {
    id: "library",
    label: "Central Library",
    position: [-10, 15, 11],
    target: [0.7, 1.2, -1.0],
    zoom: 16,
  },
  {
    id: "food-court",
    label: "Food Court (Big Mingos)",
    position: [-5, 14, 27],
    target: [-17.4, 1.0, 15.0],
    zoom: 16,
  },
  {
    id: "gate",
    label: "Mysuru Road Gate & Metro",
    position: [-45, 14, -40],
    target: [-30.0, 0.8, -25.0],
    zoom: 15,
  },
  {
    id: "hostels",
    label: "Hostels & East Campus",
    position: [56, 18, 22],
    target: [32, 1.5, 6],
    zoom: 13,
  },
  {
    id: "mechanical",
    label: "Mechanical & Innovation Hub",
    position: [-60, 15, 16],
    target: [-44, 1.0, 2],
    zoom: 15,
  },
];

export type InfrastructureAsset = {
  id: string;
  name: string;
  fact_id: string;
  category: "Energy" | "Water" | "Waste";
  position: [number, number, number];
  centroid_2d: [number, number];
  capacity: string;
  description: string;
  source: string;
};

export const campusInfrastructure: InfrastructureAsset[] = [
  {
    id: "infra-solar",
    name: "500 kWp Solar PV Rooftop Array",
    fact_id: "F011",
    category: "Energy",
    position: [-4.91, 2.2, -24.13],
    centroid_2d: [-4.91, -24.13],
    capacity: "500 kWp rated capacity",
    description:
      "Published campus rooftop solar photovoltaic capacity across academic buildings (pin placed on representative CSE rooftop; exact panel-by-panel meter mapping not yet obtained).",
    source: "RVCE Infrastructure (RVCE-010, fact F011)",
  },
  {
    id: "infra-stp",
    name: "Sewage Treatment Plant (STP)",
    fact_id: "F012",
    category: "Water",
    position: [34.92, 2.0, 35.94],
    centroid_2d: [34.92, 35.94],
    capacity: "250 kL/day (RVCE-010) / 50 kL/day (RVCE-002)",
    description:
      "On-site wastewater treatment plant providing recycled water for campus landscaping (pin placed in southeast utility sector near Vrishabhavati bank; published capacities differ between sources and await site verification).",
    source: "RVCE Infrastructure (RVCE-010, F012) & Rainwater paper (RVCE-002, F019)",
  },
  {
    id: "infra-rainwater",
    name: "Rainwater Harvesting & Recharge Wells",
    fact_id: "F018",
    category: "Water",
    position: [-30.36, 1.2, -15.18],
    centroid_2d: [-30.36, -15.18],
    capacity: "360,000 L storage (RVCE-002) + 2 recharge borewells (F014)",
    description:
      "Published rainwater harvesting storage and recharge borewells for aquifer replenishment (illustrative pin in Admin South Lawn; exact borewell & sump coordinates require on-site survey).",
    source: "Rainwater Study (RVCE-002, F018) & RVCE Infrastructure (RVCE-010, F014)",
  },
  {
    id: "infra-samarthanam",
    name: "Solid Waste Segregation Station",
    fact_id: "F016",
    category: "Waste",
    position: [-17.39, 2.0, 14.99],
    centroid_2d: [-17.39, 14.99],
    capacity: "Campus canteens & academic blocks",
    description:
      "Dry and food waste segregation referenced on RVCE infrastructure page partnering with Samarthanam NGO (pin placed at Big Mingos food court; active contract status unverified).",
    source: "RVCE Infrastructure (RVCE-010, F016)",
  },
  {
    id: "infra-eparisara",
    name: "e-Parisara E-Waste Collection Hub",
    fact_id: "F015",
    category: "Waste",
    position: [-34.78, 2.0, -10.99],
    centroid_2d: [-34.78, -10.99],
    capacity: "Periodic institutional handover",
    description:
      "Formal institutional e-waste disposal referenced via e-Parisara (pin placed at Administrative Block; exact collection point and current vendor contract await verification).",
    source: "RVCE Infrastructure (RVCE-010, F015)",
  },
];

export const buildingDirectory: Record<
  string,
  {
    departments: string[];
    floors: string[];
    facilities: string[];
    note: string;
  }
> = {
  admin: {
    departments: [
      "Administration",
      "Accounts & Admissions",
      "Placement & Training",
    ],
    floors: [
      "Ground: Admissions, Enquiry & Accounts Office",
      "Floor 1: Principal Office, Registrar & Deans' Chambers",
      "Floor 2: Department of Placement & Career Training",
    ],
    facilities: ["Council Hall", "Board Room", "Visitor Reception"],
    note: "Official administrative headquarters and executive placement facility.",
  },
  cse: {
    departments: ["Computer Science & Engineering"],
    floors: [
      "Floor 1: Department Office, HOD Chamber & Faculty Rooms",
      "Floor 2: Systems Programming Lab & Cloud Computing Center",
      "Floor 3: Advanced Computing Lab, Project Labs & Seminar Hall",
    ],
    facilities: [
      "CSE Department Library",
      "Server Room",
      "Student Project Hub",
    ],
    note: "Department directory referenced in RVCE-027.",
  },
  civil: {
    departments: ["Civil Engineering"],
    floors: [
      "Floor 1: Department Office & Structures Testing Facility",
      "Floor 2: Environmental Engineering & Geotechnical Labs",
      "Floor 3: Computer-Aided Design (CAD) & GIS Lab",
      "Floor 4: Seminar Hall & Research Scholar Cubicles",
    ],
    facilities: [
      "Hydraulics Laboratory",
      "Concrete Tech Testing",
      "Material Survey",
    ],
    note: "Department directory referenced in RVCE-027.",
  },
  library: {
    departments: ["Central Library & Information Center"],
    floors: [
      "Ground: Circulation Desk, New Arrivals & Reference Section",
      "Floor 1: Digital Library, E-Resource Center & Periodicals",
      "Floor 2: Book Stacks & General Reading Hall",
      "Floor 3: Bound Journals, Archive Section & Research Carrels",
    ],
    facilities: ["Digital Library (Delnet/IEEE access)", "Audio-Visual Hall"],
    note: "Campus central library supporting all undergraduate and postgraduate programs.",
  },
  ece: {
    departments: ["Electronics & Communication Engineering"],
    floors: [
      "Floor 1: VLSI & Embedded Systems Research Labs",
      "Floor 2: Communication & Signal Processing Labs",
      "Floor 3: Department Office, HOD Chamber & Lecture Halls",
    ],
    facilities: ["Microwave Testing Lab", "Hardware Prototyping Workshop"],
    note: "Department directory referenced in RVCE-027.",
  },
  "ase-ise": {
    departments: ["Aerospace Engineering", "Information Science & Engineering"],
    floors: [
      "Floor 1: Information Science Labs & Department Office",
      "Floor 2: Network & Data Analytics Research Lab",
      "Floor 3: Aerospace Engineering, Avionics Lab & Flight Simulator",
    ],
    facilities: ["Aerodynamics Wind Tunnel Testing", "ISE Seminar Room"],
    note: "Joint block hosting Aerospace and Information Science departments.",
  },
  "ai-mca": {
    departments: [
      "Artificial Intelligence & ML",
      "Master of Computer Applications",
    ],
    floors: [
      "Floor 1: AI/ML Department Office & Foundation Labs",
      "Floor 2: Deep Learning & Data Engineering Labs",
      "Floor 3: MCA Classrooms & Software Development Lab",
    ],
    facilities: ["High-Performance GPU Compute Server", "Incubation Corner"],
    note: "Newer academic facility housing AI/ML and MCA programs.",
  },
  eee: {
    departments: ["Electrical & Electronics Engineering"],
    floors: [
      "Floor 1: Electrical Machines Laboratory & Power Systems",
      "Floor 2: Control Systems Lab & Power Electronics",
      "Floor 3: Department Office & Classrooms",
    ],
    facilities: [
      "High Voltage Simulation Bench",
      "Renewable Energy Research Rig",
    ],
    note: "Department directory referenced in RVCE-027.",
  },
  iem: {
    departments: ["Industrial Engineering & Management"],
    floors: [
      "Floor 1: Industrial Operations & Work Design Lab",
      "Floor 2: Manufacturing Simulation & Ergonomics Center",
      "Floor 3: Department Office & Seminar Room",
    ],
    facilities: ["Ergonomics Testing Suite", "Supply Chain Simulation Lab"],
    note: "Department directory referenced in RVCE-027.",
  },
  ete: {
    departments: ["Electronics & Telecommunication Engineering"],
    floors: [
      "Floor 1: Telecommunication Networks Lab",
      "Floor 2: Optical Fiber & Satellite Communication Lab",
      "Floor 3: Department Office & Classrooms",
      "Floor 4: Wireless Sensor Networks Research Suite",
    ],
    facilities: ["Antenna Measurements Lab", "RF Analysis Suite"],
    note: "Department directory referenced in RVCE-027.",
  },
  "food-court": {
    departments: ["Student Dining & Canteen"],
    floors: [
      "Ground: Indoor Food Hall, Beverage Counters & Seating (capacity ~1,000)",
    ],
    facilities: [
      "Samarthanam Waste Segregation Hub",
      "Drinking Water Stations",
    ],
    note: "Primary student and faculty dining center (Big Mingos).",
  },
  "innovation-hub": {
    departments: ["Design Thinking & Innovation Hub"],
    floors: [
      "Mapped 2 levels (OSM): Collaborative prototyping huddle & student club workspace",
    ],
    facilities: ["Maker Space", "Student Club Huddle"],
    note: "Campus innovation huddle facility (DTL Huddle); internal floor plan requires confirmation.",
  },
  "osm-133117221": {
    departments: ["Boys Hostel · Final Year UG & PG"],
    floors: [
      "Ground stilt bay: Cycle/two-wheeler parking & dual glazed staircase lobbies",
      "Floors 1–4 (estimated from Hostel1.JPG & 2012 photo): Student residential rooms & corner balconies",
    ],
    facilities: ["Dual Glass Staircase Shafts", "Common Vegetarian Mess in Cauvery Block"],
    note: "Sir M. Visvesvaraya Hostel; height estimated at 5 storeys from official RVCE & Wikimedia photos.",
  },
  "osm-581289525": {
    departments: ["Boys Hostel · 2nd & 3rd Year UG & Mess"],
    floors: [
      "Mapped 4 levels (OSM): Common vegetarian dining hall & student residential wings",
    ],
    facilities: ["Common Hostel Mess", "Wi-Fi", "Gymnasium Access"],
    note: "Cauvery Block (RVCE-023).",
  },
  "osm-133052565": {
    departments: ["Boys Hostel · 1st Year UG & RVU"],
    floors: ["Mapped 3 levels (OSM): Junior undergraduate hostel rooms & courtyard"],
    facilities: ["Fresher Residential Block", "Common Mess Access in Cauvery"],
    note: "Chamundi Hostel (RVCE-023).",
  },
  "osm-133052568": {
    departments: ["Girls Hostel · Diamond Jubilee Block"],
    floors: ["Mapped 4 levels (OSM): On-campus women's hostel wings & twin inner courtyards"],
    facilities: ["On-Campus Women's Residence", "Inner Courtyards", "Louvered Stair Towers"],
    note: "Diamond Jubilee Block on Mysuru Road campus (RVCE-023).",
  },
  "osm-133053079": {
    departments: ["Mechanical Engineering"],
    floors: ["Mapped 3 levels (OSM): Mechanical workshops, labs & central courtyard garden"],
    facilities: ["Workshops", "Mechanical Courtyard Garden", "Lifts & Ramps"],
    note: "Department listed in RVCE-027; detailed room allocation needs site check.",
  },
  "osm-132995519": {
    departments: ["Biotechnology"],
    floors: ["Mapped 3 levels (OSM): Biotechnology laboratories, quadrangle & classrooms"],
    facilities: ["Biotech Laboratories", "Inner Quadrangle Canopy"],
    note: "Department listed in RVCE-027.",
  },
  "osm-1286468183": {
    departments: ["Innovation Center"],
    floors: ["Mapped 6 levels + 1 underground level (OSM construction tag)"],
    facilities: ["Multi-storey R&D & Academic Expansion"],
    note: "Mapped in OSM under university construction.",
  },
  "osm-1327820775": {
    departments: ["Sports & Gymnatorium Complex"],
    floors: ["Mapped 4 levels + 1 underground level (OSM construction tag); 78 m clear-span indoor arena roof"],
    facilities: ["Indoor Courts", "Gymnasium"],
    note: "Large-span indoor sports complex near southwest campus.",
  },
  "osm-636268136": {
    departments: ["Campus Banking & Postal Annex"],
    floors: ["Ground: Kotak Mahindra Bank ATM & R.V. Vidyanikethan Post Office (~20 m² PO branch)"],
    facilities: ["Kotak Mahindra Bank ATM (OSM node)", "R.V. Vidyanikethan P.O. (OSM node)"],
    note: "POIs verified inside this northern gatehouse-adjacent footprint in OSM.",
  },
};

export { networkRoute as calculateWalkRoute } from "./routing";

export type OfflineReport = {
  map_pin?: boolean;
  location_public?: boolean;
  id: string;
  title: string;
  category: string;
  description: string;
  zone: string;
  latitude: number | null;
  longitude: number | null;
  image_data_url: string;
  image_name: string;
  created_at: string;
};

const OFFLINE_KEY = "ecotwin.offline_reports.v1";

export function getOfflineReports(): OfflineReport[] {
  try {
    const raw = localStorage.getItem(OFFLINE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function notifyOfflineReportsChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("ecotwin:offline-reports"));
  }
}

export function saveOfflineReport(report: OfflineReport): boolean {
  try {
    const list = getOfflineReports();
    list.unshift(report);
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(list));
    notifyOfflineReportsChange();
    return true;
  } catch (e) {
    console.error("Could not save offline report", e);
    return false;
  }
}

export function removeOfflineReport(id: string) {
  try {
    const list = getOfflineReports().filter((r) => r.id !== id);
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(list));
    notifyOfflineReportsChange();
  } catch (e) {
    console.error("Could not remove offline report", e);
  }
}

export function clearOfflineReports() {
  try {
    localStorage.removeItem(OFFLINE_KEY);
    notifyOfflineReportsChange();
  } catch (e) {
    console.error("Could not clear offline reports", e);
  }
}
