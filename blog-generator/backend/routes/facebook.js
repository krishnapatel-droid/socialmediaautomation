const express = require('express');
const router = express.Router();
const FacebookService = require('../services/facebookService');

const facebookService = new FacebookService();

/**
 * Test Facebook API connection
 * GET /api/facebook/test
 */
router.get('/test', async (req, res) => {
    try {
        const result = await facebookService.testConnection();

        if (result.success) {
            res.json({
                success: true,
                message: 'Facebook connection successful',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Facebook connection failed',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('Facebook test error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Post image to Facebook
 * POST /api/facebook/post
 */
router.post('/post', async (req, res) => {
    try {
        const { imageUrl, caption, hashtags } = req.body;

        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: 'Image URL is required',
            });
        }

        const result = await facebookService.uploadImage(
            imageUrl,
            caption,
            hashtags
        );

        if (result.success) {
            res.json({
                success: true,
                message: 'Successfully posted to Facebook',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to post to Facebook',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('Facebook post error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

module.exports = router;








