const OpenAI = require('openai');
const axios = require('axios');
const s3UploadService = require('./s3UploadService');
const crypto = require('crypto');

/**
 * DALL-E 3 Image Service
 * 
 * IMPORTANT: This service works IDENTICALLY to Gemini service
 * Both convert images to base64 and upload to S3 for BannerBear compatibility
 * 
 * Flow:
 * 1. Generate image with DALL-E 3 (gets temporary URL, 60 min expiry)
 * 2. Download image from temporary URL
 * 3. Convert to base64 for frontend display
 * 4. Upload to S3 for permanent BannerBear-compatible URL
 * 5. Return same structure as Gemini: { generated: [base64], originalUrls: [s3] }
 */
class DalleService {
    constructor() {
        this.openai = null;
        this.initialized = false;
        this.initialize();
    }

    initialize() {
        try {
            const apiKey = process.env.OPENAI_API_KEY;
            
            // Validate API key exists and is not placeholder
            // NOTE: sk-proj- is a VALID prefix for project-scoped API keys!
            // Only reject if missing, placeholder, or too short to be real
            if (!apiKey || apiKey === 'your_openai_key_here' || apiKey.length < 30) {
                console.warn('⚠️  OpenAI API key not properly configured - DALL-E 3 service unavailable');
                console.log('   Add OPENAI_API_KEY to .env file to enable DALL-E 3 image generation');
                return;
            }

            this.openai = new OpenAI({
                apiKey: apiKey,
                timeout: 120000 // 2 minute timeout
            });

            this.initialized = true;
            console.log('✅ DALL-E 3 Image Service initialized');

        } catch (error) {
            console.error('❌ Failed to initialize DALL-E 3 Service:', error.message);
            this.initialized = false;
        }
    }

    /**
     * Check if DALL-E 3 service is available
     * Returns false if API key missing or initialization failed
     */
    isAvailable() {
        return this.initialized && this.openai !== null;
    }

    /**
     * Generate blog image (1:1 square for BannerBear templates)
     * Returns SAME structure as Gemini service
     */
    async generateBlogImage(prompt) {
        if (!this.isAvailable()) {
            throw new Error('DALL-E 3 service not available. Check OPENAI_API_KEY in .env');
        }

        console.log('🎨 DALL-E 3: Generating blog image (1024x1024)...');
        return this.generateImage(prompt, { size: "1024x1024", quality: "standard" });
    }

    /**
     * Generate social media image (1:1 square)
     * Returns SAME structure as Gemini service
     */
    async generateSocialMediaImage(prompt, platform) {
        if (!this.isAvailable()) {
            throw new Error('DALL-E 3 service not available. Check OPENAI_API_KEY in .env');
        }

        console.log(`🎨 DALL-E 3: Generating ${platform} image (1024x1024)...`);
        return this.generateImage(prompt, { size: "1024x1024", quality: "standard" });
    }

    /**
     * Core image generation method
     * MATCHES GEMINI SERVICE RETURN STRUCTURE EXACTLY
     */
    async generateImage(prompt, options = {}) {
        try {
            console.log('📝 DALL-E 3 Prompt:', prompt.substring(0, 150) + '...');

            // STEP 1: Generate image with DALL-E 3 (gets temporary URL)
            console.log('🌐 Calling DALL-E 3 API...');
            const response = await this.openai.images.generate({
                model: "dall-e-3",
                prompt: prompt,
                n: 1,
                size: options.size || "1024x1024",
                quality: options.quality || "standard",
                style: options.style || "natural",
                response_format: "url"  // Get temporary HTTP URL (expires in 60 min)
            });

            if (!response.data || response.data.length === 0) {
                throw new Error('DALL-E 3 returned no images');
            }

            const temporaryUrl = response.data[0].url;
            const revisedPrompt = response.data[0].revised_prompt;

            console.log('✅ DALL-E 3 image generated');
            console.log('🔗 Temporary URL (60 min expiry):', temporaryUrl.substring(0, 80) + '...');
            if (revisedPrompt) {
                console.log('🔄 DALL-E revised prompt:', revisedPrompt.substring(0, 100) + '...');
            }

            // STEP 2: Download image from temporary URL
            console.log('⬇️  Downloading from temporary DALL-E URL...');
            const imageResponse = await axios.get(temporaryUrl, { 
                responseType: 'arraybuffer',
                timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 30000  // 30 second timeout
            });
            
            // STEP 3: Convert to base64 (same as Gemini does)
            const base64Image = `data:image/png;base64,${Buffer.from(imageResponse.data).toString('base64')}`;
            console.log('✅ Image downloaded and converted to base64');

            // STEP 4: Upload to S3 for permanent storage (EXACTLY like Gemini)
            let httpUrls = [];  // Same variable name as Gemini service
            let s3Uploaded = false;

            if (s3UploadService.isAvailable()) {
                console.log('☁️  Uploading DALL-E image to S3 for permanent storage...');
                try {
                    // Generate unique filename with dalle prefix
                    const timestamp = Date.now();
                    const randomStr = crypto.randomBytes(6).toString('hex');
                    const filename = `dalle-${timestamp}-${randomStr}.png`;
                    
                    const uploadResult = await s3UploadService.uploadBase64Image(base64Image, filename);
                    
                    if (uploadResult.success) {
                        httpUrls.push(uploadResult.url);  // Same as Gemini
                        s3Uploaded = true;
                        console.log('✅ S3 upload successful (48 hour pre-signed URL)');
                        console.log('🔗 Permanent URL:', uploadResult.url.substring(0, 80) + '...');
                    } else {
                        console.warn('⚠️  S3 upload failed:', uploadResult.error);
                        console.warn('   BannerBear templates will use temporary DALL-E URL (60 min expiry)');
                        httpUrls.push(temporaryUrl);  // Fallback to temp URL
                    }
                } catch (uploadError) {
                    console.warn('⚠️  S3 upload exception:', uploadError.message);
                    console.warn('   BannerBear templates will use temporary DALL-E URL (60 min expiry)');
                    httpUrls.push(temporaryUrl);  // Fallback to temp URL
                }
            } else {
                console.warn('⚠️  S3 service not configured, using temporary DALL-E URL (60 min expiry)');
                console.warn('   BannerBear templates must be created within 60 minutes');
                httpUrls.push(temporaryUrl);  // Use temp URL if S3 unavailable
            }

            // STEP 5: Return IDENTICAL structure to Gemini service
            // If using temp URL, warn clearly and include expiry timestamp
            if (!s3Uploaded) {
                const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 60 min from now
                console.warn(`⚠️ DALL-E image using TEMPORARY URL that expires at ${expiresAt}`);
                console.warn(`   Any downstream use (BannerBear, WordPress) must happen within 60 minutes.`);
            }
            
            return {
                task_id: `dalle_${Date.now()}`,
                status: 'COMPLETED',
                generated: [base64Image],           // Base64 for frontend display
                originalUrls: httpUrls,             // S3 URL for BannerBear (or temp URL)
                success: true,
                provider: 'dalle',
                s3Uploaded: s3Uploaded,             // Debug flag
                revisedPrompt: revisedPrompt,       // Extra info from DALL-E
                urlTemporary: !s3Uploaded,          // Flag: true if URL expires in ~60 min
                urlExpiresAt: !s3Uploaded ? new Date(Date.now() + 60 * 60 * 1000).toISOString() : null
            };

        } catch (error) {
            console.error('❌ DALL-E 3 generation failed:', error.message);
            
            // Enhanced error messages for common issues
            if (error.message.includes('billing') || error.message.includes('quota')) {
                throw new Error('DALL-E 3 quota exceeded or billing issue. Check OpenAI account.');
            }
            if (error.message.includes('content_policy')) {
                throw new Error('Prompt rejected by DALL-E 3 content policy. Try rephrasing.');
            }
            if (error.response?.status === 401) {
                throw new Error('DALL-E 3 authentication failed. Check OPENAI_API_KEY in .env');
            }
            if (error.response?.status === 429) {
                throw new Error('DALL-E 3 rate limit exceeded. Wait a moment and try again.');
            }
            
            throw error;
        }
    }

    /**
     * Generate multiple social images (for consistency with other services)
     */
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

    /**
     * Get estimated cost for DALL-E 3 generation
     * Useful for displaying to users
     */
    getEstimatedCost(quality = 'standard', size = '1024x1024') {
        const pricing = {
            standard: {
                '1024x1024': 0.040,
                '1024x1792': 0.080,
                '1792x1024': 0.080
            },
            hd: {
                '1024x1024': 0.080,
                '1024x1792': 0.120,
                '1792x1024': 0.120
            }
        };

        return pricing[quality]?.[size] || 0.040;
    }
}

// Export singleton instance (same pattern as Gemini and Freepik)
module.exports = new DalleService();

