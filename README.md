# SharedLims — Livestock Information Management System

SharedLims is a web-based Livestock Information Management System. This repository contains a React/Vite frontend, a Laravel API backend, and a MySQL/MariaDB database schema.

## Project structure

```text
SharedLims/
├── Database/
│   └── lims_schema.sql          # Database structure only; no user/farm records
├── lims-backend/                # Laravel 12 API
│   ├── app/
│   ├── bootstrap/
│   ├── config/
│   ├── database/
│   ├── public/
│   ├── routes/
│   ├── artisan
│   ├── composer.json
│   ├── composer.lock
│   └── .env.example
├── lims-frontend/               # React 19 + Vite 8
│   ├── public/
│   ├── src/
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   └── .env.example
├── .gitignore
└── README.md
```

## Technology versions and requirements

The versions below are based on this repository's Composer and npm lock files.

- PHP **8.2 or newer** (Laravel 12)
- Composer **2.x**
- MySQL or MariaDB (the source schema was exported from MariaDB 10.4)
- PHP extension `pdo_mysql`, plus the standard Laravel PHP extensions (`ctype`, `curl`, `dom`, `fileinfo`, `filter`, `hash`, `mbstring`, `openssl`, `pdo`, `session`, `tokenizer`, and `xml`)
- Node.js **20.19+** or **22.12+**, and npm (locked Vite 8 package engine requirement)
- Git
- A browser and an editor such as Visual Studio Code

### Windows / XAMPP notes

Install XAMPP with PHP 8.2+ and MySQL/MariaDB. Start **Apache** and **MySQL** in the XAMPP Control Panel so phpMyAdmin is available. The Laravel development server is started separately with `php artisan serve`; Apache is not used to serve the Laravel application in this guide.

Make sure the terminal uses the PHP executable from the XAMPP installation. In Command Prompt or PowerShell:

```powershell
where.exe php
php -v
php -m
```

Check that `pdo_mysql` appears in the module list. If it is missing, enable the extension in the active `php.ini` and restart the terminal. Also check the installed tools:

```powershell
composer --version
node -v
npm -v
git --version
```

## 1. Clone the GitHub repository

Replace `<YOUR-GITHUB-USERNAME>` with the GitHub username or organisation that owns the repository.

```bash
git clone https://github.com/<YOUR-GITHUB-USERNAME>/SharedLims.git
cd SharedLims
```

## 2. Create and import the database

This source snapshot has **no Laravel migration files**. Use the supplied SQL schema to create the database. Do not run `php artisan migrate` for this snapshot.

1. Start MySQL in XAMPP (and Apache if you use phpMyAdmin).
2. Open `http://localhost/phpmyadmin`.
3. Create a database named `lims` with `utf8mb4` character set and `utf8mb4_unicode_ci` collation.
4. Select the `lims` database, open **Import**, choose `Database/lims_schema.sql`, and import it.

The SQL file creates the tables, indexes, relationships and views, but contains no user, farm, livestock or other application records. The view definitions do not depend on a specific local MySQL account. Each developer should use their own local/test data.

## 3. Install and configure the Laravel backend

Open a terminal in the project root and enter the backend folder:

```bash
cd lims-backend
composer install
```

Create the local environment file. **Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**Windows Command Prompt:**

```cmd
copy .env.example .env
```

**macOS/Linux:**

```bash
cp .env.example .env
```

Open `lims-backend/.env` and check the database settings. The example uses the common fresh XAMPP defaults; change the username and password to match the MySQL account on your own computer.

```dotenv
APP_NAME=SharedLims
APP_ENV=local
APP_DEBUG=true
APP_URL=http://localhost:8000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=lims
DB_USERNAME=root
DB_PASSWORD=

SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync

SANCTUM_STATEFUL_DOMAINS=localhost:5173,127.0.0.1:5173
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Generate a unique Laravel application key for this computer and clear cached configuration:

```bash
php artisan key:generate
php artisan config:clear
```

Optionally confirm that the API routes load:

```bash
php artisan route:list --path=api
```

Start the backend and leave this terminal open:

```bash
php artisan serve --host=localhost --port=8000
```

Backend URL: `http://localhost:8000`

> **Database note:** No migration files are included yet. The database setup step above imports `Database/lims_schema.sql`. Do not run `php artisan migrate` or `php artisan migrate:fresh` against this project until migrations have been created and reviewed. The current default Laravel seeder/factory also uses Laravel's standard `name` and `password` fields, which do not match the LIMS `users` table; do not run `php artisan db:seed`.

## 4. Install and configure the React frontend

Open a **second terminal** in the project root and enter the frontend folder:

```bash
cd lims-frontend
npm ci
```

`npm ci` installs the exact dependency versions recorded in `package-lock.json`.

Create the local frontend environment file. **Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**Windows Command Prompt:**

```cmd
copy .env.example .env
```

**macOS/Linux:**

```bash
cp .env.example .env
```

Check that `lims-frontend/.env` contains:

```dotenv
VITE_API_URL=http://localhost:8000
```

Start Vite and leave this terminal open:

```bash
npm run dev
```

Frontend URL: `http://localhost:5173`

## 5. Open and test the application

Keep both terminal windows running:

- Laravel backend: `http://localhost:8000`
- React frontend: `http://localhost:5173`

Open the frontend URL in your browser. If the application cannot connect to the backend, confirm that both servers are running and that the `VITE_API_URL`, `CORS_ALLOWED_ORIGINS`, and `SANCTUM_STATEFUL_DOMAINS` values match the local host and port.

### First local administrator account

The registration endpoint creates a `FARMER` account by default. For a local development database only, register an account through the application, then use phpMyAdmin to promote that account to administrator by changing `your_username` in this query:

```sql
UPDATE users
SET role = 'ADMIN'
WHERE username = 'your_username';
```

Run this only on your own local test database and verify that exactly the intended account was updated. Do not share the account password or use this shortcut on a production database.

## 6. Optional frontend checks

Run these commands from `lims-frontend`:

```bash
npm test
npm run build
npm run lint
```

- `npm test` runs the Vitest test suite.
- `npm run build` creates the production frontend build in `dist/`.
- `npm run lint` runs Oxlint.

## 7. Upload this project to GitHub

1. On GitHub, choose **New repository**.
2. Name it `SharedLims` and add a short description, for example: `Livestock Information Management System — React, Laravel and MySQL`.
3. Choose **Private** if this is a team/university project containing non-public source code.
4. Create it without adding a README, `.gitignore`, or licence (this project already has a README and `.gitignore`).
5. In a terminal opened in the local `SharedLims` project root, run:

```bash
git init -b main
git add .
git status
```

Review the staged files. Confirm that no `.env`, `.env.lan`, `vendor/`, `node_modules/`, local SQLite database, logs, private uploads, or populated database dump is staged. Then commit and push:

```bash
git commit -m "Initial commit: SharedLims project"
git remote add origin https://github.com/<YOUR-GITHUB-USERNAME>/SharedLims.git
git push -u origin main
```

If the folder is already a Git repository, check `git remote -v` before adding `origin` again.

## 8. Invite teammates

On the repository page, open **Settings → Collaborators** (or **Collaborators and teams**) and invite each teammate's GitHub account. They must accept the invitation before cloning a private repository.

Teammates can get the project with:

```bash
git clone https://github.com/<YOUR-GITHUB-USERNAME>/SharedLims.git
cd SharedLims
```

They should then follow sections 2–5 above on their own computers. Each developer must create their own `.env` files, application key and local database credentials.

To get later changes:

```bash
git pull origin main
```

To submit their own changes, teammates should create a branch, commit their work and open a Pull Request so changes can be reviewed before merging into `main`.

## Important security rules

- Never commit `.env` files, API keys, database passwords, Laravel application keys, or other credentials.
- Do not upload the original populated `lims.sql` database dump. The included `Database/lims_schema.sql` is intentionally schema-only.
- Do not upload `storage/app/private` uploads, local sessions, logs, `database/database.sqlite`, `vendor/`, or `node_modules/`.
- A private GitHub repository limits who can view the code, but it is not a secure place to store passwords or private personal data.
- If a secret is accidentally pushed, removing the file in a later commit is not enough: revoke/rotate the exposed credential and remove the secret from Git history before making the repository public or sharing it further.
