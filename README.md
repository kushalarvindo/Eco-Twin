# ECO-TWIN

An interactive 3D environmental digital twin for **RV College of Engineering (RVCE), Bengaluru**, built with React, Three.js, and Django.

ECO-TWIN brings campus sustainability out of spreadsheets and into a shared 3D map. Students, faculty, and campus moderators can walk the campus at ground level, pinpoint waste, water, or energy issues with photos, track verified repairs, and explore "what-if" conservation scenarios grounded in RVCE's published infrastructure records.

![ECO-TWIN Campus Explorer 3D View](docs/qa/campus-explorer-3d.png)

## Why ECO-TWIN?

Most campus sustainability tools are static PDFs or disconnected forms. ECO-TWIN pairs a geographic 3D campus model with everyday workflows:

- **Explore the campus in 3D or 2D** — Inspect 59 mapped buildings (including multipolygon courtyards), 143 roads and footpaths, green spaces, the Cricket Ground (CS Ground), and nearby context like Mysore Road (NH275), Namma Metro Purple Line (Pattanagere Station), and the Vrishabhavati River corridor.
- **Walk at ground level** — Step onto campus paths at a realistic 1.7 m eye level with wall-sliding collision detection, a live compass HUD, nearest-building distance readouts, and an interactive minimap.
- **Report & verify real issues** — Snap a photo, drop a pin on a building or zone, and follow the full moderation lifecycle from *Pending* → *Verified* → *Assigned* → *In Progress* → *Resolved* (with after-repair photo confirmation and +10 eco-points on verification).
- **Test sustainability scenarios** — Model waste, electricity, and water reductions side-by-side in the What-if studio, compare up to three saved scenarios, and export results as JSON.
- **Inspect sourced campus infrastructure** — Click environmental pins across campus (Solar PV, STP, Rainwater Harvesting & Recharge Wells, Samarthanam Waste Unit, e-Parisara e-waste) to view published capacities and direct research citations.

![Rainwater Harvesting & Recharge Wells Infrastructure Modal](docs/qa/campus-infrastructure-modal.png)

## Screenshots

| Campus Explorer (3D Dark Theme) | Light Theme Overview | Infrastructure Citation Modal |
| --- | --- | --- |
| ![3D Campus Explorer](docs/qa/campus-explorer-3d.png) | ![Light Theme Explorer](docs/qa/desktop-explorer.jpg) | ![Infrastructure Modal](docs/qa/campus-infrastructure-modal.png) |

## Features at a Glance

| Module | What you can do |
| --- | --- |
| **Campus explorer** | Geographic 3D model + keyboard-accessible 2D map, instant location search, data layers (footprint area, estimated height, open reports), and camera presets |
| **3D tools** | Ground-level walking (`WASD` / arrows / on-screen controls), before-and-after proposal editor, Bengaluru sun & shade simulator, report pin placement, distance/area measurement, building floor cutaway, and 360° stitched panorama viewpoints |
| **Issue reporting** | Photo uploads (JPEG/PNG with EXIF metadata stripping), campus zone selection, optional GPS coordinates, and full status history |
| **Moderation** | Report verification, staff assignment, progress tracking, after-repair photo uploads, and reporter confirmation |
| **What-if studio** | Waste, electricity, and water reduction sliders, 6 editable templates, Chart.js comparisons, saved variants, and JSON export |
| **Challenges & community** | Sustainability challenges with evidence review, points & badges, and location-based community suggestions with support votes |
| **Display settings** | Light, dark, and system themes, three accent colors, layout density, text size, reduced motion, and low-power rendering |

## Tech Stack

| Layer | Implementation |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, React Router |
| **3D & Visualization** | Three.js, React Three Fiber, Drei, Chart.js |
| **UI Primitives** | Radix Dialog, Lucide icons |
| **Backend API** | Django 5.2, Django REST Framework |
| **Database & Static** | SQLite (with optional PostgreSQL configuration), WhiteNoise |

In development, Vite proxies `/api` requests to Django. For production-style local serving, Django serves the compiled `dist/` bundle directly through WhiteNoise.

## Getting Started

### Prerequisites

- **Node.js 24+**
- **Python 3.13+**
- **Git**

### Installation

```powershell
git clone https://github.com/kushalarvindo/Eco-Twin.git
cd Eco-Twin

npm ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/manage.py migrate
.\.venv\Scripts\python.exe backend/manage.py seed
```

*(On macOS and Linux, use `.venv/bin/python` instead of `.\.venv\Scripts\python.exe`.)*

### Running Locally

Start the backend and frontend in separate terminals from the project root:

**1. Backend (port 8000)**

```powershell
.\.venv\Scripts\python.exe backend/manage.py runserver 127.0.0.1:8000 --noreload
```

**2. Frontend (port 5173)**

```powershell
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

On Windows, you can also start both services together with:

```powershell
./Start-EcoTwin.ps1 -Demo
```

If you change the frontend or backend port, update `DJANGO_CSRF_ORIGINS` (backend) or the proxy target in `vite.config.ts` (frontend) to match.

### Demo Accounts

To create local member and moderator accounts for testing:

```powershell
.\.venv\Scripts\python.exe backend/manage.py seed --demo
```

| Role | Username |
| --- | --- |
| Member | `student` |
| Moderator | `moderator` |

The generated password is written to `.local/demo-password.txt` and preserved across repeated runs. Demo seeding is available only when `DJANGO_DEBUG` is enabled; normal user registration creates member accounts.

## Useful Commands

| Command | Purpose |
| --- | --- |
| `npm run check` | TypeScript type-checking (`tsc -b`) |
| `npm run test:studio` | 3D coordinate, walk-physics, collision, and viewpoint/citation checks |
| `npm run test:routes` | Walking route graph and sample-filter regression checks |
| `npm test` | Full Django backend test suite (22 tests) |
| `npm run build` | Production frontend build into `dist/` |
| `npm run format` | Format frontend source files with Prettier |

After running `npm run build`, Django also serves the compiled app directly at [http://127.0.0.1:8000/](http://127.0.0.1:8000/). See [docs/QA.md](docs/QA.md) for detailed test results and browser verification notes.

## 3D Campus Model & Data Accuracy

We aim to be transparent about what is measured vs. estimated:

- **Geographic dataset (`frontend/src/campus-geographic.json`)**: Derived from OpenStreetMap (59 building footprints including 6 multipolygon courtyards, 143 roads/paths, 14 open/green polygons, 8 parking bays, 32 entrances, 20 street lamps, 3 landmarks, 4 mapped trees, 6 campus POIs, and Vrishabhavati River corridor context). A separate historical 8th Mile event-map view includes 28 numbered references and one virtual study area.
- **Building heights & facades**: Uses mapped OSM heights or `building:levels × 3.2 m` where available, photo-referenced level estimates where omitted (e.g., Sir M V Hostel at 5 levels / 16.0 m), `4.2 m` for open canopies, and a `9.6 m` fallback otherwise. Facades, window grids, *chajja* overhangs, and roofs are architectural approximations — not surveyed BIM/CAD interiors.
- **Infrastructure records (`RVCE Research/data/facts.json`)**: 37 source-linked institutional records retaining original source dates and conflict notes. Live IoT sensor telemetry is not connected.
- **Scenario math**: Applies a linear reduction (`scenario = baseline × (1 − reduction / 100)`) to show selected assumptions, not calibrated forecasts.

See [docs/GEOMETRY.md](docs/GEOMETRY.md) for coordinate formulas, OSM identifiers, and regeneration steps.

## 3D Tools Controls

Select any tool from **Campus explorer → 3D tools**:

| Mode | How it works |
| --- | --- |
| **Walk campus** | Move with `WASD` / Arrow keys or on-screen buttons, drag to look, `Shift` to sprint, `Esc` to exit. Features 1.7 m eye-level ground tracking, wall-sliding collision, compass HUD, and minimap. |
| **Before and after editor** | Place trees, bins, solar arrays, or water tanks (up to 40 objects, 20 local saves, JSON import/export) and drag the comparison divider. |
| **Sun & shade** | Pick a date and Bengaluru time; SunCalc computes solar angles and shadows from the model's estimated heights. |
| **Place a report pin** | Click the map to prefill report coordinates (private to author and moderators unless shared and verified). |
| **Measure distance or area** | Click points to measure path length or horizontal polygon area (~6 m/unit model scale). |
| **Building cutaway** | Select a building and floor level to clip the roof and inspect estimated 3.2 m floor plates. |
| **360° viewpoints** | Explore the bundled stitched RVCE panorama, open nearby Google Street View, or load your own 2:1 equirectangular JPEG/PNG locally in-browser. |

## Project Structure

```text
frontend/src/              React UI, themes, campus datasets, and Three.js scenes
backend/config/            Django settings and URL routing
backend/core/              Models, REST API, calculations, migrations, and tests
RVCE Research/data/        Sourced campus facts (facts.json)
scripts/                   OSM preprocessing, panorama stitching, and test runners
docs/                      Geometry spec (GEOMETRY.md), QA logs, and screenshots
public/                    Static campus assets and stitched panorama
```

## Configuration & Deployment

Django reads environment variables documented in `.env.example`:

| Variable | Purpose |
| --- | --- |
| `DJANGO_DEBUG` | Development mode (`0` for production) |
| `DJANGO_SECRET_KEY` | Signing key (required in production) |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hostnames |
| `DJANGO_CSRF_ORIGINS` | Comma-separated trusted origins |
| `MEDIA_ROOT` | Persistent user upload directory |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | Optional PostgreSQL settings |

Deployment requires HTTPS, a WSGI server, and persistent database/media storage. See [SECURITY.md](SECURITY.md) for authentication and upload validation details.

## Attribution

- **Campus geometry**: © OpenStreetMap contributors, licensed under the [Open Database License (ODbL)](https://www.openstreetmap.org/copyright).
- **Campus photographs**: Credited historical photographs of Admin Block (2009), Mechanical Engineering area (2009), and Sir M Visvesvaraya Hostel (2012) are licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) and documented in `frontend/src/photo-credits.json`.
