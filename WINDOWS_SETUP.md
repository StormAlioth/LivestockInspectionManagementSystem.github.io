# LIMS – Setup Guide for Windows 11

This guide gets the whole system running on your own Windows 11 computer. You will run three things at the same time:

| Part | What it is | Address |
|---|---|---|
| Database | MySQL/MariaDB from XAMPP | `localhost:3306` |
| Backend | Laravel API (`lims-backend`) | http://localhost:8000 |
| Frontend | React + Vite (`lims-frontend`) | http://localhost:5173 |

> Always open the site as **http://localhost:5173** (never `127.0.0.1`). The login cookie only works with `localhost`.

---

## 1. Install the tools (one time only)

| Tool | Version | Download |
|---|---|---|
| Git for Windows | latest | https://git-scm.com/download/win |
| XAMPP (gives PHP + MySQL + phpMyAdmin) | PHP **8.2 or newer** | https://www.apachefriends.org |
| Composer | 2.x | https://getcomposer.org/download/ (run `Composer-Setup.exe`; when it asks for PHP choose `C:\xampp\php\php.exe`) |
| Node.js | **22.22.2 or newer** (24 LTS is fine) | https://nodejs.org |

Optional: Visual Studio Code (https://code.visualstudio.com).

Open a **new** terminal (Command Prompt or PowerShell) after installing, then check:

```cmd
git --version
php -v
composer --version
node -v
npm -v
```

**If `php` is not recognised:** add `C:\xampp\php` to your PATH (Start menu → "Edit the system environment variables" → Environment Variables → Path → New → `C:\xampp\php`), then open a new terminal.

**PHP extensions:** open `C:\xampp\php\php.ini` in a text editor and make sure these lines do **not** start with `;` (remove the `;` if they do): `extension=zip`, `extension=fileinfo`, `extension=mbstring`, `extension=openssl`, `extension=pdo_mysql`, `extension=curl`. Check with `php -m`.

**PowerShell blocks npm?** If you see *"running scripts is disabled on this system"*, either use **Command Prompt** instead, or run once in PowerShell:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

---

## 2. Get the code

```cmd
git clone https://github.com/<OWNER>/<REPO>.git
cd <REPO>
```

(Replace `<OWNER>/<REPO>` with the real GitHub address of this project.)

---

## 3. Create the database

1. Open **XAMPP Control Panel** → **Start** `Apache` and `MySQL`.
2. Open http://localhost/phpmyadmin.
3. Click **New** → database name `lims` → collation **`utf8mb4_unicode_ci`** → Create.
   *(The collation matters: animal IDs must be case-insensitive and the tables inherit it.)*
4. Select the `lims` database → **Import** → choose `Database/lims_schema.sql` → Go.
5. Import again with `Database/seed_reference_data.sql` (this adds the vaccine types; without it the vaccine drop-downs are empty).

**Do not run** `php artisan migrate` or `php artisan db:seed` – this project has no migrations; the database comes from the SQL files.

Command-line alternative (Command Prompt, not PowerShell), from the project root:

```cmd
C:\xampp\mysql\bin\mysql.exe -u root -e "CREATE DATABASE IF NOT EXISTS lims CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
C:\xampp\mysql\bin\mysql.exe -u root lims < Database\lims_schema.sql
C:\xampp\mysql\bin\mysql.exe -u root lims < Database\seed_reference_data.sql
```

---

## 4. Start the backend (Laravel)

Open terminal #1:

```cmd
cd lims-backend
composer install
copy .env.example .env
php artisan key:generate
php artisan config:clear
```
*Fix for the failed to run composer install:
Open C:\xampp\php\php.ini in Notepad. If it won't save, right-click Notepad and choose Run as administrator.
Press Ctrl+F and search for extension=zip.
You will see this line:
;extension=zip
Remove the semicolon so it reads:
extension=zip
The semicolon comments the line out.
Save the file.

Make sure Laravel's storage folders exist (Git does not keep empty folders):

```cmd
mkdir storage\framework\sessions storage\framework\cache\data storage\framework\views storage\app\private storage\logs
```

(Messages saying a folder "already exists" are fine.)

Check `.env` – the defaults match a fresh XAMPP (`DB_USERNAME=root`, empty `DB_PASSWORD`). If your MySQL has a password, put it in `DB_PASSWORD=`.

Start the server and **leave this window open**:

```cmd
php artisan serve --host=localhost --port=8000
```

Quick check: open http://localhost:8000/up – it should show a green "OK" page.
Windows Firewall may ask for permission – click **Allow**.

---

## 5. Start the frontend (React)

Open terminal #2:

```cmd
cd lims-frontend
npm ci
copy .env.example .env
npm run dev
```

Leave it open and go to **http://localhost:5173**.

---

## 6. First login (create an administrator)

The database starts empty, so there is no admin yet.

1. On http://localhost:5173 click **Sign up** and register a normal account (for example username `admin`, password like `Admin@1234` – 8+ characters with upper case, lower case and a number).
2. In phpMyAdmin → `lims` database → **SQL** tab, run (change the username):

   ```sql
   UPDATE users SET role = 'ADMIN' WHERE username = 'admin';
   ```
3. Sign in. As admin you can now:
   - **Farm Management** → **+ New farm**
   - **User Management** → **+ New user** (creates a farmer and links a farm), or edit a self-registered farmer and assign a farm
4. Sign in as a farmer (use a private window) to add livestock, record inspections, vaccinations, disease cases and generate reports.

Do this only on your own local database. Never share real passwords or real farm/IC data in the repository.

---

## 7. Every day after setup

1. XAMPP → start **MySQL** (Apache only if you need phpMyAdmin).
2. Terminal #1: `cd lims-backend` → `php artisan serve --host=localhost --port=8000`
3. Terminal #2: `cd lims-frontend` → `npm run dev`
4. Open http://localhost:5173

When the team pushes new code:

```cmd
git pull
cd lims-backend && composer install
cd ..\lims-frontend && npm ci
```

If the database structure changed, re-import the updated `lims_schema.sql` into a **fresh** `lims` database (this deletes your local data).

Optional checks (from `lims-frontend`): `npm test`, `npm run lint`, `npm run build`.

---

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| `php` / `composer` not recognised | Add `C:\xampp\php` to PATH; reopen the terminal; for Composer re-run its installer. |
| `composer install` complains about a missing extension | Enable it in `C:\xampp\php\php.ini` (section 1) and reopen the terminal. |
| `SQLSTATE[HY000] [2002] Connection refused` | MySQL is not running – start it in XAMPP. |
| `Access denied for user 'root'` / `Unknown database 'lims'` | Fix `DB_USERNAME` / `DB_PASSWORD` / `DB_DATABASE` in `lims-backend\.env`, then `php artisan config:clear`. |
| `No application encryption key has been specified` | Run `php artisan key:generate` in `lims-backend`. |
| `file_put_contents(...storage\framework\sessions...) failed to open stream` | Create the storage folders (section 4). |
| Login keeps failing / "CSRF token mismatch" / 419 / 401 right after login | Use `http://localhost:5173` (not `127.0.0.1`); make sure `.env` has `SANCTUM_STATEFUL_DOMAINS=localhost:5173,127.0.0.1:5173`, then `php artisan config:clear` and restart `php artisan serve`. |
| "Cannot reach the server" on the page | Backend is not running or not on port 8000; check `http://localhost:8000/up`. |
| `Port 5173 is already in use` / port 8000 busy | Close the old terminal that is still running it (the frontend refuses to switch ports on purpose). |
| `EBADENGINE` warnings or tests fail on `npm ci` / `npm test` | Your Node is too old – install Node 22.22.2+ or 24 LTS. |
| Vaccine type drop-down is empty | Import `Database/seed_reference_data.sql` (section 3). |
| Animal ID "already in use" even in different capitals | The database was created with the wrong collation – recreate it as `utf8mb4_unicode_ci`. |
| Camera / QR scanner does not start | Browsers only allow the camera on `localhost` or HTTPS. Use the **Upload QR image** button instead, or ask a teammate about `npm run dev:lan` (phone testing). |

---

## 9. Team rules

- Never commit `.env` files, `vendor/`, `node_modules/`, uploaded photos or SQL dumps that contain real data.
- Each person uses their own local database – data is not shared through Git.
- Pull before you start working and commit small, clear changes.
