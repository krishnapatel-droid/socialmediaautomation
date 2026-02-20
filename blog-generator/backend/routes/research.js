const express = require('express');
const router = express.Router();
const researchService = require('../services/researchService');

// Generate research only (no blog content) - used for social media only workflow
router.post('/generate-only', async (req, res) => {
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
                error: 'Topic is required for custom research generation' 
            });
        }

        if (type === 'trending' && !data.topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for trending research generation' 
            });
        }

        console.log('Research-only generation request:', { type, data });

        const result = await researchService.generateResearchOnly(type, data);

        res.json({ 
            success: true, 
            data: {
                research: result.research
            }
        });
    } catch (error) {
        console.error('Error in /research/generate-only:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
