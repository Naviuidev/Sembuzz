/**
 * PM2 — single fork worker for Hostinger KVM 1 (1 vCPU, 4 GB RAM).
 *
 * Install on VPS:
 *   mkdir -p /var/log/pm2
 *   cd /var/www/Sembuzz/backend && npm run build
 *   pm2 start /var/www/Sembuzz/deploy/pm2/ecosystem.config.cjs
 *   pm2 save && pm2 startup
 *
 * Optional log rotation: pm2 install pm2-logrotate
 *   pm2 set pm2-logrotate:max_size 20M
 *   pm2 set pm2-logrotate:retain 14
 */
module.exports = {
  apps: [
    {
      name: 'sembuzz-api',
      cwd: '/var/www/Sembuzz/backend',
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PM2_INSTANCES: '1',
      },
      autorestart: true,
      max_restarts: 15,
      min_uptime: '15s',
      exp_backoff_restart_delay: 200,
      kill_timeout: 15000,
      listen_timeout: 20000,
      merge_logs: true,
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      out_file: '/var/log/pm2/sembuzz-api-out.log',
      error_file: '/var/log/pm2/sembuzz-api-error.log',
      // Intentionally no max_memory_restart — measure RSS first (see VPS_NGINX_PM2_OPTIMIZATION.md).
    },
  ],
};