# Contributing

Small fixes, scene improvements and clear bug reports are welcome.

1. Fork the repository and create a focused branch.
2. Install with `npm ci` and develop with `npm run dev`.
3. Run `npm run check`, `npm test` and `npm run build`.
4. Describe your change and any visual checks in the pull request.

Keep scene geometry grounded and preserve the shared time, wind, pause, camera
and outline controls. Test mobile layouts for UI changes. Avoid heavy new
dependencies or large assets without discussing the need first.

Do not commit `node_modules`, `dist`, offline snapshots, editor files, private
paths, credentials, reference images, or intermediate design exports.

Contributions are provided under this repository's MIT License. Include the
license and attribution for any third-party code or assets you introduce.
