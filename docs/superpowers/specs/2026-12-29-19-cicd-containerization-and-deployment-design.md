# Design Spec 19: CI/CD Pipeline (GitHub Actions), Docker Containerization & Environment Configuration

**Date:** 2026-12-29  
**Modules:** `.github/workflows/ci-cd.yml`, `Dockerfile`, `backend/Dockerfile`, `docker-compose.yml`, `.env.example`, `.gitignore`

---

## 1. Intent & Why

Ensure every push and pull request to `main` / `master` is automatically verified across Backend (Flyway + JUnit 5 integration tests + Spring Boot JAR packaging), Frontend (TypeScript typecheck + Vitest suite + Vite production bundle), and multi-stage Docker container builds, while local infrastructure (PostgreSQL 16 & Redis 7) can be brought up reproducibly via Docker Compose without storing secrets in Git.

## 2. Architecture & Pipeline Stages

### GitHub Actions Workflow (`.github/workflows/ci-cd.yml`)
- **Triggers:** `push` / `pull_request` on `[main, master]`, plus `workflow_dispatch`; `concurrency` cancels superseded in-progress runs per ref.
- **Job 1 (`backend-ci`):** Ubuntu runner, Temurin JDK 17 with Maven cache:
  - Runs Flyway + `SuperFastIntegrationTests` (`./mvnw -B test`) injecting CI-scoped `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, and `JWT_SECRET` from GitHub Secrets / fallback CI test values.
  - Packages executable JAR (`./mvnw -B package -DskipTests`) and uploads `superfast-backend-jar` artifact (`backend/target/*.jar`).
- **Job 2 (`frontend-ci`):** Ubuntu runner, Node.js 22 with npm cache:
  - Runs `npm ci`, `npx tsc -b`, `npx vitest run`, and `npm run build`, uploading `superfast-frontend-dist` (`dist/`).
- **Job 3 (`docker-package-check`):** `needs: [backend-ci, frontend-ci]` — verifies both `./backend/Dockerfile` (`superfast-delivery-backend:${{ github.sha }}`) and root `./Dockerfile` (`superfast-delivery-frontend:${{ github.sha }}`) build cleanly using Docker Buildx (`push: false`).

### Containerization & Local Services
- **Frontend Image (`Dockerfile`):** Multi-stage build (`node:22-alpine` -> `npm ci && npm run build`) served via `nginx:1.27-alpine` on port `80`.
- **Backend Image (`backend/Dockerfile`):** Multi-stage build (`eclipse-temurin:17-jdk-alpine` Maven dependency cache + JAR package -> `eclipse-temurin:17-jre-alpine`) running `/app/app.jar` on port `8080`.
- **Local Services (`docker-compose.yml`):** Defines `sfd-postgres` (`postgres:16-alpine` port `5432`, persistent `sfd_pg_data` volume, `pg_isready` healthcheck) and `sfd-redis` (`redis:7-alpine` port `6379`, `redis-cli ping` healthcheck).
- **Secrets & Environment Template (`.env.example`, `.gitignore`):** Keeps `.env`, local H2 data, and seed credentials ignored from Git while documenting required keys (`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `DB_*`, `REDIS_*`, `JWT_SECRET`, `GEMINI_MODEL`, `AI_KEY_SECRET`, `MAIL_*`).

## 3. Verification

- Local build & tests: `.\backend\mvnw.cmd -f backend\pom.xml clean test package`, `npx tsc -b`, `npx vitest run`, and `npm run build`.
- CI runs automatically on pushes to `master` via `.github/workflows/ci-cd.yml`.
