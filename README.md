# High Quality Building Reference

This is the dedicated deploy app for the RunJian building-reference viewer.

Live site:

`https://high-quality-building-reference.vercel.app`

Source assets come from:

- `public/glb/reference/`
- `public/manifest.json`
- `public/reports/validation-summary.json`

Local commands:

- `npm install`
- `npm run dev`
- `npm run build`
- `npx vercel --prod --yes`

Important licensing boundary:

Do not treat these as final commercial product assets yet. At least one asset has conflicting license signals: the GetGLB page says CC Attribution, but the embedded Sketchfab metadata says CC-BY-NC-4.0. Final product use still requires license confirmation or replacement models.

Production decision:

The correct path for car-level quality buildings, towers, solar, power stations, and offices is to source or commission professional PBR GLBs, then normalize scale, pivots, materials, and naming into the RunJian asset contract.
