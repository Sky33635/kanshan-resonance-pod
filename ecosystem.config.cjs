module.exports = {
  apps: [
    {
      name: 'kanshan-pod',
      script: 'npm',
      args: 'run start',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
      },
    },
  ],
};
