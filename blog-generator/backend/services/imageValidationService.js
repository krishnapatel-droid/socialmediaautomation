const axios = require('axios');
const OpenAI = require('openai');

/**
 * Image Validation Service
 * 
 * Three-part validation:
 * 1. PROMPT Validation: Validates generated image prompts for topic relevance
 * 2. IMAGE Validation: Validates generated images (URL accessibility, size, format)
 * 3. CONTENT Validation: Uses GPT-4o Vision to validate image content matches topic
 * 
 * This ensures both prompt quality, image quality, and content relevance.
 */

class ImageValidationService {
    constructor() {
        this.openai = null;
        // Stop words to ignore when extracting core terms
        this.stopWords = new Set([
            'the', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'and', 'or', 
            'is', 'are', 'how', 'what', 'why', 'your', 'our', 'their', 
            'with', 'by', 'at', 'from', 'as', 'its', 'this', 'that', 
            'these', 'those', 'be', 'been', 'being', 'have', 'has', 'had',
            'do', 'does', 'did', 'will', 'would', 'could', 'should', 
            'may', 'might', 'must', 'can', 'about', 'into', 'through'
        ]);
    }

    /**
     * Extract core terms from topic for relevance checking
     * @param {string} topic - The topic string
     * @returns {Array} - Array of core terms
     */
    extractCoreTerms(topic) {
        return topic.toLowerCase()
            .split(/\s+/)
            .filter(w => !this.stopWords.has(w) && w.length > 2)
            .slice(0, 8); // Get up to 8 core terms
    }

    /**
     * Verify if a prompt is relevant to the topic
     * @param {string} prompt - The generated image prompt
     * @param {string} topic - The original topic
     * @param {Array} keypoints - User-provided keypoints
     * @returns {Object} - Validation result with score and issues
     */
    verifyTopicRelevance(prompt, topic, keypoints = []) {
        const promptLower = prompt.toLowerCase();
        const topicTerms = this.extractCoreTerms(topic);
        
        console.log('🔍 Validating prompt relevance...');
        console.log('   Topic terms:', topicTerms.join(', '));
        
        // Check 1: Topic keywords present in prompt
        const presentTerms = topicTerms.filter(term => promptLower.includes(term));
        const keywordScore = topicTerms.length > 0 
            ? presentTerms.length / topicTerms.length 
            : 0;
        
        // Check 2: Keypoints present (if provided)
        let keypointScore = 1; // Default to 1 if no keypoints
        let presentKeypoints = [];
        if (keypoints.length > 0) {
            presentKeypoints = keypoints.filter(kp => {
                // Check if first word or main concept of keypoint is present
                const keypointWords = kp.toLowerCase().split(/\s+/).filter(w => w.length > 3);
                return keypointWords.some(word => promptLower.includes(word));
            });
            keypointScore = presentKeypoints.length / keypoints.length;
        }
        
        // Check 3: Has human subject (critical for most images)
        const hasSubject = this.checkForHumanSubject(promptLower);
        
        // Check 4: Has action/interaction (makes image dynamic)
        const hasAction = this.checkForAction(promptLower);
        
        // Check 5: Has setting/environment
        const hasSetting = this.checkForSetting(promptLower);
        
        // Calculate overall score
        // Weighted: keywords 40%, keypoints 25%, subject 15%, action 10%, setting 10%
        const overallScore = (
            (keywordScore * 0.40) + 
            (keypointScore * 0.25) + 
            (hasSubject ? 0.15 : 0) + 
            (hasAction ? 0.10 : 0) +
            (hasSetting ? 0.10 : 0)
        );
        
        // Determine if prompt is relevant (threshold: 0.60 - increased for better quality)
        const isRelevant = overallScore >= 0.60;
        
        // Build detailed results
        const missingTerms = topicTerms.filter(term => !promptLower.includes(term));
        
        const result = {
            isRelevant,
            score: Math.round(overallScore * 100) / 100,
            hasSubject,
            hasAction,
            hasSetting,
            missingKeywords: missingTerms,
            presentKeywords: presentTerms,
            missingKeypoints: keypoints.filter(kp => !presentKeypoints.includes(kp)),
            details: {
                keywordScore: Math.round(keywordScore * 100),
                keypointScore: Math.round(keypointScore * 100),
                topicTerms,
                presentTerms
            }
        };
        
        console.log(`   Relevance score: ${result.score} (${isRelevant ? '✅ PASS' : '⚠️ NEEDS FIX'})`);
        if (!isRelevant) {
            console.log(`   Missing terms: ${missingTerms.slice(0, 5).join(', ')}`);
        }
        
        return result;
    }

    /**
     * Check if prompt contains human subject
     */
    checkForHumanSubject(prompt) {
        const subjectPatterns = [
            'person', 'people', 'professional', 'doctor', 'nurse', 
            'patient', 'team', 'group', 'worker', 'employee', 
            'phlebotomist', 'healthcare', 'provider', 'staff',
            'individual', 'adult', 'child', 'elderly', 'senior',
            'man', 'woman', 'family', 'community', 'participant',
            'student', 'teacher', 'chef', 'engineer', 'developer',
            'customer', 'client', 'user', 'traveler', 'athlete',
            'expert', 'specialist', 'consultant', 'manager', 'leader'
        ];
        return subjectPatterns.some(pattern => prompt.includes(pattern));
    }

    /**
     * Check if prompt contains action/interaction
     */
    checkForAction(prompt) {
        const actionPatterns = [
            'engaging', 'discussing', 'providing', 'examining', 
            'helping', 'caring', 'working', 'interacting', 
            'participating', 'conducting', 'administering',
            'performing', 'assisting', 'supporting', 'collaborating',
            'reviewing', 'explaining', 'demonstrating', 'showing',
            'receiving', 'seated', 'standing', 'walking'
        ];
        return actionPatterns.some(pattern => prompt.includes(pattern));
    }

    /**
     * Check if prompt contains setting/environment
     */
    checkForSetting(prompt) {
        const settingPatterns = [
            'in a', 'at a', 'inside', 'outside', 'at the',
            'home', 'office', 'clinic', 'hospital', 'room',
            'environment', 'setting', 'space', 'area', 'location',
            'outdoor', 'indoor', 'workplace', 'facility',
            'kitchen', 'restaurant', 'classroom', 'studio', 'laboratory',
            'gym', 'garden', 'street', 'market', 'store', 'shop',
            'conference', 'meeting', 'campus', 'park', 'beach'
        ];
        return settingPatterns.some(pattern => prompt.includes(pattern));
    }

    /**
     * Fix prompt to improve topic relevance
     * @param {string} prompt - Original prompt
     * @param {Object} validation - Result from verifyTopicRelevance
     * @param {Object} topicKeywords - Extracted topic keywords
     * @returns {string} - Fixed prompt
     */
    fixPromptRelevance(prompt, validation, topicKeywords = null) {
        let fixed = prompt;
        
        console.log('🔧 Fixing prompt relevance...');
        
        // Fix 1: Inject missing topic keywords
        if (validation.missingKeywords && validation.missingKeywords.length > 0) {
            const toAdd = validation.missingKeywords.slice(0, 3).join(', ');
            // Add context about topic at the end
            if (fixed.endsWith('.')) {
                fixed = fixed.slice(0, -1) + `, related to ${toAdd}.`;
            } else {
                fixed = fixed + `, related to ${toAdd}`;
            }
            console.log(`   Added topic context: "${toAdd}"`);
        }
        
        // Fix 2: Add human subject if missing
        if (!validation.hasSubject) {
            const subjectToAdd = topicKeywords?.subjects?.[0] || 'relevant professionals';
            fixed = `${subjectToAdd} ` + fixed.charAt(0).toLowerCase() + fixed.slice(1);
            console.log(`   Added subject: "${subjectToAdd}"`);
        }
        
        // Fix 3: Add action if missing
        if (!validation.hasAction) {
            const actionToAdd = topicKeywords?.actions?.[0] || 'actively engaging';
            fixed = fixed.replace(/\.$/, `, ${actionToAdd}.`);
            console.log(`   Added action: "${actionToAdd}"`);
        }
        
        // Fix 4: Add setting if missing
        if (!validation.hasSetting) {
            fixed = fixed.replace(/\.$/, ' in an appropriate professional setting.');
            console.log('   Added setting context');
        }
        
        console.log('✅ Prompt fixed');
        return fixed;
    }

    /**
     * Validate prompt structure (length, forbidden terms, etc.)
     * @param {string} prompt - The prompt to validate
     * @param {string} targetModel - Target image model
     * @returns {Object} - Structural validation result
     */
    validatePromptStructure(prompt, targetModel = 'freepik') {
        const issues = [];
        
        // Check prompt length
        const minLength = targetModel === 'dalle' ? 30 : 50;
        const maxLength = 500;
        
        if (prompt.length < minLength) {
            issues.push({ 
                type: 'length', 
                severity: 'warning',
                message: `Prompt may be too short (${prompt.length} chars, min: ${minLength})` 
            });
        }
        
        if (prompt.length > maxLength) {
            issues.push({ 
                type: 'length', 
                severity: 'warning',
                message: `Prompt may be too long (${prompt.length} chars, max: ${maxLength})` 
            });
        }
        
        // Check for text-generating terms that could cause unwanted text in image
        const textRiskTerms = ['text', 'words', 'letters', 'sign', 'banner', 'label', 'caption'];
        for (const term of textRiskTerms) {
            if (prompt.toLowerCase().includes(term) && 
                !prompt.toLowerCase().includes(`no ${term}`) &&
                !prompt.toLowerCase().includes(`without ${term}`)) {
                issues.push({ 
                    type: 'text_risk', 
                    severity: 'warning',
                    message: `Contains "${term}" - may generate unwanted text in image` 
                });
            }
        }
        
        // Check for negative/unwanted imagery terms
        const negativeTriggers = ['ugly', 'scary', 'disturbing', 'pain', 'blood'];
        for (const term of negativeTriggers) {
            if (prompt.toLowerCase().includes(term) && 
                !prompt.toLowerCase().includes(`no ${term}`)) {
                issues.push({ 
                    type: 'negative_imagery', 
                    severity: 'error',
                    message: `Contains potentially negative term: "${term}"` 
                });
            }
        }
        
        return {
            valid: issues.filter(i => i.severity === 'error').length === 0,
            issues,
            prompt
        };
    }

    /**
     * Full validation: structure + relevance
     * @param {string} prompt - The prompt to validate
     * @param {string} topic - Original topic
     * @param {Array} keypoints - User keypoints
     * @param {Object} topicKeywords - Extracted topic keywords
     * @param {string} targetModel - Target model
     * @returns {Object} - Complete validation result
     */
    validateComplete(prompt, topic, keypoints = [], topicKeywords = null, targetModel = 'freepik') {
        const structureResult = this.validatePromptStructure(prompt, targetModel);
        const relevanceResult = this.verifyTopicRelevance(prompt, topic, keypoints);
        
        const needsFix = !structureResult.valid || !relevanceResult.isRelevant;
        
        let fixedPrompt = prompt;
        if (needsFix) {
            fixedPrompt = this.fixPromptRelevance(prompt, relevanceResult, topicKeywords);
        }
        
        return {
            isValid: structureResult.valid && relevanceResult.isRelevant,
            structure: structureResult,
            relevance: relevanceResult,
            needsFix,
            originalPrompt: prompt,
            fixedPrompt: needsFix ? fixedPrompt : null
        };
    }

    // ============================================================
    // IMAGE QUALITY VALIDATION (for generated images)
    // ============================================================

    /**
     * Validate an image URL is accessible and returns valid image data
     * @param {string} imageUrl - URL of the image to validate
     * @returns {Object} - { valid, size, type, error }
     */
    async validateImageUrl(imageUrl) {
        try {
            if (!imageUrl) {
                return { valid: false, error: 'No image URL provided' };
            }

            // Skip validation for base64 data URLs
            if (imageUrl.startsWith('data:image/')) {
                return this.validateBase64Image(imageUrl);
            }

            console.log(`🔍 Validating image URL: ${imageUrl.substring(0, 80)}...`);

            // Use HEAD request first (faster), fall back to GET if HEAD isn't supported (405)
            let contentType = '';
            let contentLength = 0;
            
            try {
                const headResponse = await axios.head(imageUrl, {
                    timeout: 10000,
                    validateStatus: (status) => status < 400
                });
                contentType = headResponse.headers['content-type'] || '';
                contentLength = parseInt(headResponse.headers['content-length'] || '0');
            } catch (headError) {
                // Some CDNs/servers don't support HEAD; fall back to GET with range header
                console.log(`⚠️ HEAD request failed (${headError.message}), falling back to GET...`);
                const getResponse = await axios.get(imageUrl, {
                    timeout: 15000,
                    responseType: 'arraybuffer',
                    headers: { 'Range': 'bytes=0-1023' }, // Only fetch first 1KB to check headers
                    validateStatus: (status) => status < 400 || status === 416 // 416 = Range Not Satisfiable
                });
                contentType = getResponse.headers['content-type'] || '';
                contentLength = parseInt(getResponse.headers['content-length'] || '0');
            }

            // Validate content type is an image
            if (!contentType.startsWith('image/')) {
                return {
                    valid: false,
                    error: `Invalid content type: ${contentType} (expected image/*)`,
                    contentType,
                    size: contentLength
                };
            }

            // Validate minimum size (10KB = 10240 bytes) - too small usually means broken/placeholder
            const minSize = 10240;
            if (contentLength > 0 && contentLength < minSize) {
                return {
                    valid: false,
                    error: `Image too small: ${contentLength} bytes (minimum: ${minSize} bytes)`,
                    contentType,
                    size: contentLength
                };
            }

            console.log(`✅ Image URL valid: ${contentType}, ${this.formatBytes(contentLength)}`);

            return {
                valid: true,
                contentType,
                size: contentLength,
                sizeFormatted: this.formatBytes(contentLength)
            };

        } catch (error) {
            console.error(`❌ Image URL validation failed: ${error.message}`);
            
            // Handle specific error types
            if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
                return { valid: false, error: 'Request timeout - image URL may be slow or unavailable' };
            }
            if (error.response?.status === 404) {
                return { valid: false, error: 'Image not found (404)' };
            }
            if (error.response?.status === 403) {
                return { valid: false, error: 'Access denied (403) - URL may require authentication' };
            }

            return { valid: false, error: error.message };
        }
    }

    /**
     * Validate a base64 image string
     * @param {string} base64Data - Base64 data URL
     * @returns {Object} - { valid, size, format }
     */
    validateBase64Image(base64Data) {
        try {
            if (!base64Data) {
                return { valid: false, error: 'No base64 data provided' };
            }

            // Check format
            const matches = base64Data.match(/^data:image\/([a-zA-Z+]+);base64,(.+)$/);
            if (!matches) {
                return { valid: false, error: 'Invalid base64 image format' };
            }

            const format = matches[1];
            const base64Content = matches[2];

            // Calculate decoded size
            const decodedSize = Math.ceil(base64Content.length * 0.75); // Base64 is ~33% larger

            // Validate minimum size (10KB)
            const minSize = 10240;
            if (decodedSize < minSize) {
                return {
                    valid: false,
                    error: `Image too small: ~${decodedSize} bytes (minimum: ${minSize} bytes)`,
                    format,
                    size: decodedSize
                };
            }

            console.log(`✅ Base64 image valid: ${format}, ~${this.formatBytes(decodedSize)}`);

            return {
                valid: true,
                format,
                size: decodedSize,
                sizeFormatted: this.formatBytes(decodedSize)
            };

        } catch (error) {
            return { valid: false, error: `Base64 validation error: ${error.message}` };
        }
    }

    /**
     * Validate all images in a generation result
     * @param {Object} imageResult - Result from image generation service
     * @returns {Object} - { allValid, results }
     */
    async validateGenerationResult(imageResult) {
        if (!imageResult || !imageResult.success) {
            return { allValid: false, error: 'No valid generation result' };
        }

        const results = [];
        
        // Validate generated images (usually base64)
        if (imageResult.generated && imageResult.generated.length > 0) {
            for (let i = 0; i < imageResult.generated.length; i++) {
                const url = imageResult.generated[i];
                const result = url.startsWith('data:') 
                    ? this.validateBase64Image(url)
                    : await this.validateImageUrl(url);
                results.push({ index: i, type: 'generated', ...result });
            }
        }

        // Validate original URLs (HTTP URLs for BannerBear)
        if (imageResult.originalUrls && imageResult.originalUrls.length > 0) {
            for (let i = 0; i < imageResult.originalUrls.length; i++) {
                const url = imageResult.originalUrls[i];
                const result = await this.validateImageUrl(url);
                results.push({ index: i, type: 'originalUrl', ...result });
            }
        }

        const allValid = results.every(r => r.valid);
        const invalidCount = results.filter(r => !r.valid).length;

        if (!allValid) {
            console.warn(`⚠️ Image validation: ${invalidCount}/${results.length} images failed validation`);
        } else {
            console.log(`✅ All ${results.length} images passed validation`);
        }

        return {
            allValid,
            totalImages: results.length,
            validCount: results.filter(r => r.valid).length,
            invalidCount,
            results
        };
    }

    /**
     * Format bytes to human-readable string
     */
    formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // ============================================================
    // GPT-4o VISION: Image Content Relevance Validation
    // ============================================================

    /**
     * Get OpenAI client for GPT-4o Vision
     */
    getOpenAIClient() {
        if (!this.openai && process.env.OPENAI_API_KEY) {
            this.openai = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }
        return this.openai;
    }

    /**
     * Validate if a generated image matches the intended topic using GPT-4o Vision
     * @param {string} imageUrl - URL or base64 of the generated image
     * @param {string} topic - The original topic the image should represent
     * @param {Array} keypoints - Optional keypoints that should be visible
     * @returns {Object} - { isRelevant, score, issues, suggestions, analysis }
     */
    async validateImageRelevance(imageUrl, topic, keypoints = []) {
        console.log('🔍 Validating image content relevance with GPT-4o Vision...');
        console.log('   Topic:', topic);
        
        const openai = this.getOpenAIClient();
        if (!openai) {
            console.warn('⚠️ OpenAI API not configured - skipping vision validation');
            return {
                isRelevant: true,
                score: 70,
                skipped: true,
                reason: 'OpenAI API not configured'
            };
        }

        try {
            const keypointsText = keypoints.length > 0 
                ? `\n\nThe image should also relate to these key points:\n- ${keypoints.join('\n- ')}`
                : '';

            const response = await openai.chat.completions.create({
                model: 'gpt-4o',
                messages: [
                    {
                        role: 'system',
                        content: `You are an image relevance validator for a professional content marketing system.
Your job is to analyze if a generated image appropriately represents the intended topic, regardless of the topic domain (healthcare, technology, finance, travel, food, pets, education, environment, or any other field).

Score the image on a scale of 0-100 based on:
- Topic Relevance (40%): Does the image visually represent the topic?
- Subject Appropriateness (30%): Are the people/objects appropriate for the topic?
- Setting Match (15%): Is the environment/setting appropriate?
- Professional Quality (15%): Does it look professional and suitable for marketing?

Respond ONLY with valid JSON in this exact format:
{
    "score": 0-100,
    "isRelevant": true/false (true if score >= 70),
    "topicMatch": "strong|moderate|weak|none",
    "mainSubject": "What is the main subject of the image",
    "detectedElements": ["element1", "element2"],
    "issues": ["issue1", "issue2"],
    "suggestions": ["suggestion1", "suggestion2"],
    "reasoning": "Brief explanation of the score"
}`
                    },
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'text',
                                text: `Analyze if this image properly represents the topic: "${topic}"${keypointsText}

Score the image and identify any issues with how well it matches the intended topic.`
                            },
                            {
                                type: 'image_url',
                                image_url: {
                                    url: imageUrl,
                                    detail: 'low' // Use low detail for faster/cheaper validation
                                }
                            }
                        ]
                    }
                ],
                max_tokens: 500,
                temperature: 0.3
            });

            const content = response.choices[0]?.message?.content;
            if (!content) {
                throw new Error('GPT-4o returned empty response');
            }

            // Parse JSON response
            let validation;
            try {
                const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || 
                                 content.match(/```\s*([\s\S]*?)\s*```/) ||
                                 [null, content];
                validation = JSON.parse(jsonMatch[1] || content);
            } catch (parseError) {
                console.error('Failed to parse GPT-4o validation response:', content);
                // Return a neutral result on parse failure
                return {
                    isRelevant: true,
                    score: 70,
                    parseError: true,
                    rawResponse: content
                };
            }

            console.log(`   Relevance Score: ${validation.score}/100 (${validation.isRelevant ? '✅ PASS' : '⚠️ LOW'})`);
            console.log(`   Topic Match: ${validation.topicMatch}`);
            console.log(`   Main Subject: ${validation.mainSubject}`);
            
            if (validation.issues && validation.issues.length > 0) {
                console.log(`   Issues: ${validation.issues.join(', ')}`);
            }

            return {
                isRelevant: validation.score >= 70,
                score: validation.score,
                topicMatch: validation.topicMatch,
                mainSubject: validation.mainSubject,
                detectedElements: validation.detectedElements || [],
                issues: validation.issues || [],
                suggestions: validation.suggestions || [],
                reasoning: validation.reasoning,
                validated: true
            };

        } catch (error) {
            console.error('❌ GPT-4o Vision validation failed:', error.message);
            
            // Return a permissive result on error (don't block generation)
            return {
                isRelevant: true,
                score: 70,
                error: error.message,
                validated: false
            };
        }
    }

    /**
     * Full image validation: URL check + content relevance
     * @param {Object} imageResult - Result from image generation service
     * @param {string} topic - The original topic
     * @param {Array} keypoints - Optional keypoints
     * @returns {Object} - Complete validation result
     */
    async validateImageComplete(imageResult, topic, keypoints = []) {
        // First validate image accessibility
        const accessValidation = await this.validateGenerationResult(imageResult);
        
        if (!accessValidation.allValid) {
            return {
                success: false,
                accessValidation,
                relevanceValidation: null,
                error: 'Image URL/data validation failed'
            };
        }

        // Get the best URL for vision validation (prefer HTTP URLs over base64)
        let imageUrl = null;
        if (imageResult.originalUrls && imageResult.originalUrls.length > 0) {
            imageUrl = imageResult.originalUrls[0];
        } else if (imageResult.generated && imageResult.generated.length > 0) {
            imageUrl = imageResult.generated[0];
        }

        if (!imageUrl) {
            return {
                success: false,
                accessValidation,
                relevanceValidation: null,
                error: 'No image URL available for validation'
            };
        }

        // Validate image content relevance with GPT-4o Vision
        const relevanceValidation = await this.validateImageRelevance(imageUrl, topic, keypoints);

        return {
            success: true,
            accessValidation,
            relevanceValidation,
            overallScore: relevanceValidation.score,
            isRelevant: relevanceValidation.isRelevant,
            issues: relevanceValidation.issues || []
        };
    }
}

module.exports = new ImageValidationService();

