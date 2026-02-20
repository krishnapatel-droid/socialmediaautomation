const express = require('express');
const router = express.Router();
const SocialMediaPostingService = require('../services/socialMediaPostingService');

const socialMediaPostingService = new SocialMediaPostingService();

/**
 * Get available social media platforms
 * GET /api/social-posting/platforms
 */
router.get('/platforms', (req, res) => {
    try {
        const platforms = socialMediaPostingService.getAvailablePlatforms();
        res.json({
            success: true,
            data: platforms
        });
    } catch (error) {
        console.error('Error getting platforms:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Test connections for all platforms
 * GET /api/social-posting/test-connections
 */
router.get('/test-connections', async (req, res) => {
    try {
        const results = await socialMediaPostingService.testPlatformConnections();
        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        console.error('Error testing connections:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Post to multiple platforms
 * POST /api/social-posting/post
 */
router.post('/post', async (req, res) => {
    try {
        const { platforms, postData } = req.body;

        if (!platforms || !Array.isArray(platforms) || platforms.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Platforms array is required'
            });
        }

        if (!postData) {
            return res.status(400).json({
                success: false,
                message: 'Post data is required'
            });
        }

        const results = {};
        
        // Post to each platform
        for (const platformId of platforms) {
            try {
                const result = await socialMediaPostingService.postToPlatform(platformId, postData);
                results[platformId] = result;
            } catch (error) {
                results[platformId] = {
                    success: false,
                    error: error.message
                };
            }
        }

        res.json({
            success: true,
            message: 'Posting completed',
            data: results
        });
    } catch (error) {
        console.error('Error posting to platforms:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Post to a specific platform
 * POST /api/social-posting/post/:platformId
 */
router.post('/post/:platformId', async (req, res) => {
    try {
        const { platformId } = req.params;
        const postData = req.body;

        if (!postData) {
            return res.status(400).json({
                success: false,
                message: 'Post data is required'
            });
        }

        const result = await socialMediaPostingService.postToPlatform(platformId, postData);
        
        if (result.success) {
            res.json({
                success: true,
                message: `Successfully posted to ${platformId}`,
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: `Failed to post to ${platformId}`,
                error: result.error
            });
        }
    } catch (error) {
        console.error(`Error posting to ${req.params.platformId}:`, error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

module.exports = router;
