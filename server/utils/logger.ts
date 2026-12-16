import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  meta?: Record<string, unknown>;
}

const LOG_FORMAT = (process.env.LOG_FORMAT || 'json').toLowerCase();

function emitLog(level: LogLevel, scope: string, message: string, meta?: Record<string, unknown>) {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message,
    ...(meta && Object.keys(meta).length > 0 ? { meta } : {})
  };

  const serialized =
    LOG_FORMAT === 'pretty'
      ? `[${entry.timestamp}] ${level.toUpperCase()} [${scope}] ${message}${meta ? ` ${JSON.stringify(meta)}` : ''}`
      : JSON.stringify(entry);

  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export function createLogger(scope: string) {
  return {
    debug: (message: string, meta?: Record<string, unknown>) => emitLog('debug', scope, message, meta),
    info: (message: string, meta?: Record<string, unknown>) => emitLog('info', scope, message, meta),
    warn: (message: string, meta?: Record<string, unknown>) => emitLog('warn', scope, message, meta),
    error: (message: string, meta?: Record<string, unknown>) => emitLog('error', scope, message, meta)
  };
}

export const httpLogger = createLogger('http');

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = String(req.headers['x-request-id'] || '').trim();
  const requestId =
    incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function requestTimingMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api') && req.path !== '/health' && req.path !== '/healthz') {
    return next();
  }
  const startedAt = performance.now();
  res.on('finish', () => {
    const durationMs = Number((performance.now() - startedAt).toFixed(2));
    const status = res.statusCode;
    const meta = {
      request_id: (req as Request & { requestId?: string }).requestId || null,
      method: req.method,
      path: req.path,
      status,
      duration_ms: durationMs
    };
    if (status >= 500) {
      httpLogger.error('API request failed', meta);
    } else if (status >= 400) {
      httpLogger.warn('API client error', meta);
    }
  });
  next();
}

export function errorHandlerMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  const requestId = (req as Request & { requestId?: string }).requestId || null;
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  httpLogger.error('Unhandled Express error', {
    request_id: requestId,
    method: req.method,
    path: req.path,
    error: message
  });
  if (res.headersSent) return;
  res.status(500).json({
    error: 'Internal server error',
    request_id: requestId
  });
}
