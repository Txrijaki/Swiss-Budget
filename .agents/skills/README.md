# Expo skills in Swiss Budget

These two upstream Expo AI-agent skills are vendored in `.agents/skills/` for use by **Codex** and **Antigravity**, alongside the existing Swiss Budget project skills. Read the matching `SKILL.md` only when its workflow is relevant; follow the root `AGENTS.md` and `.agent/rules/swiss-budget.md` first.

- `expo-dev-client`: guidance for Expo development-client builds and device testing. **Adding this skill does not add an npm dependency, sign an app, or create a build.**
- `eas-simulator`: guidance for remote Expo Simulators, including its `references/` directory. **Expo Simulators requires a paid EAS plan**; check availability and get the owner's explicit approval before any billable remote session or cloud build.

## Provenance and maintenance

Copied **without changes** from [expo/skills](https://github.com/expo/skills), commit [`759923e0f388dbdab41d014a47fbf87a74bf6621`](https://github.com/expo/skills/commit/759923e0f388dbdab41d014a47fbf87a74bf6621), on **2026-12-29**:
- [expo-dev-client](https://github.com/expo/skills/tree/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-dev-client)
- [eas-simulator](https://github.com/expo/skills/tree/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/eas-simulator)

License: Expo MIT license, copied into `.agents/skills/EXPO-LICENSE`. Additional upstream cross-skill links (e.g. `../expo-overview/`) refer to Expo's broader skill collection and are **not installed** here. Follow the upstream links if needed; do not assume those sibling skills exist locally.

To update, review upstream changes, refresh both skill folders and references in a separate PR, and record the new commit here. Do **not** change `TASK.md`, `HANDOFF.md`, the mobile app, or Expo/EAS credentials simply to install skills.
