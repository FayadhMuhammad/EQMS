# EQMS deployment on Ubuntu 24.04

## Free public demo: Vercel frontend + Cloudflare Quick Tunnel

Use this route when you want a normal public HTTPS URL for a student demo without paying for a domain or VM. Vercel hosts the Next.js frontend and provides a `*.vercel.app` URL. Laravel, MariaDB, uploaded files, and `pdflatex` remain on your Windows computer and are reached through a temporary Cloudflare Tunnel.

This is a public demo, not a fully hosted or always-on deployment. The computer must stay awake, online, and running XAMPP, Laravel, and `cloudflared`. Anyone who knows the demo URL can access the public application, so use a separate database copy with test data only. Do not expose phpMyAdmin, MySQL/MariaDB port `3306`, or any other local service.

### Requirements and important limits

- A GitHub repository containing the exact version you intend to deploy.
- A Vercel account on the Hobby plan.
- `cloudflared` installed on the Windows computer.
- A working local EQMS setup, including MariaDB and the configured LaTeX compiler.
- A sanitized demo database. Do not use real or sensitive user data.

Vercel deploys commits from GitHub; it does not deploy uncommitted changes from your computer. Review your working tree and push only the changes intended for the demo. Never commit `app/.env`, credentials, database exports, or other secrets.

### 1. Back up and prepare demo data

In phpMyAdmin, export the local `eqms` database as SQL. Create a separate database named `eqms_demo` and import the SQL backup into it. Remove or replace any personal data and make sure demo accounts use unique test passwords.

In `app/.env`, point the local Laravel app to the demo database by setting `DB_DATABASE=eqms_demo`. Keep the existing local database credentials and other connection settings. Set:

```dotenv
APP_DEBUG=false
```

Do not change the local `.env` in a way that exposes its credentials or commit it to GitHub. Keep a note of the original local values so they can be restored after the demo.

### 2. Verify the local app first

Make sure MariaDB is running in XAMPP. From PowerShell:

```powershell
Set-Location C:\xampp\htdocs\EQMS\app
php artisan config:clear
composer run dev
```

Keep this terminal open. The project starts Laravel at `http://127.0.0.1:8000` and Next.js at `http://127.0.0.1:3000`. Test login, the main workflows, and PDF generation locally before making the backend reachable from the internet.

### 3. Start a temporary tunnel to Laravel

Install `cloudflared` using Cloudflare's [Windows installation instructions](https://developers.cloudflare.com/tunnel/downloads/). In a second PowerShell window, run:

```powershell
cloudflared tunnel --url http://127.0.0.1:8000
```

Copy the `https://....trycloudflare.com` address printed in the terminal. Keep the tunnel process running. The tunnel URL is temporary and changes when a new Quick Tunnel is started. Only tunnel port `8000`; do not tunnel port `3000`, phpMyAdmin, or port `3306`.

Quick Tunnels are intended for testing and development, have no uptime guarantee, and stop working when the `cloudflared` process stops. Anyone who obtains the tunnel URL can send requests to the local Laravel app. Share only the Vercel app URL with demo testers and use test data.

### 4. Deploy the Next.js frontend to Vercel

1. Sign in to Vercel using GitHub and import the EQMS repository and the branch prepared above.
2. Set **Root Directory** to `frontend`. Let Vercel detect Next.js and use `npm run build`.
3. Before deploying, add this project environment variable:

   | Name | Value |
   | --- | --- |
   | `LARAVEL_BACKEND_URL` | The Quick Tunnel URL from step 3, with no additional path |

   Add it to the **Production** environment. Add it to **Preview** too if preview deployments should use the same local backend.
4. Deploy the project and note the public URL Vercel assigns, for example `https://eqms-demo.vercel.app`.

The value is read by server-side Next.js code. Do not rename it to `NEXT_PUBLIC_LARAVEL_BACKEND_URL`.

### 5. Configure Laravel's public URL and session cookie

In the local `app/.env` file, set the public Vercel URL and HTTPS cookie setting:

```dotenv
APP_URL=https://YOUR-PROJECT.vercel.app
APP_DEBUG=false
SESSION_SECURE_COOKIE=true
```

Leave `SESSION_DOMAIN` unset/null so the browser receives cookies for the Vercel hostname. Do not set it to the `trycloudflare.com` hostname. Then clear Laravel's cached configuration and restart `composer run dev`:

```powershell
Set-Location C:\xampp\htdocs\EQMS\app
php artisan config:clear
```

The Vercel hostname is the public site address. The Quick Tunnel hostname is the backend destination configured in Vercel, but it is still a public URL and must not be treated as an access control. If changing `APP_URL` affects local HTTP testing, restore the original value after the demo.

### 6. Test from another device

Open the Vercel URL from a phone using mobile data or another device on a different network. Test:

- Login, logout, and the role-specific dashboards.
- Viewing and creating test questions.
- Any file upload used by the demo.
- Generating, previewing, and downloading a PDF.

Keep the Windows computer awake and connected to the internet, with XAMPP/MariaDB, `composer run dev`, and the Quick Tunnel running. The Vercel deployment remains online, but pages that need Laravel may show an error and app requests that require the database, local files, or PDF generation will fail while the computer is offline.

### 7. Updating the demo

- Frontend changes: commit and push reviewed changes to the connected branch. Vercel builds a new deployment automatically. Use a Preview deployment to check changes before promoting them.
- Laravel changes: update the local code and restart the Laravel development process if needed. The tunnel will then serve the updated backend.
- If the Quick Tunnel URL changes, update `LARAVEL_BACKEND_URL` in Vercel and redeploy.
- Back up the demo database before migrations or destructive test operations.

To restore local development after the demo, stop the tunnel with `Ctrl+C`, restore the saved `app/.env` values, select the original local database, run `php artisan config:clear`, and restart the development server.

For an application that stays online without the Windows computer, use the full single-VM deployment guide below instead. That route hosts Next.js, Laravel/PHP-FPM, MariaDB, persistent local files, and `pdflatex` together on an Ubuntu VM.

---

This deployment keeps the app on one VM:

- Nginx is the public HTTPS entry point.
- Next.js serves the browser application on `127.0.0.1:3000`.
- Nginx serves Laravel through PHP-FPM on `127.0.0.1:8080`; that listener is not public.
- MariaDB stores application data and `pdflatex` generates exam PDFs.

This is a small, single-server setup for an initial deployment. The VM, database, local file storage, and PDF compiler are all single points of failure. Keep independent backups and do not treat an Always Free VM as a guaranteed production SLA.

## Before starting

You need:

- An Ubuntu 24.04 VM with a public IPv4 address. Oracle Cloud Always Free capacity and account approval are not guaranteed.
- A domain name with an `A` record pointing to the VM. HTTPS issuance requires a domain; do not expose login over plain HTTP.
- SSH access using a key. Restrict SSH ingress to your IP where possible.
- The project repository and the production secrets/configuration values listed below.

In the cloud firewall/security list and Ubuntu firewall, allow inbound SSH from trusted IPs, plus TCP 80 and 443. Do not expose ports 3000, 3306, or 8080 publicly.

If enabling UFW, allow SSH before turning it on to avoid locking yourself out:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

## 1. Install server packages

Connect over SSH and update Ubuntu:

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y nginx mariadb-server git unzip \
  php8.3-fpm php8.3-cli php8.3-mysql php8.3-mbstring php8.3-xml \
  php8.3-curl php8.3-zip php8.3-bcmath php8.3-gd php8.3-intl \
  texlive-latex-base texlive-latex-recommended texlive-latex-extra \
  texlive-fonts-recommended
```

Install Node.js 20 LTS system-wide (not only through an interactive user's `nvm` setup) and Composer from their official installation instructions. Confirm:

```bash
node --version
npm --version
composer --version
php -v
pdflatex --version
```

If the LaTeX packages used by the current templates are missing, install the corresponding TeX Live package before accepting real exam PDFs.

## 2. Create the database

Create a database and a dedicated account. Use a unique password and keep it only in the server's Laravel `.env`:

```bash
sudo mariadb
```

At the MariaDB prompt:

```sql
CREATE DATABASE eqms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'eqms_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
GRANT ALL PRIVILEGES ON eqms.* TO 'eqms_app'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

Do not grant this database user remote access.

## 3. Install EQMS

Use `/var/www/eqms` as the application directory (or update every path in the supplied service and Nginx files to match your chosen path):

```bash
sudo useradd --system --create-home --home-dir /home/eqms --shell /usr/sbin/nologin --groups www-data eqms
sudo install -d -o eqms -g www-data -m 0750 /var/www/eqms
sudo -u eqms git clone YOUR_PRIVATE_OR_PUBLIC_REPOSITORY_URL /var/www/eqms
cd /var/www/eqms
```

If the repository is private, configure a read-only deploy key for the `eqms` account. Never put a token in the clone URL or commit credentials.

Install backend and frontend production dependencies:

```bash
cd /var/www/eqms/app
sudo -u eqms composer install --no-dev --prefer-dist --optimize-autoloader
sudo -u eqms cp .env.example .env
```

Edit `/var/www/eqms/app/.env` on the server. At minimum configure:

```dotenv
APP_NAME="EQMS"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://YOUR_DOMAIN
APP_KEY=

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=eqms
DB_USERNAME=eqms_app
DB_PASSWORD=REPLACE_WITH_THE_DATABASE_PASSWORD

SESSION_DRIVER=database
SESSION_SECURE_COOKIE=true
CACHE_STORE=database
QUEUE_CONNECTION=database
FILESYSTEM_DISK=local

MAIL_MAILER=REPLACE_WITH_YOUR_CONFIGURED_MAIL_TRANSPORT
MAIL_FROM_ADDRESS=REPLACE_WITH_A_VERIFIED_SENDER
MAIL_FROM_NAME="EQMS"

PDFLATEX_BIN=/usr/bin/pdflatex
EQMS_LATEX_BINARY=/usr/bin/pdflatex
EQMS_PDF_TIMEOUT=180
```

Set the mail transport credentials required by your provider. Configure `RESEND_API_KEY` if using Resend. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI=https://YOUR_DOMAIN/auth/google/callback` only if Google sign-in will be enabled. Do not copy secrets from a development `.env`.

Generate a new production key and prepare the database:

```bash
sudo -u eqms php artisan key:generate
sudo -u eqms php artisan migrate --force
sudo -u eqms php artisan storage:link
```

Review the migrations and confirm the database target before running `migrate --force`. Do not run `php artisan db:seed` on production: the current default seeder creates a fixed test account. Provision the first administrator manually:

```bash
sudo -u eqms php artisan tinker
```

In Tinker, enter a unique administrator name and email and use the hidden password prompt to set a strong, unique password:

```php
$name = \Laravel\Prompts\text('Administrator name');
$email = \Laravel\Prompts\text('Administrator email');
$password = \Laravel\Prompts\password('Strong administrator password');
$user = \App\Models\User::create(['name' => $name, 'email' => $email, 'password' => $password, 'status' => 'active']);
$role = \App\Models\Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator', 'description' => 'System administrator']);
$user->roles()->attach($role->id);
$user->personalSetting()->create();
```

Exit Tinker with `exit`.

Install and build Next.js:

```bash
cd /var/www/eqms/frontend
sudo -u eqms npm ci
sudo -u eqms npm run typecheck
sudo -u eqms npm run build
```

Create `/etc/eqms/frontend.env` for the Next.js server:

```bash
sudo install -d -m 0750 /etc/eqms
sudo sh -c 'printf "%s\n" "LARAVEL_BACKEND_URL=http://127.0.0.1:8080" > /etc/eqms/frontend.env'
sudo chmod 0640 /etc/eqms/frontend.env
```

The backend URL must remain on loopback. It is an internal upstream, not the public app URL.

## 4. Set ownership and permissions

The `eqms` account runs Next.js; PHP-FPM runs as `www-data`. Make code readable by both and Laravel runtime directories writable by PHP-FPM:

```bash
sudo chown -R eqms:www-data /var/www/eqms
sudo find /var/www/eqms -type d -exec chmod 0750 {} \;
sudo find /var/www/eqms -type f -exec chmod 0640 {} \;
sudo chown -R eqms:www-data /var/www/eqms/app/storage /var/www/eqms/app/bootstrap/cache
sudo find /var/www/eqms/app/storage /var/www/eqms/app/bootstrap/cache -type d -exec chmod 2770 {} \;
sudo find /var/www/eqms/app/storage /var/www/eqms/app/bootstrap/cache -type f -exec chmod 0660 {} \;
sudo chmod 0640 /var/www/eqms/app/.env
```

The `eqms` user owns the checkout; `www-data` gets group access to read the application and write Laravel runtime storage. After deployments that replace files, preserve these ownership and permission rules. Ensure backups include `app/storage` as well as the database.

## 5. Install the service and Nginx configurations

Copy the supplied files into place:

```bash
sudo cp /var/www/eqms/deploy/ubuntu-24.04/eqms-next.service /etc/systemd/system/
sudo cp /var/www/eqms/deploy/ubuntu-24.04/eqms-queue.service /etc/systemd/system/
sudo cp /var/www/eqms/deploy/ubuntu-24.04/eqms-laravel-internal.conf /etc/nginx/sites-available/eqms-laravel-internal
sudo cp /var/www/eqms/deploy/ubuntu-24.04/eqms-public.conf /etc/nginx/sites-available/eqms
```

Replace `YOUR_DOMAIN` in `/etc/nginx/sites-available/eqms` with the domain's actual name. The internal Laravel Nginx server listens only on `127.0.0.1:8080`.

Enable the sites and Next.js service:

```bash
sudo ln -s /etc/nginx/sites-available/eqms-laravel-internal /etc/nginx/sites-enabled/eqms-laravel-internal
sudo ln -s /etc/nginx/sites-available/eqms /etc/nginx/sites-enabled/eqms
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now php8.3-fpm nginx eqms-next
```

If symlinks already exist, inspect them before changing anything.

## 6. Enable HTTPS

After the domain's DNS points to this VM and inbound TCP 80/443 is allowed:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d YOUR_DOMAIN
sudo certbot renew --dry-run
```

Verify that HTTP redirects to HTTPS. Keep `APP_URL=https://YOUR_DOMAIN` and `SESSION_SECURE_COOKIE=true`.

## 7. Smoke test

```bash
curl -I https://YOUR_DOMAIN
sudo systemctl status nginx php8.3-fpm eqms-next --no-pager
sudo journalctl -u eqms-next -n 100 --no-pager
sudo tail -n 100 /var/log/nginx/eqms-error.log
```

Then test in the browser with dedicated test accounts:

- Register/login/logout and password recovery email.
- Lecturer question creation, editing, submission, and moderation feedback.
- Exam paper generation, download, and review.
- Admin course/template editing and PDF template preview.
- Moderator PDF annotations and final decision.

Check `sudo -u www-data pdflatex --version` and complete a real PDF generation test before relying on the service. Back up the database and `app/storage` and practice restoring both.

## Updating the deployment

Before each update, take a database and file backup. Then, from the deployed repository:

```bash
cd /var/www/eqms
sudo -u eqms git pull --ff-only
cd app
sudo -u eqms composer install --no-dev --prefer-dist --optimize-autoloader
sudo -u eqms php artisan down
sudo -u eqms php artisan migrate --force
sudo -u eqms php artisan optimize:clear
sudo -u eqms php artisan config:cache
sudo -u eqms php artisan route:cache
cd ../frontend
sudo -u eqms npm ci
sudo -u eqms npm run build
sudo systemctl restart php8.3-fpm eqms-next
sudo php /var/www/eqms/app/artisan up
```

If a command fails, keep the application in maintenance mode, inspect logs, and restore from the backup or correct the failed step before reopening traffic. Do not run deployment commands against the local development database.

## Operational notes

- The bundled queue worker is optional. Start it only if the app dispatches jobs that must run asynchronously:
  `sudo systemctl enable --now eqms-queue`.
- Configure automated encrypted off-VM backups for MariaDB and `app/storage`. A backup stored only on this VM is not sufficient.
- Review Oracle's current Always Free limits and terms. Free-tier capacity may be unavailable, resources may change, and an eligible account may still be asked for payment verification.
- This guide does not create an Oracle account/VM, domain, mail provider, or production secrets. Those need to be supplied and configured by the account owner.
