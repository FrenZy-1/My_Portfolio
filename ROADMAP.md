# Portfolio Build Roadmap

This file is the execution tracker for the bug fixes and features requested in the master prompt.

## Rules

- Complete **one numbered step at a time**. Do not start the next step until every goal in the current step is checked, its tests pass, and its commit exists.
- Every step must pass its targeted unit/system tests and then the full gate: `npm run verify`.
- Check visual animation and layout work at desktop and mobile sizes, including reduced motion where relevant.
- Keep all work on the local feature branch. **Do not push to origin without explicit approval.**
- Use the existing GSAP ticker for animation. Do not add RAF loops, a physics engine, or another animation library.
- Keep the dev server on port `5174` when running browser tests.

## Completion gate for every step

- [ ] Implementation goals are complete.
- [ ] Targeted unit and Playwright system tests pass.
- [ ] `npm run verify` passes.
- [ ] Relevant desktop, mobile, keyboard, and reduced-motion checks pass.
- [ ] No new console errors or unnecessary idle DOM writes.
- [ ] Visual review is complete for animation/layout work.
- [ ] The step is committed with a clean worktree.

---

## Step 0 — Test foundation

**Status:** ✅ Complete
**Commit:** `test: add unit and browser verification harness`

- [x] Add Vitest, jsdom, and Playwright development dependencies.
- [x] Add `test:unit`, `test:e2e`, and `verify` package scripts.
- [x] Configure deterministic unit tests and a Playwright Vite web server on port 5174.
- [x] Add baseline unit tests for existing pure geometry helpers.
- [x] Add baseline system tests for page load, console errors, section initialization, and horizontal overflow.
- [x] Ignore generated test reports and coverage output.
- [x] Pass `npm run verify` and commit before starting Step 1.

## Step 1 — Restore staggered terminal output

**Status:** ✅ Complete
**Commit:** `fix: start terminal sequences from bundled data`

- [x] Let `Terminal.open()` start a sequence supplied through either bundled `data` or `jsonPath`.
- [x] Preserve output order and cancellation/close behaviour.
- [x] Unit-test bundled-data startup, output order, and cancellation.
- [x] System-test hero and About Me terminal output using Playwright's clock.
- [x] Pass the full verification gate and commit.

## Step 2 — Hide About Me's queued heading on the hero

**Status:** ✅ Complete
**Commit:** `fix: hide the first queued heading on the hero`

- [x] Add `FIRST_FADE = 200` to `src/scripts/ruler/layout.js`.
- [x] For `queueIdx === 0`, derive `lead` from `scrollY / FIRST_FADE` instead of showing from frame zero.
- [x] Leave poses, flip timing, ruler behaviour, and later-word entrances unchanged.
- [x] Verify no heading is painted on a fresh hero load and idle style writes remain zero.
- [x] Verify fade-in while lifting, complete reversibility, and unchanged second-word timing.
- [x] Pass the full verification gate and commit.

## Step 3 — Finish heading snap before deck hijack

**Status:** ✅ Complete
**Commit:** `fix: settle heading snap before engaging project deck`

- [x] Expose heading snap status through `sectionChrome.js`.
- [x] Add a waiting-for-snap deck state instead of engaging from geometry alone.
- [x] Keep Lenis and native wheel input active while waiting.
- [x] Engage only after unresolved flips and snap travel finish.
- [x] Cancel waiting on section exit or tab change; preserve suppression during actual deck ownership/release.
- [x] Unit-test transitions and cancellation; system-test mid-flip entry and release to Skills.
- [x] Pass the full verification gate and commit.

## Step 4 — Scope hijack to cards and let design content grow

**Status:** ✅ Complete
**Commit:** `fix: limit scroll hijack to the software card deck`

- [x] Gate engagement, wheel, keyboard, and re-entry on the software tab being active.
- [x] Never rearm the deck while graphic design is selected.
- [x] Allow the design panel and section to grow naturally beyond viewport height.
- [x] Unit-test the engagement predicate across leave/re-enter.
- [x] System-test design-tab scrolling and a multi-row fixture grid taller than the viewport.
- [x] Pass the full verification gate and commit.

## Step 5 — Keep navigation working during deck hijack

**Status:** ✅ Complete
**Commit:** `fix: release project deck for site navigation`

- [x] Centralize internal anchor navigation in `nav.js`.
- [x] Release the deck before navigation without forward/backward release travel.
- [x] Restart Lenis before the requested scroll and close the menu after selection.
- [x] Cover nav links and go-to-top while the deck is active.
- [x] System-test landings, deck deactivation, Lenis state, and no immediate re-hijack.
- [x] Pass the full verification gate and commit.

## Step 6 — Increase stacked heading size to 3rem

**Status:** ✅ Complete
**Commit:** `fix: increase stacked section heading size`

- [x] Change the desktop `.section-flow__letter` size to `3rem` and update the nominal fallback.
- [x] Preserve the mobile override and rendered-font measurement.
- [x] Verify 48px desktop text, 32px stacked top alignment, unchanged queue/riding sizes, and the `pb-4` button gap.
- [x] Re-run reversibility and idle-write checks.
- [x] Pass the full verification gate and commit.

## Step 7 — Dynamic Q page loader

**Status:** ✅ Complete
**Commit:** `feat: add animated Q page loader`

- [x] Create shared logo geometry: 14 clockwise ring cells plus two final bottom-right tail cells.
- [x] Show a solid themed overlay and build the ring clockwise until loading completes.
- [x] Wait for window load, fonts, and a minimum ring cycle, with an approximately eight-second fail-safe.
- [x] Complete the Q, drop it with slight rotation, release the background on impact, and scatter the squares.
- [x] Remove the overlay and restore scroll exactly once; gate hero terminal/deck startup appropriately.
- [x] Reuse GSAP only and provide a static reduced-motion reveal.
- [x] Unit-test geometry and state transitions; system-test fast/delayed loads, completion, and reduced motion.
- [x] Pass the full verification gate and commit.

## Step 8 — ASCII About Me logo

**Status:** ✅ Complete
**Commit:** `feat: render the about logo as ASCII`

- [x] Generate a responsive monospace ASCII logo from the shared cells.
- [x] Replace `<model-viewer>` and remove model-specific theme code and imports.
- [x] Remove unused model-viewer/three dependencies after confirming no remaining imports; preserve source assets.
- [x] Unit-test ASCII occupancy; system-test both themes, narrow screens, and runtime cleanup.
- [x] Review bundle output and pass the full verification gate before committing.

## Step 9 — Sequential resolving About Me text

**Status:** ✅ Complete
**Commit:** `feat: reveal about copy with resolving text`

- [x] Slide About Me text blocks in from the right when the section enters.
- [x] Resolve random symbols into final text sequentially: paragraphs, quote, then attribution.
- [x] Preserve styled inline content and accessible final text.
- [x] Use one GSAP timeline without per-character spans or a persistent loop; show instantly for reduced motion.
- [x] Unit-test deterministic resolution; system-test order, single playback, final styling, and accessibility.
- [x] Pass the full verification gate and commit.

## Step 10 — Hero-to-About radial wave

**Status:** ✅ Complete
**Commit:** `feat: add radial wave on hero exit`

- [x] Add a latched downward hero-exit crossing, rearmed only after the hero is fully visible again.
- [x] Suppress initial deep-link and upward-scroll firing.
- [x] Inject one impulse at the actual bottom grid row's horizontal centre with a dedicated scroll strength.
- [x] Reuse the existing wave engine/ticker and suppress the effect for reduced motion.
- [x] Unit-test origin and trigger logic; system-test propagation, repeat excursions, resize, and reduced motion.
- [x] Visually review propagation and pass the full verification gate before committing.

## Step 11 — Looping Q contact visual

**Status:** ✅ Complete
**Commit:** `feat: use looping Q animation in contact section`

- [x] Replace the static contact placeholder with the shared ring-to-Q animation.
- [x] Loop formation only: no falling, background release, impact, or breakup.
- [x] Preserve contact layout/dialog behaviour and provide a static reduced-motion Q.
- [x] Unit-test loop/reset state; system-test repeated loops, themes, scroll freedom, and contact-form operation.
- [x] Pass the full verification gate and commit.

## Step 12 — Closable, recoverable, tiled skills windows

**Status:** ✅ Complete
**Commit:** `feat: add closable tiled skills windows`

- [x] Replace fixed placement with a pure window state model and small Hyprland-style dwindle solver.
- [x] Add close controls and a persistent taskbar entry for every group.
- [x] Hide closed/minimized windows and allow taskbar reopening.
- [x] Split the focused/last tile along its longer axis and retile without gaps after closing.
- [x] Keep mobile windows in normal flow with a compact taskbar.
- [x] Unit-test layouts and close/reopen ordering; system-test closing all windows and varied reopen orders.
- [x] Pass the full verification gate and commit.

## Step 13 — Draggable and maximizable skills windows

**Status:** ✅ Complete
**Commit:** `feat: add draggable and maximizable skills windows`

- [x] Add titlebar dragging with pointer capture, movement threshold, click suppression, and workspace clamping.
- [x] Convert dragged windows to floating geometry without another animation loop.
- [x] Maximize on window click, sending other open windows to the floating left taskbar.
- [x] Restore prior tiled/floating layout on outside click or Escape; keep user-closed windows closed.
- [x] Make interrupted/maximize-switch actions race-safe and preserve keyboard/focus behaviour.
- [x] Disable dragging on mobile while retaining usable maximize/close/taskbar controls.
- [x] Unit-test state transitions; system-test drag, maximize, taskbar switching, outside restore, keyboard, mobile, and reduced motion.
- [x] Pass the full verification gate and commit.

## Step 14 — FRENZY footer and final regression

**Status:** ✅ Complete
**Commit:** `feat: add full-width FRENZY footer`

- [x] Add a semantic footer after Contact with one accessible `FRENZY` label and six visual letter spans.
- [x] Fill the container responsively with flex and `clamp()` sizing; do not add a JS animation or heading-flow word.
- [x] Verify existing measurement updates document height, ruler ticks, and the final-section flip.
- [x] Test desktop/mobile overflow, accessibility, ruler 100%, Contact flip, and go-to-top/footer clearance.
- [x] Keep scripted scrolls (nav, ruler jumps, deck release) from being seized by the card deck.
- [x] Keep the ruler usable while the card deck owns the scroll.
- [x] Run the complete final regression across both themes and pass `npm run verify` before committing.

---

## Final status

- [x] All 15 steps are committed locally.
- [x] Every original bug remains fixed in the final combined system test run.
- [x] Every requested feature works at desktop and mobile sizes with reduced-motion fallbacks.
- [x] Production build passes and no new console errors remain.
- [ ] User has reviewed the result; origin push still requires explicit approval.
