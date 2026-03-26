import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import crypto from 'crypto';

/**
 * Controller for WebGuard Tool Tokens
 * Handles generation and management of tokens used by client-side guards.
 */

/**
 * @desc    Fetch all tokens (optional userId filter)
 * @route   GET /api/tokens
 */
export const getAllTokens = async (req: Request, res: Response) => {
  try {
    const { userId } = req.query;

    const where: any = { isDeleted: false };
    if (userId) {
      where.userId = userId as string;
    }

    const tokens = await prisma.token.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            email: true,
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: tokens });
  } catch (error) {
    console.error('Get all tokens error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch tokens' });
  }
};

/**
 * @desc    Get detailed token metadata by ID
 * @route   GET /api/tokens/:id
 */
export const getTokenById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const token = await prisma.token.findFirst({
      where: { id, isDeleted: false },
      include: {
        user: {
          select: {
            id: true,
            email: true,
          }
        }
      }
    });

    if (!token) {
      return res.status(404).json({ success: false, error: 'Token not found' });
    }

    res.json({ success: true, data: token });
  } catch (error) {
    console.error('Get token by ID error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch token' });
  }
};

/**
 * @desc    Issue a new WebGuard Token (One per user)
 * @route   POST /api/tokens
 */
export const createToken = async (req: Request, res: Response) => {
  try {
    const { userId, title, message, description, domain, status } = req.body;
    let { fireApiKey } = req.body;

    // Validation: Require owner and a friendly name (title)
    if (!userId || !title) {
      return res.status(400).json({
        success: false,
        error: 'userId and title are required'
      });
    }

    // Ensure the owner exists in the local DB
    const user = await prisma.user.findFirst({
      where: { id: userId, isDeleted: false }
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found in WebGuard system' });
    }

    // BUSINESS RULE: One user can only have one active WebGuard token
    const existingUserToken = await prisma.token.findFirst({
      where: {
        userId,
        isDeleted: false
      }
    });

    if (existingUserToken) {
      return res.status(400).json({
        success: false,
        error: 'User can only create one token. Please manage your existing token.'
      });
    }

    // AUTO-GENERATION: Create a secure unique API key if not provided
    if (!fireApiKey) {
      fireApiKey = 'wg_' + crypto.randomBytes(16).toString('hex');
    }

    // Safety: Verify uniqueness globally
    const existingKey = await prisma.token.findUnique({
      where: { fireApiKey }
    });

    if (existingKey) {
      return res.status(400).json({
        success: false,
        error: 'API key collision. Please try generating again.'
      });
    }

    const token = await prisma.token.create({
      data: {
        userId,
        fireApiKey,
        title,
        description: message || description,
        domain,
        status: status || 'Active',
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
          }
        }
      }
    });

    res.status(201).json({ success: true, data: token });
  } catch (error) {
    console.error('Create token error:', error);
    res.status(500).json({ success: false, error: 'Failed to create token' });
  }
};

/**
 * @desc    Update token configuration or status
 * @route   PUT /api/tokens/:id
 */
export const updateToken = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { fireApiKey, title, description, message, domain, status } = req.body;

    const token = await prisma.token.findFirst({
      where: { id, isDeleted: false }
    });

    if (!token) {
      return res.status(404).json({ success: false, error: 'Token not found' });
    }

    const updatedToken = await prisma.token.update({
      where: { id },
      data: {
        ...(fireApiKey && { fireApiKey }),
        ...(title && { title }),
        ...((description !== undefined || message !== undefined) && { description: description !== undefined ? description : message }),
        ...(domain !== undefined && { domain }),
        ...(status && { status }),
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
          }
        }
      }
    });

    res.json({ success: true, data: updatedToken });
  } catch (error) {
    console.error('Update token error:', error);
    res.status(500).json({ success: false, error: 'Failed to update token' });
  }
};

/**
 * @desc    Revoke/Delete a token (Soft delete)
 * @route   DELETE /api/tokens/:id
 */
export const deleteToken = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const token = await prisma.token.findFirst({
      where: { id, isDeleted: false }
    });

    if (!token) {
      return res.status(404).json({ success: false, error: 'Token not found' });
    }

    await prisma.token.update({
      where: { id },
      data: { isDeleted: true }
    });

    res.json({ success: true, message: 'Token revoked successfully' });
  } catch (error) {
    console.error('Delete token error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete token' });
  }
};

/**
 * @desc    Public status check for WebGuard clients
 * @route   GET /api/tokens/check-status/:token
 * This endpoint is consumed by the client-side "Guard" script to check if the site should be blocked.
 */
export const checkStatus = async (req: Request, res: Response) => {
  try {
    const { token: fireApiKey } = req.params;

    if (!fireApiKey) {
      return res.status(400).json({ success: false, error: 'Token is required' });
    }

    const token = await prisma.token.findUnique({
      where: { fireApiKey }
    });

    // Default to 'up' if token doesn't exist to prevent accidental site-wide lockouts
    if (!token || token.isDeleted) {
      return res.json({
        success: true,
        data: {
          status: 'up',
          message: 'Safe'
        }
      });
    }

    /**
     * LOGIC:
     * Status 'Active' means the Guard IS ENGAGED (Site is down/blocked).
     * Status 'Inactive' means the Guard IS DISENGAGED (Site is safe/up).
     */
    const isLocked = token.status === 'Active';

    res.json({
      success: true,
      data: {
        status: isLocked ? 'down' : 'up',
        title: token.title,
        message: token.description || 'Access restricted by WebGuard.'
      }
    });
  } catch (error) {
    console.error('Public check status error:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
};
