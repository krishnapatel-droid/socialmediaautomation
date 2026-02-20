const express = require('express');
const router = express.Router();
const TwitterService = require('../services/twitterService');

const twitterService = new TwitterService();

/**
 * Test Twitter API connection
 * GET /api/twitter/test
 */
router.get('/test', async (req, res) => {
    try {
        const result = await twitterService.testConnection();

        if (result.success) {
            res.json({
                success: true,
                message: 'Twitter connection successful',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Twitter connection failed',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('Twitter test error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

/**
 * Post image to Twitter
 * POST /api/twitter/post
 */
router.post('/post', async (req, res) => {
    try {
        const { imageUrl, caption, hashtags } = req.body;

        if (!caption) {
            return res.status(400).json({
                success: false,
                message: 'Caption is required',
            });
        }

        const result = await twitterService.postTweet(
            caption,
            imageUrl,
            hashtags
        );

        if (result.success) {
            res.json({
                success: true,
                message: 'Successfully posted to Twitter',
                data: result.data,
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to post to Twitter',
                error: result.error,
            });
        }
    } catch (error) {
        console.error('Twitter post error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message,
        });
    }
});

module.exports = router;

