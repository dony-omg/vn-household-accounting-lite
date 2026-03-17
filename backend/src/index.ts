import { env } from './config/env';
import app from './app';
import prisma from './config/database';

async function main(): Promise<void> {
  // Verify DB connection on startup
  await prisma.$connect();
  console.warn('Database connected');

  const server = app.listen(env.PORT, () => {
    console.warn(`Server running on port ${env.PORT} [${env.NODE_ENV}]`);
  });

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    console.warn(`${signal} received, shutting down gracefully...`);
    server.close(async () => {
      await prisma.$disconnect();
      console.warn('Server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
