const express = require('express');
const router = express.Router();
const trendingService = require('../services/trendingService');

router.get('/topics', async (req, res) => {
    try {
        const { sources, category } = req.query;
        
        console.log('Backend route received:', { sources, category });
        
        const filters = {};
        if (sources) {
            filters.sources = sources.split(',');
        } else {
            filters.sources = ['all']; // Default to all sources
        }
        if (category) {
            filters.category = category;
        } else {
            filters.category = 'healthcare'; // Default category
        }
        
        console.log('Backend route filters:', filters);
        
        const topics = await trendingService.getTrendingTopics(filters);
        
        console.log('Backend route returning topics:', topics.length);
        
        res.json({ success: true, data: topics });
    } catch (error) {
        console.error('Error in /trending/topics:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/all', async (req, res) => {
    try {
        console.log('Fetching all trending topics from Google Trends Trending Now API');
        
        const topics = await trendingService.getAllTrendingTopics();
        
        console.log(`Backend route returning ${topics.length} trending topics`);
        
        res.json({ success: true, data: topics });
    } catch (error) {
        console.error('Error in /trending/all:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/context', async (req, res) => {
    try {
        const { topic } = req.body;
        
        if (!topic) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }

        const context = await trendingService.getTrendingContext(topic);
        res.json({ success: true, data: context });
    } catch (error) {
        console.error('Error in /trending/context:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;