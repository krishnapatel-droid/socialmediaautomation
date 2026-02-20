const express = require('express');
const router = express.Router();
const claudeVerificationService = require('../services/claudeVerificationService');
const serpSearchService = require('../services/serpSearchService');

// Verify blog content against custom topic requirements
router.post('/verify-blog', async (req, res) => {
    try {
        const { blogContent, customTopicData } = req.body;
        
        if (!blogContent) {
            return res.status(400).json({ 
                success: false, 
                error: 'Blog content is required for verification' 
            });
        }

        if (!customTopicData || !customTopicData.topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Custom topic data with topic is required for verification' 
            });
        }

        console.log('🔍 Verifying blog content against custom topic requirements...');
        console.log('Topic:', customTopicData.topic);
        console.log('Key Points:', customTopicData.keyPoints);
        console.log('Keywords:', customTopicData.keywords);

        const verificationResult = await claudeVerificationService.verifyBlogContent(
            blogContent, 
            customTopicData
        );

        res.json({ 
            success: true, 
            verification: verificationResult,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error in /verification/verify-blog:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Verify blog content against trending topic using web search
router.post('/verify-trending', async (req, res) => {
    try {
        const { blogContent, trendingTopic } = req.body;
        
        if (!blogContent) {
            return res.status(400).json({ 
                success: false, 
                error: 'Blog content is required for verification' 
            });
        }

        if (!trendingTopic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Trending topic is required for verification' 
            });
        }

        console.log('🔍 Verifying blog content against trending topic...');
        console.log('Trending Topic:', trendingTopic);

        // Get current information about the trending topic
        const searchResults = await serpSearchService.getComprehensiveTopicInfo(trendingTopic);
        
        if (searchResults.error) {
            console.warn('⚠️ Search failed, proceeding with limited verification:', searchResults.error);
        }

        // Verify content using Claude with search context
        const verificationResult = await claudeVerificationService.verifyTrendingTopicContent(
            blogContent, 
            trendingTopic, 
            searchResults.combinedResults || []
        );

        res.json({ 
            success: true, 
            verification: verificationResult,
            searchResults: searchResults,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error in /verification/verify-trending:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Verify image relevance to topic
router.post('/verify-images', async (req, res) => {
    try {
        const { imageUrls, topic, context } = req.body;
        
        if (!imageUrls || !Array.isArray(imageUrls) || imageUrls.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'Array of image URLs is required for verification' 
            });
        }

        if (!topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for image verification' 
            });
        }

        console.log('🔍 Verifying image relevance...');
        console.log('Topic:', topic);
        console.log('Images to verify:', imageUrls.length);

        const verificationResult = await claudeVerificationService.verifyImageRelevance(
            imageUrls, 
            topic, 
            context || 'Blog content'
        );

        res.json({ 
            success: true, 
            verification: verificationResult,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error in /verification/verify-images:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Get comprehensive verification (blog + images)
router.post('/verify-comprehensive', async (req, res) => {
    try {
        const { 
            blogContent, 
            imageUrls, 
            topic, 
            contentType, // 'custom' or 'trending'
            customTopicData, 
            trendingTopic,
            isSpecificVerification // flag for specific verification types like 'social_media_posts'
        } = req.body;
        
        if (!blogContent) {
            return res.status(400).json({ 
                success: false, 
                error: 'Blog content is required for comprehensive verification' 
            });
        }

        if (!topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for comprehensive verification' 
            });
        }

        console.log('🔍 Starting comprehensive verification...');
        console.log('Content Type:', contentType);
        console.log('Topic:', topic);

        const verificationResults = {
            success: true,
            contentType: contentType,
            topic: topic,
            timestamp: new Date().toISOString(),
            blogVerification: null,
            imageVerification: null,
            overallStatus: 'unknown',
            isSpecificVerification: isSpecificVerification || null
        };

        // Verify blog content based on type OR social media posts if it's a specific social media verification
        if (isSpecificVerification === 'social_media_posts') {
            console.log('📱 Verifying social media posts alignment...');
            verificationResults.socialMediaVerification = await claudeVerificationService.verifySocialMediaPosts(
                blogContent,
                topic,
                customTopicData,
                contentType
            );
        } else if (contentType === 'custom' && customTopicData) {
            console.log('📝 Verifying custom topic blog content...');
            verificationResults.blogVerification = await claudeVerificationService.verifyBlogContent(
                blogContent, 
                customTopicData
            );
        } else if (contentType === 'trending' && trendingTopic) {
            console.log('📰 Verifying trending topic blog content...');
            
            // Get search results for trending topic
            const searchResults = await serpSearchService.getComprehensiveTopicInfo(trendingTopic);
            
            verificationResults.blogVerification = await claudeVerificationService.verifyTrendingTopicContent(
                blogContent, 
                trendingTopic, 
                searchResults.combinedResults || []
            );
            
            verificationResults.searchResults = searchResults;
        }

        // Verify images if provided
        if (imageUrls && Array.isArray(imageUrls) && imageUrls.length > 0) {
            console.log('🖼️ Verifying image relevance...');
            verificationResults.imageVerification = await claudeVerificationService.verifyImageRelevance(
                imageUrls, 
                topic, 
                `Blog about ${topic}`
            );
        }

        // Determine overall status
        verificationResults.overallStatus = determineOverallStatus(
            verificationResults.blogVerification, 
            verificationResults.imageVerification,
            verificationResults.socialMediaVerification
        );

        res.json(verificationResults);

    } catch (error) {
        console.error('Error in /verification/verify-comprehensive:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Get verification service status
router.get('/status', async (req, res) => {
    try {
        const status = {
            claudeVerification: claudeVerificationService.isAvailable(),
            serpSearch: serpSearchService.isAvailable(),
            timestamp: new Date().toISOString()
        };

        res.json({
            success: true,
            services: status,
            overallStatus: status.claudeVerification ? 'operational' : 'limited'
        });

    } catch (error) {
        console.error('Error in /verification/status:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Helper function to determine overall verification status
function determineOverallStatus(blogVerification, imageVerification, socialMediaVerification) {
    let blogPassed = false;
    let imagesPassed = false;
    let socialMediaPassed = false;
    
    // Check blog verification
    if (blogVerification && blogVerification.success && blogVerification.meetsThreshold) {
        blogPassed = true;
    }
    
    // Check social media verification
    if (socialMediaVerification && socialMediaVerification.success && socialMediaVerification.meetsThreshold) {
        socialMediaPassed = true;
        // For social media verification, treat it as the primary content verification
        blogPassed = true;
    }
    
    // Check image verification
    if (imageVerification && imageVerification.success) {
        if (imageVerification.summary && imageVerification.summary.overallStatus === 'passed') {
            imagesPassed = true;
        }
    } else if (!imageVerification) {
        // If no images to verify, consider images as passed
        imagesPassed = true;
    }
    
    // Determine overall status
    if (socialMediaVerification) {
        // For social media verification, prioritize social media posts + images
        if (socialMediaPassed && imagesPassed) {
            return 'excellent';
        } else if (socialMediaPassed || imagesPassed) {
            return 'good';
        } else {
            return 'needs_improvement';
        }
    } else {
        // For blog verification, use blog + images
        if (blogPassed && imagesPassed) {
            return 'excellent';
        } else if (blogPassed || imagesPassed) {
            return 'good';
        } else {
            return 'needs_improvement';
        }
    }
}

module.exports = router;