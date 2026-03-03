# Kessler — Product Vision Document (PVD)
**Version:** 1.0.0
**Status:** Authoritative
**Last Updated:** 2026-03-02

---

## 1. Problem Statement

Earth's orbital environment is in crisis. As of 2026, there are over 9,000
active satellites, 23,000+ tracked debris objects larger than 10cm, and an
estimated 500,000+ fragments too small to track but large enough to destroy
a spacecraft. The orbital bands most critical to modern civilization — GPS at
~20,200km, communications at GEO (35,786km), and the commercial/scientific
goldmine of LEO (160km–2,000km) — are becoming increasingly congested.

The "Kessler Syndrome," theorized by NASA scientist Donald Kessler in 1978,
describes a cascade failure: a single high-velocity collision generates
thousands of new debris fragments, each capable of triggering further
collisions, ultimately rendering entire orbital shells permanently unusable.
This is no longer a theoretical future. The 2009 Iridium-Cosmos collision and
2021 Russian ASAT test have already injected thousands of new fragments into
LEO.

The problem is invisible. The data exists — NORAD/Space-Track publishes Two-
Line Element (TLE) sets for all tracked objects — but it lives in raw text
files, incomprehensible to anyone outside of astrodynamics. There is no
publicly accessible, real-time, visually intuitive platform that allows an
engineer, policymaker, researcher, or curious citizen to *see* the problem,
understand the risk, and explore conjunction events before they happen.

Kessler solves this. It transforms raw orbital telemetry into a living,
breathing, interactive 3D visualization of the space environment, with a
built-in conjunction prediction engine that identifies and dramatizes
potential collision events in real time and across simulated future timelines.

---

## 2. Product Goals

### Primary Goals
1. **Visualize** the complete population of tracked orbital objects (satellites,
   debris, rocket bodies) in accurate 3D spatial positions in real time,
   derived from live TLE data feeds.
2. **Predict** conjunction events (close approaches between any two tracked
   objects) using forward-propagated orbital mechanics over a configurable
   time horizon (default: 72 hours ahead).
3. **Educate and inform** by providing rich metadata, filtering, and layered
   analysis tools that make orbital complexity navigable for both technical
   and non-technical users.
4. **Enable time exploration** by allowing users to scrub backward and forward
   across a configurable timeline to watch orbital dynamics evolve.
5. **Surface risk** via a density heatmap and conjunction event severity
   scoring system that prioritizes what demands attention.

### Secondary Goals
- Serve as a reference-quality open demonstration of what modern web
  technology (WebGL, Three.js, Web Workers) can achieve for scientific
  visualization.
- Be deployable as a standalone web application with zero native install
  requirement.
- Be extensible: the architecture must support adding new data sources
  (commercial SSA providers, laser ranging data) without a rewrite.

---

## 3. Target Users & Personas

### Persona 1: The Aerospace Engineer / Researcher
**Name:** Dr. Anika Sharma, Orbital Debris Researcher
**Context:** Works at a university space research center. Needs to quickly
visualize debris density in a specific orbital band before publishing a paper.
**Goals:** Filter by altitude, export conjunction event data, see accurate
propagated positions, trust the physics.
**Pain Points:** Existing tools (AGI STK, NASA's ODPO tools) are expensive,
require installation, or have steep learning curves. Space-Track's raw TLE
interface is powerful but has no visual layer.
**Success:** She can pull up a filtered view of debris in the 550–600km band,
run a 48-hour conjunction scan, and screenshot the result in under 2 minutes.

### Persona 2: The Space Policy Analyst / Journalist
**Name:** Marcus Webb, Technology Policy Analyst
**Context:** Writing a briefing on orbital sustainability for a government
committee. Needs compelling, accurate visuals.
**Goals:** Understand the "big picture" density problem without needing to
understand astrodynamics. Click on objects to understand what they are and
who owns them.
**Pain Points:** Existing visualizations are either too simplistic (NASA
Eyes) or too technical. He needs something that bridges both worlds.
**Success:** He spends 20 minutes exploring the app, understands the Kessler
risk intuitively, and captures visuals for his report.

### Persona 3: The Technologist / Developer
**Name:** Priya Chen, Senior Software Engineer
**Context:** Fascinated by the intersection of space and software. Wants to
understand how the app is built and possibly contribute.
**Goals:** Explore the codebase, understand the orbital propagation pipeline,
maybe fork and extend it.
**Pain Points:** Most space visualization tools are closed-source black boxes.
**Success:** She can clone the repo, run the app locally in under 5 minutes,
and understand the architecture from the README and code structure alone.

### Persona 4: The Curious Public
**Name:** Jamie, 19-year-old physics student
**Context:** Just read about the SpaceX Starlink constellation. Wants to see
what 6,000 satellites in orbit actually looks like.
**Goals:** Be amazed. Interact freely. Learn organically.
**Pain Points:** No attention span for complex setup or documentation.
**Success:** Lands on the page, is immediately presented with a spinning
Earth covered in moving dots, starts clicking things, and spends 10+ minutes
exploring without reading any instructions.

---

## 4. Core Value Proposition

Kessler is the **only free, open-source, browser-native platform** that
simultaneously provides:

1. **Real-time physical accuracy:** Positions are computed using SGP4/SDP4
   orbital propagation from live TLE data — the same standard used by
   NORAD — not approximations or static snapshots.
2. **Full interactive 3D:** Not a flat map projection. A true WebGL-rendered
   3D environment with free-camera orbital controls, object locking, and
   depth-accurate rendering of thousands of simultaneous objects.
3. **Predictive conjunction analysis:** A built-in engine that mathematically
   identifies close-approach events across the entire tracked catalog over a
   forward-looking time window, with severity scoring and visual flagging.
4. **Time control:** A first-class timeline scrubber that treats the orbital
   environment as a time-series dataset, allowing past and future exploration
   with configurable playback speed (1x realtime → 10,000x acceleration).
5. **Zero friction:** A web application. No install. No account. No cost.
   Works in any modern browser with WebGL support.

---

## 5. Differentiation & Non-Goals

### What Makes Kessler Different
| Competitor / Alternative | Gap Kessler Fills |
|---|---|
| NASA Eyes on the Solar System | No debris tracking, no conjunction engine, no time scrubber |
| AGI Systems Tool Kit (STK) | Enterprise license, $$$, not browser-based |
| Space-Track.org | Raw data only, no visualization layer |
| Stuff in Space (stuffin.space) | No conjunction engine, no time warp, limited metadata |
| LeoLabs Commercial Portal | Paid, closed-source, not real-time public |
| Celestrak Orbit Viewer | Basic visualization, no interactive HUD or risk engine |

### Non-Goals (Explicit Out-of-Scope for v1.0)
- **We are NOT building a collision avoidance maneuver planner.** Kessler
  identifies and visualizes risk; it does not generate maneuver recommendations.
- **We are NOT a replacement for professional SSA (Space Situational Awareness)
  systems.** The data is as accurate as public TLE data allows; uncatalogued
  sub-10cm debris is not included.
- **We are NOT handling classified orbital data.** All data sources are
  publicly accessible.
- **We are NOT building a mobile native app (iOS/Android).** The platform is
  web-first; responsive design for tablet is acceptable, but phone-form-factor
  UX is not a v1.0 requirement.
- **We are NOT building user accounts, authentication, or persistence.** All
  state is session-local.
- **We are NOT building a 2D map view.** The canonical view is always 3D.
- **We are NOT implementing collision physics simulation.** Conjunction events
  are flagged by proximity threshold, not simulated impact modeling.

---

## 6. Success Metrics & KPIs

### Technical Quality Metrics (Ship Criteria)
| Metric | Target |
|---|---|
| Tracked objects rendered simultaneously | ≥ 10,000 objects at smooth framerate |
| Target framerate at 10k objects | ≥ 45 FPS on a mid-tier GPU (e.g., integrated Intel Iris Xe) |
| Time to first render (TTFR) | < 4 seconds on a 50Mbps connection |
| TLE data freshness | Refreshed from source every 2 hours |
| Conjunction scan completion time | < 3 seconds for a 72-hour forward scan across 10k objects |
| Position accuracy vs. SGP4 reference | < 1km RMS error at propagation epoch |
| Lighthouse Performance Score | ≥ 85 |
| Lighthouse Accessibility Score | ≥ 90 |

### User Experience Metrics (Post-Launch Targets)
| Metric | Target |
|---|---|
| Time-to-first-interaction | < 10 seconds from page load |
| Average session duration | > 5 minutes |
| Bounce rate | < 40% |
| Object info panel CTR (clicks on objects) | > 60% of sessions |
| Conjunction engine engagement | > 30% of sessions trigger a scan |

### Reliability Metrics
| Metric | Target |
|---|---|
| Uptime | 99.5% monthly |
| TLE pipeline failure recovery | Automatic retry within 15 minutes |
| Unhandled JS error rate | < 0.5% of sessions |

---

## 7. Assumptions & Dependencies

- **Space-Track.org API** or **Celestrak.org** will serve as the primary TLE
  data source. Both are publicly accessible and have documented APIs. Celestrak
  is preferred for its no-auth, CORS-permissive endpoints.
- **SGP4 propagation** is sufficient for the accuracy requirements of a
  visualization tool. High-precision numerical integration (e.g., HPOP) is
  out of scope.
- The target runtime environment is a **modern browser (Chrome 110+, Firefox
  115+, Safari 16+, Edge 110+)** with WebGL2 support.
- The backend is a **lightweight Node.js/Next.js application** responsible
  primarily for TLE caching/proxying and serving the frontend. Heavy computation
  (orbital propagation, conjunction detection) occurs **client-side in Web
  Workers** to keep the UI responsive.
- The application will be deployed to **Vercel** (frontend + API routes) with
  a **Redis cache** (Upstash) for TLE data to avoid hammering upstream data
  sources.

---

## 8. Risks & Open Questions

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Celestrak rate limits TLE requests | Medium | High | Cache aggressively server-side; implement exponential backoff |
| WebGL performance insufficient for 10k+ objects at 60fps | Medium | High | Use Three.js InstancedMesh; implement LOD and frustum culling |
| SGP4 propagation is CPU-intensive for 10k objects | High | Medium | Offload to Web Workers; propagate in batches; cache propagated positions |
| Conjunction detection O(n²) complexity at 10k objects | High | High | Spatial partitioning (octree or grid cells); filter by altitude band first |
| TLE data staleness causes visual inaccuracy | Low | Medium | Display data age prominently; auto-refresh every 2 hours |
| Browser memory pressure at 10k objects | Medium | Medium | Object pooling; dispose unused Three.js geometries aggressively |

---

## 9. Version Roadmap

### v1.0 (This Specification)
- Live TLE ingestion, SGP4 propagation, 3D render of full tracked catalog
- Free-camera orbital controls
- Object click → info panel (name, NORAD ID, country, status, altitude, velocity, orbital period)
- Conjunction engine: 72-hour forward scan, severity scoring, visual flagging
- Timeline scrubber: ±7 days, up to 10,000x speed
- Density heatmap layer (altitude-based color mapping)
- Filter panel: object type (payload, rocket body, debris), country, operational status, altitude range
- Responsive layout (desktop + tablet)

### v1.1 (Future)
- Search/autocomplete by object name or NORAD ID
- Conjunction event history and export (CSV/JSON)
- Satellite ground track projection on a 2D globe overlay
- Dark/light theme toggle

### v2.0 (Future)
- Real-time WebSocket push updates for TLE changes (for newly tracked events)
- Integration with commercial SSA providers (LeoLabs, ExoAnalytic) via API
- Multi-object conjunction chain visualization ("cascade risk" preview)
- Embeddable widget mode for third-party sites

---

*End of Product Vision Document*
