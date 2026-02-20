export class ApiClient {
    constructor() {
        this.baseUrl = window.location.origin;
        this.apiKey = this.getApiKey();
    }

    /**
     * Get API key from various sources
     * Priority: window global > localStorage > empty string
     */
    getApiKey() {
        // Check for global API key (can be set by config script)
        if (typeof window !== 'undefined' && window.INTERNAL_API_KEY) {
            return window.INTERNAL_API_KEY;
        }
        // Check localStorage (for user-entered key)
        if (typeof localStorage !== 'undefined') {
            const storedKey = localStorage.getItem('apiKey');
            if (storedKey) return storedKey;
        }
        // Return empty - server will reject if auth is required
        return '';
    }

    /**
     * Set API key and store in localStorage
     * @param {string} key - The API key to use
     */
    setApiKey(key) {
        this.apiKey = key;
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem('apiKey', key);
        }
    }

    async makeRequest(endpoint, method = 'GET', data = null) {
        try {
            const headers = {
                'Content-Type': 'application/json'
            };
            
            // Add API key if available
            if (this.apiKey) {
                headers['x-api-key'] = this.apiKey;
            }

            const config = {
                method,
                headers
            };

            if (data && method !== 'GET') {
                config.body = JSON.stringify(data);
            }

            const response = await fetch(`${this.baseUrl}/api${endpoint}`, config);
            
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
            }

            const result = await response.json();
            
            console.log('🔍 Raw API response for', endpoint, ':', {
                success: result.success,
                hasData: !!result.data,
                dataKeys: result.data ? Object.keys(result.data) : 'none'
            });
            
            if (!result.success) {
                throw new Error(result.error || 'API request failed');
            }

            return result.data;
        } catch (error) {
            console.error(`API request failed for ${endpoint}:`, error);
            throw error;
        }
    }

    async getTrendingTopics(filters = {}) {
        const params = new URLSearchParams();
        
        console.log('API Client filters:', filters);
        
        if (filters.sources && filters.sources.length > 0) {
            params.append('sources', filters.sources.join(','));
        }
        if (filters.category) {
            params.append('category', filters.category);
        }
        
        const endpoint = `/trending/topics${params.toString() ? '?' + params.toString() : ''}`;
        console.log('API Client endpoint:', endpoint);
        
        return this.makeRequest(endpoint);
    }

    async getAllTrendingTopics() {
        console.log('API Client - fetching all trending topics');
        return this.makeRequest('/trending/all');
    }

    async getTrendingContext(topic) {
        return this.makeRequest('/trending/context', 'POST', { topic });
    }

    async getLatestNews(topic, maxArticles = 5) {
        return this.makeRequest('/news/latest', 'POST', { topic, maxArticles });
    }

    async factCheckTopic(topic) {
        return this.makeRequest('/factcheck/topic', 'POST', { topic });
    }

    async getRelatedQuestions(topic) {
        return this.makeRequest('/factcheck/questions', 'POST', { topic });
    }

    async verifyInformation(claims) {
        return this.makeRequest('/factcheck/verify', 'POST', { claims });
    }

    // NEW: Two-step blog generation with research
    async generateBlogWithResearch(type, data) {
        console.log('🔍 API Client - sending request to /blog/generate-with-research');
        console.log('🔍 Request payload:', { type, data });
        
        const result = await this.makeRequest('/blog/generate-with-research', 'POST', {
            type,
            data
        });
        
        console.log('🔍 API Client - received response:', {
            hasResult: !!result,
            resultKeys: result ? Object.keys(result) : 'none',
            hasBlog: !!(result && result.blog),
            hasResearch: !!(result && result.research),
            blogLength: result && result.blog ? result.blog.length : 0
        });
        
        return result;
    }
    
    // Regenerate blog with different model
    async regenerateBlog(data) {
        console.log('🔄 API Client - regenerating blog with:', data);
        
        const result = await this.makeRequest('/blog/regenerate', 'POST', data);
        
        console.log('🔄 API Client - regeneration response:', {
            hasResult: !!result,
            hasBlog: !!(result && result.blog),
            model: result?.model
        });
        
        return result;
    }

    // NEW: Social media post generation with research
    async generateSocialMediaPosts(type, data) {
        return this.makeRequest('/social-media/generate', 'POST', {
            type,
            data
        });
    }

    // NEW: Research only (no blog generation) for social media only workflow
    async generateResearchOnly(type, data) {
        console.log('🔍 API Client - sending request for research only');
        console.log('🔍 Request payload:', { type, data });
        
        const result = await this.makeRequest('/research/generate-only', 'POST', {
            type,
            data
        });
        
        console.log('🔍 API Client - received research response:', {
            hasResult: !!result,
            resultKeys: result ? Object.keys(result) : 'none',
            hasResearch: !!(result && result.research)
        });
        
        return result;
    }

    // LEGACY: Original blog generation (kept for backward compatibility)
    async generateBlog(topic, keypoints = [], keywords = [], blogLength = 'medium', context = '', facts = '') {
        return this.makeRequest('/blog/generate', 'POST', {
            topic,
            keypoints,
            keywords,
            blogLength,
            context,
            facts
        });
    }

    async generateBlogOutline(topic, keypoints = []) {
        return this.makeRequest('/blog/outline', 'POST', { topic, keypoints });
    }

    async enhanceBlogWithSEO(blogContent, primaryKeyword, secondaryKeywords = []) {
        return this.makeRequest('/blog/enhance-seo', 'POST', {
            blogContent,
            primaryKeyword,
            secondaryKeywords
        });
    }

    // Image generation endpoints
    async generateBlogImage(content, topic, customDescription = '', imageModel = 'freepik', keypoints = [], keywords = []) {
        return this.makeRequest('/images/generate-blog', 'POST', {
            content,
            topic,
            customDescription,
            imageModel,
            keypoints,
            keywords
        });
    }

    async generateSocialImages(content, platforms, topic, customDescription = '', imageModel = 'freepik', keypoints = [], keywords = []) {
        return this.makeRequest('/images/generate-social', 'POST', {
            content,
            platforms,
            topic,
            customDescription,
            imageModel,
            keypoints,
            keywords
        });
    }

    async generateBothImages(blogContent, socialContent, platforms, topic, customDescription = '', imageModel = 'freepik', keypoints = [], keywords = []) {
        return this.makeRequest('/images/generate-both', 'POST', {
            blogContent,
            socialContent,
            platforms,
            topic,
            customDescription,
            imageModel,
            keypoints,
            keywords
        });
    }

    async checkImageTaskStatus(taskId) {
        return this.makeRequest(`/images/task-status/${taskId}`);
    }

    // BannerBear template generation endpoints
    async createBlogTemplate(imageUrl, textElements) {
        return this.makeRequest('/templates/generate-blog', 'POST', {
            imageUrl,
            textElements
        });
    }

    async createSocialTemplates(socialImages, textElements) {
        return this.makeRequest('/templates/generate-social', 'POST', {
            socialImages,
            textElements
        });
    }

    async createComprehensiveTemplates(contentTypes, blogImageData, socialImages, textElements) {
        return this.makeRequest('/templates/generate-comprehensive', 'POST', {
            contentTypes,
            blogImageData,
            socialImages,
            textElements
        });
    }

    async checkTemplateStatus(uid) {
        return this.makeRequest(`/templates/status/${uid}`);
    }

    async getTemplateConfig() {
        return this.makeRequest('/templates/config');
    }

    async getImageConfig() {
        return this.makeRequest('/images/config');
    }

    // Upload a base64 image to temporary storage and get a public URL
    // This is needed because BannerBear requires HTTP URLs, not data URLs
    async uploadTempImage(imageData, filename = null) {
        return this.makeRequest('/images/upload-temp', 'POST', {
            imageData,
            filename
        });
    }

    // Hybrid AI: Analyze uploaded image and generate captions
    // Uses GPT-4o Vision for analysis, Claude Sonnet 4 for caption generation
    async analyzeAndGenerateCaptions(imageUrl, platforms, existingTopic = null) {
        return this.makeRequest('/images/analyze-and-caption', 'POST', {
            imageUrl,
            platforms,
            existingTopic
        });
    }

    async checkHealth() {
        try {
            const response = await fetch(`${this.baseUrl}/health`);
            return await response.json();
        } catch (error) {
            console.error('Health check failed:', error);
            return { status: 'ERROR', error: error.message };
        }
    }

    // Verification API methods
    async verifyBlogContent(blogContent, customTopicData) {
        return this.makeRequest('/verification/verify-blog', 'POST', {
            blogContent,
            customTopicData
        });
    }

    async verifyTrendingContent(blogContent, trendingTopic) {
        return this.makeRequest('/verification/verify-trending', 'POST', {
            blogContent,
            trendingTopic
        });
    }

    async verifyImages(imageUrls, topic, context) {
        return this.makeRequest('/verification/verify-images', 'POST', {
            imageUrls,
            topic,
            context
        });
    }

    async verifyComprehensive(verificationData) {
        return this.makeRequest('/verification/verify-comprehensive', 'POST', verificationData);
    }

    async getVerificationStatus() {
        return this.makeRequest('/verification/status');
    }

    // Social Media Posting API methods
    async getAvailableSocialPlatforms() {
        return this.makeRequest('/social-posting/platforms');
    }

    async testSocialPlatformConnections() {
        return this.makeRequest('/social-posting/test-connections');
    }

    async postToSocialPlatforms(platforms, postData) {
        return this.makeRequest('/social-posting/post', 'POST', {
            platforms,
            postData
        });
    }

    async postToSpecificPlatform(platformId, postData) {
        return this.makeRequest(`/social-posting/post/${platformId}`, 'POST', postData);
    }

    // WordPress API methods
    async testWordPressConnection() {
        return this.makeRequest('/wordpress/test-connection');
    }

    async uploadImageToWordPress(imageUrl, title) {
        return this.makeRequest('/wordpress/upload-image', 'POST', {
            imageUrl,
            title
        });
    }

    async createWordPressPost(title, content, featuredMedia, status, categories, tags) {
        return this.makeRequest('/wordpress/create-post', 'POST', {
            title,
            content,
            featuredMedia,
            status,
            categories,
            tags
        });
    }

    async postBlogToWordPress(title, content, imageUrl, status) {
        return this.makeRequest('/wordpress/post-blog', 'POST', {
            title,
            content,
            imageUrl,
            status
        });
    }

    async getWordPressCategories() {
        return this.makeRequest('/wordpress/categories');
    }

    async getWordPressTags() {
        return this.makeRequest('/wordpress/tags');
    }

    // Template Management API methods
    async getBlogTemplates() {
        return this.makeRequest('/templates/blog-templates');
    }

    async getSocialTemplates() {
        return this.makeRequest('/templates/social-templates');
    }

    async setBlogTemplate(templateId) {
        return this.makeRequest('/templates/set-blog-template', 'POST', { templateId });
    }

    async setSocialTemplate(templateId) {
        return this.makeRequest('/templates/set-social-template', 'POST', { templateId });
    }
}