const express = require('express');
const router = express.Router();
const socialMediaService = require('../services/socialMediaService');

// Generate social media posts with research
router.post('/generate', async (req, res) => {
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
                error: 'Topic is required for custom social media generation' 
            });
        }

        if (type === 'trending' && !data.topic) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic is required for trending social media generation' 
            });
        }

        if (type === 'from-blog' && (!data.topic || !data.blogContent)) {
            return res.status(400).json({ 
                success: false, 
                error: 'Topic and blog content are required for blog-based social media generation' 
            });
        }

        // Validate platforms
        if (!data.platforms || !Array.isArray(data.platforms) || data.platforms.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'At least one platform must be selected' 
            });
        }

        // Validate post count
        // Always generate 1 post per platform - no postCount needed

        console.log('Social media generation request:', { type, data });

        const result = await socialMediaService.generateSocialMediaPosts(type, data);

        res.json({ 
            success: true, 
            data: {
                posts: result.posts,
                research: result.research,
                summary: {
                    totalPosts: result.posts.length,
                    platforms: [...new Set(result.posts.map(p => p.platform))],
                    averageLength: result.posts.length > 0 ? Math.round(result.posts.reduce((sum, p) => sum + p.characterCount, 0) / result.posts.length) : 0
                }
            }
        });
    } catch (error) {
        console.error('Error in /social-media/generate:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Validate a specific post for a platform
router.post('/validate', async (req, res) => {
    try {
        const { post, platform } = req.body;
        
        if (!post || !platform) {
            return res.status(400).json({ 
                success: false, 
                error: 'Post content and platform are required' 
            });
        }

        const validation = socialMediaService.validatePost(post, platform);
        
        res.json({ 
            success: true, 
            data: validation
        });
    } catch (error) {
        console.error('Error in /social-media/validate:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get platform limits
router.get('/platforms', (req, res) => {
    try {
        const platforms = {
            twitter: {
                name: 'Twitter',
                icon: 'fab fa-twitter',
                color: '#1DA1F2',
                limits: socialMediaService.getPlatformLimits('twitter'),
                description: 'Short, engaging tweets with trending hashtags'
            },
            facebook: {
                name: 'Facebook',
                icon: 'fab fa-facebook',
                color: '#4267B2',
                limits: socialMediaService.getPlatformLimits('facebook'),
                description: 'Longer format posts with storytelling and community building'
            },
            instagram: {
                name: 'Instagram',
                icon: 'fab fa-instagram',
                color: '#E4405F',
                limits: socialMediaService.getPlatformLimits('instagram'),
                description: 'Visual-focused content with lifestyle angles'
            },
            linkedin: {
                name: 'LinkedIn',
                icon: 'fab fa-linkedin',
                color: '#0077B5',
                limits: socialMediaService.getPlatformLimits('linkedin'),
                description: 'Professional content with industry insights'
            }
        };

        res.json({ 
            success: true, 
            data: platforms
        });
    } catch (error) {
        console.error('Error in /social-media/platforms:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Regenerate individual social media post
router.post('/regenerate-individual', async (req, res) => {
    try {
        const { platform, currentPost, userFeedback, topic, keypoints = [], keywords = [] } = req.body;
        
        if (!platform || !currentPost || !userFeedback) {
            return res.status(400).json({ 
                success: false, 
                error: 'Platform, current post, and user feedback are required' 
            });
        }

        console.log('Regenerating individual social media post:', { platform, userFeedback });
        console.log('📋 User feedback details:', {
            hasComments: !!userFeedback.comments,
            commentLength: userFeedback.comments?.length || 0,
            predefinedOptions: userFeedback.predefinedOptions || [],
            optionCount: userFeedback.predefinedOptions?.length || 0
        });

        // Create enhanced context for regeneration
        let enhancedContext = `Current ${platform} post needs improvement based on user feedback.\n\n`;
        enhancedContext += `Original post: "${currentPost.content}"\n`;
        enhancedContext += `Original hashtags: "${currentPost.hashtags}"\n\n`;
        
        if (userFeedback.comments && userFeedback.comments.trim()) {
            enhancedContext += `SPECIFIC USER REQUIREMENTS: ${userFeedback.comments.trim()}\n\n`;
            console.log('✅ Added user comments to enhancement context');
        }
        
        // Add predefined options as enhancement requirements
        if (userFeedback.predefinedOptions && userFeedback.predefinedOptions.length > 0) {
            const optionDescriptions = {
                'improve_engagement': 'Boost engagement with compelling hooks and calls-to-action',
                'optimize_hashtags': 'Optimize hashtags for better reach and discovery',
                'enhance_tone': 'Improve tone to better match platform voice',
                'add_ctas': 'Add clear calls-to-action to drive engagement',
                'improve_readability': 'Enhance readability and clarity',
                'boost_shareability': 'Make content more shareable and viral-worthy',
                'platform_optimization': 'Better adaptation to platform-specific style and format',
                'improve_timing': 'Optimize content for better posting schedule and timing',
                'enhance_visuals': 'Improve visual appeal and content presentation',
                'improve_copy': 'Enhance copy writing and messaging effectiveness'
            };
            
            const selectedRequirements = userFeedback.predefinedOptions
                .map(option => optionDescriptions[option])
                .filter(desc => desc);
                
            if (selectedRequirements.length > 0) {
                enhancedContext += `IMPROVEMENT FOCUS AREAS: ${selectedRequirements.join(', ')}\n\n`;
                console.log('✅ Added predefined options to enhancement context:', selectedRequirements);
            }
        }

        enhancedContext += `REGENERATION INSTRUCTIONS: Create a completely NEW ${platform} post that addresses all the feedback above. `;
        enhancedContext += `Make sure to incorporate the user's specific requirements and improvement focus areas. `;
        enhancedContext += `The new post should be noticeably improved based on the feedback provided while maintaining ${platform}-appropriate style and character limits.`;
        
        console.log('📝 Final enhanced context being sent to AI:', enhancedContext.substring(0, 300) + '...');

        // Generate new social media post
        const result = await socialMediaService.generateSocialMediaPosts('custom', {
            topic: topic,
            platforms: [platform],
            keypoints: keypoints,
            keywords: keywords,
            context: enhancedContext
        });

        if (!result || !result.posts || result.posts.length === 0) {
            throw new Error('Failed to generate regenerated social media post');
        }

        // Return the regenerated post for the specific platform
        const regeneratedPost = result.posts.find(post => post.platform === platform);
        if (!regeneratedPost) {
            throw new Error(`No regenerated post found for platform: ${platform}`);
        }

        res.json({ 
            success: true, 
            data: regeneratedPost
        });

    } catch (error) {
        console.error('Error in /social-media/regenerate-individual:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;