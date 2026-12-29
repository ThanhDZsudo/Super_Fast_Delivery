# Implementation Plan 19: CI/CD Pipeline, Docker Containerization & Environment Configuration

> **For agentic workers:** Backfill / reference plan matching [Design Spec 19](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-19-cicd-containerization-and-deployment-design.md). Status: **Implemented & Verified**.

**Goal:** Maintain automated Backend/Frontend CI checks, multi-stage Docker packaging verification, and reproducible local Postgres/Redis orchestration via Docker Compose.

**Tech Stack:** GitHub Actions, Docker Buildx, Docker Compose (`postgres:16-alpine`, `redis:7-alpine`), Nginx `1.27-alpine`, Eclipse Temurin JDK/JRE 17, Node.js 22.

**Spec:** [2026-12-29-19-cicd-containerization-and-deployment-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-19-cicd-containerization-and-deployment-design.md)

## Global Constraints
- Never commit `.env` or plaintext production credentials (`SUPER_ADMIN_PASSWORD`, `JWT_SECRET`, `MAIL_PASSWORD`, Gemini API keys) to Git.
- Keep `backend-ci`, `frontend-ci`, and `docker-package-check` non-destructive and reproducible from a clean checkout.

---

### Task 1: Local Infrastructure & Multi-Stage Dockerfiles
**Files:** `docker-compose.yml`, `Dockerfile`, `backend/Dockerfile`, `.env.example`, `.gitignore`
- [x] Configure `sfd-postgres` and `sfd-redis` with healthchecks in `docker-compose.yml`.
- [x] Build frontend static bundle via `node:22-alpine` -> `nginx:1.27-alpine` in `Dockerfile`.
- [x] Package backend Spring Boot JAR via `eclipse-temurin:17-jdk-alpine` -> `17-jre-alpine` in `backend/Dockerfile`.
- [x] Provide `.env.example` placeholders and ensure `.env` stays gitignored.

### Task 2: GitHub Actions CI/CD Workflow
**Files:** `.github/workflows/ci-cd.yml`
- [x] Run `./mvnw -B test` and `./mvnw -B package -DskipTests` in `backend-ci`, uploading `superfast-backend-jar`.
- [x] Run `npm ci`, `npx tsc -b`, `npx vitest run`, and `npm run build` in `frontend-ci`, uploading `superfast-frontend-dist`.
- [x] Verify Docker image builds (`push: false`) for both backend & frontend in `docker-package-check`.
