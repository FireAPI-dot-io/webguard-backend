import { Router } from 'express';
import {
  getAllTokens,
  getTokenById,
  createToken,
  updateToken,
  deleteToken,
  checkStatus
} from '../controllers/tokenController';

const router = Router();

/**
 * Tool Token Management Routes
 * For issuing and managing tokens for external client tools
 */

router.get('/', getAllTokens);       // View all tokens
router.get('/:id', getTokenById);    // Get token by ID
router.post('/', createToken);       // Generate new token
router.put('/:id', updateToken);     // Modify token
router.delete('/:id', deleteToken);   // Terminate token (Revoke)

// Real-time token status check
router.get('/check-status/:token', checkStatus);

export default router;
