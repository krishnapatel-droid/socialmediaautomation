const blogBannerBearService = require('./blogBannerBearService');
const socialBannerBearService = require('./socialBannerBearService');

class UnifiedBannerBearService {
    constructor() {
        this.blogService = blogBannerBearService;
        this.socialService = socialBannerBearService;
    }

    // Get placeholder image URLs from environment variables
    getPlaceholderBlogImage() {
        return process.env.PLACEHOLDER_IMAGE_BLOG || 'https://images.unsplash.com/photo-1557804506-669a67965ba0?w=800&h=800&fit=crop';
    }

    getPlaceholderSocialImage() {
        return process.env.PLACEHOLDER_IMAGE_SOCIAL || 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=1600&h=900&fit=crop';
    }

    // Create blog template only
    async createBlogTemplate(imageUrl, textElements) {
        console.log('🎨 Creating Blog BannerBear template...');
        return await this.blogService.createBlogTemplate(imageUrl, textElements);
    }

    // Create social media templates only
    async createSocialTemplates(socialImages, textElements) {
        console.log(`🎨 Creating ${socialImages.length} Social Media BannerBear templates...`);
        return await this.socialService.createMultipleSocialTemplates(socialImages, textElements);
    }

    // Create comprehensive templates based on content types selected
    async createComprehensiveTemplates(contentTypes, blogImageData, socialImages, textElements) {
        try {
            console.log('\n\n========================================');
            console.log('🎨 UNIFIED BANNERBEAR SERVICE - STARTING');
            console.log('========================================');
            console.log('📋 Content Types:', contentTypes);
            console.log('📝 Text Elements:', JSON.stringify(textElements, null, 2));
            
            console.log('\n📸 BLOG IMAGE DATA (FULL):');
            console.log(JSON.stringify(blogImageData, null, 2));
            
            console.log('\n📸 SOCIAL IMAGES DATA (FULL):');
            console.log(JSON.stringify(socialImages, null, 2));
            console.log('========================================\n');
            
            const results = {
                blogTemplate: null,
                socialTemplates: null
            };

            const includesBlog = contentTypes.includes('blog');
            const includesSocial = contentTypes.includes('social');

            // Create blog template if blog content type is selected
            if (includesBlog) {
                console.log('\n🖼️ ===== BLOG TEMPLATE CREATION =====');
                console.log('📦 Blog image data type:', typeof blogImageData);
                console.log('📦 Blog image data is null?', blogImageData === null);
                console.log('📦 Blog image data is undefined?', blogImageData === undefined);
                
                if (blogImageData) {
                    console.log('📦 Blog image data keys:', Object.keys(blogImageData));
                    console.log('📦 Has .image property?', 'image' in blogImageData);
                    
                    if (blogImageData.image) {
                        console.log('📦 Blog image keys:', Object.keys(blogImageData.image));
                        console.log('📦 Has .originalUrls?', 'originalUrls' in blogImageData.image);
                        console.log('📦 Has .generated?', 'generated' in blogImageData.image);
                        
                        if (blogImageData.image.originalUrls) {
                            console.log('📦 originalUrls type:', typeof blogImageData.image.originalUrls);
                            console.log('📦 originalUrls is array?', Array.isArray(blogImageData.image.originalUrls));
                            console.log('📦 originalUrls length:', blogImageData.image.originalUrls?.length);
                            console.log('📦 originalUrls[0]:', blogImageData.image.originalUrls[0]);
                        }
                    }
                }
                
                let imageUrl = null;
                
                // Try to get image URL from blog image data
                // ✅ CRITICAL: BannerBear REQUIRES HTTP URLs (not base64 data URLs)
                // Priority: originalUrls (HTTP) > generated (if HTTP) > placeholder
                if (blogImageData && blogImageData.image) {
                    console.log('🔍 Blog image structure check:', {
                        hasOriginalUrls: !!blogImageData.image.originalUrls,
                        originalUrlsCount: blogImageData.image.originalUrls?.length || 0,
                        hasGenerated: !!blogImageData.image.generated,
                        generatedCount: blogImageData.image.generated?.length || 0,
                        firstGeneratedType: blogImageData.image.generated?.[0]?.substring(0, 20)
                    });
                    
                    if (blogImageData.image.originalUrls && blogImageData.image.originalUrls[0]) {
                        // ✅ BEST CASE: Use original HTTP URL from Freepik/Gemini
                        imageUrl = blogImageData.image.originalUrls[0];
                        console.log('✅ Using original HTTP URL for blog template');
                        console.log('   FULL URL:', imageUrl);
                    } else if (blogImageData.image.generated && blogImageData.image.generated[0]) {
                        // Check if generated URL is HTTP (not base64)
                        const genUrl = blogImageData.image.generated[0];
                        console.log('🔍 Checking generated URL type:', genUrl.substring(0, 50) + '...');
                        if (genUrl.startsWith('http')) {
                            imageUrl = genUrl;
                            console.log('✅ Using generated HTTP URL for blog template');
                            console.log('   FULL URL:', imageUrl);
                        } else {
                            // ❌ Base64 URL detected - BannerBear cannot use this
                            console.log('❌ Generated image is base64 (BannerBear needs HTTP URLs)');
                            console.log('   Base64 prefix:', genUrl.substring(0, 50));
                            console.log('   Using placeholder instead');
                            imageUrl = this.getPlaceholderBlogImage();
                        }
                    } else {
                        console.log('❌ No originalUrls or generated URLs found in blogImageData.image');
                    }
                } else {
                    if (!blogImageData) {
                        console.log('❌ blogImageData is null/undefined');
                    } else if (!blogImageData.image) {
                        console.log('❌ blogImageData.image is null/undefined');
                        console.log('   blogImageData keys:', Object.keys(blogImageData));
                    }
                }
                
                if (!imageUrl) {
                    // Use a default placeholder image URL for text-only templates
                    imageUrl = this.getPlaceholderBlogImage();
                    console.log('⚠️ No image URL found, using placeholder for blog template');
                    console.log('   PLACEHOLDER URL:', imageUrl);
                }
                
                console.log('\n📤 FINAL IMAGE URL TO BE SENT TO BANNERBEAR:');
                console.log('   ', imageUrl);
                console.log('   Length:', imageUrl?.length);
                console.log('   Starts with http?', imageUrl?.startsWith('http'));
                console.log('   Is placeholder?', imageUrl?.includes('unsplash'));
                console.log('   Is Freepik?', imageUrl?.includes('freepik'));
                console.log('   Is Gemini?', imageUrl?.includes('vertex'));
                
                try {
                    console.log('\n🚀 Calling blogService.createHighContrastTemplate...');
                    // Use high contrast template for better text visibility
                    results.blogTemplate = await this.blogService.createHighContrastTemplate(
                        imageUrl,
                        textElements
                    );
                    console.log('✅ Blog template created successfully:', results.blogTemplate.uid);
                    console.log('✅ Blog template JPG URL:', results.blogTemplate.jpg_url?.substring(0, 80) + '...');
                } catch (error) {
                    console.error('❌ Blog template creation failed:', error.message);
                    console.error('❌ Error stack:', error.stack);
                    results.blogTemplate = {
                        success: false,
                        error: error.message
                    };
                }
                console.log('🖼️ ===== BLOG TEMPLATE CREATION COMPLETE =====\n');
            }

            // Create social media templates if social content type is selected
            if (includesSocial) {
                let socialImagesData = [];
                
                // Try to get social images from provided data
                if (socialImages && socialImages.length > 0) {
                    socialImagesData = socialImages;
                    console.log('\n📱 Creating social media templates for', socialImages.length, 'platforms...');
                    console.log('🔍 Social images data:', JSON.stringify(socialImages, null, 2));
                } else {
                    // Create placeholder social images for each major platform (16:9 ratio)
                    const placeholderUrl = this.getPlaceholderSocialImage();
                    socialImagesData = [
                        { platform: 'Twitter', image: { generated: [placeholderUrl] } },
                        { platform: 'Facebook', image: { generated: [placeholderUrl] } },
                        { platform: 'Instagram', image: { generated: [placeholderUrl] } },
                        { platform: 'LinkedIn', image: { generated: [placeholderUrl] } }
                    ];
                    console.log('\n📱 Creating social media templates with placeholder images (no generated images found)');
                }
                
                try {
                    results.socialTemplates = await this.socialService.createMultipleSocialTemplates(socialImagesData, textElements);
                    console.log('✅ Social media templates created successfully');
                } catch (error) {
                    console.error('❌ Social media templates creation failed:', error.message);
                    results.socialTemplates = {
                        success: false,
                        error: error.message
                    };
                }
            }

            console.log('\n🎉 Comprehensive template generation completed!');
            console.log('📊 Results summary:');
            console.log('   Blog template:', results.blogTemplate ? '✅ Created' : '❌ Failed');
            console.log('   Social templates:', results.socialTemplates ? '✅ Created' : '❌ Failed');

            return results;

        } catch (error) {
            console.error('❌ Comprehensive template generation error:', error.message);
            throw error;
        }
    }

    // Get service configuration
    getServiceInfo() {
        return {
            services: {
                blog: this.blogService.getServiceInfo ? this.blogService.getServiceInfo() : {
                    templateId: 'ok0l2K5mv7RrD3j1Yx',
                    projectId: 'e8DW5pz4B6LMxQw7aR',
                    type: 'blog'
                },
                social: this.socialService.getServiceInfo()
            },
            supportedContentTypes: ['blog', 'social'],
            supportedElements: ['Text 1', 'Text 2', 'Icon_Text 1', 'Icon_Text 2', 'Icon_Text 3']
        };
    }

    // Check if services are configured
    isConfigured() {
        return {
            blog: true, // Always true since we have hardcoded values
            social: true, // Always true since we have hardcoded values
            unified: true
        };
    }
}

module.exports = new UnifiedBannerBearService();