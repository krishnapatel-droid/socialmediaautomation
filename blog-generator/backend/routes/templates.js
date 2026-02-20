const express = require('express');
const router = express.Router();
const unifiedBannerBearService = require('../services/unifiedBannerBearService');

// Generate blog template with BannerBear
router.post('/generate-blog', async (req, res) => {
    try {
        const { imageUrl, textElements } = req.body;
        
        if (!imageUrl) {
            return res.status(400).json({ 
                success: false, 
                error: 'Image URL is required for template generation' 
            });
        }

        if (!textElements) {
            return res.status(400).json({ 
                success: false, 
                error: 'Text elements are required for template generation' 
            });
        }

        console.log('Generating blog template with BannerBear:', {
            imageUrl: imageUrl.substring(0, 50) + '...',
            textElements
        });

        const templateResult = await unifiedBannerBearService.createBlogTemplate(imageUrl, textElements);

        res.json({ 
            success: true, 
            data: templateResult
        });

    } catch (error) {
        console.error('Error in /templates/generate-blog:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Generate social media templates with BannerBear
router.post('/generate-social', async (req, res) => {
    try {
        const { socialImages, textElements } = req.body;
        
        if (!socialImages || !Array.isArray(socialImages) || socialImages.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'Social images array is required for template generation' 
            });
        }

        if (!textElements) {
            return res.status(400).json({ 
                success: false, 
                error: 'Text elements are required for template generation' 
            });
        }

        console.log('Generating social media templates with BannerBear:', {
            platforms: socialImages.map(img => img.platform),
            textElements
        });

        const templatesResult = await unifiedBannerBearService.createSocialTemplates(socialImages, textElements);

        res.json({ 
            success: true, 
            data: templatesResult
        });

    } catch (error) {
        console.error('Error in /templates/generate-social:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Generate comprehensive templates based on content types
router.post('/generate-comprehensive', async (req, res) => {
    try {
        const { contentTypes, blogImageData, socialImages, textElements } = req.body;
        
        if (!contentTypes || !Array.isArray(contentTypes) || contentTypes.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'Content types array is required for template generation' 
            });
        }

        if (!textElements) {
            return res.status(400).json({ 
                success: false, 
                error: 'Text elements are required for template generation' 
            });
        }

        const includesBlog = contentTypes.includes('blog');
        const includesSocial = contentTypes.includes('social');

        if (!includesBlog && !includesSocial) {
            return res.status(400).json({ 
                success: false, 
                error: 'At least one valid content type (blog or social) is required' 
            });
        }

        // Validate that required data exists for selected content types
        if (includesBlog && (!blogImageData || !blogImageData.image || !blogImageData.image.generated)) {
            return res.status(400).json({ 
                success: false, 
                error: 'Blog image data is required when blog content type is selected' 
            });
        }

        if (includesSocial && (!socialImages || socialImages.length === 0)) {
            return res.status(400).json({ 
                success: false, 
                error: 'Social images are required when social content type is selected' 
            });
        }

        console.log('Generating comprehensive templates with BannerBear:', {
            contentTypes: contentTypes,
            hasBlogImage: !!(blogImageData && blogImageData.image && blogImageData.image.generated),
            socialPlatforms: socialImages ? socialImages.map(img => img.platform) : [],
            textElements: Object.keys(textElements)
        });
        
        console.log('🔍 Backend received textElements:', JSON.stringify(textElements, null, 2));

        const templatesResult = await unifiedBannerBearService.createComprehensiveTemplates(
            contentTypes,
            blogImageData, 
            socialImages, 
            textElements
        );

        res.json({ 
            success: true, 
            data: templatesResult
        });

    } catch (error) {
        console.error('Error in /templates/generate-comprehensive:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Check template status
router.get('/status/:uid', async (req, res) => {
    try {
        const { uid } = req.params;
        
        if (!uid) {
            return res.status(400).json({ 
                success: false, 
                error: 'Template UID is required' 
            });
        }

        console.log('Checking template status for UID:', uid);

        const statusResult = await unifiedBannerBearService.blogService.getTemplateStatus(uid);

        if (statusResult.success) {
            res.json({ 
                success: true, 
                data: statusResult.data
            });
        } else {
            res.status(500).json({ success: false, error: statusResult.error });
        }

    } catch (error) {
        console.error('Error in /templates/status:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get BannerBear service configuration info
router.get('/config', (req, res) => {
    try {
        const hasBannerBearKey = !!process.env.BANNERBEAR_API_KEY;

        res.json({ 
            success: true, 
            data: {
                bannerbear_configured: hasBannerBearKey,
                template_id: 'ok0l2K5mv7RrD3j1Yx',
                project_id: 'e8DW5pz4B6LMxQw7aR',
                supported_elements: ['Text 1', 'Text 2', 'Icon_Text 1', 'Icon_Text 2', 'Icon_Text 3'],
                polling_config: {
                    max_attempts: 30,
                    interval_seconds: 2,
                    timeout_seconds: 60
                }
            }
        });
    } catch (error) {
        console.error('Error getting config:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get available blog templates
router.get('/blog-templates', (req, res) => {
    try {
        const templates = unifiedBannerBearService.blogService.getAvailableTemplates();
        res.json({ 
            success: true, 
            data: templates
        });
    } catch (error) {
        console.error('Error getting blog templates:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get available social media templates
router.get('/social-templates', (req, res) => {
    try {
        const templates = unifiedBannerBearService.socialService.getAvailableTemplates();
        res.json({ 
            success: true, 
            data: templates
        });
    } catch (error) {
        console.error('Error getting social templates:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Set blog template for next generation
router.post('/set-blog-template', (req, res) => {
    try {
        const { templateId } = req.body;
        if (!templateId) {
            return res.status(400).json({ 
                success: false, 
                error: 'Template ID is required' 
            });
        }
        
        const result = unifiedBannerBearService.blogService.setTemplateId(templateId);
        res.json({ 
            success: true, 
            data: { templateId: result }
        });
    } catch (error) {
        console.error('Error setting blog template:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Set social template for next generation
router.post('/set-social-template', (req, res) => {
    try {
        const { templateId } = req.body;
        if (!templateId) {
            return res.status(400).json({ 
                success: false, 
                error: 'Template ID is required' 
            });
        }
        
        const result = unifiedBannerBearService.socialService.setTemplateId(templateId);
        res.json({ 
            success: true, 
            data: { templateId: result }
        });
    } catch (error) {
        console.error('Error setting social template:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;