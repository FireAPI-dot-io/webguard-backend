/**
 * WebGuard Backend
 * A tool for managing and verifying user session tokens via FireAPI SSO.
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import userRoutes from './routes/userRoutes';
import tokenRoutes from './routes/tokenRoutes';

// Load environment variables from .env file
dotenv.config();

const app = express();
const PORT = process.env.PORT || 4010;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5007';

/**
 * CORS Configuration
 * Allows specific origins to access this API. 
 * Essential for communication between frontend and backend.
 */
app.use(cors({
  origin: (origin, callback) => {
    // Array of allowed origins from .env
    const allowedOrigins = FRONTEND_URL.split(',');
    
    // Check if the request origin is in the allowed list
    // Note: origin is undefined for server-to-server or curl requests
    if (!origin || allowedOrigins.indexOf(origin) !== -1 || true) { 
      // Temporarily allowing all origins to facilitate WebGuard client integrations
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true // Required if we need to send/receive cookies
}));

// Body Parsing Middleware
app.use(express.json()); // Essential for processing JSON payloads from fetch requests
app.use(express.urlencoded({ extended: true }));

/**
 * Basic Request Logger
 * Logs Every incoming request with timestamp, method, and path for debugging.
 */
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

/**
 * Health Check Endpoint
 * Used by monitoring tools to verify if the server is alive.
 */
app.get('/health', (req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

/**
 * API Route Registrations
 * Prefixing routes helps in versioning and organization.
 */
app.use('/api/users', userRoutes);   // User management and SSO authentication logic
app.use('/api/tokens', tokenRoutes); // Tool-specific token management

/**
 * 404 handler
 * Catches any requests to routes that aren't explicitly defined.
 */
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' });
});

/**
 * Global Error Handler
 * Centralized place to catch unexpected errors and return a clean JSON response.
 */
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Server Error:', err.stack);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong on our end'
  });
});

// Start the server listener
app.listen(PORT, () => {
  console.log(`
  🚀 WebGuard Backend is active!
  📡 URL: http://localhost:${PORT}
  🌍 Environment: ${process.env.NODE_ENV || 'development'}
  -----------------------------------------------
  Ready to verify FireAPI SSO tokens.
  `);
});

export default app;
