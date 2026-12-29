import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const apiDir = path.join(rootDir, 'api');
const outFile = path.join(apiDir, 'index.js');
const tempEntry = path.join(rootDir, 'scripts', '.vercel-entry.temp.ts');
const tempPrismaDir = path.join(rootDir, 'prisma');
const tempSchema = path.join(tempPrismaDir, '.vercel-schema.prisma');
const sourceSchema = path.join(rootDir, 'server', 'prisma', 'schema.prisma');

// 1. Generate Prisma Client into ROOT node_modules/.prisma/client
//    (Running prisma generate on server/prisma/schema.prisma writes into server/node_modules instead,
//    which does not exist on Vercel serverless installs.)
const createdPrismaDir = !fs.existsSync(tempPrismaDir);
fs.mkdirSync(tempPrismaDir, { recursive: true });
fs.copyFileSync(sourceSchema, tempSchema);
try {
  const prismaBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'prisma.cmd' : 'prisma'
  );
  execSync(`"${prismaBin}" generate --schema="${tempSchema}"`, {
    cwd: rootDir,
    stdio: 'inherit',
  });
} finally {
  if (fs.existsSync(tempSchema)) fs.unlinkSync(tempSchema);
  if (createdPrismaDir && fs.existsSync(tempPrismaDir) && fs.readdirSync(tempPrismaDir).length === 0) {
    fs.rmdirSync(tempPrismaDir);
  }
}

// 2. Reuse esbuild installed by Vite in client/node_modules to bundle server/src/app.ts -> api/index.js
const requireFromClient = createRequire(path.join(rootDir, 'client', 'package.json'));
const esbuild = requireFromClient('esbuild');

// Externalize all runtime dependencies declared in root package.json
// so Vercel traces only the slim production dependencies from root node_modules
const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const externals = Object.keys(rootPkg.dependencies || {});

fs.mkdirSync(apiDir, { recursive: true });
fs.writeFileSync(
  tempEntry,
  `import app from '../server/src/app';\nexport default app;\n`,
  'utf8'
);

try {
  await esbuild.build({
    entryPoints: [tempEntry],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: outFile,
    external: externals,
    footer: {
      js: 'if (module.exports && module.exports.default) { module.exports = module.exports.default; }\n',
    },
    logLevel: 'info',
  });
  const stats = fs.statSync(outFile);
  console.log(`Built Vercel Serverless API handler: api/index.js (${(stats.size / 1024).toFixed(1)} KB)`);
} finally {
  if (fs.existsSync(tempEntry)) fs.unlinkSync(tempEntry);
}
