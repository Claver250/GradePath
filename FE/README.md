# GradePath frontend

Next.js App Router frontend for the existing `BE` core library. All student data and calculations stay in the browser. No account or backend service is required.

## Run locally

Requires Node.js 20.9 or later. Run from `FE`:

```sh
npm install
npm run dev
```

Open http://127.0.0.1:3000. First-time visitors start on Setup; returning visitors start on Overview.

```sh
npm run build       # Next.js static export to out/
npm run preview     # Serve the built app on port 3000
npm test            # Browser integration tests
```

The static export can be deployed to any static host. Configure the project root as `FE`, build command as `npm run build`, and output directory as `out`. The `BE` sibling must be present during installation and build because `gradepath-core` links to `file:../BE`. `npm start` also serves the static export for local verification.

## Screens and integration

- Setup: 5.0 / 4.0 presets; editable grades and degree classes; confirmed deletion.
- Overview: current CGPA, completed units, next class, and planning shortcuts.
- Past results: quick totals or individual courses. Full history takes precedence while courses exist.
- Semester plan: live GPA and projected CGPA, per-course impact, elective comparison, estimated study hours.
- Target: custom CGPA or class of degree, required GPA, unreachable/secured states, example grades.
- Exam calculator: weighted assessments, one unscored exam, required marks per grade.

`src/components/GradePath.js` owns one state instance. It loads on the client after hydration, calls the public `gradepath-core` actions, saves successful changes, and renders `derive()` outputs. No GPA, target, exam, or study-hour calculations are implemented in the frontend. Raw input drafts and validation messages are local to the form components. Grade/class boundaries commit on blur so sorting does not move the row while typing.

The integration guide and implemented core take precedence over the older build spec's placeholder 4.0 scale. The frontend does not change any core behavior or any files in `BE`.

The five allowed analytics events are connected to the module's Umami sender. No analytics script or endpoint is configured; nothing is transmitted unless the host separately supplies an Umami client. Student results are never included in these events. Failed browser writes display a warning instead of falsely claiming data was saved.

## Design

The interface interprets Apple's Liquid Glass guidance for the web: floating capsule navigation, translucent materials with backdrop blur and highlights, rounded controls, and restrained motion. Content panels keep sufficient opacity for reading numeric results. This is a CSS implementation, not Apple's native rendering engine.

- [Apple Human Interface Guidelines: Materials](https://developer.apple.com/design/human-interface-guidelines/materials)
- [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)
- [Apple's design introduction](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/)

The layout supports 360px phones and desktop screens, keyboard navigation, native modal focus management, explicit field labels and errors, and reduced motion, reduced transparency, and increased contrast preferences. Glass has an opaque fallback when backdrop filtering is unsupported. System fonts and local icons avoid external font/image requests.

## Verification

`test/flows.spec.js` exercises the documented calculations through the UI, persistence, scale changes, validation, privacy events, deletion, storage failures, keyboard dialog dismissal, and phone overflow. Screenshot fixtures use synthetic data and write only to `/tmp`.

Playwright uses Chrome at `/usr/bin/google-chrome` by default. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to your Chromium executable on another machine. Real Safari and physical-device testing remain separate release checks. The original MVP's student usability sessions, public deployment, and product sign-off are not performed by this local implementation.
