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

- For Nimi feasibility, integration, upgrades, Home introductions, verification or release, use the [App lifecycle guide](.agents/skills/nimi-app-lifecycle/SKILL.md) and the relevant scenario. Follow this App's own guides for business tasks.
- Keep the user's scope and decisions. Audits and plans deliver evidence and recommendations. Implement only when authorized. Recheck earlier assumptions if inputs change.
- `nimi.app.yaml` v2 declares intent. `package.json` supplies the version. Preserve the App's Host, product logic, accounts, registry ranges and licenses. Use the public SDK and App Shell for Nimi access.
- **Keep integration non-intrusive and ownership clear**: Nimi Center (`<nimi-shell>`) owns sign-in, PC connection status, transient reconnect notices and model selection. Mount `<nimi-shell>` as an empty sibling (never wrap the App root) and gate Nimi actions on demand with `requireNimiRuntime()`. Do not add persistent Nimi status bars, connection badges or optional-slot nags to App headers, sidebars or onboarding. Unauthenticated usage, draft lifecycle and local/managed storage strategy belong strictly to the App, not Nimi.
- Keep the English Home introduction in `NIMI_APP.md` and translations in `NIMI_APP.<lang>.md` for other languages. Keep App-specific instructions outside this managed block and the lifecycle skill directory.
- Verify the actual user outcome. Report command checks separately and mark relevant unrun paths `NOT-VERIFIED` with their impact.
<!-- nimi-app:managed:end -->
