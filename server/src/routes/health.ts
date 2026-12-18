import { Router } from 'express';

import { getHealth } from '../services/health.service.js';

export const healthRouter = Router();

/** 200 when Postgres and Redis answer, 503 (same body, status "degraded") when either doesn't. */
healthRouter.get('/', async (_req, res) => {
  const report = await getHealth();
  res
    .status(report.status === 'ok' ? 200 : 503)
    .set('Cache-Control', 'no-store')
    .json(report);
});
