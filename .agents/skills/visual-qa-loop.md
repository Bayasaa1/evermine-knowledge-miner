# Visual & Responsive QA Loop (`/visual-audit`)

Use this closed-loop workflow whenever fixing layout, CSS, shells, mobile alignment, desktop workspaces, or responsive components. Never rely on code-only checks or unit tests alone for visual work.

## Roles

The Cloud Lead runs the audit, inspects PNGs, implements fixes and tests, and manages the PR. The user may manually ask Antigravity / Hydrogen for an additional local PNG critique or fallback.

## Loop Protocol

1. **Capture Baseline Screenshots & Geometry Report:**
   Use a scratch directory outside the checkout. The script starts its own dev server in Cloud. Inspect `report.json` alongside the PNGs.

   ```sh
   out=$(mktemp -d /workspace/scratch/visual-audit-XXXXXXXX)
   bun scripts/visual-audit.mjs --out="$out"
   ```

2. **Automated Geometry Gate (Must Hit Zero):**
   Every default route and profile tab in `scripts/visual-audit.mjs` at BOTH **Android (`360x800`)** and **Desktop (`1440x900`)** must report:
   - `0` horizontal overflows (`scrollWidth <= innerWidth + 1`)
   - `0` overlapping interactive elements (`button`, `a`, `input`, `select`, `textarea`)
   - `0` off-screen clipped controls
   - `0` bottom-nav / fixed-header occlusions (last content element remains above `BottomNav` after scrolling to bottom)
   - `0` uncaught `pageerror` or console crashes
3. **Mandatory Direct Visual Inspection:**
   Open the generated Android (`360x800`) and Desktop (`1440x900`) `.png` screenshots in the Cloud image viewer and critique against modern UI/UX standards:
   - **Android (`360x800`):** No cramped badges, no text cut off awkwardly, clean wrapping/truncation (`min-w-0`), comfortable touch targets (`>= 40px`), balanced padding, zero bottom-bar collisions.
   - **Desktop (`1440x900`):** Intentional desktop web layout (`>= 1024px` sidebar or refined top bar + structured max-width workspace and responsive grids — NOT a stretched narrow phone column with a floating mobile bottom bar), clear surface elevation/hierarchy, readable typography scale, balanced whitespace.
4. **Iterate Until Clean:**
   Use the affected selectors and screenshots to fix the issue directly. Re-run the audit and inspect the new PNGs until both geometry and visual quality pass on Android and desktop.
5. **Final Gate & Cleanup:**
   Ensure no scratch screenshots exist inside the repository workspace, then run `bunx tsc --noEmit`, `bun test src/`, and `bun run build`. Complete the [PR workflow](safe-deploy.md).
