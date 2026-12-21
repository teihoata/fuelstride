import { startServer } from './start.js';

try {
  const running = await startServer();
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    running.logger.info({ signal }, 'shutting down');
    running
      .close()
      .then(() => {
        process.exitCode = 0;
      })
      .catch((error: unknown) => {
        running.logger.error(
          { errorName: error instanceof Error ? error.name : 'UnknownError' },
          'failed to shut down cleanly',
        );
        process.exitCode = 1;
      });
  };
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
