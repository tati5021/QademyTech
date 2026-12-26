# Qademy

An online learning platform: instructors publish video courses; learners find, buy, complete and get certified on them.
The full feature list is in the Functional Requirements Document (see [docs/](docs/README.md)).

## Tech stack

| Layer | Choice |
| --- | --- |
| Web app | Next.js (App Router, server rendering for SEO), React, Tailwind CSS |
| API | NestJS (TypeScript) |
| Background jobs | BullMQ on Redis |
| Database | PostgreSQL with Prisma |
| Search | Meilisearch |
| File and video storage | S3-compatible storage (MinIO locally) |
| Email (local) | Mailpit |
| Monorepo | npm workspaces + Turborepo |

## Project structure

```
qademy/
├── apps/
│   ├── web/          Next.js site for learners, instructors and admins
│   ├── api/          NestJS REST API, one module per FRD area
│   └── worker/       Background jobs: transcoding, email, certificates
├── packages/
│   ├── brand/        Brand identity: tokens, fonts, logos, Tailwind theme (open brand-guide.html)
│   ├── db/           Prisma schema and database client
│   └── shared/       Types and constants shared by all apps
├── infra/            docker-compose for local services
├── docs/             Requirements and project documentation
└── .github/workflows CI (build, typecheck, test)
```

## Getting started

Requirements: Node.js 20 or later, Docker for the local services, and [ffmpeg](https://ffmpeg.org/download.html) for transcoding uploaded videos (on the PATH, or set `FFMPEG_PATH`).

```bash
npm install
cp .env.example .env          # then fill in secrets as needed
npm run infra:up              # Postgres, Redis, Meilisearch, MinIO, Mailpit
npm run errors:up             # Optional: GlitchTip, which collects errors (docs/README.md, Error reports)
npm run db:migrate            # create the database tables
npm run dev                   # web on :3000, API on :4000, worker
```

| Service | URL |
| --- | --- |
| Web app | http://localhost:3000 |
| API health check | http://localhost:4000/api/health |
| Mailpit (test inbox) | http://localhost:8025 |
| MinIO console | http://localhost:9001 |
| Meilisearch | http://localhost:7700 |

## Common scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Run all apps in watch mode |
| `npm run build` | Build every package and app |
| `npm run typecheck` | Type-check everything |
| `npm run db:migrate` | Create and apply a Prisma migration |
| `npm run db:studio` | Open Prisma Studio to browse data |
