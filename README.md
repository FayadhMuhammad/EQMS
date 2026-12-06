# EQMS

EQMS is a web-based application designed to help academic institutions manage examination questions and organize exam paper preparation in a structured, centralized environment.

The system aims to simplify question management, support academic workflows, and provide a consistent process for preparing examination papers.

## Features

- **Question Bank** — Create, organize, search, and manage examination questions.
- **Question Metadata** — Associate questions with courses, topics, Course Learning Outcomes (CLOs), difficulty levels, and marks.
- **Question Types** — Support different question formats, including multiple-choice and essay questions.
- **Exam Paper Builder** — Arrange questions and instructional content into structured examination papers.
- **Academic Management** — Manage academic information such as courses and related learning components.
- **Role-Based Access Control** — Separate system access according to assigned user roles.
- **Question Revision History** — Preserve revisions when questions are updated.
- **Exam Paper Templates** — Support configurable examination layouts and formatting.
- **PDF Generation** — Intended support for producing formatted examination papers.

> Feature availability depends on the current implementation status.

## Technology Stack

- **Backend:** Laravel 12
- **Frontend:** React, TypeScript, Inertia.js
- **Styling:** Tailwind CSS v4
- **UI Components:** Radix UI and shadcn/ui
- **Database:** MariaDB / MySQL
- **Build Tool:** Vite

## Requirements

Before setting up the project, ensure that you have:

- PHP 8.2 or a compatible version required by the project dependencies
- Composer
- Node.js and npm
- MariaDB or MySQL
- Git

XAMPP may be used for local development on Windows.

## Local Development Setup

### 1. Clone the repository

```bash
git clone https://github.com/FayadhMuhammad/EQMS.git
cd EQMS
```

### 2. Enter the Laravel application directory

```bash
cd app
```

### 3. Install backend dependencies

```bash
composer install
```

### 4. Configure environment variables

Copy `.env.example` to `.env` and configure the database connection and other required environment variables.

```bash
php artisan key:generate
```

Create the `eqms` database in MariaDB/MySQL before running migrations.

### 5. Install frontend dependencies

From the `app` directory:

```bash
npm --prefix ../frontend install
```

### 6. Run database migrations

```bash
php artisan migrate
```

Run migrations only after verifying that the configured database is the intended EQMS development database.

### 7. Start the development servers

From the `app` directory, start the Laravel backend and Next.js frontend together:

```bash
composer run dev
```

Laravel serves the backend at `http://127.0.0.1:8000`; Next.js serves the website at `http://127.0.0.1:3000` and proxies browser requests to Laravel. Open the **frontend** URL:

`http://127.0.0.1:3000`

## Project Structure

```text
EQMS/
├── app/                  # Laravel application
│   ├── app/              # Controllers, models, services, and application logic
│   ├── database/         # Migrations, factories, and seeders
│   ├── resources/        # React pages, components, and frontend assets
│   ├── routes/            # Application routes
│   ├── tests/             # Automated tests
│   └── ...
├── frontend/             # Separate frontend workspace / preview
└── README.md
```

The exact structure may evolve as development progresses.

## Development Status

EQMS is under active development. Features, interfaces, database structures, and workflows may change as development continues.

## Deployment

An initial single-VM deployment guide for Ubuntu 24.04, including Next.js, Laravel/PHP-FPM, MariaDB, Nginx, HTTPS, and PDF generation, is available in [deploy/ubuntu-24.04](./deploy/ubuntu-24.04/README.md).

## Security

- Keep environment files and credentials private.
- Do not commit API keys, passwords, or other secrets.
- Apply authorization checks to protected resources and operations.
- Verify database configuration before running migrations or destructive commands.

## License

No license has been specified yet. All rights are reserved by default unless a license is added to this repository.

---

**EQMS — Exam Question Management System**

*A structured workspace for managing examination questions and preparing exam papers.*
