# Kessler — User Journey & Flow Specification
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02
**Depends On:** 01-product-vision.md

---

## 0. Design Language Reference

All flows described in this document render within the following visual
contract. Every screen, panel, and state must conform to these principles.
This section is the single source of truth for UI aesthetic decisions and
must be passed as context to any component generation task.

### 0.1 Color System

The palette is strictly achromatic with a single cold-temperature luminance
spectrum. There are no hue-saturated accent colors anywhere in the UI.
Risk and status states are expressed through luminance contrast and
opacity, not color hue.
```
/* Design Tokens */

/* Backgrounds */
--color-void:        #000000;   /* True black — canvas background */
--color-space:       #04040a;   /* Near-black — body background */
--color-surface-0:   #0a0a12;   /* Deepest UI surface */
--color-surface-1:   #0f0f1a;   /* Primary panel background */
--color-surface-2:   #16161f;   /* Elevated panel / modal */
--color-surface-3:   #1e1e2a;   /* Hover states on surfaces */

/* Borders & Dividers */
--color-border-dim:  #1a1a26;   /* Barely-visible structural lines */
--color-border-mid:  #2a2a3a;   /* Visible panel edges */
--color-border-bright: #3a3a50; /* Active/focused element borders */

/* Text */
--color-text-ghost:  #2a2a40;   /* Placeholder / disabled */
--color-text-muted:  #4a4a6a;   /* Secondary metadata */
--color-text-dim:    #7070a0;   /* Tertiary labels */
--color-text-base:   #a0a0c0;   /* Body copy, default text */
--color-text-bright: #c8c8e0;   /* Primary labels, emphasized */
--color-text-star:   #eeeef8;   /* Hero text, object names */
--color-text-white:  #f8f8ff;   /* Maximum luminance text */

/* 3D Scene Object Colors */
--color-object-active:    #d0d0e8;  /* Active satellites — bright neutral */
--color-object-debris:    #505068;  /* Debris — dim, ghostly */
--color-object-rocket:    #808098;  /* Rocket bodies — mid-neutral */
--color-object-selected:  #ffffff;  /* Selected object — pure white */
--color-object-conjunction: #c8c8c8; /* Conjunction-flagged objects — 
                                        pulsing bright white */

/* Heatmap Spectrum (luminance only — no hue shift) */
--color-heat-0: #0a0a14;  /* Sparse — near void */
--color-heat-1: #14141e;
--color-heat-2: #1e1e2e;
--color-heat-3: #2a2a3e;
--color-heat-4: #3a3a52;
--color-heat-5: #4e4e68;
--color-heat-6: #666680;
--color-heat-7: #848498;
--color-heat-8: #a8a8bc;
--color-heat-9: #d0d0e0;  /* Dense — almost white */

/* Glassmorphism Panels */
--panel-bg:       rgba(10, 10, 18, 0.82);
--panel-bg-hover: rgba(14, 14, 24, 0.90);
--panel-blur:     12px;
--panel-border:   1px solid rgba(58, 58, 80, 0.6);
```

### 0.2 Typography System
```
/* Fonts */
Primary (geometric sans):   'Inter', system-ui, sans-serif
Monospace (data/readouts):  'JetBrains Mono', 'Fira Code', monospace

/* Scale */
--text-xs:   10px  / line-height: 1.4  — micro labels, unit suffixes
--text-sm:   12px  / line-height: 1.5  — metadata, secondary info
--text-base: 14px  / line-height: 1.6  — body, panel text
--text-md:   16px  / line-height: 1.5  — primary labels
--text-lg:   20px  / line-height: 1.3  — section headers
--text-xl:   28px  / line-height: 1.2  — hero labels, object names
--text-2xl:  40px  / line-height: 1.1  — splash / loading numerics

/* Letter Spacing */
Technical mono readouts:  letter-spacing: 0.08em
ALL-CAPS labels:          letter-spacing: 0.15em
Hero text:                letter-spacing: -0.02em

/* Weight */
Regular: 300 (for body/data - feels lighter, more technical)
Medium:  400
Bold:    600 (for object names and critical labels only)
```

### 0.3 Motion & Animation Contract
```
/* Easing */
--ease-space:     cubic-bezier(0.16, 1, 0.3, 1)   /* Organic, physical */
--ease-sharp:     cubic-bezier(0.4, 0, 0.2, 1)    /* UI transitions */
--ease-appear:    cubic-bezier(0, 0, 0.2, 1)       /* Fade-ins */

/* Durations */
--duration-instant: 80ms   /* Hover micro-feedback */
--duration-fast:    160ms  /* Button state changes */
--duration-base:    280ms  /* Panel slide-ins */
--duration-slow:    480ms  /* Camera lock animation */
--duration-reveal:  800ms  /* Initial load, major transitions */

/* Signature Animations */
- Object selection: camera lerp over 480ms with --ease-space
- Panel slide-in: translateX from +24px, opacity 0→1, 280ms --ease-space
- Conjunction pulse: white radial glow, 1.4s infinite sinusoidal pulse
- Loading orbit ring: single thin ring rotating at constant angular velocity
- Heatmap fade toggle: opacity cross-fade, 320ms
```

### 0.4 Layout Structure

The application is a full-viewport single-page layout. The 3D canvas
occupies 100vw × 100vh at all times and is never obscured by full-screen
overlays. All UI elements float above the canvas as positioned layers.
```
┌─────────────────────────────────────────────────────────────────────┐
│  [TOP-LEFT: Status Bar]              [TOP-RIGHT: Filter / Layer HUD] │
│                                                                       │
│                                                                       │
│                         3D CANVAS (100vw × 100vh)                    │
│                                                                       │
│                                                                       │
│  [BOTTOM-LEFT: Timeline Scrubber]    [BOTTOM-RIGHT: Object Count HUD]│
│                                                                       │
│  [LEFT EDGE: Object Info Panel — slides in on object select]         │
│  [RIGHT EDGE: Conjunction Panel — slides in on scan trigger]         │
└─────────────────────────────────────────────────────────────────────┘
```

All panels use `position: fixed`, `backdrop-filter: blur(12px)`,
`background: var(--panel-bg)`, and `border: var(--panel-border)`.
No panel ever exceeds 380px wide. No panel obscures more than 38% of
the viewport width on desktop.

---

## 1. Application Entry & Initial Load Flow

### Flow ID: F-001
### Name: Cold Start — First Render

This is the most critical flow. It must be technically seamless and
visually stunning. The user's first 8 seconds must establish total
trust and awe.
```
ENTRY POINT: User navigates to https://kessler.app (or localhost:3000)

STEP 1: HTML Shell Load (0ms – 200ms)
  - Browser receives the Next.js HTML shell
  - Background is immediately #000000 (set in global CSS, no JS required)
  - A centered loading state renders: a single thin white orbital ring
    (SVG, CSS-animated) rotating around a dim circle representing Earth
  - Below the ring: the word "KESSLER" in --text-xl, --color-text-bright,
    letter-spacing: 0.3em, font-weight: 300
  - Below that: monospace text in --color-text-muted, --text-sm:
    "INITIALIZING ORBITAL CATALOG..."

STEP 2: Asset & Data Parallel Fetch (200ms – 2500ms)
  - Three.js bundle loads
  - Earth texture assets load (2K diffuse, specular, normal, cloud maps)
  - TLE catalog fetch begins: GET /api/tle/catalog
    (returns cached JSON of all tracked objects, ~500KB–2MB)
  - Loading label updates progressively (via fetch progress events):
    "FETCHING TLE CATALOG... [xxxx OBJECTS]"
    Update the count in real time as the stream is parsed.

STEP 3: Scene Initialization (2500ms – 3500ms)
  - WebGL context initialized
  - Earth geometry created (SphereGeometry, radius: 1 unit = 6371km)
  - Earth textures applied (day side diffuse, specular highlights)
  - Ambient starfield created (BufferGeometry, ~5000 static point stars,
    radius: 150 units, random distribution)
  - Atmosphere glow shader applied (thin Fresnel rim effect, pure white,
    opacity: 0.12 — subtle, not dramatic)
  - Loading label updates: "BUILDING SCENE..."

STEP 4: Orbital Object Population (3500ms – 4500ms)
  - SGP4 propagation runs in Web Worker for all TLE objects at current
    epoch (wall clock time)
  - Positions computed in ECI (Earth-Centered Inertial) coordinates,
    converted to scene units (1 scene unit = 6371km)
  - InstancedMesh created for each object category:
    - Active satellites: ~9,000 instances, point size: 2px, color: 
      --color-object-active
    - Debris: ~14,000 instances, point size: 1.5px, color:
      --color-object-debris
    - Rocket bodies: ~2,000 instances, point size: 2px, color:
      --color-object-rocket
  - Loading label: "PROPAGATING [xxxxx] OBJECTS..."

STEP 5: First Frame Render (4000ms – 4800ms)
  - Scene renders to canvas
  - Loading overlay begins fade-out (opacity 1→0, 600ms, --ease-appear)
  - Simultaneously, canvas fades in (opacity 0→1, 600ms)
  - Earth begins slow, continuous rotation (0.1 deg/sec realtime)

STEP 6: Post-Load UI Reveal (4800ms – 5400ms)
  - Status bar fades in from top-left (translateY: -8px → 0, opacity 0→1)
  - Filter HUD fades in from top-right
  - Timeline scrubber rises from bottom (translateY: +8px → 0, opacity 0→1)
  - Object count HUD appears bottom-right
  - Subtle welcome tooltip appears near screen center-bottom for 4 seconds:
    "DRAG TO ROTATE  ·  SCROLL TO ZOOM  ·  CLICK ANY OBJECT"
    (--text-sm, --color-text-muted, fades out automatically)

SUCCESS STATE:
  User sees a black void, a photorealistic Earth, and thousands of
  slowly moving white/gray dots at various orbital altitudes.
  The scene is silently alive.

FAILURE STATES (see Section 8 for full error flows):
  - TLE fetch fails → graceful degradation: load cached/demo data
  - WebGL not supported → full-screen fallback message
  - Long load (>8s) → extended loading animation with progress details
```

---

## 2. Core Exploration Flow (Free Camera Navigation)

### Flow ID: F-002
### Name: Orbital Camera Navigation

The user is in the default idle state — no object selected, no panels open.
The Earth and all orbital objects are visible.
```
INTERACTION MODEL:
  Input device: Mouse + keyboard (primary), trackpad (secondary)

ROTATE (Orbit camera around Earth):
  Trigger: Left mouse button held + drag
  Behavior: OrbitControls — camera orbits around scene origin (Earth center)
  Constraint: No gimbal lock. Smooth inertia: camera continues drifting
    for ~300ms after mouse release, decelerating with --ease-space
  Min polar angle: 5° (prevent flipping over poles)
  Max polar angle: 175°

ZOOM (Dolly in/out):
  Trigger: Mouse scroll wheel / trackpad pinch
  Behavior: Camera moves along its Z-axis toward/away from Earth center
  Min distance: 1.15 units (just above atmosphere — cannot enter Earth)
  Max distance: 40 units (~255,000km equivalent — Moon is at ~60 units,
    this gives a good overview of GEO belt)
  Zoom easing: logarithmic — fast zoom out from LEO, progressively slower
    as approaching max distance

PAN (Translate camera target):
  Trigger: Right mouse button held + drag, OR middle mouse button + drag
  Behavior: Camera target shifts in screen-plane. Earth moves off-center.
  Constraint: Soft limit — pan distance cannot exceed 8 units from origin
    (prevents losing Earth entirely). Gentle spring-back if limit reached.

KEYBOARD SHORTCUTS (displayed on a subtle key hint overlay):
  R          — Reset camera to default position (smooth lerp over 600ms)
  F          — Focus/fit all visible objects in view
  Space      — Play/Pause time simulation
  [ and ]    — Decrease/Increase time speed by one step
  Escape     — Deselect current object / close active panel
  H          — Toggle UI visibility (pure 3D screenshot mode)

TOUCH SUPPORT (tablet):
  Single finger drag → Rotate
  Two-finger pinch   → Zoom
  Two-finger drag    → Pan

VISUAL FEEDBACK DURING NAVIGATION:
  - Earth shadow (day/night terminator) updates in real-time based on
    current simulated time and Sun position
  - Object positions continuously update to match simulation clock
  - At zoom distance > 20 units (GEO+ view), LEO objects become too small
    to distinguish individually; a subtle altitude-band "ring" hint appears
    showing LEO, MEO, and GEO zones as labeled translucent rings
    (opacity: 0.08, color: --color-border-mid)

EXIT POINTS:
  - Click on an object → F-003 (Object Selection)
  - Click "RISK SCAN" button → F-004 (Conjunction Engine)
  - Interact with timeline → F-005 (Time Warp)
  - Interact with filter panel → F-006 (Filtering & Layers)
```

---

## 3. Object Selection & Info Panel Flow

### Flow ID: F-003
### Name: Object Click → Information HUD
```
TRIGGER: User clicks (mousedown + mouseup within 4px) on any rendered
  object point in the 3D scene.

STEP 1: Raycasting (immediate — <16ms, same frame)
  - Three.js Raycaster cast from camera through click coordinates
  - Tests intersection against InstancedMesh for all visible object
    categories (active, debris, rocket body)
  - If multiple objects within 3px screen-radius of click: select the
    one with closest distance to camera
  - Raycaster threshold: 0.008 units (~50km equivalent) to make small
    dots clickable

STEP 2: Selection Visual Feedback (immediate → 480ms)
  - Selected object instance color changes to --color-object-selected
    (pure white) immediately (same frame as click)
  - Object size scales up: point size 2px → 5px over 160ms
  - A thin circular orbit ring appears around Earth, tracing the
    selected object's orbital path. Ring properties:
      - Color: --color-border-bright
      - Opacity: 0.4
      - Line width: 1px
      - Full elliptical orbit path computed from TLE elements
      - Fade in over 280ms
  - Camera begins smooth lerp toward the selected object:
      - Camera locks at a fixed distance of 0.3 units from the object
        (maintains tracking but keeps Earth visible in background)
      - Lerp duration: 480ms, --ease-space
      - Camera continues to follow the object as it moves along its orbit

STEP 3: Object Data Fetch / Lookup (0ms – 80ms)
  - Object metadata looked up from in-memory catalog (no network request)
    by NORAD Catalog Number (the unique ID for all tracked objects)
  - Data available immediately from the pre-loaded TLE catalog

STEP 4: Info Panel Slide-In (starts at 280ms, completes at 560ms)
  The panel slides in from the LEFT edge of the viewport.
  
  PANEL LAYOUT:
  ┌──────────────────────────────────────┐
  │ [close ×]                            │
  │                                      │
  │  OBJECT NAME                         │  ← --text-xl, --color-text-star
  │  (truncated to 2 lines max)          │     font-weight: 600
  │                                      │
  │  ────────────────────────────────    │  ← --color-border-dim
  │                                      │
  │  NORAD ID          #XXXXX            │
  │  COSPAR ID         YYYY-XXXXX        │
  │  COUNTRY           [name]            │
  │  OBJECT TYPE       [PAYLOAD /        │
  │                     ROCKET BODY /    │
  │                     DEBRIS]          │
  │  STATUS            [OPERATIONAL /    │
  │                     NON-OPERATIONAL /│
  │                     UNKNOWN]         │
  │                                      │
  │  ────────────────────────────────    │
  │                                      │
  │  ALTITUDE          XXX.X km          │  ← All values: monospace font
  │  INCLINATION       XX.X°             │     --color-text-bright
  │  ORBITAL PERIOD    XX.X min          │     value labels: --text-sm
  │  VELOCITY          X.XX km/s         │     values: --text-base
  │  APOGEE            XXXX km           │
  │  PERIGEE           XXX km            │
  │  ECCENTRICITY      0.XXXXXXX         │
  │                                      │
  │  ────────────────────────────────    │
  │                                      │
  │  TLE EPOCH         YYYY-DDD.XXXXXX   │
  │  DATA AGE          X hours ago       │
  │                                      │
  │  ────────────────────────────────    │
  │                                      │
  │  [ TRACK THIS OBJECT ]               │  ← Ghost button, --text-sm
  │  [ ADD TO CONJUNCTION SCAN ]         │     uppercase, letter-spacing
  │                                      │
  └──────────────────────────────────────┘

  Panel dimensions: 320px wide, full viewport height
  Panel z-index: 100
  Backdrop: --panel-bg, blur: 12px
  Border-right: --panel-border
  Padding: 24px

  DYNAMIC VALUES:
  - All numeric values update every simulation tick (real-time or
    time-warp speed) — altitude, velocity recalculate from current
    propagated position
  - "DATA AGE" shows time since TLE epoch in human-readable form
  - STATUS field color: operational → --color-text-star,
    non-operational → --color-text-muted,
    unknown → --color-text-ghost

CAMERA TRACKING BEHAVIOR:
  - While an object is selected, the camera's orbit target tracks the
    object's current propagated position
  - User CAN still rotate and zoom freely around the tracked object
  - The object stays roughly centered in view unless the user
    deliberately pans away

DESELECTION:
  Trigger: 
    (a) Press Escape key
    (b) Click any empty region of the 3D canvas (not an object)
    (c) Click a different object (triggers new F-003 cycle)
    (d) Click the × button on the info panel

  On deselect:
    - Panel slides out LEFT (reverse of slide-in, 280ms)
    - Orbit ring fades out (160ms)
    - Object point returns to default size/color (160ms)
    - Camera smoothly releases from tracking lock — returns to free
      OrbitControls centered on Earth over 600ms

ERROR STATES:
  - Object exists in InstancedMesh but catalog lookup fails:
    Show panel with NORAD ID only, all other fields as "—"
  - Object TLE is stale (>7 days old):
    Show warning in panel: "⚠ TLE DATA STALE (Xd Xh)"
    in --color-text-muted
```

---

## 4. Conjunction Engine Flow

### Flow ID: F-004
### Name: Risk Assessment Scan

This is Kessler's signature feature. It must feel like launching a mission-
critical operation on a deep-space console.
```
TRIGGER: User clicks "RISK SCAN" button in the top-right Filter HUD

PRE-CONDITIONS:
  - At least 100 objects must be currently visible (after filters)
  - Scan runs only on currently visible/filtered object set (a deliberate
    design choice — users can narrow scope via filters before scanning)

STEP 1: Scan Initialization UI (0ms – 160ms)
  - The "RISK SCAN" button enters a loading state:
    - Label changes to "SCANNING..." 
    - A thin progress bar appears below the button (indeterminate initially)
    - Button becomes non-interactive (disabled, cursor: not-allowed)
  - A non-blocking notification appears at screen top-center:
    "CONJUNCTION ANALYSIS INITIATED — [XXXX] OBJECTS — 72H WINDOW"
    (slides down from top, --duration-base, auto-dismisses after 3s)
  - The 3D scene dims slightly: a subtle vignette overlay appears at
    canvas edges (radial gradient, black, opacity 0.2) suggesting focus

STEP 2: Scan Execution (160ms – 3000ms, in Web Worker)
  Algorithm (see Feature Inventory for full algorithm spec):
    1. For each object in visible set: propagate orbit to T+0h, T+6h,
       T+12h, T+24h, T+48h, T+72h (6 epochs)
    2. Spatial grid partitioning: divide orbital space into altitude bands
       (50km each) and angular sectors (10° each) — ~5,000 cells total
    3. For each time epoch: assign each object to its grid cell(s)
    4. Candidate pairs: only test objects that share a grid cell at ANY
       epoch (reduces O(n²) to ~O(n log n) in practice)
    5. For each candidate pair: compute minimum orbital intersection
       distance at closest approach epoch
    6. Flag as conjunction if closest approach distance < 10km
    7. Score each conjunction event (see severity scoring below)
    8. Sort by severity (descending)

  SEVERITY SCORING:
    Score = (combined_mass_proxy * velocity_differential) / (miss_distance²)
    Where:
      - mass_proxy: PAYLOAD=3, ROCKET_BODY=2, DEBRIS=1
      - velocity_differential: relative speed in km/s (0–14km/s range)
      - miss_distance: closest approach in km
    Score normalized to 0–100 scale
    Buckets:
      - CRITICAL: Score ≥ 80 (miss distance < 1km AND high relative velocity)
      - HIGH:     Score 50–79
      - MODERATE: Score 20–49
      - LOW:      Score < 20

  PROGRESS REPORTING:
    Web Worker posts progress messages at each completed epoch:
    { type: 'progress', epoch: 1, total: 6, pairs_tested: XXXX }
    Progress bar updates to deterministic percentage (epoch/total * 100)

STEP 3: Results Render (immediately when worker returns)
  
  3D SCENE UPDATES:
    - All objects NOT involved in any conjunction event dim significantly:
      opacity/emissive drops by 70% — they recede into the background
    - Objects involved in conjunction events remain bright, or brighten
    - CRITICAL objects: pulse animation (sinusoidal scale 1.0→1.8→1.0,
      period: 1.4s, infinite, --ease-space)
    - HIGH objects: pulse animation (period: 2.2s, smaller amplitude)
    - For each conjunction event: a thin line segment is rendered between
      the two objects' positions AT their closest approach time
      Line color: --color-text-dim at LOW, --color-text-base at MODERATE,
                  --color-text-bright at HIGH, --color-text-white at CRITICAL
      Line opacity: 0.35
      These lines exist at the predicted future position (simulation
      clock is NOT automatically advanced — they appear as "ghost" markers
      projected forward in space)

STEP 4: Conjunction Panel Slide-In (simultaneous with Step 3)
  Panel slides in from the RIGHT edge of the viewport.

  PANEL LAYOUT:
  ┌────────────────────────────────────────┐
  │  CONJUNCTION ANALYSIS          [×]     │
  │  72H WINDOW · XXXX OBJECTS             │
  │  Scanned at: HH:MM:SS UTC              │
  │                                        │
  │  ── RESULTS ──────────────────────     │
  │                                        │
  │  [CRITICAL]   X events                 │  ← luminance-bright pill badge
  │  [HIGH]       X events                 │
  │  [MODERATE]   X events                 │  ← stacked summary
  │  [LOW]        X events                 │
  │                                        │
  │  ── EVENTS ───────────────────────     │
  │                                        │
  │  ┌──────────────────────────────────┐  │
  │  │ ● CRITICAL                       │  ← Object A
  │  │ ISS DEBRIS 1991-XXXA             │
  │  │ ×                                │
  │  │ COSMOS 2251 DEB                  │  ← Object B
  │  │                                  │
  │  │ MISS DIST:  0.34 km              │
  │  │ REL VEL:    14.2 km/s            │
  │  │ T-EVENT:    +14h 22m             │  ← time until event
  │  │ SCORE:      94 / 100             │
  │  │                                  │
  │  │ [ JUMP TO EVENT ]                │  ← Ghost button
  │  └──────────────────────────────────┘
  │                                        │
  │  [... more events, scrollable list]    │
  │                                        │
  │  ── ────────────────────────────────   │
  │  [ CLEAR SCAN ]   [ RE-SCAN ]          │
  └────────────────────────────────────────┘

  Panel: 360px wide, full viewport height, position: fixed right: 0
  List: scrollable, max-height: calc(100vh - 200px), custom thin scrollbar
  Event cards: --color-surface-2, border: --panel-border, border-radius: 4px
  Severity badges: text only, no color — use luminance:
    CRITICAL: --color-text-star, font-weight: 600, letter-spacing: 0.15em
    HIGH:     --color-text-bright
    MODERATE: --color-text-base
    LOW:      --color-text-dim

STEP 5: "JUMP TO EVENT" Interaction
  Trigger: User clicks [ JUMP TO EVENT ] on any conjunction event card

  Behavior:
    1. Timeline clock advances to T-minus-5-minutes before the event
       (simulation time jump, NOT real time — instant)
    2. Camera smoothly lerps to focus on the midpoint between the two
       objects in their predicted positions, over 800ms --ease-space
    3. Timeline begins playing at 60× speed automatically, slowing to
       1× speed as the event time approaches (±30 seconds of event)
    4. At moment of closest approach: a brief visual "pulse" — a
       spherical ripple expands from the midpoint (ring geometry,
       scale 0→3 over 600ms, opacity 1→0, --ease-space)
    5. Timeline pauses at moment of closest approach
    6. Info panels for BOTH objects appear simultaneously:
       Object A panel: left edge
       Object B panel: left edge, below Object A panel, slightly offset
    7. The conjunction line between them brightens to full opacity

EXIT / RESET:
  - [ CLEAR SCAN ] button:
    - All dimming, pulsing, and conjunction lines are removed
    - Objects return to normal luminance
    - Panel slides out right
    - Simulation state unchanged
  - [ RE-SCAN ] button: 
    - Clears current scan, immediately begins new scan cycle (F-004
      restarts from Step 1)
  - User can also dismiss by pressing Escape (same as clear scan)

ERROR STATES:
  - Zero conjunction events found:
    Panel shows: "NO CONJUNCTION EVENTS DETECTED" in --color-text-muted
    Subtitle: "All objects maintain safe separation over the 72-hour window."
    The 3D scene does NOT dim in this case
  - Scan takes > 8 seconds (worker timeout):
    Progress bar shows error state
    Non-blocking notification: "SCAN TIMEOUT — Try filtering to a smaller 
    object set"
    Button returns to interactive state
  - Web Worker not available (very old browser):
    Scan runs on main thread with a UI warning: "RUNNING ON MAIN THREAD —
    UI may be unresponsive for up to 10 seconds"
```

---

## 5. Timeline / Time Warp Flow

### Flow ID: F-005
### Name: Temporal Navigation
```
COMPONENT: Timeline Scrubber — fixed bottom-left of viewport

LAYOUT:
┌──────────────────────────────────────────────────────────────┐
│  ◀◀  ◀  ▶  ▶▶   [LIVE]                    SPEED: 1×         │
│                                                               │
│  ├──────────────────●───────────────────────────────────────┤ │
│  -7d            NOW              +7d                         │
│                                                               │
│  2026-03-02  14:32:07 UTC                                    │
└──────────────────────────────────────────────────────────────┘

Panel: 520px wide, 88px tall (compact)
Background: --panel-bg, blur: 12px
Border: --panel-border (top + right edges only)
Position: fixed, bottom: 0, left: 0

ELEMENTS:
  Playback controls (◀◀ ◀ ▶ ▶▶): 24px icon buttons, --color-text-base
    hover: --color-text-star, transition: --duration-instant
  [LIVE] button: ghost pill button, lights up when simulation is within
    30 seconds of wall-clock time. Click → jump to NOW (smooth lerp
    across timeline scrubber, instant clock jump)
  Speed display: monospace, --text-sm, --color-text-dim
    e.g., "1×", "60×", "1,000×", "10,000×"
  Slider track: 420px, thin (3px height), --color-border-mid
    Filled left portion: --color-border-bright
    Thumb: 10px × 10px square (not circle — technical aesthetic),
    --color-text-star, no shadow
  Epoch label (beneath track): monospace --text-sm, --color-text-muted
    Updates every simulation tick
  Current datetime: monospace --text-base, --color-text-base, bottom-left
    Format: ISO-8601 style "YYYY-MM-DD  HH:MM:SS UTC"

TIME RANGE:
  Slider range: -7 days (past) to +7 days (future) from initial load epoch
  Tick marks: at -7d, -3d, NOW, +3d, +7d — thin 4px vertical marks,
    --color-border-mid

SPEED STEPS ([ and ] keyboard or ◀◀ / ▶▶ buttons):
  Step index: 0   1   2   3     4     5     6      7
  Speed:      0× 0.1× 1× 10× 100× 1,000× 10,000× -10,000×
  (Negative speeds = reverse time)
  Default: 1× (real-time)
  ▶▶ increases speed one step, ◀◀ decreases (into reverse)
  ▶ = play at last non-zero speed, ▶ when already playing = pause (set 0×)

SIMULATION TICK:
  - requestAnimationFrame loop drives simulation
  - Each frame: elapsed wall-clock milliseconds × speed_multiplier = 
    simulated milliseconds to advance
  - Simulation epoch advances continuously
  - All visible objects' positions re-propagated via SGP4 at new epoch
    each frame (in Web Worker, results applied to InstancedMesh matrices)
  - Earth rotation advances proportionally
  - Sun position (for day/night terminator) advances proportionally
  - If an object is selected (F-003), its altitude/velocity in the info
    panel updates every frame

SCRUBBER DRAG:
  - User drags slider thumb to arbitrary time
  - During drag: time simulation pauses (speed = 0×)
  - Positions update as user scrubs (throttled to every 100ms to avoid
    overwhelming the propagation worker during drag)
  - On drag release: simulation resumes at previous speed setting

LIVE MODE:
  - When speed = 1× AND current epoch is within 30s of wall clock:
    [LIVE] button activates (--color-text-star, slightly larger)
  - A subtle "●" indicator appears left of the LIVE label: a 4px white
    dot, opacity pulsing 0.5→1.0 at 2s period (like a recording indicator)
  - If user scrubs away from NOW: LIVE mode deactivates; indicator dims

ERROR STATES:
  - Propagation worker fails for a given epoch: objects freeze at last
    known position; status bar shows "PROPAGATION ERROR — RETRYING..."
  - If scrubbing > 30 days from TLE epoch of any object: those objects'
    positions become unreliable. Display warning overlay beneath timeline:
    "⚠ OBJECTS BEYOND RELIABLE PROPAGATION RANGE — POSITIONS APPROXIMATE"
    in --color-text-muted, --text-xs
```

---

## 6. Filter & Layer Control Flow

### Flow ID: F-006
### Name: Object Filtering and Visual Layer Toggling
```
COMPONENT: Filter HUD — fixed top-right of viewport

COLLAPSED STATE (default):
  A minimal icon-only bar:
  [ ⊞ LAYERS ]  [ ≡ FILTER ]  showing object count: "15,247 OBJ"
  Height: 40px, width: auto
  Background: --panel-bg, --panel-border

LAYERS PANEL (click ⊞ LAYERS to toggle open):
  ┌──────────────────────────────┐
  │  VISUAL LAYERS               │
  │                              │
  │  ☑  Active Satellites    ●   │  ← toggle checkbox + live count
  │  ☑  Rocket Bodies        ●   │
  │  ☑  Debris               ●   │
  │                              │
  │  ─────────────────────────   │
  │                              │
  │  ☐  Orbit Rings              │  ← show orbit ellipses for all visible
  │  ☐  Density Heatmap          │  ← altitude-band density visualization
  │  ☐  Altitude Zone Labels     │  ← LEO / MEO / GEO band rings
  │  ☐  Day/Night Terminator     │  ← Earth shadow line
  │  ☐  Conjunction Lines        │  ← show active conjunction scan lines
  │                              │
  └──────────────────────────────┘
  Panel width: 280px, top-right anchored
  Checkboxes: custom-styled, square, 12px, --color-border-bright unchecked,
    --color-text-star when checked. No system-default checkbox styling.

FILTER PANEL (click ≡ FILTER to toggle open):
  ┌──────────────────────────────────┐
  │  OBJECT FILTERS                  │
  │                                  │
  │  COUNTRY / ORIGIN                │  ← section label, uppercase, muted
  │  [Search country...          ]   │  ← text input, ghost style
  │  ○ All                           │
  │  ○ USA  ○ RUS  ○ CHN  ○ EUR      │  ← quick-select pills (top 4)
  │  ○ [custom from search]          │
  │                                  │
  │  ALTITUDE RANGE                  │
  │  Min: [_____] km  Max: [_____] km│  ← dual numeric inputs
  │  ├──────────────────────────┤    │  ← range slider (dual-handle)
  │  0km              35,786km+      │
  │                                  │
  │  ORBITAL REGIME                  │
  │  ☑ LEO (< 2,000km)               │
  │  ☑ MEO (2,000–35,786km)          │
  │  ☑ GEO (35,786km ± 200km)        │
  │  ☑ HEO (highly elliptical)       │
  │                                  │
  │  OPERATIONAL STATUS              │
  │  ☑ Operational                   │
  │  ☑ Non-Operational               │
  │  ☑ Unknown                       │
  │  ☑ Partially Operational         │
  │                                  │
  │  LAUNCH YEAR                     │
  │  ├──────────────────────────┤    │  ← range slider
  │  1957                   2026     │
  │                                  │
  │  ────────────────────────────    │
  │  [ APPLY FILTERS ]               │
  │  [ RESET ALL ]         NNN OBJ   │
  └──────────────────────────────────┘

FILTER APPLY BEHAVIOR:
  - Clicking [ APPLY FILTERS ]: 
    1. Recalculates which objects pass all filter predicates (client-side,
       instant — no network request)
    2. Hidden objects: their InstancedMesh instances are set to scale(0)
       (effectively invisible but not destroyed — avoids expensive
       geometry disposal/creation)
    3. Visible count in top HUD updates with a numeric roll animation
    4. Active filter count badge appears next to filter button:
       "≡ FILTER (3)" in --color-text-base
    5. If conjunction scan is active: scan results are NOT invalidated;
       a re-scan nudge appears: "Filters changed — [ RE-SCAN ]"

DENSITY HEATMAP LAYER:
  Trigger: ☑ Density Heatmap checkbox in LAYERS panel

  Visualization:
    - For each altitude band (50km increments, 0→2000km for LEO focus):
      Calculate number of visible objects in that band
    - Render a set of translucent torus/ring geometries at each altitude
      with color from --color-heat-0 through --color-heat-9 based on
      object count density (normalized to max density band)
    - Ring thickness: proportional to density (thin at heat-0, thick at
      heat-9 — up to ~30km visual height)
    - A subtle legend appears at bottom-right:
      "DENSITY" label, gradient bar from void to star, 
      "SPARSE" and "DENSE" labels at ends
    - All object points render ON TOP of heatmap rings
    - Heatmap updates every 10 simulation seconds (not every frame —
      expensive to recalculate)

EXIT STATES:
  - Click outside panel to collapse
  - Press Escape to collapse
  - Panel auto-collapses when user begins camera rotation (drag on canvas)
```

---

## 7. Status Bar (Persistent HUD)

### Flow ID: F-007
### Name: Top-Left Status Information Bar
```
LOCATION: Fixed top-left, always visible

LAYOUT:
  ┌─────────────────────────────────────────┐
  │ KESSLER                                 │
  │ ORBITAL SURVEILLANCE SYSTEM  v1.0       │
  │                                         │
  │ TRACKED OBJECTS:  15,247                │
  │ DATA SOURCE:      CELESTRAK             │
  │ TLE UPDATED:      14 MINUTES AGO        │
  │ SIMULATION:       2026-03-02 14:32 UTC  │
  └─────────────────────────────────────────┘

  "KESSLER": --text-lg, --color-text-star, font-weight: 600,
              letter-spacing: 0.2em
  Subtitle: --text-xs, --color-text-muted, letter-spacing: 0.15em
  Data fields: monospace, --text-sm, labels in --color-text-dim,
               values in --color-text-base

  TLE UPDATED displays:
    < 1h ago:  "X MINUTES AGO" — --color-text-base
    1–6h ago:  "X HOURS AGO" — --color-text-muted
    > 6h ago:  "X HOURS AGO ⚠" — --color-text-dim + warning symbol

  Background: --panel-bg, blur: 8px
  Border: bottom and right --panel-border only
  Padding: 16px 20px
  No border-radius on top-left corner (flush with viewport corner)
```

---

## 8. Error & Recovery Flows

### Flow ID: F-008
### Name: Global Error Handling
```
ERROR TYPE 1: WebGL Not Supported
  Trigger: WebGL2 context creation fails
  
  Display:
    Full-viewport fallback screen (black background)
    ┌────────────────────────────────────┐
    │                                    │
    │           KESSLER                  │
    │                                    │
    │  Your browser does not support     │
    │  WebGL 2.0, which is required for  │
    │  orbital rendering.                │
    │                                    │
    │  Try: Chrome 110+ · Firefox 115+   │
    │       Edge 110+ · Safari 16+       │
    │                                    │
    │  [ LEARN MORE ]                    │
    │                                    │
    └────────────────────────────────────┘
  No recovery path. Static page only.

ERROR TYPE 2: TLE Catalog Fetch Failed
  Trigger: /api/tle/catalog returns non-2xx, or network timeout (10s)
  
  Behavior:
    - Retry automatically: 3 attempts with exponential backoff (2s, 4s, 8s)
    - During retry: loading screen shows "CATALOG FETCH RETRY (X/3)..."
    - If all retries fail: load from bundled demo dataset (1000-object
      static snapshot, bundled as JSON at build time)
    - Non-blocking banner at top of screen:
      "LIVE DATA UNAVAILABLE — DISPLAYING CACHED DEMO CATALOG (1,000 OBJ)"
      in --color-text-muted, --text-xs, persists for session duration

ERROR TYPE 3: TLE Refresh Failed (Background)
  Trigger: Background TLE refresh (every 2h) returns non-2xx
  
  Behavior:
    - Silent retry (3 attempts)
    - On final failure: update "TLE UPDATED" in status bar to show
      current staleness prominently
    - No blocking UI disruption

ERROR TYPE 4: Web Worker Crash
  Trigger: Propagation worker throws uncaught exception
  
  Behavior:
    - Worker automatically restarted
    - If restart fails: fall back to synchronous propagation on main thread
    - Status bar shows: "⚠ RUNNING ON MAIN THREAD — REDUCED PERFORMANCE"
    - Time simulation automatically slows to max 100× to prevent UI lockup

ERROR TYPE 5: Conjunction Scan Timeout (> 8 seconds)
  See F-004 error state — handled locally in that flow

ERROR TYPE 6: Fatal JS Error (Unhandled)
  Trigger: Uncaught exception reaches window.onerror
  
  Behavior:
    - Do NOT show a blank white screen
    - Render a graceful overlay:
      "SYSTEM FAULT — REINITIALIZING"
      + auto-reload after 5 seconds (countdown visible)
      + "RELOAD NOW" button to skip countdown
    - Error details logged to console and sent to error tracking
      (Sentry or equivalent)
```

---

## 9. State Machine Overview
```
GLOBAL APPLICATION STATES:

  LOADING
    → (all assets + TLE loaded) → IDLE
    → (WebGL fails) → WEBGL_ERROR [terminal]
    → (TLE fails, demo loaded) → IDLE [degraded]

  IDLE (default operational state)
    → (object clicked) → OBJECT_SELECTED
    → (risk scan triggered) → SCANNING
    → (filter applied) → IDLE [filtered]
    → (timeline scrubbed) → IDLE [time-shifted]

  OBJECT_SELECTED
    → (escape / deselect) → IDLE
    → (different object clicked) → OBJECT_SELECTED [new object]
    → (risk scan triggered) → OBJECT_SELECTED + SCANNING [parallel]
    → ("jump to event" clicked, if scan active) → OBJECT_SELECTED + 
       TIME_JUMPING

  SCANNING
    → (scan complete) → IDLE + SCAN_RESULTS_VISIBLE
    → (scan timeout) → IDLE [with error notification]
    → (escape) → IDLE [scan cancelled]

  SCAN_RESULTS_VISIBLE
    → ("clear scan" clicked) → IDLE
    → ("re-scan") → SCANNING
    → ("jump to event") → TIME_JUMPING + SCAN_RESULTS_VISIBLE
    → (filters change) → SCAN_RESULTS_VISIBLE [stale, re-scan nudge shown]

  TIME_JUMPING
    → (jump animation complete) → IDLE or OBJECT_SELECTED [depending on 
       prior state]
```

---

*End of User Journey & Flow Specification*
