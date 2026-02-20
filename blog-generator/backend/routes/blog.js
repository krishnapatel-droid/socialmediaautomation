const express = require('express');
const router = express.Router();
const blogService = require('../services/blogService');

// NEW: Two-step blog generation with research
router.post('/generate-with-research', async (req, res) => {
    try {
        const { type, data } = req.body;
        
        if (!type || !data) {
            return res.status(400).json({ 
                success: false, 
                error: 'Type and data are required' 
            });
        }

        if (type === 'custom' && !data.topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for custom blog generation' 
            });
        }

        if (type === 'trending' && !data.topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for trending blog generation' 
            });
        }

        console.log('Blog generation request:', { type, data });

        const result = await blogService.generateBlogWithResearch(type, data);

        res.json({ 
            success: true, 
            data: {
                blog: result.blogContent,
                research: result.research
            }
        });
    } catch (error) {
        console.error('Error in /blog/generate-with-research:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// LEGACY: Original blog generation (kept for backward compatibility)
router.post('/generate', async (req, res) => {
    try {
        const { 
            topic, 
            keypoints = [], 
            keywords = [], 
            blogLength = 'medium', 
            context = '', 
            facts = '' 
        } = req.body;
        
        if (!topic) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }

        const blogContent = await blogService.generateBlog(
            topic, 
            keypoints, 
            keywords, 
            blogLength, 
            context, 
            facts
        );

        res.json({ success: true, data: blogContent });
    } catch (error) {
        console.error('Error in /blog/generate:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/outline', async (req, res) => {
    try {
        const { topic, keypoints = [] } = req.body;
        
        if (!topic) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }

        const outline = await blogService.generateBlogOutline(topic, keypoints);
        res.json({ success: true, data: outline });
    } catch (error) {
        console.error('Error in /blog/outline:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/enhance-seo', async (req, res) => {
    try {
        const { 
            blogContent, 
            primaryKeyword, 
            secondaryKeywords = [] 
        } = req.body;
        
        if (!blogContent || !primaryKeyword) {
            return res.status(400).json({ 
                success: false, 
                error: 'Blog content and primary keyword are required' 
            });
        }

        const enhancedContent = await blogService.enhanceBlogWithSEO(
            blogContent, 
            primaryKeyword, 
            secondaryKeywords
        );

        res.json({ success: true, data: enhancedContent });
    } catch (error) {
        console.error('Error in /blog/enhance-seo:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Regenerate blog with different model
router.post('/regenerate', async (req, res) => {
    try {
        const { 
            topic, 
            keypoints = [], 
            keywords = [], 
            blogLength = 'medium',
            model = 'gpt-4-turbo',
            humanize = true,
            context = '',
            facts = ''
        } = req.body;
        
        if (!topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for regeneration' 
            });
        }

        console.log(`🔄 Regenerating blog with model: ${model}, humanize: ${humanize}`);

        const blogContent = await blogService.generateBlog(
            topic, 
            keypoints, 
            keywords, 
            blogLength, 
            context, 
            facts,
            model,
            humanize
        );

        res.json({ 
            success: true, 
            data: {
                blog: blogContent,
                model: model,
                humanize: humanize
            }
        });
    } catch (error) {
        console.error('Error in /blog/regenerate:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;