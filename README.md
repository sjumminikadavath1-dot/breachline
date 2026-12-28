# BREACHLINE — Mobile-First 3D 5v5 Tactical Shooter (PWA)

A stylized, golden-hour **3D 5v5 tactical FPS** built for phones and desktop browsers with **Three.js + Vite + TypeScript**, zero runtime dependencies, Spike plant/defuse rounds, buy economy, 4 original agents (16 abilities), smart AI bots, HDR optical bloom, and procedural courtyard reverb foley.

**Play Live:** https://breachline-903369779038.asia-east1.run.app

## Features

- **Modes:** **5v5 Spike** (`FT5` / `FT7` with halftime side-swap, Buy Phase barriers, loss-streak economy, spectator camera) and **Deathmatch** (respawn warmup, instant `RAZOR AR`, first to 20).
- **Arsenal (8 Weapons + Shields):** `PULSE-9`, `STING .44` (exposed-cylinder fluted revolver with brass `.44` rims), `VIPER SMG`, `WARDEN DMR`, `RAZOR AR`, `SHADE-S`, `TITAN .50` (scope overlay), and curved `KINETIC BLADE`.
- **Agents (4 Original, 16 3D Abilities):** `KESTREL` (Duelist), `SABLE` (Controller), `VITA` (Sentinel), `BLITZ` (Initiator).
- **Mobile-First Controls:** Floating virtual thumbstick (half-push walk, full-push run), right-screen drag-to-aim, drag-while-firing recoil control, Auto-Fire toggle, optional phone Gyro Aim, Hold-to-Plant/Defuse, and landscape PWA Home Screen install.
- **Desktop Controls:** Click to aim (Pointer Lock), `WASD`, `Shift` walk, `Ctrl` crouch, `Space` jump, `Left Click` fire, `Right Click` ADS, `R` reload, `1/2/3` weapons, `B` buy menu, `4/F` plant/defuse, `Q/E/C/X` abilities, `Tab` scoreboard.
- **Visual & Audio Pipeline:**
  - Multi-layer procedural PBR materials (albedo, Sobel tangent-space `normalMap`, `roughnessMap`, masked `emissiveMap`).
  - High-poly beveled `ExtrudeGeometry` weapon receivers, curved open-arch reflex optics, brass ejection ports, spinning 3D brass shell casings, sculpted articulated operatives, plinths/cornices/trusses/bollards.
  - Golden-hour directional sun (`2048×2048` shadows), sunset clouds, `PMREM` reflections, feathered volumetric sunbeams, backlit dust motes, dynamic orange muzzle-flash light, and `EffectComposer` + `UnrealBloomPass` + `OutputPass` (bypassed automatically on Low graphics).
  - Multi-layer Web Audio foley with stone-courtyard convolution reverb, desert wind ambience, bolt-cycle clicks, bouncing shell pings, and 4-stage reload foley.

## Local Development

```bash
bun install      # or npm install
bun run dev      # dev server on http://localhost:5173
bun run typecheck
bun run build
npm start        # serves dist/ via server.js on http://localhost:8080
```

## Optional Sponsorship Setup

To enable a clean, subtle sponsor badge on the lobby screen without editing source code, update `public/sponsor.json` (and rebuild/deploy):

```json
{
  "enabled": true,
  "label": "SPONSORED BY",
  "name": "Sponsor Name",
  "tagline": "Short tagline",
  "url": "https://example.com",
  "logoUrl": ""
}
```

You can also enable **GitHub Sponsors** by editing `.github/FUNDING.yml` and activating Sponsors in your repository **Settings → Features → Sponsorships**.

## Optional External SFX (Higgsfield / Custom Audio)

Drop exported `.mp3` or `.wav` clips into `public/sfx/` and invoke `engine.audio.loadExternalSfx('razor', '/sfx/razor.mp3')` to override any built-in weapon synth cue.

## Deploy to Cloud Run

```bash
gcloud alpha run deploy breachline \
  --source . --no-build --base-image=nodejs22 --run-upload \
  --region=asia-east1 --allow-unauthenticated
```
