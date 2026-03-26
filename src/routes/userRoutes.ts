import { Router } from 'express';
import {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  verifyUser,
  ssoLogin
} from '../controllers/userController';

const router = Router();

/**
 * User Management Routes
 */

// Basic CRUD
router.get('/', getAllUsers);      // List all users
router.get('/:id', getUserById);   // Get specific user
router.post('/', createUser);      // Create user manually
router.put('/:id', updateUser);    // Update user
router.delete('/:id', deleteUser); // Soft delete user

// SSO Integration
router.post('/verify', verifyUser);     // Legacy verify endpoint
router.post('/sso-login', ssoLogin);   // Primary FireAPI SSO entry point

export default router;

