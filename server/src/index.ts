import app from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { startReminderScheduler, stopReminderScheduler } from './services/reminderService';

const server = app.listen(env.port, () => {
  console.log(`CALL REMINDER API listening on http://localhost:${env.port}`);
  startReminderScheduler();
});

async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  stopReminderScheduler();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
