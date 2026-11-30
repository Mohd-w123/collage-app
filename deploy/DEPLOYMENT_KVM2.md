# Hostinger KVM 2 Deployment Guide

1. **Server Packages (Ubuntu 24.04):**
   - Install Node.js 22 LTS, PostgreSQL 17, Nginx, PM2, and Certbot.
   - Open firewall ports `22`, `80`, `443` only (`ufw allow 22 80 443`). Never expose PostgreSQL port `5432` publicly.

2. **PostgreSQL Setup:**
   ```sql
   CREATE USER collage_user WITH PASSWORD 'STRONG_PASSWORD';
   CREATE DATABASE collage_app OWNER collage_user;
   ```

3. **Private Document Storage:**
   ```bash
   sudo mkdir -p /var/secure-uploads
   sudo chown -R $USER:$USER /var/secure-uploads
   chmod 700 /var/secure-uploads
   ```
   Set `UPLOAD_DIR="/var/secure-uploads"` in `backend/.env`. Never expose `/var/secure-uploads` in Nginx.

4. **Build & Migrate:**
   - `cd backend && npm ci && npx prisma migrate deploy && npx prisma db seed && npm run build`
   - `cd ../admin-web && npm ci && npm run build`
   - `pm2 start deploy/ecosystem.config.cjs && pm2 save`

5. **SSL & Cron Backups:**
   - Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/collage_app`, link to `sites-enabled`, reload Nginx, and run `sudo certbot --nginx`.
   - `chmod +x deploy/backup-kvm2.sh` and schedule via `crontab -e` (`0 2 * * *`).
