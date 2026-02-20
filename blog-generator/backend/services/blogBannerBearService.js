const axios = require('axios');

class BlogBannerBearService {
    constructor() {
        // Blog Bannerbear config from environment variables
        // Use BLOG project API key specifically (different from social media project)
        // NOTE: No hardcoded fallbacks - must be configured in .env for production
        this.apiKey = process.env.BANNERBEAR_BLOG_PROJECT_API_KEY;
        this.projectId = process.env.BANNERBEAR_BLOG_PROJECT_ID;
        this.defaultTemplateId = process.env.BANNERBEAR_BLOG_TEMPLATE_1;
        this.templateId = this.defaultTemplateId; // Current template, can be changed
        this.baseUrl = 'https://api.bannerbear.com/v2';
        
        // Cache for template field names to avoid repeated API calls
        this.templateFieldCache = {};
        
        // Load all available blog templates
        this.availableTemplates = this.loadBlogTemplates();
        
        console.log('🔍 Blog BannerBear Service Initialization:');
        console.log('Blog Project API Key:', this.apiKey ? '✅ SET' : '❌ NOT SET');
        console.log('Blog Project ID:', this.projectId ? '✅ SET' : '❌ NOT SET');
        console.log('Default Template ID:', this.defaultTemplateId ? '✅ SET' : '❌ NOT SET');
        console.log('Available Templates:', this.availableTemplates.length);
    }
    
    // Get template details to understand the correct field names
    async getTemplateDetails(templateId) {
        // Check cache first
        if (this.templateFieldCache[templateId]) {
            console.log('🔍 Using cached field names for blog template:', templateId);
            return this.templateFieldCache[templateId];
        }
        
        try {
            const url = `${this.baseUrl}/templates/${templateId}?project_id=${this.projectId}`;
            const headers = {
                "Authorization": `Bearer ${this.apiKey}`,
                "Content-Type": "application/json"
            };
            
            console.log('🔍 Fetching blog template details for:', templateId);
            const response = await axios.get(url, { headers });
            
            if (response.status === 200) {
                const templateData = response.data;
                // Use available_modifications (correct BannerBear API field)
                const modifications = templateData.available_modifications || templateData.modifications || [];
                // Detect field type by checking property existence (not mod.type)
                const textFields = modifications.filter(mod => 'text' in mod);
                const imageFields = modifications.filter(mod => 'image_url' in mod);
                
                console.log('🔍 Blog template', templateId, 'text fields:', textFields.map(f => f.name));
                console.log('🔍 Blog template', templateId, 'image fields:', imageFields.map(f => f.name));
                
                const result = {
                    textFields: textFields.map(f => f.name),
                    imageFields: imageFields.map(f => f.name),
                    modifications
                };
                
                this.templateFieldCache[templateId] = result;
                return result;
            }
        } catch (error) {
            console.error('Error getting blog template details:', error.response?.data || error.message);
            return {
                textFields: ['Text 1', 'Text 2', 'SubHeading 1', 'SubHeading 2', 'SubHeading 3', 'SubHeading 4'],
                imageFields: ['image', 'Image', 'background'],
                modifications: []
            };
        }
    }
    
    // Find the best matching field name from available fields
    findBestFieldName(availableFields, preferredNames) {
        for (const preferred of preferredNames) {
            const match = availableFields.find(f => f.toLowerCase() === preferred.toLowerCase());
            if (match) return match;
        }
        return availableFields[0] || null;
    }
    
    // Load blog templates from environment variables (same as social service)
    loadBlogTemplates() {
        const templates = [];
        for (let i = 1; i <= 5; i++) {
            const id = process.env[`BANNERBEAR_BLOG_TEMPLATE_${i}`];
            const name = process.env[`BANNERBEAR_BLOG_TEMPLATE_${i}_NAME`];
            if (id) {
                templates.push({ id, name: name || `Blog Template ${i}`, index: i });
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
        console.log('Blog template set to:', templateId);
        return this.templateId;
    }

    // Updated to use new API format with 4 subheadings
    async createBlogTemplate(imageUrl, textElements) {
        try {
            console.log('🎨 Creating Blog BannerBear template');
            console.log('🔍 Selected Template ID:', this.templateId);
            console.log('🔍 Image URL:', imageUrl ? imageUrl.substring(0, 80) + '...' : 'null');
            console.log('🔍 Text from form:', textElements);
            
            // DYNAMICALLY fetch template field names for the image field
            const templateDetails = await this.getTemplateDetails(this.templateId);
            const imageFieldName = this.findBestFieldName(
                templateDetails.imageFields, 
                ['image', 'Image', 'background', 'photo', 'picture', 'img']
            );
            
            console.log('🔍 Blog template using image field:', imageFieldName, '(available:', templateDetails.imageFields.join(', '), ')');
            
            // Build modifications array
            const modifications = [];
            
            // Add image modification only if we have a valid field and URL
            if (imageFieldName && imageUrl) {
                modifications.push({
                    "name": imageFieldName,
                    "image_url": imageUrl
                });
                console.log('✅ Added image modification:', imageFieldName);
            } else {
                console.log('⚠️ Skipping image modification:', { imageFieldName, hasImageUrl: !!imageUrl });
            }
            
            // Add text modifications
            modifications.push(
                {
                    "name": "Text 1",
                    "text": textElements.text1 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "Text 2",
                    "text": textElements.text2 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 1",
                    "text": textElements.iconText1 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 2",
                    "text": textElements.iconText2 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 3",
                    "text": textElements.iconText3 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 4",
                    "text": textElements.iconText4 || "You can change this text",
                    "color": null,
                    "background": null
                }
            );
            
            // Create image - using new API format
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
            console.log('   - Text 1:', textElements.text1 || 'No text provided');
            console.log('   - Text 2:', textElements.text2 || 'No text provided');
            console.log('   - SubHeading 1:', textElements.iconText1 || 'No text provided');
            console.log('   - SubHeading 2:', textElements.iconText2 || 'No text provided');
            console.log('   - SubHeading 3:', textElements.iconText3 || 'No text provided');
            console.log('   - SubHeading 4:', textElements.iconText4 || 'No text provided');
            // Don't log full payload as it may contain large base64 images
            console.log('🔍 Payload (truncated):', JSON.stringify({
                template: payload.template,
                modifications: payload.modifications.map(m => ({
                    name: m.name,
                    text: m.text,
                    image_url: m.image_url ? `${m.image_url.substring(0, 50)}...` : undefined
                }))
            }, null, 2));

            const response = await axios.post(url, payload, { 
                headers,
                timeout: 60000 // 60 second timeout
            });

            if (response.status === 200 || response.status === 202) {
                const data = response.data;
                const uid = data.uid;
                console.log(`\n⏳ Blog template creation started (UID: ${uid}). Waiting for it to render...`);

                // Poll status with max retries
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
                            console.log("\n✅ Blog template is ready!");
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
                                createdAt: statusData.created_at
                            };
                        } else {
                            console.log("⏳ Blog template still rendering... Checking again in 3s.");
                        }
                    } else {
                        console.log("\n❌ Failed to fetch image status.");
                        console.log(statusResponse.data);
                        throw new Error(`Failed to fetch status: ${statusResponse.status}`);
                    }
                }
                
                // If we get here, max retries exceeded
                console.error(`❌ Template generation timed out after ${maxRetries * 3} seconds`);
                throw new Error(`Template generation timed out. Please try again with a smaller image.`);
            } else {
                console.log("\n❌ Error occurred during blog template creation:");
                console.log(response.status, response.data);
                throw new Error(`Image creation failed: ${response.status} ${response.data}`);
            }

        } catch (error) {
            console.error('BannerBear template creation error:', error.message);
            if (error.response) {
                console.error('Error response:', error.response.status, error.response.data);
            }
            throw error;
        }
    }

    // Enhance text elements for better visibility in templates
    enhanceTextForVisibility(textElements) {
        const enhanced = {};
        
        // Preserve original text with minimal enhancement for blog templates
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
        
        if (textElements.iconText4) {
            enhanced.iconText4 = textElements.iconText4; // Use original text without modification
        }
        
        return enhanced;
    }

    // Create a new template with better text styling for improved visibility
    async createHighContrastTemplate(imageUrl, textElements) {
        try {
            console.log('🎨 Creating Blog High Contrast template');
            console.log('🔍 Selected Template ID:', this.templateId);
            console.log('🔍 Image URL:', imageUrl ? imageUrl.substring(0, 80) + '...' : 'null');
            console.log('🔍 Text from form:', textElements);
            
            // DYNAMICALLY fetch template field names for the image field
            const templateDetails = await this.getTemplateDetails(this.templateId);
            const imageFieldName = this.findBestFieldName(
                templateDetails.imageFields, 
                ['image', 'Image', 'background', 'photo', 'picture', 'img']
            );
            
            console.log('🔍 Blog High Contrast using image field:', imageFieldName, '(available:', templateDetails.imageFields.join(', '), ')');
            
            // Build modifications array
            const modifications = [];
            
            // Add image modification only if we have a valid field and URL
            if (imageFieldName && imageUrl) {
                modifications.push({
                    "name": imageFieldName,
                    "image_url": imageUrl
                });
                console.log('✅ Added image modification:', imageFieldName);
            } else {
                console.log('⚠️ Skipping image modification:', { imageFieldName, hasImageUrl: !!imageUrl });
            }
            
            // Add text modifications
            modifications.push(
                {
                    "name": "Text 1",
                    "text": textElements.text1 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "Text 2",
                    "text": textElements.text2 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 1",
                    "text": textElements.iconText1 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 2",
                    "text": textElements.iconText2 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 3",
                    "text": textElements.iconText3 || "You can change this text",
                    "color": null,
                    "background": null
                },
                {
                    "name": "SubHeading 4",
                    "text": textElements.iconText4 || "You can change this text",
                    "color": null,
                    "background": null
                }
            );
            
            // Use the same format as createBlogTemplate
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
            console.log('   - Text 1:', textElements.text1 || 'No text provided');
            console.log('   - Text 2:', textElements.text2 || 'No text provided');
            console.log('   - SubHeading 1:', textElements.iconText1 || 'No text provided');
            console.log('   - SubHeading 2:', textElements.iconText2 || 'No text provided');
            console.log('   - SubHeading 3:', textElements.iconText3 || 'No text provided');
            console.log('   - SubHeading 4:', textElements.iconText4 || 'No text provided');
            // Don't log full payload as it may contain large base64 images
            console.log('🔍 Payload (truncated):', JSON.stringify({
                template: payload.template,
                modifications: payload.modifications.map(m => ({
                    name: m.name,
                    text: m.text,
                    image_url: m.image_url ? `${m.image_url.substring(0, 50)}...` : undefined
                }))
            }, null, 2));

            const response = await axios.post(url, payload, { 
                headers,
                timeout: 60000 // 60 second timeout
            });

            if (response.status === 200 || response.status === 202) {
                const data = response.data;
                const uid = data.uid;
                console.log(`\n⏳ High Contrast template creation started (UID: ${uid}). Waiting for it to render...`);

                // Poll status with max retries
                const statusUrl = `${this.baseUrl}/images/${uid}?project_id=${this.projectId}`;
                const maxRetries = 30; // Max 30 retries * 3 seconds = 90 seconds max wait
                let retryCount = 0;
                
                while (retryCount < maxRetries) {
                    retryCount++;
                    await this.sleep(3000);
                    const statusResponse = await axios.get(statusUrl, { 
                        headers,
                        timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 30000 // 30 second timeout for status check
                    });
                    
                    if (statusResponse.status === 200) {
                        const statusData = statusResponse.data;
                        if (statusData.image_url) {
                            console.log("\n✅ High Contrast template is ready!");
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
                                createdAt: statusData.created_at,
                                type: 'high-contrast'
                            };
                        } else {
                            console.log("⏳ High Contrast template still rendering... Checking again in 3s.");
                        }
                    } else {
                        console.log("\n❌ Failed to fetch high contrast template status.");
                        console.log(statusResponse.data);
                        throw new Error(`Failed to fetch status: ${statusResponse.status}`);
                    }
                }
                
                // If we get here, max retries exceeded
                console.error(`❌ High Contrast template generation timed out after ${maxRetries * 3} seconds`);
                throw new Error(`Template generation timed out. Please try again with a smaller image.`);
            } else {
                console.log("\n❌ Error occurred during high contrast template creation:");
                console.log(response.status, response.data);
                throw new Error(`High contrast template creation failed: ${response.status} ${response.data}`);
            }

        } catch (error) {
            console.error('High Contrast BannerBear template creation error:', error.message);
            if (error.response) {
                console.error('Error response:', error.response.status, error.response.data);
            }
            throw error;
        }
    }

    // Create high contrast text elements for better visibility
    createHighContrastText(textElements) {
        const enhanced = {};
        
        // Create high contrast text with better visibility
        if (textElements.text1) {
            // Use uppercase and add emphasis for main headline
            enhanced.text1 = `${textElements.text1.toUpperCase()}`;
        }
        
        if (textElements.text2) {
            // Add bullet point and emphasis for subtitle
            enhanced.text2 = ` ${textElements.text2}`;
        }
        
        if (textElements.iconText1) {
            // Add emphasis for features (no emoji - causes BannerBear issues)
            enhanced.iconText1 = textElements.iconText1.toUpperCase();
        }
        
        if (textElements.iconText2) {
            enhanced.iconText2 = textElements.iconText2.toUpperCase();
        }
        
        if (textElements.iconText3) {
            enhanced.iconText3 = textElements.iconText3.toUpperCase();
        }
        
        if (textElements.iconText4) {
            enhanced.iconText4 = textElements.iconText4.toUpperCase();
        }
        
        return enhanced;
    }

    // Sleep function equivalent to Python's time.sleep()
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async createMultipleSocialTemplates(socialImages, textElements) {
        try {
            const templates = [];
            
            // Process images sequentially to avoid overwhelming the API
            for (const imageData of socialImages) {
                if (!imageData.image || !imageData.image.generated || !imageData.image.generated[0]) {
                    templates.push({
                        platform: imageData.platform,
                        success: false,
                        error: 'No valid image URL'
                    });
                    continue;
                }

                try {
                    console.log(`Creating template for ${imageData.platform}...`);
                    const templateResult = await this.createBlogTemplate(
                        imageData.image.generated[0], 
                        textElements
                    );
                    
                    templates.push({
                        platform: imageData.platform,
                        success: true,
                        uid: templateResult.uid,
                        imageUrl: templateResult.imageUrl,
                        imageUrlJpg: templateResult.imageUrlJpg,
                        imageUrlPng: templateResult.imageUrlPng,
                        downloadUrl: templateResult.downloadUrl
                    });
                } catch (error) {
                    console.error(`Error creating template for ${imageData.platform}:`, error.message);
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


    async getTemplateInfo() {
        try {
            const url = `${this.baseUrl}/templates/${this.templateId}?project_id=${this.projectId}`;
            const response = await axios.get(url, {
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`
                },
                timeout: 10000
            });

            return {
                success: true,
                data: response.data,
                available_modifications: response.data.available_modifications || []
            };

        } catch (error) {
            console.error('Error getting template info:', error.message);
            if (error.response) {
                console.error('Template error status:', error.response.status);
                console.error('Template error data:', error.response.data);
                
                switch (error.response.status) {
                    case 404:
                        throw new Error(`Template ${this.templateId} not found - check template ID or ensure it exists in your project`);
                    case 401:
                        throw new Error('BannerBear authentication failed - check API key');
                    case 403:
                        throw new Error('Access denied to template - check permissions');
                    default:
                        throw new Error(`Template validation error: ${error.response.status}`);
                }
            }
            throw error;
        }
    }

    async getTemplateStatus(uid) {
        try {
            const url = `${this.baseUrl}/images/${uid}?project_id=${this.projectId}`;
            const response = await axios.get(url, {
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`
                },
                timeout: 10000
            });

            return {
                success: true,
                data: response.data
            };

        } catch (error) {
            console.error('Error getting template status:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Create comprehensive templates (blog + social) using Python script logic
    async createComprehensiveTemplates(blogImageData, socialImages, textElements) {
        try {
            console.log('Creating comprehensive BannerBear templates...');
            console.log('Text elements received:', textElements);
            
            const results = {
                blogTemplate: null,
                socialTemplates: null
            };

            // Create blog template if blog image exists
            if (blogImageData && blogImageData.image && blogImageData.image.generated && blogImageData.image.generated[0]) {
                console.log('Creating blog template with image:', blogImageData.image.generated[0].substring(0, 50) + '...');
                try {
                    results.blogTemplate = await this.createBlogTemplate(
                        blogImageData.image.generated[0],
                        textElements
                    );
                    console.log('✅ Blog template created successfully:', results.blogTemplate.uid);
                } catch (error) {
                    console.error('❌ Blog template creation failed:', error.message);
                    results.blogTemplate = {
                        success: false,
                        error: error.message
                    };
                }
            }

            // Create social media templates if social images exist
            if (socialImages && socialImages.length > 0) {
                console.log('Creating social media templates for platforms:', socialImages.map(img => img.platform));
                try {
                    results.socialTemplates = await this.createMultipleSocialTemplates(
                        socialImages,
                        textElements
                    );
                    console.log('✅ Social templates created successfully:', results.socialTemplates.summary);
                } catch (error) {
                    console.error('❌ Social templates creation failed:', error.message);
                    results.socialTemplates = {
                        success: false,
                        error: error.message
                    };
                }
            }

            return results;

        } catch (error) {
            console.error('Comprehensive template creation error:', error.message);
            throw error;
        }
    }
}

module.exports = new BlogBannerBearService();