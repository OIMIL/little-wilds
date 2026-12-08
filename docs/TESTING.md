# Testing

Run `npm run check`, `npm test`, and `npm run build` before submitting a change.
The automated tests exercise geometry and simulation logic; they do not verify
the complete rendered image on every GPU or mobile browser.

## Manual smoke check

- Open the demo, switch through all twelve scenes, and check loading and errors.
- Orbit, zoom, pan, and reset. Keep the base and main subjects in the frame.
- Change time and wind, then pause and resume animation.
- Check animals, vehicles, trains and boats for ground contact and collisions.
- Rotate past walls, water, bridges and tunnels; look for holes or flicker.
- Try all three outline levels; inspect thin features at close and distant zoom.
- Check portrait and landscape mobile layouts, readable controls and scrolling.
- Build the site and open the exported `index.html` directly in a browser.
- Serve the built site under a non-root path to check project Pages compatibility.

Describe the affected scene, device/browser, reproduction steps and a screenshot
when reporting a visual issue. Avoid including private paths or personal data.
