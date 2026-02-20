const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const imageDescriptionService = require('../services/imageDescriptionService');
const freepikService = require('../services/freepikService');
const geminiImageService = require('../services/geminiImageService');
const dalleService = require('../services/dalleService');
const imageModelSelector = require('../services/imageModelSelector');
const logoOverlayService = require('../services/logoOverlayService');
const imageValidationService = require('../services/imageValidationService');
const imageRetryManager = require('../utils/imageRetryManager');

// ============================================================
// ISSUE 10: Enhanced Logging Helper
// ============================================================
function logStep(emoji, message, data = null) {
    const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
    console.log(`[${timestamp}] ${emoji} ${message}`);
    if (data) {
        if (typeof data === 'string') {
            console.log(`    └─ ${data.substring(0, 200)}${data.length > 200 ? '...' : ''}`);
        } else {
            console.log(`    └─ ${JSON.stringify(data, null, 2).substring(0, 300)}`);
        }
    }
}

// ============================================================
// Standardized Error Response Helper
// ============================================================
const ERROR_CODES = {
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    GENERATION_ERROR: 'GENERATION_ERROR',
    MODEL_UNAVAILABLE: 'MODEL_UNAVAILABLE',
    RATE_LIMIT: 'RATE_LIMIT',
    INVALID_INPUT: 'INVALID_INPUT',
    PROCESSING_ERROR: 'PROCESSING_ERROR',
    UNKNOWN_ERROR: 'UNKNOWN_ERROR'
};

function mapErrorToCode(error) {
    const message = error.message?.toLowerCase() || '';
    
    if (message.includes('429') || message.includes('rate limit')) {
        return ERROR_CODES.RATE_LIMIT;
    }
    if (message.includes('validation') || message.includes('invalid')) {
        return ERROR_CODES.VALIDATION_ERROR;
    }
    if (message.includes('not available') || message.includes('not configured')) {
        return ERROR_CODES.MODEL_UNAVAILABLE;
    }
    if (message.includes('generation') || message.includes('failed to generate')) {
        return ERROR_CODES.GENERATION_ERROR;
    }
    if (message.includes('processing') || message.includes('resize')) {
        return ERROR_CODES.PROCESSING_ERROR;
    }
    
    return ERROR_CODES.UNKNOWN_ERROR;
}

function createErrorResponse(error, context = {}) {
    return {
        success: false,
        error: error.message || 'Unknown error occurred',
        errorCode: mapErrorToCode(error),
        context: {
            ...context,
            timestamp: new Date().toISOString()
        }
    };
}

// Helper function to get image service based on model selection
// IMPORTANT: All services return identical structure for seamless integration
function getImageService(imageModel, topic = '', keypoints = [], keywords = []) {
    // AUTO MODE: Let the system intelligently decide
    if (imageModel === 'auto') {
        const selection = imageModelSelector.selectBestModel(topic, keypoints, keywords);
        logStep('🤖', `Auto Mode selected: ${selection.recommended.toUpperCase()}`);
        logStep('💡', selection.reasoning);
        
        imageModel = selection.recommended; // Update to selected model
    }

    // Route to appropriate service
    // All services have isAvailable() check and return identical structure
    
    if (imageModel === 'dalle') {
        if (!dalleService.isAvailable()) {
            logStep('⚠️', 'DALL-E 3 not available, falling back to Freepik');
            return { service: freepikService, provider: 'freepik' };
        }
        return { service: dalleService, provider: 'dalle' };
    }
    
    if (imageModel === 'gemini') {
        if (!geminiImageService.isAvailable()) {
            logStep('⚠️', 'Gemini not available, falling back to Freepik');
            return { service: freepikService, provider: 'freepik' };
        }
        return { service: geminiImageService, provider: 'gemini' };
    }
    
    // Default to Freepik (always available, including 'freepik' and 'freepik-mystic')
    return { service: freepikService, provider: 'freepik' };
}

// ISSUE 7: Dynamic delay calculation based on provider
// Different providers have different rate limits
function getDelayBetweenCalls(provider, attemptNumber) {
    const delays = {
        gemini: 8000,   // Gemini needs longest delays (strict rate limits)
        freepik: 5000,  // Freepik moderate delays
        dalle: 3000     // DALL-E 3 is fastest (least restrictive)
    };
    
    const baseDelay = delays[provider] || 5000;
    // Exponential backoff for later attempts
    const additionalDelay = Math.min(attemptNumber * 1000, 4000);
    return baseDelay + additionalDelay;
}

// Temporary uploads directory
const UPLOADS_DIR = path.join(__dirname, '../../uploads');

// Ensure uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    console.log('📁 Created uploads directory:', UPLOADS_DIR);
}

// Generate image for blog content
router.post('/generate-blog', async (req, res) => {
    try {
        const { content, topic, customDescription, imageModel = 'freepik', keypoints = [], keywords = [] } = req.body;
        
        if (!content) {
            return res.status(400).json({ 
                success: false, 
                error: 'Content is required for blog image generation' 
            });
        }

        logStep('🎯', 'BLOG IMAGE GENERATION STARTED', { topic, imageModel });
        logStep('📌', `Keypoints: ${keypoints.length}`, keypoints.join(', ') || 'None');
        logStep('🏷️', `Keywords: ${keywords.length}`, keywords.join(', ') || 'None');
        logStep('✏️', 'Custom description:', customDescription ? 'Provided' : 'None');

        // Get appropriate image service based on model selection
        const { service: imageService, provider } = getImageService(imageModel, topic, keypoints, keywords);
        logStep('🎨', `Using ${provider.toUpperCase()} for image generation`);

        // Set topic context for better image relevance  
        imageDescriptionService.setCurrentTopic(topic);
        imageDescriptionService.setKeypoints(keypoints);
        imageDescriptionService.setKeywords(keywords);

        // Initialize retry tracking
        let attemptNumber = 0;
        let finalImageResult = null;
        let finalDescriptionResult = null;
        let relevanceValidation = null;
        let accessValidation = null;
        const promptHistory = [];
        const scoreHistory = [];

        // Retry loop for image generation with relevance validation
        while (attemptNumber <= imageRetryManager.maxRetries) {
            logStep('🔄', `Image Generation Attempt ${attemptNumber + 1}/${imageRetryManager.maxRetries + 1}`);

            // Step 1: Generate or modify prompt
            let currentPrompt;
            if (attemptNumber === 0) {
                // First attempt: Generate fresh prompt from AI Creative Director
                logStep('🧠', 'Step 1: AI Creative Director generating prompt...');
                const descriptionResult = await imageDescriptionService.generateImageDescription(
                    content, 
                    'blog',
                    null,
                    customDescription
                );

                if (!descriptionResult.success) {
                    throw new Error('Failed to generate image description');
                }
                currentPrompt = descriptionResult.description;
                finalDescriptionResult = descriptionResult;
            } else {
                // Retry: Modify the prompt based on validation issues
                currentPrompt = imageRetryManager.modifyPromptForRetry(
                    promptHistory[promptHistory.length - 1],
                    relevanceValidation?.issues || [],
                    topic,
                    attemptNumber - 1
                );
            }
            
            promptHistory.push(currentPrompt);
            logStep('✅', 'Prompt ready:', currentPrompt.substring(0, 150) + '...');

            // Step 2: Generate image with selected service
            logStep('🖼️', 'Step 2: Generating image with ' + provider + '...');
            const imageResult = await imageService.generateBlogImage(currentPrompt);
            logStep('✅', 'Image generated successfully', { taskId: imageResult.task_id });

            // Step 3: Process images - resize to exact dimensions
            finalImageResult = imageResult;
            if (imageResult.success && imageResult.generated && imageResult.generated.length > 0) {
                logStep('✂️', 'Step 3: Resizing to 1200x1200...');
                const originalUrls = imageResult.originalUrls && imageResult.originalUrls.length > 0
                    ? imageResult.originalUrls
                    : [...imageResult.generated];
                
                const processedImages = await logoOverlayService.processMultipleImages(
                    imageResult.generated,
                    'blog',
                    false
                );
                finalImageResult = {
                    ...imageResult,
                    generated: processedImages,
                    originalUrls: originalUrls,
                    dimensions: { width: 1080, height: 632 },
                    logoApplied: false
                };
                logStep('✅', 'Blog image processing complete');
            }

            // Step 4: Validate generated images (URL/format check)
            logStep('🔍', 'Step 4: Validating generated images...');
            accessValidation = await imageValidationService.validateGenerationResult(finalImageResult);
            if (!accessValidation.allValid) {
                logStep('⚠️', `Image validation warning: ${accessValidation.invalidCount} image(s) failed validation`);
            }

            // Step 5: Validate image content relevance with GPT-4o Vision
            logStep('🧠', 'Step 5: Validating image content relevance with GPT-4o Vision...');
            try {
                const imageUrlForValidation = finalImageResult.originalUrls?.[0] || finalImageResult.generated?.[0];
                if (imageUrlForValidation) {
                    relevanceValidation = await imageValidationService.validateImageRelevance(
                        imageUrlForValidation,
                        topic,
                        keypoints
                    );
                    scoreHistory.push(relevanceValidation.score);
                    logStep('📊', `Relevance Score: ${relevanceValidation.score}/100 (${relevanceValidation.isRelevant ? '✅ PASS' : '⚠️ LOW'})`);
                }
            } catch (relevanceError) {
                logStep('⚠️', 'Relevance validation skipped:', relevanceError.message);
                relevanceValidation = { skipped: true, error: relevanceError.message, score: 70 };
                scoreHistory.push(70);  // Assume acceptable if validation fails
            }

            // Check if we should retry
            const currentScore = relevanceValidation?.score || 70;
            if (!imageRetryManager.shouldRetry(currentScore, attemptNumber)) {
                logStep('✅', `Accepting image with score ${currentScore}/100`);
                break;
            }

            logStep('🔄', `Score ${currentScore} below threshold ${imageRetryManager.relevanceThreshold}, will retry...`);
            attemptNumber++;

            // Add delay between retry attempts to avoid rate limiting
            if (attemptNumber <= imageRetryManager.maxRetries) {
                const retryDelay = 3000;  // 3 second delay between retries
                logStep('⏳', `Waiting ${retryDelay/1000}s before retry...`);
                await new Promise(resolve => setTimeout(resolve, retryDelay));
            }
        }

        // Build retry info for response
        const retryInfo = imageRetryManager.buildRetryInfo(
            attemptNumber + 1,
            promptHistory,
            scoreHistory,
            relevanceValidation?.score || 70
        );

        logStep('🎉', `BLOG IMAGE GENERATION COMPLETE (${retryInfo.attempts} attempt(s))`);

        res.json({ 
            success: true, 
            data: {
                image: finalImageResult,
                description: finalDescriptionResult,
                topic: topic,
                type: 'blog',
                customDescription: customDescription || null,
                provider: provider,
                validation: accessValidation,
                relevanceValidation: relevanceValidation,
                retryInfo: retryInfo
            }
        });

    } catch (error) {
        logStep('❌', 'ERROR in /images/generate-blog:', error.message);
        res.status(500).json(createErrorResponse(error, { route: '/images/generate-blog', topic }));
    }
});

// Generate images for social media posts
router.post('/generate-social', async (req, res) => {
    try {
        const { content, platforms, topic, customDescription, imageModel = 'freepik', keypoints = [], keywords = [] } = req.body;
        
        if (!content) {
            return res.status(400).json({ 
                success: false, 
                error: 'Content is required for social media image generation' 
            });
        }

        if (!platforms || !Array.isArray(platforms) || platforms.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'At least one platform must be specified' 
            });
        }

        logStep('🎯', 'SOCIAL MEDIA IMAGE GENERATION STARTED', { topic, platforms, imageModel });
        logStep('📌', `Keypoints: ${keypoints.length}`, keypoints.join(', ') || 'None');
        logStep('🏷️', `Keywords: ${keywords.length}`, keywords.join(', ') || 'None');

        // Get appropriate image service based on model selection
        const { service: imageService, provider } = getImageService(imageModel, topic, keypoints, keywords);
        logStep('🎨', `Using ${provider.toUpperCase()} for social media image generation`);

        // Set topic context for better image relevance
        imageDescriptionService.setCurrentTopic(topic);
        imageDescriptionService.setKeypoints(keypoints);
        imageDescriptionService.setKeywords(keywords);

        // Step 1: Generate UNIQUE descriptions for all platforms
        logStep('🧠', 'Step 1: Generating unique prompts for each platform...');
        const descriptionsResult = await imageDescriptionService.generateMultipleSocialDescriptions(
            content, 
            platforms,
            customDescription
        );
        logStep('✅', `Generated ${descriptionsResult.totalGenerated} unique prompts`);

        // Step 2: Generate images SEQUENTIALLY with delays to avoid rate limiting (429)
        logStep('🖼️', 'Step 2: Generating images sequentially...');
        const imageResults = [];
        
        for (let i = 0; i < descriptionsResult.descriptions.length; i++) {
            const descResult = descriptionsResult.descriptions[i];
            
            // ISSUE 7: Dynamic delay between calls
            if (i > 0) {
                const delay = getDelayBetweenCalls(provider, i);
                logStep('⏳', `Waiting ${delay/1000}s before next image (rate limit protection)...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
            
            try {
                if (descResult.success) {
                    logStep('🎨', `[${i+1}/${descriptionsResult.descriptions.length}] ${descResult.platform.toUpperCase()}`, descResult.description.substring(0, 100) + '...');
                    
                    let imageResult;
                    let usedProvider = provider;
                    
                    try {
                        imageResult = await imageService.generateSocialMediaImage(
                            descResult.description, 
                            descResult.platform
                        );
                    } catch (primaryError) {
                        // FALLBACK: If Gemini fails with 429/rate limit, try Freepik
                        const is429Error = primaryError.message.includes('429') || 
                                          primaryError.message.includes('RESOURCE_EXHAUSTED') ||
                                          primaryError.message.includes('rate limit');
                        
                        if (is429Error && provider === 'gemini') {
                            logStep('🔄', `Gemini rate limited for ${descResult.platform}, falling back to Freepik...`);
                            await new Promise(resolve => setTimeout(resolve, 2000)); // Brief delay before fallback
                            
                            imageResult = await freepikService.generateSocialMediaImage(
                                descResult.description, 
                                descResult.platform
                            );
                            usedProvider = 'freepik (fallback)';
                            logStep('✅', `Fallback to Freepik successful for ${descResult.platform}`);
                        } else {
                            throw primaryError;
                        }
                    }
                    
                    // Process images - resize to 1200x1200
                    let finalImageResult = imageResult;
                    if (imageResult.success && imageResult.generated && imageResult.generated.length > 0) {
                        logStep('✂️', `Resizing ${descResult.platform} to 1200x1200...`);
                        // Store original HTTP URLs for BannerBear (it requires publicly accessible URLs)
                        // Preserve originalUrls from service if provided (Gemini S3), otherwise copy generated (Freepik HTTP)
                        const originalUrls = imageResult.originalUrls && imageResult.originalUrls.length > 0
                            ? imageResult.originalUrls
                            : [...imageResult.generated];
                        
                        const processedImages = await logoOverlayService.processMultipleImages(
                            imageResult.generated,
                            'social',
                            false
                        );
                        finalImageResult = {
                            ...imageResult,
                            generated: processedImages,
                            originalUrls: originalUrls,  // Keep original HTTP URLs for BannerBear
                            dimensions: { width: 1200, height: 1200 },
                            logoApplied: false
                        };
                    }
                    
                    // Step: Validate image content relevance with GPT-4o Vision
                    let relevanceValidation = null;
                    let relevanceScore = 70; // Default acceptable
                    try {
                        const imageUrlForValidation = finalImageResult.originalUrls?.[0] || finalImageResult.generated?.[0];
                        if (imageUrlForValidation) {
                            logStep('🧠', `Validating ${descResult.platform} image relevance...`);
                            relevanceValidation = await imageValidationService.validateImageRelevance(
                                imageUrlForValidation, topic, keypoints
                            );
                            relevanceScore = relevanceValidation.score || 70;
                            logStep('📊', `${descResult.platform} Relevance: ${relevanceScore}/100 (${relevanceScore >= 70 ? '✅ PASS' : '⚠️ LOW'})`);
                        }
                    } catch (relevanceErr) {
                        logStep('⚠️', `Relevance check skipped for ${descResult.platform}: ${relevanceErr.message}`);
                        relevanceValidation = { skipped: true, error: relevanceErr.message, score: 70 };
                    }

                    // Single retry for severely low relevance scores (< 50)
                    if (relevanceScore < 50 && relevanceValidation && !relevanceValidation.skipped) {
                        logStep('🔄', `${descResult.platform} score ${relevanceScore} severely low, retrying once...`);
                        try {
                            const retryPrompt = imageRetryManager.modifyPromptForRetry(
                                descResult.description, relevanceValidation.issues || [], topic, 1
                            );
                            
                            // Add delay before retry
                            await new Promise(resolve => setTimeout(resolve, 3000));
                            
                            const retryImageResult = await imageService.generateSocialMediaImage(retryPrompt, descResult.platform);
                            if (retryImageResult.success && retryImageResult.generated && retryImageResult.generated.length > 0) {
                                const retryOriginalUrls = retryImageResult.originalUrls && retryImageResult.originalUrls.length > 0
                                    ? retryImageResult.originalUrls : [...retryImageResult.generated];
                                const retryProcessed = await logoOverlayService.processMultipleImages(
                                    retryImageResult.generated, 'social', false
                                );
                                finalImageResult = {
                                    ...retryImageResult,
                                    generated: retryProcessed,
                                    originalUrls: retryOriginalUrls,
                                    dimensions: { width: 1200, height: 1200 },
                                    logoApplied: false
                                };
                                logStep('✅', `${descResult.platform} retry image generated`);
                                
                                // Re-validate the retried image
                                try {
                                    const retryUrl = finalImageResult.originalUrls?.[0] || finalImageResult.generated?.[0];
                                    if (retryUrl) {
                                        relevanceValidation = await imageValidationService.validateImageRelevance(retryUrl, topic, keypoints);
                                        relevanceScore = relevanceValidation.score || 70;
                                        logStep('📊', `${descResult.platform} Retry Relevance: ${relevanceScore}/100`);
                                    }
                                } catch (retryValErr) {
                                    logStep('⚠️', `Retry validation skipped: ${retryValErr.message}`);
                                }
                            }
                        } catch (retryErr) {
                            logStep('⚠️', `${descResult.platform} retry failed: ${retryErr.message}, keeping original`);
                        }
                    }

                    logStep('✅', `${descResult.platform.toUpperCase()} image generated successfully (${usedProvider})`);
                    
                    imageResults.push({
                        platform: descResult.platform,
                        image: finalImageResult,
                        description: descResult,
                        success: true,
                        provider: usedProvider,
                        relevanceValidation: relevanceValidation,
                        relevanceScore: relevanceScore
                    });
                } else {
                    logStep('⚠️', `${descResult.platform} description failed:`, descResult.error);
                    imageResults.push({
                        platform: descResult.platform,
                        success: false,
                        error: descResult.error
                    });
                }
            } catch (error) {
                logStep('❌', `Error generating image for ${descResult.platform}:`, error.message);
                imageResults.push({
                    platform: descResult.platform,
                    success: false,
                    error: error.message
                });
            }
        }

        const successCount = imageResults.filter(r => r.success).length;
        const avgRelevance = imageResults.filter(r => r.relevanceScore).reduce((sum, r) => sum + r.relevanceScore, 0) / Math.max(imageResults.filter(r => r.relevanceScore).length, 1);
        logStep('🎉', `SOCIAL MEDIA GENERATION COMPLETE: ${successCount}/${platforms.length} successful, avg relevance: ${Math.round(avgRelevance)}/100`);

        res.json({ 
            success: true, 
            data: {
                images: imageResults,
                topic: topic,
                type: 'social',
                summary: {
                    totalPlatforms: platforms.length,
                    successfulImages: successCount,
                    failedImages: platforms.length - successCount,
                    platforms: platforms
                }
            }
        });

    } catch (error) {
        logStep('❌', 'ERROR in /images/generate-social:', error.message);
        res.status(500).json(createErrorResponse(error, { route: '/images/generate-social', topic, platforms }));
    }
});

// Generate both blog and social media images
router.post('/generate-both', async (req, res) => {
    try {
        const { blogContent, socialContent, platforms, topic, customDescription, imageModel = 'freepik', keypoints = [], keywords = [] } = req.body;
        
        if (!blogContent) {
            return res.status(400).json({ 
                success: false, 
                error: 'Blog content is required' 
            });
        }

        if (!platforms || !Array.isArray(platforms) || platforms.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'At least one platform must be specified for social media images' 
            });
        }

        logStep('🎯', 'COMBINED IMAGE GENERATION STARTED', { topic, platforms, imageModel });
        logStep('📌', `Keypoints: ${keypoints.length}`, keypoints.join(', ') || 'None');
        logStep('🏷️', `Keywords: ${keywords.length}`, keywords.join(', ') || 'None');

        // Get appropriate image service based on model selection
        const { service: imageService, provider } = getImageService(imageModel, topic, keypoints, keywords);
        logStep('🎨', `Using ${provider.toUpperCase()} for all image generation`);

        // Set topic context for better image relevance
        imageDescriptionService.setCurrentTopic(topic);
        imageDescriptionService.setKeypoints(keypoints);
        imageDescriptionService.setKeywords(keywords);

        // Generate blog first, then social media sequentially
        // This avoids overwhelming the API with parallel requests
        
        // === BLOG IMAGE ===
        logStep('📝', '=== GENERATING BLOG IMAGE ===');
        let blogResult;
        try {
            const blogDescResult = await imageDescriptionService.generateImageDescription(
                blogContent, 
                'blog',
                null,
                customDescription
            );
            
            if (blogDescResult.success) {
                logStep('🧠', 'Blog prompt generated:', blogDescResult.description.substring(0, 100) + '...');
                
                const blogImageResult = await imageService.generateBlogImage(blogDescResult.description);
                
                let finalBlogImage = blogImageResult;
                if (blogImageResult.success && blogImageResult.generated && blogImageResult.generated.length > 0) {
                    logStep('✂️', 'Resizing blog image to 1200x1200...');
                    // Store original HTTP URLs for BannerBear (it requires publicly accessible URLs)
                    // Preserve originalUrls from service if provided (Gemini S3), otherwise copy generated (Freepik HTTP)
                    const originalUrls = blogImageResult.originalUrls && blogImageResult.originalUrls.length > 0
                        ? blogImageResult.originalUrls
                        : [...blogImageResult.generated];
                    
                    const processedImages = await logoOverlayService.processMultipleImages(
                        blogImageResult.generated,
                        'blog',
                        false
                    );
                    finalBlogImage = {
                        ...blogImageResult,
                        generated: processedImages,
                        originalUrls: originalUrls,  // Keep original HTTP URLs for BannerBear
                        dimensions: { width: 1080, height: 632 },
                        logoApplied: false
                    };
                }
                
                blogResult = {
                    image: finalBlogImage,
                    description: blogDescResult,
                    success: true,
                    type: 'blog',
                    provider: provider
                };
                logStep('✅', 'Blog image generated successfully');
            } else {
                blogResult = { success: false, error: 'Failed to generate blog image description', type: 'blog' };
            }
        } catch (error) {
            logStep('❌', 'Blog image generation error:', error.message);
            blogResult = { success: false, error: error.message, type: 'blog' };
        }

        // === SOCIAL MEDIA IMAGES ===
        logStep('📱', '=== GENERATING SOCIAL MEDIA IMAGES ===');
        
        // Add delay after blog image before starting social
        const initialDelay = getDelayBetweenCalls(provider, 0);
        logStep('⏳', `Waiting ${initialDelay/1000}s before social media images...`);
        await new Promise(resolve => setTimeout(resolve, initialDelay));
        
        let socialResult;
        try {
            const contentForSocial = socialContent || blogContent;
            const socialDescResult = await imageDescriptionService.generateMultipleSocialDescriptions(
                contentForSocial, 
                platforms,
                customDescription
            );
            logStep('🧠', `Generated ${socialDescResult.totalGenerated} unique social prompts`);

            // Generate images SEQUENTIALLY with delays
            const socialImages = [];
            
            for (let i = 0; i < socialDescResult.descriptions.length; i++) {
                const descResult = socialDescResult.descriptions[i];
                
                // ISSUE 7: Dynamic delay
                if (i > 0) {
                    const delay = getDelayBetweenCalls(provider, i);
                    logStep('⏳', `Waiting ${delay/1000}s before ${descResult.platform}...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
                
                try {
                    if (descResult.success) {
                        logStep('🎨', `[${i+1}/${socialDescResult.descriptions.length}] ${descResult.platform.toUpperCase()}`);
                        
                        const imageResult = await imageService.generateSocialMediaImage(
                            descResult.description, 
                            descResult.platform
                        );
                        
                        let finalImageResult = imageResult;
                        if (imageResult.success && imageResult.generated && imageResult.generated.length > 0) {
                            // Store original HTTP URLs for BannerBear (it requires publicly accessible URLs)
                            // Preserve originalUrls from service if provided (Gemini S3), otherwise copy generated (Freepik HTTP)
                            const originalUrls = imageResult.originalUrls && imageResult.originalUrls.length > 0
                                ? imageResult.originalUrls
                                : [...imageResult.generated];
                            
                            const processedImages = await logoOverlayService.processMultipleImages(
                                imageResult.generated,
                                'social',
                                false
                            );
                            finalImageResult = {
                                ...imageResult,
                                generated: processedImages,
                                originalUrls: originalUrls,  // Keep original HTTP URLs for BannerBear
                                dimensions: { width: 1200, height: 1200 },
                                logoApplied: false
                            };
                        }
                        
                        logStep('✅', `${descResult.platform.toUpperCase()} image generated`);
                        
                        socialImages.push({
                            platform: descResult.platform,
                            image: finalImageResult,
                            description: descResult,
                            success: true,
                            provider: provider
                        });
                    } else {
                        socialImages.push({
                            platform: descResult.platform,
                            success: false,
                            error: descResult.error
                        });
                    }
                } catch (error) {
                    logStep('❌', `Error for ${descResult.platform}:`, error.message);
                    socialImages.push({
                        platform: descResult.platform,
                        success: false,
                        error: error.message
                    });
                }
            }
            
            socialResult = {
                images: socialImages,
                success: true,
                type: 'social',
                provider: provider
            };
        } catch (error) {
            logStep('❌', 'Social media images generation error:', error.message);
            socialResult = { success: false, error: error.message, type: 'social' };
        }

        const socialSuccessCount = socialResult.success ? socialResult.images.filter(img => img.success).length : 0;
        logStep('🎉', `COMBINED GENERATION COMPLETE: Blog=${blogResult.success ? 'OK' : 'FAIL'}, Social=${socialSuccessCount}/${platforms.length}`);

        res.json({ 
            success: true, 
            data: {
                blog: blogResult,
                social: socialResult,
                topic: topic,
                type: 'both',
                summary: {
                    blogImageGenerated: blogResult.success,
                    socialImagesGenerated: socialSuccessCount,
                    totalPlatforms: platforms.length,
                    platforms: platforms
                }
            }
        });

    } catch (error) {
        logStep('❌', 'ERROR in /images/generate-both:', error.message);
        res.status(500).json(createErrorResponse(error, { route: '/images/generate-both', topic, platforms }));
    }
});

// Check task status (for async image generation)
router.get('/task-status/:taskId', async (req, res) => {
    try {
        const { taskId } = req.params;
        
        if (!taskId) {
            return res.status(400).json({ 
                success: false, 
                error: 'Task ID is required' 
            });
        }

        const status = await freepikService.checkTaskStatus(taskId);

        res.json({ 
            success: true, 
            data: status
        });

    } catch (error) {
        console.error('Error checking task status:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get Freepik service configuration info
router.get('/config', (req, res) => {
    try {
        const hasFreepikKey = !!process.env.FREEPIK_API_KEY;
        const hasPerplexityKey = !!process.env.PERPLEXITY_API_KEY;
        const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
        const hasGeminiCredentials = !!process.env.GOOGLE_APPLICATION_CREDENTIALS;

        res.json({ 
            success: true, 
            data: {
                freepik_configured: hasFreepikKey,
                perplexity_configured: hasPerplexityKey,
                openai_configured: hasOpenAIKey,
                gemini_configured: hasGeminiCredentials,
                supported_platforms: ['instagram', 'facebook', 'twitter', 'linkedin'],
                image_dimensions: {
                    blog: { width: 1080, height: 632 },
                    social: { width: 1200, height: 1200 }
                }
            }
        });
    } catch (error) {
        console.error('Error getting config:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Regenerate individual image (blog or specific social platform)
router.post('/regenerate-individual', async (req, res) => {
    try {
        // Accept both 'imageModel' and 'provider' as parameter names for flexibility
        const { content, type, platform, userFeedback, topic, customDescription, imageModel, provider: providerParam } = req.body;
        const selectedModel = providerParam || imageModel || 'freepik';  // Priority: provider > imageModel > default
        
        if (!content) {
            return res.status(400).json({ 
                success: false, 
                error: 'Content is required for image regeneration' 
            });
        }

        if (!type || (type !== 'blog' && type !== 'social')) {
            return res.status(400).json({ 
                success: false, 
                error: 'Type must be either "blog" or "social"' 
            });
        }

        if (type === 'social' && !platform) {
            return res.status(400).json({ 
                success: false, 
                error: 'Platform is required for social media image regeneration' 
            });
        }

        logStep('🔄', `REGENERATING ${type.toUpperCase()} IMAGE`, { platform: platform || 'N/A', topic, model: selectedModel });
        
        // Get image service based on selected model
        const { service: imageService, provider } = getImageService(selectedModel, topic, req.body.keypoints || [], req.body.keywords || []);
        logStep('🎨', `Using ${provider.toUpperCase()} for regeneration (selected: ${selectedModel})`);

        // Set topic context for better image relevance
        imageDescriptionService.setCurrentTopic(topic);

        // Step 1: Generate enhanced description with user feedback
        let enhancedContent = content;
        
        if (userFeedback && userFeedback.comments) {
            enhancedContent += `\n\nUser requirements: ${userFeedback.comments}`;
        }
        
        if (userFeedback && userFeedback.predefinedOptions && userFeedback.predefinedOptions.length > 0) {
            const optionDescriptions = {
                'more_visual_elements': 'Add more visual elements and design components',
                'better_styling': 'Improve visual styling with modern design aesthetics',
                'human_component': 'Include human elements, faces, or people interactions',
                'topic_relevance': 'Ensure close alignment with the main topic',
                'better_composition': 'Improve layout and element arrangement',
                'enhanced_colors': 'Use more vibrant or appropriate color schemes',
                'professional_look': 'Maintain a professional and polished appearance',
                'modern_style': 'Apply contemporary and trendy visual style',
                'clearer_focus': 'Improve clarity and focus on main subject'
            };
            
            const selectedRequirements = userFeedback.predefinedOptions
                .map(option => optionDescriptions[option])
                .filter(desc => desc);
                
            if (selectedRequirements.length > 0) {
                enhancedContent += `\n\nAdditional visual requirements: ${selectedRequirements.join(', ')}`;
            }
            
            logStep('📋', 'Applied predefined options:', userFeedback.predefinedOptions.join(', '));
        }

        // Step 2: Generate new image description
        let descriptionToUse = '';
        if (userFeedback && userFeedback.predefinedOptions && userFeedback.predefinedOptions.includes('use_custom_description') && customDescription) {
            if (userFeedback.customDescriptionFeedback) {
                descriptionToUse = await enhanceCustomDescriptionWithFeedback(customDescription, userFeedback.customDescriptionFeedback, topic, type, platform);
            } else {
                descriptionToUse = customDescription;
            }
        }
        
        let descriptionResult;
        
        if (descriptionToUse) {
            descriptionResult = {
                description: descriptionToUse,
                custom_input: customDescription,
                content_type: type,
                platform: platform,
                success: true,
                custom_used: true,
                regeneration_enhanced: !!userFeedback.customDescriptionFeedback
            };
        } else {
            descriptionResult = await imageDescriptionService.generateImageDescription(
                enhancedContent, 
                type,
                platform
            );
        }

        if (!descriptionResult.success) {
            throw new Error('Failed to generate enhanced image description');
        }
        
        logStep('🧠', 'Regeneration prompt:', descriptionResult.description.substring(0, 100) + '...');

        // Step 3: Generate new image
        let imageResult;
        if (type === 'blog') {
            imageResult = await imageService.generateBlogImage(descriptionResult.description);
        } else {
            imageResult = await imageService.generateSocialMediaImage(
                descriptionResult.description, 
                platform
            );
        }

        // Step 4: Process image - resize only (no logo for now)
        let finalImageResult = imageResult;
        if (imageResult.success && imageResult.generated && imageResult.generated.length > 0) {
            const imageType = type === 'blog' ? 'blog' : 'social';
            const dims = '1200x1200'; // Both blog and social use square format
            logStep('✂️', `Resizing regenerated image to ${dims}...`);
            const processedImages = await logoOverlayService.processMultipleImages(
                imageResult.generated,
                imageType,
                false
            );
            finalImageResult = {
                ...imageResult,
                generated: processedImages,
                dimensions: type === 'blog' ? { width: 1080, height: 632 } : { width: 1200, height: 1200 },
                logoApplied: false
            };
        }

        logStep('✅', 'Regeneration complete');

        res.json({ 
            success: true, 
            data: {
                image: finalImageResult,
                description: descriptionResult,
                topic: topic,
                type: type,
                platform: platform,
                feedback: userFeedback,
                provider: provider
            }
        });

    } catch (error) {
        logStep('❌', 'ERROR in /images/regenerate-individual:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Webhook endpoint for Freepik Mystic API notifications (optional but recommended)
router.post('/freepik-webhook', (req, res) => {
    try {
        console.log('🔔 Freepik webhook received');
        const payload = req.body;
        console.log('📨 Freepik webhook payload:', JSON.stringify(payload, null, 2));
        
        res.status(200).json({ received: true, timestamp: new Date().toISOString() });
        
        setImmediate(() => {
            try {
                console.log('✅ Freepik webhook processed successfully');
            } catch (webhookError) {
                console.error('Error processing Freepik webhook:', webhookError);
            }
        });
        
    } catch (error) {
        console.error('Error handling Freepik webhook:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

// Helper function to enhance custom description with user feedback
async function enhanceCustomDescriptionWithFeedback(originalDescription, feedback, topic, type, platform) {
    try {
        const OpenAI = require('openai');
        const openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });

        const enhancePrompt = `
Original Description: "${originalDescription}"
User's Feedback: "${feedback}"
Topic: "${topic}"

The user tried the original description but wants improvements. Take their feedback and create a better, simple image description.

Requirements:
- Keep the main idea from the original description
- Fix the problems the user mentioned
- Add what the user said they need more of
- Keep it simple and clear
- No technical photography terms
- Just describe what should be visible in the image
- Make it about the topic: "${topic}"
- No text or words should appear in the image

Return only a simple, improved image description:`;

        const response = await openai.chat.completions.create({
            model: process.env.AI_MODEL_NAME || 'gpt-4',
            messages: [
                {
                    role: 'user',
                    content: enhancePrompt
                }
            ],
            max_tokens: parseInt(process.env.AI_MAX_TOKENS) || 300,
            temperature: parseFloat(process.env.AI_TEMPERATURE) || 0.7
        });

        if (response.choices && response.choices[0] && response.choices[0].message) {
            return response.choices[0].message.content.trim();
        } else {
            console.warn('Failed to enhance custom description, using original');
            return originalDescription;
        }
    } catch (error) {
        console.error('Error enhancing custom description with feedback:', error.message);
        return originalDescription;
    }
}

router.enhanceCustomDescriptionWithFeedback = enhanceCustomDescriptionWithFeedback;

// Upload base64 image and return public URL
router.post('/upload-temp', async (req, res) => {
    try {
        const { imageData, filename } = req.body;
        
        if (!imageData) {
            return res.status(400).json({ 
                success: false, 
                error: 'Image data is required' 
            });
        }

        logStep('📤', 'Uploading image to temporary storage...');

        const matches = imageData.match(/^data:image\/([a-zA-Z+]+);base64,(.+)$/);
        if (!matches) {
            return res.status(400).json({ 
                success: false, 
                error: 'Invalid image data format. Expected base64 data URL.' 
            });
        }

        const extension = matches[1].replace('+', '').replace('jpeg', 'jpg');
        const base64Data = matches[2];
        
        const uniqueId = crypto.randomBytes(8).toString('hex');
        const safeFilename = `${uniqueId}_${Date.now()}.${extension}`;
        const filePath = path.join(UPLOADS_DIR, safeFilename);
        
        fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
        
        const protocol = req.protocol;
        const host = req.get('host');
        const publicUrl = `${protocol}://${host}/uploads/${safeFilename}`;
        
        logStep('✅', 'Image uploaded:', publicUrl);
        
        res.json({ 
            success: true, 
            data: {
                url: publicUrl,
                filename: safeFilename,
                path: filePath
            }
        });

    } catch (error) {
        logStep('❌', 'Error uploading image:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Upload image to S3 and return public URL
router.post('/upload-s3', async (req, res) => {
    try {
        const { imageData, filename } = req.body;
        
        if (!imageData) {
            return res.status(400).json({ 
                success: false, 
                error: 'Image data is required' 
            });
        }

        logStep('☁️', 'Uploading image to S3...');

        const s3UploadService = require('../services/s3UploadService');

        if (!s3UploadService.isAvailable()) {
            return res.status(503).json({
                success: false,
                error: 'S3 service not configured. Please check AWS credentials in .env'
            });
        }

        const uploadResult = await s3UploadService.uploadBase64Image(imageData, filename);

        if (!uploadResult.success) {
            throw new Error(uploadResult.error || 'S3 upload failed');
        }

        logStep('✅', 'Image uploaded to S3:', uploadResult.url);
        
        res.json({ 
            success: true, 
            data: {
                url: uploadResult.url,
                key: uploadResult.key,
                bucket: uploadResult.bucket
            }
        });

    } catch (error) {
        logStep('❌', 'Error uploading to S3:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// Hybrid AI: Analyze Image + Generate Captions
// Uses GPT-4o Vision for analysis, Claude Sonnet 4 for captions
// ============================================================
router.post('/analyze-and-caption', async (req, res) => {
    try {
        const { imageUrl, platforms, existingTopic } = req.body;
        
        if (!imageUrl) {
            return res.status(400).json({ 
                success: false, 
                error: 'Image URL is required' 
            });
        }

        if (!platforms || !Array.isArray(platforms) || platforms.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'At least one platform is required' 
            });
        }

        // Validate platforms
        const validPlatforms = ['instagram', 'facebook', 'twitter', 'linkedin'];
        const invalidPlatforms = platforms.filter(p => !validPlatforms.includes(p.toLowerCase()));
        if (invalidPlatforms.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: `Invalid platforms: ${invalidPlatforms.join(', ')}. Valid platforms: ${validPlatforms.join(', ')}` 
            });
        }

        logStep('🤖', 'Starting hybrid AI image analysis and caption generation');
        logStep('📷', 'Image URL:', imageUrl.substring(0, 80) + '...');
        logStep('📱', 'Platforms:', platforms.join(', '));

        const imageAnalysisService = require('../services/imageAnalysisService');

        // Run the hybrid AI flow: GPT-4o Vision → Claude Sonnet 4
        const result = await imageAnalysisService.analyzeAndGenerateCaptions(
            imageUrl,
            platforms.map(p => p.toLowerCase()),
            existingTopic
        );

        logStep('✅', 'Hybrid AI analysis complete');
        logStep('📊', 'Analysis topic:', result?.analysis?.topic || 'unknown');
        logStep('✨', 'Captions generated for:', result?.captions ? Object.keys(result.captions).join(', ') : 'none');

        res.json(result);

    } catch (error) {
        logStep('❌', 'Error in analyze-and-caption:', error.message);
        console.error('Full error:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message,
            details: 'Hybrid AI image analysis and caption generation failed'
        });
    }
});

// Clean up old temporary uploads (files older than 1 hour)
router.delete('/cleanup-temp', async (req, res) => {
    try {
        const files = fs.readdirSync(UPLOADS_DIR);
        const oneHourAgo = Date.now() - (60 * 60 * 1000);
        let deletedCount = 0;
        
        for (const file of files) {
            const filePath = path.join(UPLOADS_DIR, file);
            try {
                const stats = fs.statSync(filePath);
                
                // Only delete files, skip directories
                if (stats.isFile() && stats.mtimeMs < oneHourAgo) {
                    fs.unlinkSync(filePath);
                    deletedCount++;
                }
            } catch (fileErr) {
                console.warn(`⚠️ Could not process ${file} during cleanup: ${fileErr.message}`);
            }
        }
        
        logStep('🧹', `Cleaned up ${deletedCount} old temporary files`);
        
        res.json({ 
            success: true, 
            data: { deletedCount }
        });
    } catch (error) {
        logStep('❌', 'Error cleaning up temp files:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
