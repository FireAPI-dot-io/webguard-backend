import { Request, Response } from 'express';
import prisma from '../utils/prisma';

/**
 * Controller for User Management
 * Handles standard CRUD and SSO-based authentication
 */

/**
 * @desc    Fetch all active users
 * @route   GET /api/users
 */
export const getAllUsers = async (req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      where: { isDeleted: false },
      select: {
        id: true,
        email: true,
        session: true,
        createdAt: true,
        isActive: true,
        tokens: {
          where: { isDeleted: false },
          select: {
            id: true,
            title: true,
            status: true,
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: users });
  } catch (error) {
    console.error('Get all users error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch users' });
  }
};

/**
 * @desc    Get detailed user profile by ID
 * @route   GET /api/users/:id
 */
export const getUserById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = await prisma.user.findFirst({
      where: { id, isDeleted: false },
      include: {
        tokens: {
          where: { isDeleted: false }
        }
      }
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    console.error('Get user by ID error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
};

/**
 * @desc    Manual user creation (Admin only)
 * @route   POST /api/users
 */
export const createUser = async (req: Request, res: Response) => {
  try {
    const { email, token, session } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required' });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser && !existingUser.isDeleted) {
      return res.status(400).json({ success: false, error: 'User already exists' });
    }

    const user = await prisma.user.create({
      data: {
        email,
        token,
        session,
      }
    });

    res.status(201).json({ success: true, data: user });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ success: false, error: 'Failed to create user' });
  }
};

/**
 * @desc    Update user details
 * @route   PUT /api/users/:id
 */
export const updateUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { email, token, session, isActive } = req.body;

    const user = await prisma.user.findFirst({
      where: { id, isDeleted: false }
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        ...(email && { email }),
        ...(token !== undefined && { token }),
        ...(session !== undefined && { session }),
        ...(isActive !== undefined && { isActive }),
      }
    });

    res.json({ success: true, data: updatedUser });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ success: false, error: 'Failed to update user' });
  }
};

/**
 * @desc    Soft-delete a user
 * @route   DELETE /api/users/:id
 */
export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findFirst({
      where: { id, isDeleted: false }
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    await prisma.user.update({
      where: { id },
      data: { isDeleted: true, isActive: false }
    });

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete user' });
  }
};

/**
 * @desc    Verify user via FireAPI SSO fallback
 * @route   POST /api/users/verify
 * This is used for legacy sync or manual triggers
 */
export const verifyUser = async (req: Request, res: Response) => {
  try {
    const { username, token } = req.body;

    if (!username || !token) {
      return res.status(400).json({ success: false, error: 'Username and token are required' });
    }

    const fireApiUrl = process.env.FIREAPI_BACKEND_URL;
    if (!fireApiUrl) {
      console.error('FIREAPI_BACKEND_URL is not defined in environment');
      return res.status(500).json({ success: false, error: 'Internal configuration error' });
    }

    // Step 1: Check if user already exists locally
    const user = await prisma.user.findFirst({
      where: { email: username }
    });

    if (!user) {
      /**
       * Step 2: Validate the user exists on fireapi platform
       * This is a critical integration point for tool marketplace security
       */
      const response = await fetch(`${fireApiUrl}/api/sso/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token }),
      });

      // If user found on FireAPI, register them locally in WebGuard
      if (response.ok) {
        const data: any = await response.json();
        if (data.success) {
          const user = await prisma.user.create({
            data: {
              email: username,
              token: token,
            },
          });
          return res.json({ success: true, data: user, message: 'User created' });
        }
      }
    }

    // Step 3: Refresh local session token
    const updatedUser = await prisma.user.update({
      where: { email: username },
      data: {
        token: token,
      },
    });

    return res.json({ success: true, data: updatedUser, message: 'User verified successfully' });

  } catch (error) {
    console.error('Verify user error:', error);
    res.status(500).json({ success: false, error: 'Failed to verify user' });
  }
};

/**
 * @desc    SSO Login Handler (Primary Entry Point for Tools Marketplace)
 * @route   POST /api/users/sso-login
 * Called by the WebGuard frontend after successful FireAPI redirection
 */
export const ssoLogin = async (req: Request, res: Response) => {
  try {
    const { token, userData } = req.body;

    if (!token || !userData) {
      console.error('Missing token or userData');
      return res.status(400).json({
        success: false,
        error: 'Token and user data are required'
      });
    }

    // Extract rich metadata provided by FireAPI SSO
    const { user: fireApiUser, tool, plan, subscription } = userData;

    if (!fireApiUser || !fireApiUser.email) {
      console.error('Invalid user data - missing email');
      return res.status(400).json({
        success: false,
        error: 'Invalid user data - email is required'
      });
    }

    /**
     * Upsert Logic:
     * 1. If user doesn't exist, create them.
     * 2. If user exists, update their latest session metadata from FireAPI.
     */
    let user = await prisma.user.findFirst({
      where: { email: fireApiUser.email }
    });

    // Prepare session payload to store tool-specific access info
    const sessionPayload = {
      fireApiUserId: fireApiUser.id,
      fireApiUserName: fireApiUser.name,
      toolId: tool?.id,
      toolName: tool?.name,
      planId: plan?.id,
      planName: plan?.name,
      subscriptionId: subscription?.user_tool_id,
      isTrial: subscription?.is_trial,
    };

    if (!user) {
      // Create new local user record
      user = await prisma.user.create({
        data: {
          email: fireApiUser.email,
          token: token,
          session: JSON.stringify(sessionPayload),
        },
      });
      console.log('Registered new FireAPI user:', user.email);
    } else {
      // Update existing user with fresh tool access data
      user = await prisma.user.update({
        where: { email: fireApiUser.email },
        data: {
          token: token,
          session: JSON.stringify(sessionPayload),
          isActive: true,
        },
      });
      console.log('Updated session for user:', user.email);
    }

    return res.json({
      success: true,
      data: {
        user,
        fireApiData: userData,
      },
      message: 'SSO login successful'
    });

  } catch (error) {
    console.error('SSO login error:', error);
    res.status(500).json({ success: false, error: 'Failed to process SSO login' });
  }
};
