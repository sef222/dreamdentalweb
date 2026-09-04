# Release Checklist

Before releasing a new version of Dream Dental, ensure the following checklist is completed:

- [ ] **Production Build Succeeds:** Verify `bun run build` in `apps/web` completes without errors.
- [ ] **Environment Variables:** All required environment variables are documented in `apps/web/.env.example`.
- [ ] **Database Configuration:** Migration scripts and `db/schema.sql` are up to date and have been tested against a clean database instance.
- [ ] **Dependencies Update:** Audit dependencies for critical security vulnerabilities.
- [ ] **Tests Pass:**
    - [ ] Run backend API tests (e.g., `cd apps/web && bun run test-api.mjs`).
- [ ] **Security Checks:** Verify roles and permissions initialization scripts (`apps/web/scripts/seed-roles.mjs`, `seed-permissions.mjs`) correctly enforce RBAC.
- [ ] **Performance Audit:** Verify application load times and SQL query efficiency for common views (calendar, charting).
- [ ] **Documentation is Complete:** Ensure all guides in the `docs/` folder are up to date with the new release features.
- [ ] **Installers Built:** Compile the latest C# binaries and bundle them using the Inno Setup script.
