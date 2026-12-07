<h1 align="center">EQMS</h1>
<p align="center"><strong>Exam Question Management System</strong></p>
<p align="center">A structured workspace for question-bank authoring, exam-paper preparation, and academic review.</p>

<p align="center">
  <img alt="PHP 8.2+" src="https://img.shields.io/badge/PHP-8.2%2B-777BB4?logo=php&logoColor=white">
  <img alt="Laravel 12" src="https://img.shields.io/badge/Laravel-12-FF2D20?logo=laravel&logoColor=white">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white">
</p>

EQMS brings examination-question workflows into one application. Lecturers can organize questions and prepare papers, moderators can review submissions, and administrators can maintain academic structures and templates.

> **Project status:** actively evolving. Features, workflows, and database schema may change as the project develops.

## Contents

- [What EQMS supports](#what-eqms-supports)
- [Application flow](#application-flow)
- [Technology](#technology)
- [Repository layout](#repository-layout)
- [Local development](#local-development)
- [Checks and tests](#checks-and-tests)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [License](#license)

## What EQMS supports

| Area | Capabilities |
| --- | --- |
| **Question bank** | Create and maintain questions with course-related metadata, topics, learning outcomes, marks, and revision history. |
| **Exam-paper preparation** | Assemble papers from course questions, organize sections, edit paper details, and generate downloadable PDF artifacts. |
| **Review workflow** | Submit questions and papers for review; moderators can work with assigned reviews and record decisions. |
| **Academic setup** | Maintain courses, topics, and Course Learning Outcomes (CLOs) used by question and paper workflows. |
| **Templates** | Create and manage exam-paper templates, preview versions, and activate a selected version. |
| **Accounts and access** | Lecturer self-registration, administrator-approved Moderator accounts, password recovery, optional Google authentication, and role-based access. |

### Role-oriented workspace

- **Lecturers** manage their question bank, prepare exam papers, and submit work for review.
- **Moderators** handle assigned question and paper reviews.
- **Administrators** oversee the system, academic data, templates, and moderation setup.

The available actions depend on the signed-in user's role and the application's authorization rules.

## Application flow

The repository contains a Laravel application and a Next.js frontend. Laravel owns authentication, authorization, application workflows, and persistence. The Next.js app serves the browser experience and proxies Laravel requests.

```mermaid
flowchart LR
    Browser[Browser] --> Web[Next.js frontend]
    Web -->|API proxy| Laravel[Laravel application]
    Laravel --> DB[(MariaDB / MySQL)]
    Laravel --> PDF[pdflatex PDF generation]
```

The React page modules under `app/resources/js` are shared with the Next.js frontend through a page adapter. This lets the project keep its Laravel domain logic while serving the deployed UI through Next.js.

### Route map

| Area | Where to look |
| --- | --- |
| Sign-in, registration, password recovery, and Google auth | `app/routes/web.php` |
| Lecturer question and exam-paper workflows | `/lecturer/*` routes in `app/routes/web.php` |
| Moderator assignments and reviews | `/moderator/*` routes in `app/routes/web.php` |
| Administrator courses, templates, and paper oversight | `/admin/*` routes in `app/routes/web.php` |
| Frontend-to-Laravel request proxy | `frontend/src/app/api/laravel/[...path]/route.ts` |

## Technology

| Layer | Technology |
| --- | --- |
| Backend and domain workflows | PHP 8.2+, Laravel 12 |
| Frontend runtime | Next.js 15, React 19 |
| Shared page code | TypeScript, React, Inertia.js |
| Styling and UI primitives | Tailwind CSS 4, Radix UI |
| Data storage | MariaDB or MySQL |
| Exam PDF output | LaTeX / `pdflatex` |
| Backend tests | PHPUnit 11 |

## Repository layout

```text
EQMS/
├── app/                         # Laravel backend and shared React/Inertia pages
│   ├── app/                     # Controllers, models, middleware, and services
│   ├── database/                # Migrations, factories, and seeders
│   ├── resources/js/Pages/      # Role-specific React pages
│   ├── routes/                  # Laravel web and API routes
│   └── tests/                   # Feature and unit tests
├── frontend/                    # Next.js application and API proxy
│   └── src/
│       ├── app/                 # App Router pages and route handlers
│       ├── components/          # Shared UI and Laravel page adapter
│       └── lib/                 # Frontend integration utilities
├── deploy/ubuntu-24.04/         # Demo and single-VM deployment guide
└── README.md
```

## Local development

### Prerequisites

- PHP 8.2 or newer and Composer
- Node.js and npm
- MariaDB or MySQL
- Git
- A LaTeX installation with `pdflatex` if you need to generate exam PDFs

XAMPP can provide PHP and MariaDB/MySQL on Windows.

### Setup

1. Clone the repository and enter the Laravel application:

   ```bash
   git clone https://github.com/FayadhMuhammad/EQMS.git
   cd EQMS/app
   ```

2. Install PHP dependencies. On a fresh clone, create `app/.env` only if it does not already exist:

   ```bash
   composer install
   if [ ! -f .env ]; then cp .env.example .env; fi
   php artisan key:generate
   ```

   In PowerShell, use:

   ```powershell
   if (!(Test-Path .env)) { Copy-Item .env.example .env }
   php artisan key:generate
   ```

   Generate the application key only for a new local environment with an empty `APP_KEY`. Do not rotate the key of an existing environment.

3. Create an **empty development database**, for example:

   ```sql
   CREATE DATABASE eqms_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

   Configure `app/.env` to use that database (`DB_CONNECTION=mysql`, `DB_DATABASE=eqms_dev`, and your local database credentials). Do not point a fresh setup at a production or personal database.

4. Install frontend dependencies:

   ```bash
   npm --prefix ../frontend ci
   ```

5. Apply migrations only to the intended development database, then start the project:

   ```bash
   php artisan migrate
   composer run dev
   ```

   The Composer development script starts Laravel, the queue listener, Laravel logs, and the Next.js development server. Open **<http://127.0.0.1:3000>** for the frontend; Laravel listens on **<http://127.0.0.1:8000>**.

> Before running migrations against any existing database, inspect `php artisan migrate:status` and review the pending migrations. Back up important data first.

### Configuration reference

Configure values per environment; never copy live credentials into the repository.

| Setting | Location | Purpose |
| --- | --- | --- |
| `APP_KEY`, `APP_URL`, `APP_DEBUG` | `app/.env` | Laravel encryption, canonical URL, and debug mode |
| `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | `app/.env` | Database connection |
| `LARAVEL_BACKEND_URL` | Next.js environment / Vercel | Laravel upstream used by the frontend proxy; keep it server-side |
| `PDFLATEX_BIN`, `EQMS_LATEX_BINARY`, `EQMS_PDF_TIMEOUT` | `app/.env` | PDF compiler path and generation timeout |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `app/.env` | Optional Google sign-in |
| `RESEND_API_KEY` and `MAIL_*` | `app/.env` | Optional email delivery configuration |

## Checks and tests

Run the backend test suite from `app/`:

```bash
php artisan test
```

Run frontend checks from `frontend/`:

```bash
npm run typecheck
npm run build
```

## Deployment

Deployment guidance is maintained in [`deploy/ubuntu-24.04/README.md`](./deploy/ubuntu-24.04/README.md). It documents two distinct approaches:

1. **Temporary demonstration:** Vercel serves the Next.js frontend while Laravel and the database remain on a development computer behind a Cloudflare Quick Tunnel. The computer and tunnel must stay online; the tunnel URL can change. Use a sanitized database and test accounts only.
2. **Always-on hosting:** run Next.js, Laravel, MariaDB, and PDF generation on an Ubuntu VM behind Nginx and HTTPS. This avoids making the application depend on a personal computer, but requires ongoing server maintenance and backups.

The deployment guide includes setup steps and limitations for each approach. A Vercel deployment by itself does not host the Laravel database or PDF-generation environment.

### Updating the application

- With Vercel connected to Git, pushes to its configured production branch start a new frontend deployment; other branches can be used for preview deployments.
- Laravel is deployed separately from the Next.js frontend. In a Quick Tunnel demo, backend code runs on the development computer; in the VM setup, follow the server update procedure in the deployment guide.
- Database migrations are not run just because code is pushed. Review migrations, back up the target database, and apply them deliberately.

## Security notes

- Keep `app/.env`, API keys, passwords, database dumps, and production credentials out of Git.
- Use a separate, sanitized database for public demos; never expose MySQL/MariaDB or phpMyAdmin directly to the internet.
- Keep `APP_DEBUG=false` in any public environment.
- Back up the database and uploaded files before migrations or destructive operations.
- Treat a temporary tunnel as a development/demo connection, not as a substitute for production hosting.

## License

No repository-level license has been added. Until one is specified, reuse and redistribution are not granted by this repository.

---

<p align="center"><strong>EQMS</strong> · Organize questions. Prepare papers. Support review.</p>
