import zaloBotRoutes from './routes/zaloBotRoutes.js';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import simulationRoutes, { sseEventsHandler } from './routes/simulationRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import caseRoutes from './routes/caseRoutes.js';
import quotationRoutes from './routes/quotationRoutes.js';
import hrPayrollRoutes from './routes/hrPayrollRoutes.js';
import voiceRoutes from './routes/voiceRoutes.js';
import zaloReportRoutes, { zaloWebhookHandler } from './routes/zaloReportRoutes.js';
import autonomousRoutes from './routes/autonomousRoutes.js';
import { attachModeDb } from './middleware/auth.js';
import { createRateLimiter } from './middleware/rateLimit.js';

export function createApp({localOnly=false}:{localOnly?:boolean}={}) {
  const app = express();

  const allowedOrigins = (
    process.env.CORS_ORIGINS ||
    'http://localhost:5173,http://localhost:3001,http://127.0.0.1:5173,http://127.0.0.1:3001'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  // Older local tabs may check only the public build identifier, without credentials.
  app.get('/api/health',cors({origin:/^http:\/\/(localhost|127\.0\.0\.1):(5371|5373|5374|5375)$/}),(_req,res,next)=>{
    res.setHeader('Cache-Control','no-store');
    next();
  });
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(null, false);
        }
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '2mb' }));
  app.use('/api', createRateLimiter({ windowMs: 60_000, maxRequests: 900, keyPrefix: 'api' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'TechPC Autonomous Enterprise API',
      version: '4.1.0',localOnly,
      timestamp: new Date().toISOString(),
    });
  });

  if(localOnly){
    app.locals.localOnly=true;
    app.use(['/api/zalo-bot','/api/zalo','/api/reports'],(req,res,next)=>{
      if(req.method==='GET')return next();
      res.status(503).json({error:'Phiên nội bộ đã tắt kết nối ngoài và thay đổi lịch báo cáo.'});
    });
  }
  // Public token/signature-verified realtime endpoints registered before router-level requireAuth middlewares
  app.get('/api/events', sseEventsHandler);
  app.post('/api/zalo/webhook', attachModeDb, zaloWebhookHandler);

  app.use('/api/auth', authRoutes);
  app.use('/api/zalo-bot', zaloBotRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api', autonomousRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api', caseRoutes);
  app.use('/api', quotationRoutes);
  app.use('/api', hrPayrollRoutes);
  app.use('/api', voiceRoutes);
  app.use('/api', zaloReportRoutes);
  app.use('/api', simulationRoutes);

  // Serve built frontend in production if dist/ exists
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use((req,res,next)=>{
      if(req.path==='/' || req.path.endsWith('.html') || !path.extname(req.path))
        res.setHeader('Cache-Control','no-store');
      next();
    });
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
