const express = require('express');
const router = express.Router();
const InstagramService = require('../services/instagramService');

const instagramService = new InstagramService();

/**
 * Test Instagram API connection
 * GET /api/instagram/test
 */
router.get('/test', async (req, res) => {
    try {
        const result = await instagramService.testConnection();
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Instagram connection successful',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Instagram connection failed',
                error: result.error
            });
        }
    } catch (error) {
        console.error('Instagram test error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Post image to Instagram
 * POST /api/instagram/post
 */
router.post('/post', async (req, res) => {
    try {
        const { imageUrl, caption, hashtags } = req.body;

        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: 'Image URL is required'
            });
        }

        const result = await instagramService.uploadImage(imageUrl, caption, hashtags);
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Successfully posted to Instagram',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to post to Instagram',
                error: result.error
            });
        }
    } catch (error) {
        console.error('Instagram post error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

module.exports = router;
