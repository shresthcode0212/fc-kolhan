# FC Kolhan Digital Club Platform

A responsive React, TypeScript and Vite application for FC Kolhan, with public club pages and a management workspace. The local development stack also includes a NestJS API, PostgreSQL database and Prisma data layer for player and academy application management.

## Included

- Public club homepage, match preview, news cards and responsive navigation
- Public academy page with the club's development philosophy, pathway and values
- Public player and coach application forms with encrypted submission and staff review
- Public senior-team roster sourced from active Senior Team player records
- Management dashboard with a login screen and searchable player management
- PostgreSQL-backed teams, players and staff accounts through the local API
- Session-cookie authentication, CSRF protection and role-based API permissions
- Prisma migrations and a database seed for the initial teams and administrator
- Navigation-ready management placeholders for teams, fixtures, matches, news, media, reports and settings

## Requirements

- Node.js 22 LTS
- npm
- Docker Compose

## Run locally

Install dependencies and prepare the local environment:

```bash
npm ci
npm --prefix server ci
cp server/.env.example server/.env
```

Edit `server/.env` before starting the database. Set `POSTGRES_PASSWORD` to a new random password and use the same value in `DATABASE_URL`. Set `SESSION_SECRET` to a separate random value of at least 32 bytes. Keep this file private; it is ignored by Git.

Generate a separate 32-byte encryption key for academy application data, for example with `openssl rand -hex 32`, and set `APPLICATION_DATA_ENCRYPTION_KEY` to the resulting 64-character hexadecimal value. Keep this key private and back it up securely: losing or changing it without first re-encrypting existing records makes stored applications unreadable.

Start PostgreSQL, apply the committed schema migrations, and build the API:

```bash
npm run db:up
npm --prefix server run prisma:deploy
npm --prefix server run build
```

To create the first administrator, set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of 12–128 characters in `server/.env`, then seed the database:

```bash
npm run db:seed
```

Run the API and frontend in separate terminals:

```bash
npm run dev:api
```

```bash
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:4173`). The public website is at `/`, and the management workspace is at `/admin`. API documentation is available at `/api/docs` on the API server (normally `http://localhost:4000/api/docs`).

## Academy admissions

Visitors can open the player application at `/academy/apply` or the coach application at `/academy/coach-apply`. Applications are stored by the API and can be reviewed by signed-in `ADMIN` or `MANAGER` staff at `/admin/academy` and `/admin/coach-applications`, respectively. Staff can update each decision and record review remarks.

Application data is encrypted in the database with AES-256-GCM using `APPLICATION_DATA_ENCRYPTION_KEY`; only authorized staff endpoints return decrypted records. Coach document uploads are also encrypted in PostgreSQL with this key and can only be downloaded through `ADMIN`/`MANAGER`-protected endpoints. The coach form accepts PDF, JPG, JPEG, and PNG files up to 2 MB each; the player form records document checklist selections only. Keep backups of both the database and this key in secure, access-controlled storage. The player form collects sensitive information, including a required Aadhaar number and medical details; the coach form collects an Aadhaar number only when supplied for verified admission. Restrict access to the management portal and use the forms with appropriate consent and data-handling practices. Aadhaar validation checks the number format and checksum only; it does not verify identity or match demographic details. Neither form processes payments.

The coach form displays the supplied AIFF/AFC course fees; any host or organisation charges may be additional. Fitness & Conditioning course fees are not supplied and display as “Fee to be confirmed.” The AIFF D Certificate requires applicants to be at least 18 years old.

Both application forms use a local PIN directory to suggest city/village, district and state after a six-digit PIN is entered. The PIN is looked up against a same-origin static file; it is not sent to a postal API. The administrative data is derived from [bilal-webdev/india-postal-pincode-dataset](https://github.com/bilal-webdev/india-postal-pincode-dataset) (MIT), with city/place labels supplemented from [dpnkrpl/indian-pincodes-database](https://github.com/dpnkrpl/indian-pincodes-database) (WTFPL v2). Where no distinct city label is available, a local block/place name is used. PINs can serve multiple localities and source data may be incomplete or outdated, so applicants can edit and should verify the suggested address. The source license texts are included in `public/data/licenses/`.

## Checks and production build

```bash
npm run typecheck
npm run build
npm --prefix server run typecheck
npm --prefix server run build
npm --prefix server run test:smoke
```

`npm run build` builds the frontend. The separate server commands check and build the API.

## Project structure

```text
fc-kolhan-webapp/
├── src/
│   ├── main.tsx
│   ├── api.ts
│   └── styles.css
├── server/
│   ├── prisma/
│   └── src/
├── docker-compose.yml
├── render.yaml
└── vercel.json
```

## Current implementation boundary

- Player and team records are stored in the local PostgreSQL database; they are no longer browser-local demo records.
- The API and database instructions above are for local development. This project has not been publicly deployed; the Render and Vercel files are preparatory configuration only.
- Fixtures, match records and some dashboard metrics remain illustrative. Several management areas are navigation placeholders; academy applications are connected to the local API and database.
- The club crest is used throughout the site from `public/fc-kolhan-crest.png`, including the page favicon.
- Photography uses remote Unsplash image URLs. Replace these with licensed FC Kolhan photography or approved club media.
- There is no public account registration. Create the initial administrator with the database seed, and do not use demo credentials for real data.
- Player and coach applications are stored in the local database and encrypted at rest. The generated encryption key is required to read existing submissions; configure and back it up before accepting real applicant data.

## Next steps

- Complete player editing and deletion, then build out team, season, competition and match workflows.
- Define an application-data retention schedule and operational access controls before using the admissions workflow with real applicants.
- Add a content approval and publishing workflow.
- Complete accessibility, cross-browser and performance testing.
- Plan and verify a production deployment only when hosting, domains, secrets and operational requirements are ready.
# fc-kolhan
FC Kolhan Football Club Website and Management System
