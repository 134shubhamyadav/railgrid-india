import type { Request, Response } from 'express';
import { createApp } from '../server.ts';

export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await createApp();
  app(req, res);
}
