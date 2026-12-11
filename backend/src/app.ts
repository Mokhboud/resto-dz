import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { generalRateLimiter } from './middleware/rateLimiter';
import { visitTracker } from './middleware/visitTracker';
import routes from './routes';
import { logger } from './config/logger';
import { setupSwagger } from './config/swagger';

export const createApp = () => {
  const app = express();

  // Trust Render's reverse proxy so rate-limit reads client IPs correctly
  app.set('trust proxy', 1);

  // Security middleware
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        scriptSrc: ["'self'"],
      },
    },
  }));

  // CORS with production restrictions
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        
        const allowedOrigins = [
          'https://resto-dz-frontend.onrender.com',
          'http://localhost:5173',
          'http://localhost:5174',
          'http://localhost:3000',
        ];
        
        if (process.env.NODE_ENV !== 'production' || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        
        return callback(new Error('CORS not allowed'));
      },
      credentials: true,
    })
  );

  // General rate limiting
  app.use('/api', generalRateLimiter);

  // Body parsing (with size limits)
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // No input HTML-escaping: text is stored exactly as typed. XSS protection
  // happens on output (React escapes everything it renders; email templates
  // escape user values). Escaping on input corrupted text ("<3" -> "&lt;3").

  // Serve uploaded files
  app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

  // Swagger documentation
  setupSwagger(app);

  // Logging
  app.use(requestLogger);

  // Visit tracking
  app.use(visitTracker);

  // Routes
  app.use('/api', routes);

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      message: 'Resto DZ API is running',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // Error handling
  app.use(errorHandler);

  return app;
};
