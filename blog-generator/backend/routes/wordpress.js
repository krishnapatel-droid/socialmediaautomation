const express = require('express');
const router = express.Router();
const WordPressService = require('../services/wordpressService');

const wordpressService = new WordPressService();

/**
 * Test WordPress connection
 * GET /api/wordpress/test-connection
 */
router.get('/test-connection', async (req, res) => {
    try {
        const result = await wordpressService.testConnection();
        
        if (result.success) {
            res.json({
                success: true,
                message: 'WordPress connection successful',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'WordPress connection failed',
                error: result.error
            });
        }
    } catch (error) {
        console.error('WordPress test error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Upload image to WordPress
 * POST /api/wordpress/upload-image
 */
router.post('/upload-image', async (req, res) => {
    try {
        const { imageUrl, title } = req.body;

        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: 'Image URL is required'
            });
        }

        const result = await wordpressService.uploadImage(imageUrl, title);
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Image uploaded successfully',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Image upload failed',
                error: result.error
            });
        }
    } catch (error) {
        console.error('WordPress image upload error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Create WordPress post
 * POST /api/wordpress/create-post
 */
router.post('/create-post', async (req, res) => {
    try {
        const { title, content, featuredMedia, status, categories, tags } = req.body;

        if (!title || !content) {
            return res.status(400).json({
                success: false,
                message: 'Title and content are required'
            });
        }

        const result = await wordpressService.createPost({
            title,
            content,
            featuredMedia,
            status: status || 'draft',
            categories: categories || [],
            tags: tags || []
        });
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Post created successfully',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Post creation failed',
                error: result.error
            });
        }
    } catch (error) {
        console.error('WordPress post creation error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Post blog with image to WordPress
 * POST /api/wordpress/post-blog
 */
router.post('/post-blog', async (req, res) => {
    try {
        const { title, content, imageUrl, status } = req.body;

        if (!title || !content) {
            return res.status(400).json({
                success: false,
                message: 'Title and content are required'
            });
        }

        const result = await wordpressService.postBlogWithImage({
            title,
            content,
            imageUrl,
            status: status || 'draft'
        });
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Blog posted successfully',
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Blog posting failed',
                error: result.error
            });
        }
    } catch (error) {
        console.error('WordPress blog posting error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Get WordPress categories
 * GET /api/wordpress/categories
 */
router.get('/categories', async (req, res) => {
    try {
        const result = await wordpressService.getCategories();
        
        if (result.success) {
            res.json({
                success: true,
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to fetch categories',
                error: result.error
            });
        }
    } catch (error) {
        console.error('WordPress categories error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

/**
 * Get WordPress tags
 * GET /api/wordpress/tags
 */
router.get('/tags', async (req, res) => {
    try {
        const result = await wordpressService.getTags();
        
        if (result.success) {
            res.json({
                success: true,
                data: result.data
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Failed to fetch tags',
                error: result.error
            });
        }
    } catch (error) {
        console.error('WordPress tags error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

module.exports = router;
