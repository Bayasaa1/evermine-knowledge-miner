# Visual & Responsive QA Loop (`/visual-audit`)

Use this closed-loop workflow whenever fixing layout, CSS, shells, mobile alignment, desktop workspaces, or responsive components. Never rely on code-only checks or unit tests alone for visual work.

## Roles
- **Coding fixes (`gpt-6.3-astra`):** Always pass `-m gpt-6.3-astra` to `codex exec --approve-for-me`. Astra writes all source code, test, and harness changes.
- **Visual Auditor & Orchestrator (Hydrogen / Antigravity):** Runs `scripts/visual-audit.mjs`, reads `report.json`, **opens and inspects the actual saved PNG screenshots directly via `read_file`**, writes exact visual critique & fix specs for Astra, runs QA, and commits/pushes.

## Loop Protocol
1. **Capture Baseline Screenshots & Geometry Report:**
   Run `scripts/visual-audit.mjs` against a clean local dev server, writing PNGs to a temporary scratch folder (never commit PNGs into git):
   ```powershell
   bun scripts/visual-audit.mjs --out="<scratchDir>/visual-audit"
   ```
2. **Automated Geometry Gate (Must Hit Zero):**
   Every audited route (`/`, `/search`, `/chats`, `/chats/assistant`, `/creator`, `/vaults`, `/mining`, `/settings`, `/keys`, `/profile`, `/community`) at BOTH **Android (`360x800`)** and **Desktop (`1440x900`)** must report:
   - `0` horizontal overflows (`scrollWidth <= innerWidth + 1`)
   - `0` overlapping interactive elements (`button`, `a`, `input`, `select`, `textarea`)
   - `0` off-screen clipped controls
   - `0` bottom-nav / fixed-header occlusions (last content element remains above `BottomNav` after scrolling to bottom)
   - `0` uncaught `pageerror` or console crashes
3. **Mandatory Direct Visual Inspection (`read_file` on PNGs):**
   Open the generated Android (`360x800`) and Desktop (`1440x900`) `.png` screenshots with `read_file` and critique against modern UI/UX standards:
   - **Android (`360x800`):** No cramped badges, no text cut off awkwardly, clean wrapping/truncation (`min-w-0`), comfortable touch targets (`>= 40px`), balanced padding, zero bottom-bar collisions.
   - **Desktop (`1440x900`):** Intentional desktop web layout (`>= 1024px` sidebar or refined top bar + structured max-width workspace and responsive grids — NOT a stretched narrow phone column with a floating mobile bottom bar), clear surface elevation/hierarchy, readable typography scale, balanced whitespace.
4. **Iterate Until Clean:**
   Send a concrete, selector- and screenshot-backed fix specification to `codex exec --approve-for-me -m gpt-6.3-astra -`, then re-run `scripts/visual-audit.mjs` and re-inspect the AFTER `.png` screenshots via `read_file` until both geometry and visual polish pass on Android and Desktop.
5. **Final Gate & Cleanup:**
   Ensure no scratch screenshots exist inside the repository workspace, then run `bunx tsc --noEmit`, `bun test src/`, and `bun run build`.
