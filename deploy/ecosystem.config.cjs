module.exports = {
  apps: [
    {
      name: 'collage-app-api',
      cwd: '/var/www/collage_app/backend',
      script: 'dist/src/server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
    },
  ],
};
