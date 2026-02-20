const axios = require('axios');

class SocialBannerBearService {
    constructor() {
        // Social Media Bannerbear config from environment variables
        // Use SOCIAL MEDIA project API key specifically (different from blog project)
        // NOTE: No hardcoded fallbacks - must be configured in .env for production
        this.apiKey = process.env.BANNERBEAR_SOCIAL_PROJECT_API_KEY || process.env.BANNERBEAR_API_KEY;
        this.projectId = process.env.BANNERBEAR_SOCIAL_PROJECT_ID || process.env.BANNERBEAR_PROJECT_ID;
        this.defaultTemplateId = process.env.BANNERBEAR_SOCIAL_TEMPLATE_1;
        this.templateId = this.defaultTemplateId; // Current template, can be changed
        this.baseUrl = 'https://api.bannerbear.com/v2';
        
        // Cache for template field names to avoid repeated API calls
        this.templateFieldCache = {};
        
        // Load all available social templates
        this.availableTemplates = this.loadSocialTemplates();
        
        console.log('🔍 Social BannerBear Service Initialization:');
        console.log('Social Project API Key:', this.apiKey ? '✅ SET' : '❌ NOT SET');
        console.log('Social Project ID:', this.projectId ? '✅ SET' : '❌ NOT SET');
        console.log('Default Template ID:', this.defaultTemplateId ? '✅ SET' : '❌ NOT SET');
        console.log('Available Templates:', this.availableTemplates.length);
    }
    
    // Load social templates from environment variables
    loadSocialTemplates() {
        const templates = [];
        for (let i = 1; i <= 9; i++) {
            const id = process.env[`BANNERBEAR_SOCIAL_TEMPLATE_${i}`];
            const name = process.env[`BANNERBEAR_SOCIAL_TEMPLATE_${i}_NAME`];
            if (id) {
                templates.push({ id, name: name || `Social Template ${i}`, index: i });
            }
        }
        return templates;
    }
    
    // Get available templates for frontend
    getAvailableTemplates() {
        return this.availableTemplates;
    }
    
    // Set template for next generation
    setTemplateId(templateId) {
        this.templateId = templateId;
        console.log('Social template set to:', templateId);
        return this.templateId;
    }

    // Get template details to understand the correct field names
    // Uses caching to avoid repeated API calls for the same template
    async getTemplateDetails(templateId) {
        // Check cache first
        if (this.templateFieldCache[templateId]) {
            console.log('🔍 Using cached field names for template:', templateId);
            return this.templateFieldCache[templateId];
        }
        
        try {
            const url = `${this.baseUrl}/templates/${templateId}?project_id=${this.projectId}`;
            const headers = {
                "Authorization": `Bearer ${this.apiKey}`,
                "Content-Type": "application/json"
            };
            
            console.log('🔍 Fetching template details for:', templateId);
            const response = await axios.get(url, { headers });
            
            if (response.status === 200) {
                const templateData = response.data;
                
                // Use available_modifications (correct BannerBear API field)
                const modifications = templateData.available_modifications || templateData.modifications || [];
                // Detect field type by checking property existence (not mod.type)
                const textFields = modifications.filter(mod => 'text' in mod);
                const imageFields = modifications.filter(mod => 'image_url' in mod);
                
                console.log('🔍 Template', templateId, 'text fields:', textFields.map(f => f.name));
                console.log('🔍 Template', templateId, 'image fields:', imageFields.map(f => f.name));
                
                const result = {
                    textFields: textFields.map(f => f.name),
                    imageFields: imageFields.map(f => f.name),
                    modifications
                };
                
                // Cache the result
                this.templateFieldCache[templateId] = result;
                
                return result;
            }
        } catch (error) {
            console.error('Error getting template details:', error.response?.data || error.message);
            // Return default field names as fallback
            return {
                textFields: ['text_container_8', 'text', 'title'],
                imageFields: ['image', 'Image', 'background'],
                modifications: []
            };
        }
    }
    
    // Find the best matching field name from available fields
    findBestFieldName(availableFields, preferredNames) {
        // Try each preferred name in order
        for (const preferred of preferredNames) {
            const match = availableFields.find(f => f.toLowerCase() === preferred.toLowerCase());
            if (match) return match;
        }
        // If no exact match, return the first available field
        return availableFields[0] || null;
    }

    // Direct translation of your Python script for social media templates
    async createSocialTemplate(imageUrl, textElements, platform = null) {
        try {
            console.log(`🎨 Creating BannerBear template for ${platform || 'social media'}`);
            console.log('🔍 Selected Template ID:', this.templateId);
            console.log('🔍 Image URL:', imageUrl ? imageUrl.substring(0, 80) + '...' : 'null');
            console.log('🔍 Text from form:', textElements.text1 || 'No text provided');
            
            // DYNAMICALLY fetch template field names instead of hardcoding
            const templateDetails = await this.getTemplateDetails(this.templateId);
            
            // Find the best matching field names
            const imageFieldName = this.findBestFieldName(
                templateDetails.imageFields, 
                ['image', 'Image', 'background', 'photo', 'picture', 'img']
            );
            const textFieldName = this.findBestFieldName(
                templateDetails.textFields, 
                ['text_container_8', 'text', 'title', 'headline', 'Text 1', 'caption']
            );
            
            console.log('🔍 Using dynamic field names:');
            console.log('   - Image field:', imageFieldName);
            console.log('   - Text field:', textFieldName);
            
            // Use the text directly from the form (no modification)
            const textValue = textElements.text1 || "You can change this text";
            
            // Build modifications array
            const modifications = [];
            
            // Add image modification only if we have a valid field and URL
            if (imageFieldName && imageUrl) {
                modifications.push({
                    "name": imageFieldName,
                    "image_url": imageUrl
                });
            } else {
                console.log('⚠️ Skipping image modification:', { imageFieldName, hasImageUrl: !!imageUrl });
            }
            
            // Add text modification only if we have a valid field
            if (textFieldName) {
                modifications.push({
                    "name": textFieldName,
                    "text": textValue,
                    "color": null,
                    "background": null
                });
            } else {
                console.log('⚠️ Skipping text modification: no text field found');
            }
            
            // Create image - direct translation from Python
            const url = `${this.baseUrl}/images?project_id=${this.projectId}`;

            const payload = {
                template: this.templateId,
                modifications: modifications,
                webhook_url: null,
                transparent: false,
                metadata: null
            };

            const headers = {
                "Authorization": `Bearer ${this.apiKey}`,
                "Content-Type": "application/json"
            };

            console.log('🚀 Creating template with:');
            console.log('   - Template ID:', this.templateId);
            console.log('   - Image URL:', imageUrl ? imageUrl.substring(0, 60) + '...' : 'null');
            console.log('   - Text Value:', textValue);
            console.log('🔍 Full payload:', JSON.stringify(payload, null, 2));
            
            console.log('🔍 About to send request to BannerBear...');
            console.log('🔍 Request URL:', url);
            console.log('🔍 Request Headers:', JSON.stringify(headers, null, 2));
            // Don't log full payload as it may contain large base64 images
            console.log('🔍 Request Payload (truncated):', JSON.stringify({
                template: payload.template,
                modifications: payload.modifications.map(m => ({
                    name: m.name,
                    text: m.text,
                    image_url: m.image_url ? `${m.image_url.substring(0, 50)}...` : undefined
                }))
            }, null, 2));

            // Add timeout of 60 seconds for BannerBear request
            const response = await axios.post(url, payload, { 
                headers,
                timeout: 60000 // 60 second timeout
            });
            
            console.log('🔍 BannerBear Response Status:', response.status);
            console.log('🔍 BannerBear Response Data:', JSON.stringify(response.data, null, 2));

            if (response.status === 200 || response.status === 202) {
                const data = response.data;
                const uid = data.uid;
                console.log(`\n⏳ Social Media template creation started (UID: ${uid}). Waiting for it to render...`);

                // Poll status - with max retries to prevent infinite loops
                const statusUrl = `${this.baseUrl}/images/${uid}?project_id=${this.projectId}`;
                const maxRetries = 30; // Max 30 retries * 3 seconds = 90 seconds max wait
                let retryCount = 0;
                
                while (retryCount < maxRetries) {
                    retryCount++;
                    await this.sleep(3000); // time.sleep(3) equivalent
                    const statusResponse = await axios.get(statusUrl, { 
                        headers,
                        timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 30000 // 30 second timeout for status check
                    });
                    
                    if (statusResponse.status === 200) {
                        const statusData = statusResponse.data;
                        if (statusData.image_url) {
                            console.log(`\n✅ Social Media template is ready${platform ? ` for ${platform}` : ''}!`);
                            console.log("🔗 JPG URL:", statusData.image_url_jpg);
                            console.log("🔗 PNG URL:", statusData.image_url_png);
                            
                            return {
                                success: true,
                                uid: statusData.uid,
                                status: 'completed',
                                imageUrl: statusData.image_url,
                                imageUrlJpg: statusData.image_url_jpg,
                                imageUrlPng: statusData.image_url_png,
                                downloadUrl: statusData.image_url_png || statusData.image_url,
                                templateId: this.templateId,
                                platform: platform,
                                createdAt: statusData.created_at
                            };
                        } else {
                            console.log(`⏳ Social Media template still rendering${platform ? ` for ${platform}` : ''}... Checking again in 3s.`);
                        }
                    } else {
                        console.log(`\n❌ Failed to fetch social media template status${platform ? ` for ${platform}` : ''}.`);
                        console.log(statusResponse.data);
                        throw new Error(`Failed to fetch status: ${statusResponse.status}`);
                    }
                }
                
                // If we get here, max retries exceeded
                console.error(`❌ Template generation timed out after ${maxRetries * 3} seconds`);
                throw new Error(`Template generation timed out. Please try again with a smaller image.`);
            } else {
                console.log(`\n❌ Error occurred during social media template creation${platform ? ` for ${platform}` : ''}:`);
                console.log(response.status, response.data);
                throw new Error(`Social media template creation failed: ${response.status} ${response.data}`);
            }

        } catch (error) {
            console.error(`❌ Social Media BannerBear template creation error${platform ? ` for ${platform}` : ''}:`);
            console.error('🔍 Error Message:', error.message);
            if (error.response) {
                console.error('🔍 Error Status:', error.response.status);
                console.error('🔍 Error Data:', JSON.stringify(error.response.data, null, 2));
                console.error('🔍 Error Headers:', error.response.headers);
            }
            console.error('🔍 Request that caused error:');
            console.error('   Template ID:', this.templateId);
            console.error('   Image URL:', imageUrl ? imageUrl.substring(0, 100) + '...' : 'null');
            console.error('   Text Elements:', JSON.stringify(textElements, null, 2));
            throw error;
        }
    }

    // Enhance text elements for better visibility in templates
    enhanceTextForVisibility(textElements) {
        const enhanced = {};
        
        // Preserve original text with minimal enhancement for social media
        if (textElements.text1) {
            enhanced.text1 = textElements.text1; // Use original text without modification
        }
        
        if (textElements.text2) {
            enhanced.text2 = textElements.text2; // Use original text without modification
        }
        
        if (textElements.iconText1) {
            enhanced.iconText1 = textElements.iconText1; // Use original text without modification
        }
        
        if (textElements.iconText2) {
            enhanced.iconText2 = textElements.iconText2; // Use original text without modification
        }
        
        if (textElements.iconText3) {
            enhanced.iconText3 = textElements.iconText3; // Use original text without modification
        }
        
        return enhanced;
    }

    // Create a new high contrast template with better text styling for improved visibility
    async createHighContrastTemplate(imageUrl, textElements, platform = null) {
        try {
            console.log(`🎨 Creating BannerBear template for ${platform || 'social media'}`);
            console.log(`🔍 Selected Template ID:`, this.templateId);
            console.log(`🔍 Image URL:`, imageUrl ? imageUrl.substring(0, 80) + '...' : 'null');
            console.log(`🔍 Text from form:`, textElements.text1 || 'No text provided');
            
            // DYNAMICALLY fetch template field names instead of hardcoding
            const templateDetails = await this.getTemplateDetails(this.templateId);
            
            // Find the best matching field names for this specific template
            const imageFieldName = this.findBestFieldName(
                templateDetails.imageFields, 
                ['image', 'Image', 'background', 'photo', 'picture', 'img']
            );
            const textFieldName = this.findBestFieldName(
                templateDetails.textFields, 
                ['text_container_8', 'text', 'title', 'headline', 'Text 1', 'caption']
            );
            
            console.log('🔍 Template', this.templateId, 'using dynamic field names:');
            console.log('   - Image field:', imageFieldName, '(available:', templateDetails.imageFields.join(', '), ')');
            console.log('   - Text field:', textFieldName, '(available:', templateDetails.textFields.join(', '), ')');
            
            // Use the text directly from the form (no modification)
            const textValue = textElements.text1 || "You can change this text";
            
            // Build modifications array dynamically
            const modifications = [];
            
            // Add image modification only if we have a valid field and URL
            if (imageFieldName && imageUrl) {
                modifications.push({
                    "name": imageFieldName,
                    "image_url": imageUrl
                });
                console.log('✅ Added image modification:', imageFieldName);
            } else {
                console.log('⚠️ Skipping image modification:', { 
                    imageFieldName, 
                    hasImageUrl: !!imageUrl,
                    availableFields: templateDetails.imageFields 
                });
            }
            
            // Add text modification only if we have a valid field
            if (textFieldName) {
                modifications.push({
                    "name": textFieldName,
                    "text": textValue,
                    "color": null,
                    "background": null
                });
                console.log('✅ Added text modification:', textFieldName);
            } else {
                console.log('⚠️ Skipping text modification: no matching text field found in:', templateDetails.textFields);
            }
            
            const url = `${this.baseUrl}/images?project_id=${this.projectId}`;

            const payload = {
                template: this.templateId,
                modifications: modifications,
                webhook_url: null,
                transparent: false,
                metadata: null
            };
            
            console.log('🚀 Creating template with:');
            console.log('   - Template ID:', this.templateId);
            console.log('   - Image URL:', imageUrl ? imageUrl.substring(0, 60) + '...' : 'null');
            console.log('   - Text Value:', textValue);

            const headers = {
                "Authorization": `Bearer ${this.apiKey}`,
                "Content-Type": "application/json"
            };

            console.log(`Creating High Contrast Social Media BannerBear template${platform ? ` for ${platform}` : ''}:`, JSON.stringify(payload, null, 2));

            const response = await axios.post(url, payload, { headers });

            if (response.status === 200 || response.status === 202) {
                const data = response.data;
                const uid = data.uid;
                console.log(`\n⏳ High Contrast Social Media template creation started (UID: ${uid}). Waiting for it to render...`);

                // Poll status
                const statusUrl = `${this.baseUrl}/images/${uid}?project_id=${this.projectId}`;
                while (true) {
                    await this.sleep(3000);
                    const statusResponse = await axios.get(statusUrl, { headers });
                    
                    if (statusResponse.status === 200) {
                        const statusData = statusResponse.data;
                        if (statusData.image_url) {
                            console.log(`\n✅ High Contrast Social Media template is ready${platform ? ` for ${platform}` : ''}!`);
                            console.log("🔗 JPG URL:", statusData.image_url_jpg);
                            console.log("🔗 PNG URL:", statusData.image_url_png);
                            
                            return {
                                success: true,
                                uid: statusData.uid,
                                status: 'completed',
                                imageUrl: statusData.image_url,
                                imageUrlJpg: statusData.image_url_jpg,
                                imageUrlPng: statusData.image_url_png,
                                downloadUrl: statusData.image_url_png || statusData.image_url,
                                templateId: this.templateId,
                                platform: platform,
                                createdAt: statusData.created_at,
                                type: 'high-contrast'
                            };
                        } else {
                            console.log(`⏳ High Contrast Social Media template still rendering${platform ? ` for ${platform}` : ''}... Checking again in 3s.`);
                        }
                    } else {
                        console.log(`\n❌ Failed to fetch high contrast social media template status${platform ? ` for ${platform}` : ''}.`);
                        console.log(statusResponse.data);
                        throw new Error(`Failed to fetch status: ${statusResponse.status}`);
                    }
                }
            } else {
                console.log(`\n❌ Error occurred during high contrast social media template creation${platform ? ` for ${platform}` : ''}:`);
                console.log(response.status, response.data);
                throw new Error(`High contrast social media template creation failed: ${response.status} ${response.data}`);
            }

        } catch (error) {
            console.error(`High Contrast Social Media BannerBear template creation error${platform ? ` for ${platform}` : ''}:`, error.message);
            if (error.response) {
                console.error('Error response:', error.response.status, error.response.data);
            }
            throw error;
        }
    }

    // Create high contrast text elements for better visibility
    createHighContrastText(textElements) {
        console.log('🔍 Social Media createHighContrastText received:', JSON.stringify(textElements, null, 2));
        
        const enhanced = {};
        
        // Create high contrast text with better visibility
        if (textElements.text1) {
            // Use uppercase and add emphasis for main headline
            enhanced.text1 = ` ${textElements.text1.toUpperCase()} `;
            console.log('✅ Enhanced text1:', enhanced.text1);
        }
        
        if (textElements.text2) {
            // Add bullet point and emphasis for subtitle
            enhanced.text2 = ` ${textElements.text2}`;
            console.log('✅ Enhanced text2:', enhanced.text2);
        } else {
            console.log('⚠️ text2 is missing or empty:', textElements.text2);
        }
        
        // Process icon text fields for high contrast
        if (textElements.iconText1) {
            enhanced.iconText1 = textElements.iconText1;
        }
        
        if (textElements.iconText2) {
            enhanced.iconText2 = textElements.iconText2;
        }
        
        if (textElements.iconText3) {
            enhanced.iconText3 = textElements.iconText3;
        }
        
        return enhanced;
    }

    // Sleep function equivalent to Python's time.sleep()
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Create templates for multiple social media platforms
    async createMultipleSocialTemplates(socialImages, textElements) {
        try {
            console.log(`Creating ${socialImages.length} social media BannerBear templates...`);
            console.log('🔍 Input socialImages structure:', JSON.stringify(socialImages, null, 2));
            console.log('🔍 Current template ID for all templates:', this.templateId);
            const templates = [];
            
            // Process images sequentially to avoid overwhelming the API
            for (let i = 0; i < socialImages.length; i++) {
                const imageData = socialImages[i];
                console.log(`\n🔍 Processing image ${i + 1}/${socialImages.length} for platform: ${imageData.platform}`);
                
                // Get image URL - ✅ CRITICAL: BannerBear REQUIRES HTTP URLs (not base64)
                // Priority: originalUrls (HTTP) > generated (if HTTP) > placeholder
                let imageUrl = null;
                if (imageData.image) {
                    console.log(`🔍 ${imageData.platform} image data:`, {
                        hasOriginalUrls: !!imageData.image.originalUrls,
                        originalUrlsCount: imageData.image.originalUrls?.length || 0,
                        hasGenerated: !!imageData.image.generated,
                        generatedCount: imageData.image.generated?.length || 0,
                        firstGeneratedType: imageData.image.generated?.[0]?.substring(0, 20)
                    });
                    
                    if (imageData.image.originalUrls && imageData.image.originalUrls[0]) {
                        // ✅ BEST CASE: Use original HTTP URL from Freepik/Gemini
                        imageUrl = imageData.image.originalUrls[0];
                        console.log(`✅ ${imageData.platform}: Using original HTTP URL`);
                        console.log(`   URL: ${imageUrl.substring(0, 80)}...`);
                    } else if (imageData.image.generated && imageData.image.generated[0]) {
                        const genUrl = imageData.image.generated[0];
                        if (genUrl.startsWith('http')) {
                            imageUrl = genUrl;
                            console.log(`✅ ${imageData.platform}: Using generated HTTP URL`);
                            console.log(`   URL: ${imageUrl.substring(0, 80)}...`);
                        } else {
                            // ❌ Base64 URL detected - BannerBear cannot use this
                            console.log(`❌ ${imageData.platform}: Generated image is base64 (BannerBear needs HTTP URLs)`);
                            console.log(`   Using placeholder instead`);
                            imageUrl = process.env.PLACEHOLDER_IMAGE_SOCIAL || 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=1600&h=900&fit=crop';
                        }
                    }
                }
                
                if (!imageUrl) {
                    console.log(`❌ ${imageData.platform}: No valid image URL found`);
                    templates.push({
                        platform: imageData.platform,
                        success: false,
                        error: 'No valid image URL'
                    });
                    continue;
                }

                try {
                    console.log(`Creating high contrast template for ${imageData.platform}...`);
                    console.log(`🔍 Using image URL for ${imageData.platform}:`, imageUrl.substring(0, 50) + '...');
                    console.log(`🔍 Image URL length for ${imageData.platform}:`, imageUrl.length);
                    console.log(`🔍 Image URL starts with for ${imageData.platform}:`, imageUrl.substring(0, 50));
                    console.log(`🔍 Text elements for ${imageData.platform}:`, JSON.stringify(textElements, null, 2));
                    console.log(`🔍 Current template ID for ${imageData.platform}:`, this.templateId);
                    console.log(`🔍 About to call createHighContrastTemplate for ${imageData.platform} with:`);
                    console.log(`   - Image URL: ${imageUrl.substring(0, 50)}...`);
                    console.log(`   - Template ID: ${this.templateId}`);
                    console.log(`   - Platform: ${imageData.platform}`);
                    // Use high contrast template for better text visibility
                    const templateResult = await this.createHighContrastTemplate(
                        imageUrl, 
                        textElements,
                        imageData.platform
                    );
                    
                    templates.push({
                        platform: imageData.platform,
                        success: true,
                        uid: templateResult.uid,
                        imageUrl: templateResult.imageUrl,
                        imageUrlJpg: templateResult.imageUrlJpg,
                        imageUrlPng: templateResult.imageUrlPng,
                        downloadUrl: templateResult.downloadUrl,
                        type: 'high-contrast'
                    });
                } catch (error) {
                    console.error(`Error creating high contrast template for ${imageData.platform}:`, error.message);
                    templates.push({
                        platform: imageData.platform,
                        success: false,
                        error: error.message
                    });
                }
            }
            
            return {
                success: true,
                templates: templates,
                summary: {
                    total: templates.length,
                    successful: templates.filter(t => t.success).length,
                    failed: templates.filter(t => !t.success).length
                }
            };

        } catch (error) {
            console.error('Multiple social templates error:', error.message);
            throw error;
        }
    }

    // Get service configuration
    getServiceInfo() {
        return {
            service: 'Social Media BannerBear',
            apiKey: this.apiKey.substring(0, 10) + '...',
            projectId: this.projectId,
            templateId: this.templateId,
            supportedElements: ['Text 1', 'Text 2'],
            templateType: 'social'
        };
    }
}

module.exports = new SocialBannerBearService();