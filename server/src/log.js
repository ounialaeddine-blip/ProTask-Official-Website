// Structured logs.
//
// Every line is one JSON object, so the server can be read by a log
// collector without a parser: the time, the level, the event and the
// details are always in the same place.
import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function threshold() {
  const level = String(process.env.LOG_LEVEL || config.logLevel || 'info').toLowerCase();
  return LEVELS[level] ?? LEVELS.info;
}

function write(level, event, details) {
  if (LEVELS[level] < threshold()) return;

  const line = {
    time: new Date().toISOString(),
    level,
    event,
    ...(details || {})
  };

  const text = JSON.stringify(line, (key, value) => (value instanceof Error ? value.message : value));

  if (level === 'error') process.stderr.write(text + '\n');
  else process.stdout.write(text + '\n');
}

export const log = {
  debug: (event, details) => write('debug', event, details),
  info: (event, details) => write('info', event, details),
  warn: (event, details) => write('warn', event, details),
  error: (event, details) => write('error', event, details),

  // A child logger that always carries the same details, so a request
  // keeps its number in every line it writes.
  child: (base) => ({
    debug: (event, details) => write('debug', event, { ...base, ...(details || {}) }),
    info: (event, details) => write('info', event, { ...base, ...(details || {}) }),
    warn: (event, details) => write('warn', event, { ...base, ...(details || {}) }),
    error: (event, details) => write('error', event, { ...base, ...(details || {}) })
  })
};
