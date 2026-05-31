# O1-3d-Assets-2

Open-source reference viewer for higher-quality 3D building and environment assets.

Demo: `https://high-quality-building-reference.vercel.app`

This repository is another public Codex 5.5 experiment. It packages a small web app for browsing selected reference models and sharing the results openly so other people can inspect, learn from, and reuse the work.

## What This Repo Contains

- A Vite-based viewer app
- Curated reference `.glb` assets in `public/`
- Generated catalog metadata
- Validation/report artifacts
- A deployable static site for sharing the collection

Main folders:

- `public/glb/reference/`
- `public/catalog-glb/`
- `public/reports/`
- `src/`
- `scripts/`

## What People Can Download

This repo is meant to share both the viewer and the packaged reference assets. People can reuse:

- the viewer app structure
- the model catalog approach
- the reference assets shipped in `public/`
- the reports and manifest files used to track the collection

## Why I Open-Sourced It

I want this repo to show:

- what I was testing with Codex 5.5
- which higher-quality models were worth keeping as references
- how I package 3D findings into something other people can browse
- what assets and structure can be useful for other builders

## Run It Locally

```sh
cd /Users/exchange/projects/R1/RJ-4
npm install
npm run dev
```

Build:

```sh
npm run build
```

## Live Site

- `https://high-quality-building-reference.vercel.app`

## Project Structure

- `src/` app source
- `public/` static assets and catalogs
- `scripts/` support scripts
- `vercel.json` deployment config

## License

This repository is released under the MIT License for the code, app structure, and packaging work.

Some included 3D assets may carry separate upstream license terms. Check bundled source/license material and verify commercial-use rights before using them outside research, demos, or prototyping.

## Codex 5.5 Note

This repository reflects part of my Codex 5.5 workflow for:

- exploring 3D asset quality
- comparing reference models
- structuring model libraries
- preparing open-source repos from local experiments

## Intended Use

Useful for:

- reference browsing
- design inspiration
- asset selection discussions
- web-based 3D catalog experiments
- sharing visual findings with other teams or builders
