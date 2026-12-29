import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const clientDist = path.join(rootDir, 'client', 'dist');
const serverEntry = path.join(rootDir, 'server', 'src', 'app.ts');
const outFile = path.join(rootDir, 'call-reminder.single.cjs');

if (!fs.existsSync(clientDist)) {
  console.error('client/dist not found. Run "npm run build:client" first.');
  process.exit(1);
}

// Reuse esbuild already installed by Vite in client/node_modules
const requireFromClient = createRequire(path.join(rootDir, 'client', 'package.json'));
const esbuild = requireFromClient('esbuild');

// 1. Collect all static frontend files into a base64 map keyed by URL path
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const embeddedAssets = {};
function walkDir(dir, prefix = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const urlPath = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      walkDir(fullPath, urlPath);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      embeddedAssets[urlPath] = {
        mime: MIME_TYPES[ext] || 'application/octet-stream',
        data: fs.readFileSync(fullPath).toString('base64'),
      };
    }
  }
}
walkDir(clientDist);

// 2. Read server package dependencies to mark them external (keeps Prisma DLL & native packages intact)
const serverPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'server', 'package.json'), 'utf8'));
const externals = [
  ...Object.keys(serverPkg.dependencies || {}),
  ...Object.keys(serverPkg.devDependencies || {}),
];

// 3. Bundle a tiny wrapper entry that embeds the client assets + Express API + Reminder scheduler
const tempEntry = path.join(rootDir, 'scripts', '.single-entry.temp.ts');
const entryCode = `
import path from 'path';
import dotenv from 'dotenv';

// Load server/.env automatically regardless of working directory
dotenv.config({ path: path.join(__dirname, 'server', '.env') });

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from '../server/src/config/env';
import { prisma } from '../server/src/config/prisma';
import { errorHandler, notFoundHandler } from '../server/src/middleware/errorHandler';
import { startReminderScheduler, stopReminderScheduler } from '../server/src/services/reminderService';

import authRoutes from '../server/src/routes/auth.routes';
import adminRoutes from '../server/src/routes/admin.routes';
import customersRoutes from '../server/src/routes/customers.routes';
import importRoutes from '../server/src/routes/import.routes';
import callsRoutes from '../server/src/routes/calls.routes';
import remindersRoutes from '../server/src/routes/reminders.routes';
import notificationsRoutes from '../server/src/routes/notifications.routes';
import assignmentsRoutes from '../server/src/routes/assignments.routes';
import analyticsRoutes from '../server/src/routes/analytics.routes';
import aiRoutes from '../server/src/routes/ai.routes';
import calendarRoutes from '../server/src/routes/calendar.routes';

const EMBEDDED_ASSETS: Record<string, { mime: string; data: string }> = ${JSON.stringify(embeddedAssets)};
const assetBuffers = new Map<string, { mime: string; buf: Buffer }>();
for (const [k, v] of Object.entries(EMBEDDED_ASSETS)) {
  assetBuffers.set(k, { mime: v.mime, buf: Buffer.from(v.data, 'base64') });
}

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: (origin, cb) => {
      const allowed = env.clientOrigin.split(',').map((s) => s.trim());
      if (!origin || allowed.includes(origin) || !env.isProd) cb(null, true);
      else cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { message: 'Too many authentication attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'CALL REMINDER (Single-File Bundle)',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/import', importRoutes);
app.use('/api/calls', callsRoutes);
app.use('/api/reminders', remindersRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/assignments', assignmentsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/calendar', calendarRoutes);

// Serve embedded frontend assets directly from memory (no client/dist required!)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  const asset = assetBuffers.get(req.path);
  if (asset) {
    res.setHeader('Content-Type', asset.mime);
    if (req.path.startsWith('/assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    return res.send(asset.buf);
  }
  const indexAsset = assetBuffers.get('/index.html');
  if (indexAsset) {
    res.setHeader('Content-Type', indexAsset.mime);
    return res.send(indexAsset.buf);
  }
  return next();
});

app.use(notFoundHandler);
app.use(errorHandler);

const port = Number(process.env.PORT || env.port || 4000);
const server = app.listen(port, () => {
  console.log(\`CALL REMINDER (single-file client + server) listening on http://localhost:\${port}\`);
  startReminderScheduler();
});

async function shutdown(signal: string) {
  console.log(\`\\nReceived \${signal}. Shutting down gracefully...\`);
  stopReminderScheduler();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
`;

fs.writeFileSync(tempEntry, entryCode, 'utf8');

try {
  await esbuild.build({
    entryPoints: [tempEntry],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: outFile,
    external: externals,
    banner: {
      js: `/* CALL REMINDER — Single-File Combined Frontend + Backend Bundle */\nmodule.paths.unshift(require('path').join(__dirname, 'server', 'node_modules'));\n`,
    },
    logLevel: 'info',
  });
  const stats = fs.statSync(outFile);
  console.log(
    `Created ${path.relative(rootDir, outFile)} (${(stats.size / 1024).toFixed(1)} KB) with ${Object.keys(embeddedAssets).length} embedded frontend assets.`
  );
} finally {
  if (fs.existsSync(tempEntry)) fs.unlinkSync(tempEntry);
}
