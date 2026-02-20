const axios = require('axios');

class FreepikService {
    constructor() {
        this.apiKey = process.env.FREEPIK_API_KEY;
        this.baseUrl = 'https://api.freepik.com/v1/ai/mystic';
    }

    // ============================================================
    // OPTIMIZED NEGATIVE PROMPT - Top 25 Most Impactful Items
    // ============================================================
    getNegativePrompt() {
        return [
            // Anatomy (most common AI issues)
            'deformed hands', 'extra fingers', 'missing fingers', 'bad anatomy', 'extra limbs',
            'distorted face', 'disfigured', 'mutation', 'fused fingers', 'malformed limbs',
            // Safety
            'wounds', 'blood visible', 'needle marks', 'gore', 'violence', 'weapons',
            'distressed child', 'nsfw', 'needles', 'syringes',
            // Anti-cartoon/AI style
            'cartoon', 'anime', 'illustration', 'plastic skin', 'uncanny valley',
            'digital painting', '3d render', 'cgi', 'computer generated',
            // Anti-AI aesthetic (reduces typical AI-generated look)
            'overexposed', 'dramatic lighting', 'cinematic lighting', 'lens flare',
            'smooth skin', 'airbrushed', 'overly saturated', 'hyper-detailed',
            'studio backdrop', 'HDR', 'glowing light', 'vignette',
            'volumetric lighting', 'god rays', 'backlit halo',
            'perfect symmetry', 'overly polished', 'stock photo look',
            'artificial glow', 'unnaturally smooth', 'wax figure',
            // Text/logos
            'text', 'logo', 'watermark', 'caption', 'label',
            // Quality
            'blurry', 'low quality', 'pixelated', 'grainy'
        ].join(', ');
    }

    async generateImage(prompt, options = {}) {
        try {
            if (!this.apiKey || this.apiKey === 'your_freepik_api_key_here') {
                console.error('❌ Freepik API key not configured. Set FREEPIK_API_KEY in .env');
                throw new Error('Freepik API key not configured. Image generation unavailable. Set FREEPIK_API_KEY in your .env file.');
            }

            const defaultOptions = {
                model: 'realism',
                resolution: '2k',
                aspect_ratio: 'widescreen_16_9',
                creative_detailing: 10, // Lowered from 20 for maximum realism - lower = less AI artifacts
                engine: 'automatic',
                fixed_generation: false,
                filter_nsfw: true
            };

            // ISSUE 3: Add negative_prompt to API request
            const requestData = {
                prompt: prompt,
                negative_prompt: this.getNegativePrompt(),
                ...defaultOptions,
                ...options
            };

            if (process.env.FREEPIK_WEBHOOK_URL) {
                requestData.webhook_url = process.env.FREEPIK_WEBHOOK_URL;
                console.log('Adding webhook URL to Freepik request:', requestData.webhook_url);
            }
            
            console.log('Starting Freepik Mystic image generation:', { 
                prompt: prompt.substring(0, 100) + '...', 
                negative_prompt: 'INCLUDED (anatomy, text, quality filters)',
                options,
                api_endpoint: this.baseUrl 
            });
            console.log('Request data being sent to Freepik Mystic API:', JSON.stringify({
                ...requestData,
                negative_prompt: requestData.negative_prompt.substring(0, 80) + '...'
            }, null, 2));

            // Step 1: Submit generation request to Freepik Mystic API
            const response = await axios.post(this.baseUrl, requestData, {
                headers: {
                    'x-freepik-api-key': this.apiKey,
                    'Content-Type': 'application/json'
                },
                timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 30000
            });

            console.log('Freepik Mystic API Response Status:', response.status);
            console.log('Freepik Mystic API Response Data:', JSON.stringify(response.data, null, 2));

            if (!response.data || !response.data.data || !response.data.data.task_id) {
                console.error('Invalid response structure from Freepik Mystic API:', response.data);
                throw new Error('Invalid response from Freepik Mystic API - no task_id received');
            }

            const taskId = response.data.data.task_id;
            console.log('Freepik task started with ID:', taskId);

            // Step 2: Poll for completion
            const result = await this.pollForCompletion(taskId);
            
            return result;

        } catch (error) {
            console.error('Freepik API error:', error.message);
            
            if (error.response) {
                console.error('Freepik API response error:', {
                    status: error.response.status,
                    statusText: error.response.statusText,
                    data: error.response.data,
                    headers: error.response.headers
                });
                
                if (error.response.status === 401) {
                    throw new Error('Freepik API authentication failed. Please check your API key.');
                } else if (error.response.status === 400) {
                    throw new Error(`Freepik API request error: ${JSON.stringify(error.response.data)}`);
                } else if (error.response.status === 403) {
                    throw new Error('Freepik API access forbidden. Check your API permissions.');
                } else if (error.response.status === 429) {
                    throw new Error('Freepik API rate limit exceeded. Please try again later.');
                }
            }

            throw new Error(`Image generation failed: ${error.message}`);
        }
    }

    // ISSUE 7: Optimized polling with dynamic intervals and total timeout
    async pollForCompletion(taskId, maxAttempts = 20, initialIntervalSeconds = 5) {
        const maxTotalTimeoutMs = 120000; // 2 minutes hard limit for total polling time
        const pollingStartTime = Date.now();
        console.log(`Starting polling for task ${taskId} (max ${maxAttempts} attempts, ${maxTotalTimeoutMs / 1000}s total timeout, starting ${initialIntervalSeconds}s intervals)`);
        
        let intervalSeconds = initialIntervalSeconds;
        
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            // Check total timeout before each attempt
            const elapsed = Date.now() - pollingStartTime;
            if (elapsed >= maxTotalTimeoutMs) {
                const msg = `Image generation timed out for task ${taskId} after ${Math.round(elapsed / 1000)}s (limit: ${maxTotalTimeoutMs / 1000}s). Please try again.`;
                console.error(`⏱️ ${msg}`);
                throw new Error(msg);
            }
            
            try {
                console.log(`Polling attempt ${attempt}/${maxAttempts} for task ${taskId} (interval: ${intervalSeconds}s, elapsed: ${Math.round(elapsed / 1000)}s)`);
                
                const statusResponse = await axios.get(`${this.baseUrl}/${taskId}`, {
                    headers: {
                        'x-freepik-api-key': this.apiKey
                    },
                    timeout: 15000
                });

                console.log(`Freepik Mystic status response for ${taskId}:`, JSON.stringify(statusResponse.data, null, 2));

                if (!statusResponse.data || !statusResponse.data.data) {
                    throw new Error('Invalid status response from Freepik Mystic API');
                }

                const data = statusResponse.data.data;
                console.log(`Task ${taskId} status: ${data.status}`);

                if (data.status === 'COMPLETED') {
                    console.log(`Task ${taskId} completed successfully`);
                    
                    if (!data.generated || data.generated.length === 0) {
                        throw new Error('Image generation completed but no images were generated');
                    }

                    return {
                        task_id: taskId,
                        status: 'COMPLETED',
                        generated: data.generated,
                        success: true
                    };
                } else if (data.status === 'FAILED' || data.status === 'ERROR') {
                    throw new Error(`Image generation failed with status: ${data.status}`);
                }

                // ISSUE 7: Dynamic interval adjustment
                if (attempt < maxAttempts) {
                    console.log(`Task ${taskId} still ${data.status}, waiting ${intervalSeconds}s...`);
                    await this.sleep(intervalSeconds * 1000);
                    
                    // Increase interval after first few attempts (exponential backoff up to 15s)
                    if (attempt >= 3 && intervalSeconds < 15) {
                        intervalSeconds = Math.min(intervalSeconds * 1.5, 15);
                    }
                }

            } catch (error) {
                console.error(`Error polling task ${taskId} (attempt ${attempt}):`, error.message);
                
                // Non-retryable errors: stop immediately instead of wasting attempts
                const httpStatus = error.response?.status;
                if (httpStatus === 404) {
                    throw new Error(`Task ${taskId} not found (404). The task ID may be invalid or expired.`);
                }
                if (httpStatus === 401 || httpStatus === 403) {
                    throw new Error(`Freepik API authentication/permission error (${httpStatus}) while polling task ${taskId}.`);
                }
                if (error.message.includes('failed with status: FAILED') || error.message.includes('failed with status: ERROR')) {
                    throw error; // Task explicitly failed on Freepik's side -- no point retrying
                }
                
                if (attempt === maxAttempts) {
                    throw new Error(`Failed to get completion status for task ${taskId} after ${maxAttempts} attempts: ${error.message}`);
                }
                
                // Only retry for network errors, timeouts, 5xx server errors
                console.log(`   Retryable error (network/server), will retry in ${intervalSeconds}s...`);
                await this.sleep(intervalSeconds * 1000);
            }
        }

        const errorMessage = `Image generation timed out for task ${taskId}. Please try again.`;
        console.error(errorMessage);
        throw new Error(errorMessage);
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async generateBlogImage(prompt, imageType = 'blog') {
        // Pass-through the rich prompt from AI Creative Director
        const enhancedPrompt = this.enhancePromptWithGradient(prompt);
        
        // Blog: 1:1 SQUARE (1200x1200) to fit BannerBear templates
        return this.generateImage(enhancedPrompt, {
            aspect_ratio: 'square_1_1',
            model: 'realism',
            resolution: '2k',
            creative_detailing: 15, // Low value for maximum photorealism, minimal AI look
            engine: 'automatic',
            filter_nsfw: true
        });
    }

    /**
     * Pass-through enhancement
     * The prompt is now fully generated by the AI Creative Director.
     * No additional suffixes needed - promptOptimizerService handles this.
     */
    enhancePromptWithGradient(originalPrompt) {
        return originalPrompt;
    }

    async generateSocialMediaImage(prompt, platform) {
        // ALL social media platforms use 1:1 SQUARE (1200x1200)
        const socialConfig = {
            aspect_ratio: 'square_1_1',
                model: 'realism',
                resolution: '2k',
                creative_detailing: 15, // Low value for maximum photorealism, minimal AI look
                engine: 'automatic',
                filter_nsfw: true
        };

        const enhancedPrompt = this.enhancePromptWithGradient(prompt);
        
        return this.generateImage(enhancedPrompt, socialConfig);
    }

    async generateMultipleSocialImages(prompt, platforms) {
        const imagePromises = platforms.map(platform => 
            this.generateSocialMediaImage(prompt, platform)
                .then(result => ({ ...result, platform }))
                .catch(error => ({ 
                    error: error.message, 
                    platform, 
                    success: false 
                }))
        );

        const results = await Promise.all(imagePromises);
        
        return {
            images: results,
            totalGenerated: results.filter(r => r.success).length,
            totalFailed: results.filter(r => !r.success).length
        };
    }

    async checkTaskStatus(taskId) {
        try {
            if (!this.apiKey) {
                throw new Error('Freepik API key not configured');
            }

            console.log('Checking single status for Freepik Mystic task:', taskId);
            
            const statusResponse = await axios.get(`${this.baseUrl}/${taskId}`, {
                headers: {
                    'x-freepik-api-key': this.apiKey
                },
                timeout: 15000
            });

            console.log('Single status check response:', JSON.stringify(statusResponse.data, null, 2));

            if (!statusResponse.data || !statusResponse.data.data) {
                throw new Error('Invalid status response from Freepik Mystic API');
            }

            const data = statusResponse.data.data;
            
            return {
                task_id: taskId,
                status: data.status,
                generated: data.generated || [],
                has_nsfw: data.has_nsfw || [],
                success: true
            };

        } catch (error) {
            console.error('Error checking Freepik Mystic task status:', error.message);
            if (error.response) {
                console.error('Freepik Mystic API error response:', {
                    status: error.response.status,
                    data: error.response.data
                });
            }
            throw error;
        }
    }

    validateImageParams(options) {
        const validResolutions = ['1k', '2k', '4k'];
        const validModels = ['realism', 'fluid', 'zen'];
        const validAspectRatios = [
            'square_1_1', 'classic_4_3', 'traditional_3_4', 'widescreen_16_9',
            'social_story_9_16', 'smartphone_horizontal_20_9', 'smartphone_vertical_9_20',
            'standard_3_2', 'portrait_2_3', 'horizontal_2_1', 'vertical_1_2',
            'social_5_4', 'social_post_4_5'
        ];
        
        const validEngines = ['automatic', 'magnific_illusio', 'magnific_sharpy', 'magnific_sparkle'];

        const errors = [];

        if (options.resolution && !validResolutions.includes(options.resolution)) {
            errors.push(`Invalid resolution: ${options.resolution}. Valid options: ${validResolutions.join(', ')}`);
        }

        if (options.model && !validModels.includes(options.model)) {
            errors.push(`Invalid model: ${options.model}. Valid options: ${validModels.join(', ')}`);
        }

        if (options.aspect_ratio && !validAspectRatios.includes(options.aspect_ratio)) {
            errors.push(`Invalid aspect_ratio: ${options.aspect_ratio}. Valid options: ${validAspectRatios.join(', ')}`);
        }

        if (options.creative_detailing && (options.creative_detailing < 0 || options.creative_detailing > 100)) {
            errors.push('creative_detailing must be between 0 and 100');
        }

        if (options.engine && !validEngines.includes(options.engine)) {
            errors.push(`Invalid engine: ${options.engine}. Valid options: ${validEngines.join(', ')}`);
        }

        if (options.adherence && (options.adherence < 0 || options.adherence > 100)) {
            errors.push('adherence must be between 0 and 100');
        }

        if (options.hdr && (options.hdr < 0 || options.hdr > 100)) {
            errors.push('hdr must be between 0 and 100');
        }

        if (options.structure_strength && (options.structure_strength < 0 || options.structure_strength > 100)) {
            errors.push('structure_strength must be between 0 and 100');
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    getRecommendedSettings(useCase) {
        // All settings use 'realism' model and low creative_detailing for photorealistic output
        const settings = {
            blog_hero: {
                aspect_ratio: 'widescreen_16_9',
                model: 'realism',
                resolution: '2k',
                creative_detailing: 20,
                engine: 'automatic'
            },
            social_instagram: {
                aspect_ratio: 'square_1_1',
                model: 'realism', // Changed from 'fluid' to ensure photorealism
                resolution: '2k',
                creative_detailing: 20,
                engine: 'automatic'
            },
            social_facebook: {
                aspect_ratio: 'widescreen_16_9',
                model: 'realism',
                resolution: '2k',
                creative_detailing: 20,
                engine: 'automatic'
            },
            social_twitter: {
                aspect_ratio: 'widescreen_16_9',
                model: 'realism', // Changed from 'fluid' to ensure photorealism
                resolution: '2k',
                creative_detailing: 20,
                engine: 'automatic'
            },
            social_linkedin: {
                aspect_ratio: 'classic_4_3',
                model: 'realism',
                resolution: '2k',
                creative_detailing: 20,
                engine: 'automatic'
            }
        };

        return settings[useCase] || settings.blog_hero;
    }

    createBase64PlaceholderImage(dimensions, aspectRatio) {
        const [width, height] = dimensions.split('x').map(Number);
        
        const svg = `
            <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" style="stop-color:#4285F4;stop-opacity:1" />
                        <stop offset="100%" style="stop-color:#34A853;stop-opacity:1" />
                    </linearGradient>
                </defs>
                <rect width="100%" height="100%" fill="url(#gradient)"/>
                <text x="50%" y="40%" dominant-baseline="middle" text-anchor="middle" 
                      fill="white" font-family="Arial, sans-serif" font-size="${Math.min(width, height) * 0.06}px" 
                      font-weight="bold">Generated Image Placeholder</text>
                <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" 
                      fill="white" font-family="Arial, sans-serif" font-size="${Math.min(width, height) * 0.04}px">
                      ${aspectRatio.replace('_', ' ').toUpperCase()} • ${width}×${height}</text>
                <text x="50%" y="70%" dominant-baseline="middle" text-anchor="middle" 
                      fill="rgba(255,255,255,0.8)" font-family="Arial, sans-serif" font-size="${Math.min(width, height) * 0.03}px">
                      Add FREEPIK_API_KEY for real images</text>
            </svg>
        `;
        
        const base64 = Buffer.from(svg.trim()).toString('base64');
        return `data:image/svg+xml;base64,${base64}`;
    }

    createPlaceholderResponse(prompt, options = {}) {
        console.log('Creating placeholder response for prompt:', prompt.substring(0, 100) + '...');
        
        const placeholderId = 'placeholder_' + Date.now() + '_' + Math.random().toString(36).substring(2, 15);
        
        const aspectRatio = options.aspect_ratio || 'square_1_1';
        const resolution = options.resolution || '2k';
        
        const dimensionMap = {
            'square_1_1': '800x800',
            'widescreen_16_9': '1200x675',
            'classic_4_3': '800x600',
            'traditional_3_4': '600x800',
            'social_story_9_16': '540x960'
        };
        
        const dimensions = dimensionMap[aspectRatio] || '800x800';
        
        const placeholderUrl = this.createBase64PlaceholderImage(dimensions, aspectRatio);
        
        return {
            task_id: placeholderId,
            status: 'COMPLETED',
            generated: [placeholderUrl],
            success: true,
            placeholder: true,
            message: 'Freepik API key not configured. Add FREEPIK_API_KEY to your .env file for actual image generation.',
            setup_instructions: {
                step1: 'Visit https://www.freepik.com/api to get your API key',
                step2: 'Add FREEPIK_API_KEY=FPSX_your_key_here to your .env file',
                step3: 'Restart your server',
                step4: 'Test image generation again'
            }
        };
    }
}

module.exports = new FreepikService();
