# Odd Bureau · 奇物局

Start with a photo or a sample scene. Link objects into a sound chain, negotiate a three-act show or solve a photo mystery. See the [play guide](NIMI_APP.md) and [中文玩法指南](NIMI_APP.zh-CN.md) for the rules and controls.

## From a photo to a saved game

The game checks object location and writing availability before uploading a new photo. The vision model locates objects, the writing model supplies dialogue and clues, and an optional speech model reads lines aloud. Use the Nimi button on the side to select these models. With a cloud vision model, the selected photo is sent to that service.

A saved round keeps its original scene and language. An unsuccessful analysis leaves the source available to retry.

## Development

Use Node and pnpm from `package.json`. Run `pnpm install --frozen-lockfile`. With a signed-in Nimi Home in Developer Mode, launch `pnpm dev` or `pnpm run dev:web`. To resume saved progress, list registrations with `pnpm exec nimi-app dev --list-registrations` and pass the current selector to `pnpm exec nimi-app dev --resume <selector>`.

Run `pnpm run typecheck`, `pnpm run test:app`, `pnpm run build`, `pnpm run build:web:release` and `pnpm exec nimi-app check --storefront --production`. Use sample material when checking photo cancellation, retries and optional speech.

Earlier release links  [v0.1.1](https://github.com/nimiplatform/nimiapp-odd-bureau/releases/tag/v0.1.1) · [#87](https://github.com/nimiplatform/nimi-app-registry/pull/87)
