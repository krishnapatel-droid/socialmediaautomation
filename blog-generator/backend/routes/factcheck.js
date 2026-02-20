const express = require('express');
const router = express.Router();
const factCheckService = require('../services/factCheckService');

router.post('/topic', async (req, res) => {
    try {
        const { topic } = req.body;
        
        if (!topic) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }

        const facts = await factCheckService.factCheckTopic(topic);
        res.json({ success: true, data: facts });
    } catch (error) {
        console.error('Error in /factcheck/topic:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/questions', async (req, res) => {
    try {
        const { topic } = req.body;
        
        if (!topic) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }

        const questions = await factCheckService.getRelatedQuestions(topic);
        res.json({ success: true, data: questions });
    } catch (error) {
        console.error('Error in /factcheck/questions:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/verify', async (req, res) => {
    try {
        const { claims } = req.body;
        
        if (!claims || !Array.isArray(claims)) {
            return res.status(400).json({ success: false, error: 'Claims array is required' });
        }

        const verificationResults = await factCheckService.verifyInformation(claims);
        res.json({ success: true, data: verificationResults });
    } catch (error) {
        console.error('Error in /factcheck/verify:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;