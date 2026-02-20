const express = require('express');
const router = express.Router();
const newsService = require('../services/newsService');

router.post('/latest', async (req, res) => {
    try {
        const { topic, maxArticles = 5 } = req.body;
        
        if (!topic) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }

        const articles = await newsService.getLatestNews(topic, maxArticles);
        const context = newsService.formatNewsContext(articles);
        const sources = newsService.getNewsSourcesInfo(articles);

        res.json({ 
            success: true, 
            data: {
                articles,
                context,
                sources
            }
        });
    } catch (error) {
        console.error('Error in /news/latest:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;