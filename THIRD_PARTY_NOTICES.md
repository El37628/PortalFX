# Third-party notices

The bundled runtime notice is in [apps/extension/public/THIRD_PARTY_NOTICES.txt](apps/extension/public/THIRD_PARTY_NOTICES.txt); WXT copies it into the unpacked extension and ZIP.

The workspace uses Three.js, Zod, React, Zustand, Radix and local shadcn-style component recipes, plus WXT's packaged content-context helpers. `scripts/build-notices.mjs` combines the base runtime notices with full installed production dependency license texts before each build. Tooling versions and transitive dependencies are pinned by `pnpm-lock.yaml`; `pnpm licenses list --json` inventories their reported licenses. Store packaging and dependency/asset-rights review remain later phase gates. No external audio, artwork or private browsing snapshots are included.
