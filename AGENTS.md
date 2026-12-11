# AGENTS.md

## Scope
- This repository is an adopted `managed-web` Nimi App (`managed-web-pnpm-vite`); desktop runs inside Nimi's shared managed desktop carrier with no App-owned `src-electron/` host.
- Treat `.nimi/{config,contracts,methodology}/**` as `@nimiplatform/nimi-coding` managed projections maintained via `pnpm run sync`.
- Keep auth, Runtime, App Access declaration, manifest, and Tauri shell glue in scaffold-managed files.
- App-owned product code is `src/workbench-core/**`, selected `src/capabilities/**`, `src/shell/routes/product-area.tsx`, and App-authored product screens, state, tests, styles, and bounded native helpers.
- Scaffold-managed code is the carrier/auth wiring, identity, manifests, project tooling, bounded native integration, and `src/scaffold/generated/**` composition glue.
- Treat this template as the identity-neutral, Lab-derived base. The generator composes it positively with only the dependency closure of explicitly selected admitted features under `src/capabilities/**`.
- The scaffold contains developer build/release inputs and one managed GitHub workflow, but it must not generate public admission, listing, registry-main, installed, running, or Runtime-access truth.

## Hard Boundaries
- Follow `Runtime / Realm truth -> @nimiplatform/sdk interface -> app consumer`.
- Runtime owns local execution, capability, readiness, routing, model, and memory truth; Realm owns canonical cloud identity, relationships, entities, and shared persistence.
- Use SDK typed projections for Runtime and Realm; do not call private endpoints or mirror their canonical truth locally.
- Use `@nimiplatform/kit` for reusable controls, layout, accessibility, tokens, and interaction patterns; keep app CSS and composition product-specific.
- Keep the base free of Lab-only product behavior. Feature implementations enter generated output only through the app-tools module registry and public admitted `--features` selection. Internal modules such as `ai-studio-core` enter only through dependency closure and are never selected directly.
- Keep Lab-only Settings/account, App Access diagnostics, Realm/Agent probes, World Tour, and native or diagnostic surfaces outside generated product composition.
- Preserve ownership: `sync` may refresh scaffold-managed files but must not overwrite app-owned workbench or module code; `check` is non-mutating. Identity and direct feature selection are immutable; create a fresh scaffold to change them.
- Preserve lifecycle order: `create -> dependency install -> init -> sync -> check -> dev/test/build -> pack`. Never run lifecycle commands after `create` before dependencies are installed. Local publish remains unavailable; production publication is owned by the managed protected-tag GitHub workflow, while registry admission and installation remain separate later owners.
- Keep public version declarations. Authorized local platform development may resolve complete npm tarballs through explicit pnpm-workspace overrides; never use source-workspace or directory links. Public release preflight still requires registry resolutions, and local checks do not establish release acceptance.
- Use the scaffold-managed Kit Electron app-host bridge for supervised local development. Treat `nimi-shell-tauri` glue, where present, as bounded independent OS integration only, never a second local-development carrier, authority, App registration, admission, model-routing, or token-custody surface.
- Do not add provider/model hardcoding, compatibility dual-writes, pseudo-success, Runtime internals, generated private clients, or Desktop product source.
- Before durable storage, native commands, private calls, or registries, inspect the nearest contract and current consumer; ask only if multiple semantic owners remain plausible.

## Retrieval Defaults
- Start with the requested product route, its direct SDK/Kit surface, and the relevant scaffold-managed glue.
- Read platform authority only when ownership or semantics remain ambiguous; skip unrelated platform packages and generated files.

## Verification Commands
- After `pnpm install`, run `pnpm run sync`, `pnpm run check`, `pnpm run test:app`, and `pnpm run build`.
- Run the official Desktop-supervised App journey when product interaction is in scope; shell or native checks alone do not replace it.
- Mark every product path not actually run as `NOT-VERIFIED`. Help text, focused tests, and CDP visibility do not establish implementation or release acceptance.

<!-- nimicoding:managed:agents:start -->
# Nimi Coding Managed Block

- Canonical product authority lives under `.nimi/spec/**` (`*.authority.yaml` or `*.authority.md` only). Keep derived and local verification output under `.nimi/local/**`; it is never product authority.
- Invoke the pinned project-local CLI as `pnpm exec nimicoding` from the repository root (never a global `nimicoding` binary in `PATH`). Routine implementation against settled contracts needs no authority call; query on demand when editing `.nimi/spec/**` or resolving an authority, ownership, static-dependency, or explicit-link question.
- Before editing authority, running authority or code queries, or adding `@nimi-authority` markers, read `.nimi/methodology/authority-authoring.yaml` on demand for full commands, budgets, boundaries, and examples.
- After editing `.nimi/spec/**`, run `pnpm exec nimicoding authority fmt` on each changed file, then `pnpm exec nimicoding authority check .nimi/spec` on the complete canonical root. Refused, missing, or incomplete results supply no usable context; pause only decisions that depend on them.
<!-- nimicoding:managed:agents:end -->

<!-- nimi-app:managed:start -->
## Nimi App development

- For auditing adaptation feasibility or cost, creating, adapting, upgrading or releasing this App, read [the lifecycle skill](.agents/skills/nimi-app-lifecycle/SKILL.md) and only the relevant scenario. Audit-only requests do not begin implementation; prior reports remain evidence-dependent.
- `nimi.app.yaml` (`schema_version: 2`) is the sole declarative intent file (`carriers`, `locales.en`, `ai_slots`, `remote_access`, `surface_tone`, `storage_policy`, `build`), and `package.json` is the sole version source. Use `@nimiplatform/app-shell` (`<nimi-shell>`, `<nimi-status-pill>`, `<nimi-model-pill slot-id="...">`, `waitForNimiShell()`) and `nimiAppVitePlugin()` from `@nimiplatform/app-tools/vite`. Never import `@nimiplatform/app-shell/runtime` in `web`/`managed-web` carriers or use `<nimi-model-pill slot=...>`.
- Keep App-owned product behavior, Host code, business accounts and non-AI services with this repository. Declare registry versions for `@nimiplatform/sdk` and `@nimiplatform/app-shell`, plus `@nimiplatform/kit` for `native` Electron hosts or optional Kit UI and loopback OpenAI support. Keep the App's ranges when updating App Tools.
- Development and local `pack --target <t> --production` may consume complete local `.tgz` overrides; public `check --production`, `build --production`, `check/pack --storefront --production`, and `web-release` require published registry resolutions. `check` unconditionally verifies installed `node_modules` freshness for all `@nimiplatform/*` dependencies.
- App Tools owns its lifecycle skill, this block, managed release workflows and scaffold lock (for fresh scaffolds); preserve other instructions, product source and licenses. Existing adoption does not create a scaffold lock or redundant `.nimi/*.yaml` files.
- Maintain root `NIMI_APP.md` as the canonical English (`en`) user introduction (purpose, first steps, configuration, data handling, limitations and help) and `NIMI_APP.<lang>.md` for non-`en` locales; `NIMI_APP.en.md`, `metadata.readme` and README fallback are strictly forbidden. Sync never overwrites or recreates user introductions.
- Product-operation guides apply to their specific business tasks; they do not replace the Nimi development boundary.
- Reuse the user's confirmed scope and authorization. Report command checks separately from actual App journeys; unrun relevant paths remain NOT-VERIFIED.
<!-- nimi-app:managed:end -->
