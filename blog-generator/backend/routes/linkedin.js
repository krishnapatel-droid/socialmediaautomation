const express = require('express');
const router = express.Router();
const LinkedInService = require('../services/linkedinService');

const linkedinService = new LinkedInService();

/**
 * Test LinkedIn API connection
 * GET /api/linkedin/test
 */
router.get('/test', async (req, res) => {
    try {
        const result = await linkedinService.testConnection();

        if (result.success) {
            res.json({
                success: true,
                message: 'LinkedIn connection successful',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'LinkedIn connection failed',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('LinkedIn test error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Post content to LinkedIn
 * POST /api/linkedin/post
 */
router.post('/post', async (req, res) => {
    try {
        const { text, imageUrl, hashtags } = req.body;

        if (!text) {
            return res.status(400).json({
                success: false,
                message: 'Text content is required',
            });
        }

        const result = await linkedinService.postContent(
            text,
            imageUrl,
            hashtags
        );

        if (result.success) {
            res.json({
                success: true,
                message: 'Successfully posted to LinkedIn',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to post to LinkedIn',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('LinkedIn post error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Upload image to LinkedIn
 * POST /api/linkedin/upload-image
 */
router.post('/upload-image', async (req, res) => {
    try {
        const { imageUrl, caption, hashtags } = req.body;

        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: 'Image URL is required',
            });
        }

        const result = await linkedinService.uploadImage(
            imageUrl,
            caption,
            hashtags
        );

        if (result.success) {
            res.json({
                success: true,
                message: 'Successfully uploaded image to LinkedIn',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to upload image to LinkedIn',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('LinkedIn image upload error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Get LinkedIn user profile information
 * GET /api/linkedin/profile
 */
router.get('/profile', async (req, res) => {
    try {
        const result = await linkedinService.getUserProfile();

        if (result.success) {
            res.json({
                success: true,
                message: 'User profile information retrieved successfully',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to retrieve user profile information',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('LinkedIn profile info error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Get recent posts from LinkedIn user
 * GET /api/linkedin/posts
 */
router.get('/posts', async (req, res) => {
    try {
        const result = await linkedinService.getRecentPosts();

        if (result.success) {
            res.json({
                success: true,
                message: 'Recent posts retrieved successfully',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to retrieve recent posts',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('LinkedIn posts error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Validate LinkedIn access token
 * GET /api/linkedin/validate-token
 */
router.get('/validate-token', async (req, res) => {
    try {
        const result = await linkedinService.validateToken();

        if (result.success) {
            res.json({
                success: true,
                message: result.message,
                data: {
                    valid: result.valid,
                    userId: result.userId
                }
            });
        } else {
            res.status(401).json({
                success: false,
                message: result.message,
                error: result.error,
                data: {
                    valid: result.valid
                }
            });
        }
    } catch (error) {
        console.error('LinkedIn token validation error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Get token management information
 * GET /api/linkedin/token-info
 */
router.get('/token-info', async (req, res) => {
    try {
        const tokenInfo = linkedinService.getTokenInfo();
        
        res.json({
            success: true,
            message: 'Token information retrieved successfully',
            data: tokenInfo
        });
    } catch (error) {
        console.error('LinkedIn token info error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Get OAuth authorization URL
 * GET /api/linkedin/auth-url
 */
router.get('/auth-url', async (req, res) => {
    try {
        const { redirectUri, state } = req.query;
        
        if (!redirectUri) {
            return res.status(400).json({
                success: false,
                message: 'Redirect URI is required'
            });
        }
        
        const authUrl = linkedinService.getAuthorizationUrl(redirectUri, state || 'default');
        
        res.json({
            success: true,
            message: 'Authorization URL generated successfully',
            data: {
                authUrl: authUrl,
                redirectUri: redirectUri,
                state: state || 'default'
            }
        });
    } catch (error) {
        console.error('LinkedIn auth URL error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Exchange authorization code for access token
 * POST /api/linkedin/exchange-token
 */
router.post('/exchange-token', async (req, res) => {
    try {
        const { code, redirectUri } = req.body;
        
        if (!code || !redirectUri) {
            return res.status(400).json({
                success: false,
                message: 'Authorization code and redirect URI are required'
            });
        }
        
        const result = await linkedinService.exchangeCodeForToken(code, redirectUri);
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Token exchanged successfully',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to exchange code for token',
                error: result.error
            });
        }
    } catch (error) {
        console.error('LinkedIn token exchange error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Test token permissions
 * GET /api/linkedin/test-permissions
 */
router.get('/test-permissions', async (req, res) => {
    try {
        const result = await linkedinService.testTokenPermissions();
        
        if (result.success) {
            res.json({
                success: true,
                message: result.message,
                data: {
                    hasRequiredPermissions: result.hasRequiredPermissions,
                    userId: result.userId,
                    scopes: result.scopes
                }
            });
        } else {
            res.status(400).json({
                success: false,
                message: result.error,
                data: {
                    hasRequiredPermissions: result.hasRequiredPermissions,
                    recommendation: result.recommendation
                }
            });
        }
    } catch (error) {
        console.error('LinkedIn permissions test error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

module.exports = router;
