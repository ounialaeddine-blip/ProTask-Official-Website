// ProTask API server.
//
// It serves the API under /api and the static prototype from the same
// origin, so the browser can call the API without any CORS setup.
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';

import { config } from './config.js';
import { initDb, closeDb } from './db.js';
import { migrate } from './migrate.js';
import { attachUser } from './auth.js';
import { initRealtime } from './realtime.js';
import { requestLog, idempotency } from './middleware.js';
import { log } from './log.js';

import { router as authRouter } from './routes/auth.js';
import { router as projectsRouter } from './routes/projects.js';
import { router as tasksRouter } from './routes/tasks.js';
import { inboxRouter, router as notificationsRouter } from './routes/inbox.js';
import { metricsRouter } from './routes/metrics.js';
import { chatRouter } from './routes/chat.js';
import { plannerRouter } from './routes/planner.js';
import { bootstrapRouter } from './routes/bootstrap.js';
import { router as filesRouter } from './routes/files.js';
import { router as settingsRouter } from './routes/settings.js';
import { router as reportsRouter } from './routes/reports.js';
import { router as invitationsRouter } from './routes/invitations.js';
import { router as teamsRouter } from './routes/teams.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // The API is same-origin with the pages, but allow it in development so
  // a separate front-end port can talk to it.
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // Every request is written to the log with one structured line.
  app.use('/api', requestLog);

  app.use('/api', attachUser);

  app.get('/api/health', async (_req, res) => {
    res.json({ ok: true, service: 'protask-api', time: new Date().toISOString() });
  });

  // A request with an Idempotency-Key header is only done once.
  app.use('/api', idempotency);

  app.use('/api/auth', authRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api', tasksRouter);
  app.use('/api', inboxRouter);
  app.use('/api', notificationsRouter);
  app.use('/api', metricsRouter);
  app.use('/api', chatRouter);
  app.use('/api', plannerRouter);
  app.use('/api', bootstrapRouter);
  app.use('/api', filesRouter);
  app.use('/api', settingsRouter);
  app.use('/api', reportsRouter);
  app.use('/api', invitationsRouter);
  app.use('/api', teamsRouter);

  // Anything that is not an API call is a page of the prototype.
  app.use(express.static(config.staticRoot, { extensions: ['html'], index: 'index.html' }));

  // Unknown API routes get a JSON answer, not the HTML page.
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Unknown endpoint.' });
  });

  // One error shape for the whole API, so the client never has to guess.
  app.use((err, req, res, _next) => {
    const status = err.status || 500;
    log.error('http.exception', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status,
      message: err.message,
      stack: config.production ? undefined : err.stack
    });
    res.status(status).json({
      error: err.code || 'server_error',
      message: status === 500 && config.production ? 'Something went wrong.' : err.message,
      requestId: req.requestId
    });
  });

  return app;
}

export async function start() {
  await initDb();
  await migrate();

  const app = createApp();
  const server = http.createServer(app);
  initRealtime(server);

  await new Promise((resolve) => server.listen(config.port, config.host, resolve));
  log.info('server.started', {
    host: config.host,
    port: config.port,
    staticRoot: config.staticRoot,
    database: config.databaseUrl ? 'postgres' : 'pglite'
  });

  const stop = async () => {
    log.info('server.stopping', {});
    server.close();
    await closeDb();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  return server;
}

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
