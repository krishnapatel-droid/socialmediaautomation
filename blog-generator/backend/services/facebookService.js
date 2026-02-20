const axios = require('axios');

class FacebookService {
    constructor() {
        this.appId = process.env.FACEBOOK_APP_ID;
        this.appSecret = process.env.FACEBOOK_APP_SECRET;
        this.pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
        this.pageId = process.env.FACEBOOK_PAGE_ID;
        this.baseURL = 'https://graph.facebook.com/v18.0';
        
        console.log('🔍 Facebook Service Initialization:');
        console.log('App ID:', this.appId ? '✅ SET' : '❌ NOT SET');
        console.log('App Secret:', this.appSecret ? '✅ SET' : '❌ NOT SET');
        console.log('Page Access Token:', this.pageAccessToken ? '✅ SET' : '❌ NOT SET');
        console.log('Page ID:', this.pageId ? '✅ SET' : '❌ NOT SET');
    }

    /**
     * Get authentication headers for Facebook API
     * @returns {Object} - Headers with access token
     */
    getAuthHeaders() {
        return {
            'Authorization': `Bearer ${this.pageAccessToken}`,
            'Content-Type': 'application/json'
        };
    }

    /**
     * Test Facebook API connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testConnection() {
        try {
            if (!this.pageAccessToken || !this.pageId) {
                return {
                    success: false,
                    error: 'Facebook page access token or page ID is not configured'
                };
            }

            console.log('🔍 Testing Facebook connection...');
            
            const response = await axios.get(
                `${this.baseURL}/${this.pageId}`,
                {
                    headers: this.getAuthHeaders(),
                    params: {
                        fields: 'id,name,access_token'
                    }
                }
            );

            console.log('✅ Facebook connection successful:', response.data);

            return {
                success: true,
                data: {
                    id: response.data.id,
                    name: response.data.name,
                    hasAccessToken: !!response.data.access_token
                }
            };
        } catch (error) {
            console.error('❌ Facebook connection failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Post content to Facebook page
     * @param {string} message - Text content of the post
     * @param {string} imageUrl - URL of the image to post
     * @param {Array} hashtags - Array of hashtags
     * @returns {Promise<Object>} - Posting result
     */
    async postContent(message, imageUrl, hashtags = []) {
        try {
            console.log('📘 Posting content to Facebook...');
            
            // Prepare post message
            let postMessage = message;
            if (hashtags.length > 0) {
                postMessage += '\n\n' + hashtags.join(' ');
            }

            // Create post payload
            const postPayload = {
                message: postMessage,
                access_token: this.pageAccessToken
            };

            // Add image if provided
            if (imageUrl) {
                postPayload.url = imageUrl;
            }

            console.log('📘 Facebook post payload:', JSON.stringify(postPayload, null, 2));

            // Post to Facebook
            const response = await axios.post(
                `${this.baseURL}/${this.pageId}/photos`,
                postPayload,
                {
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            console.log('✅ Facebook post created successfully:', response.data);

            return {
                success: true,
                data: {
                    id: response.data.id,
                    postId: response.data.post_id,
                    permalink: `https://www.facebook.com/${this.pageId}/posts/${response.data.post_id}`,
                    message: 'Successfully posted to Facebook'
                }
            };
        } catch (error) {
            console.error('❌ Facebook posting failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Get Facebook page information
     * @returns {Promise<Object>} - Page info
     */
    async getPageInfo() {
        try {
            const response = await axios.get(
                `${this.baseURL}/${this.pageId}`,
                {
                    headers: this.getAuthHeaders(),
                    params: {
                        fields: 'id,name,about,fan_count,link,website'
                    }
                }
            );

            return {
                success: true,
                data: response.data
            };
        } catch (error) {
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Get recent posts from Facebook page
     * @returns {Promise<Object>} - Recent posts
     */
    async getRecentPosts() {
        try {
            const response = await axios.get(
                `${this.baseURL}/${this.pageId}/posts`,
                {
                    headers: this.getAuthHeaders(),
                    params: {
                        fields: 'id,message,created_time,permalink_url',
                        limit: 10
                    }
                }
            );

            return {
                success: true,
                data: response.data.data
            };
        } catch (error) {
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Upload image to Facebook
     * @param {string} imageUrl - URL of the image to upload
     * @param {string} caption - Caption for the image
     * @returns {Promise<Object>} - Upload result
     */
    async uploadImage(imageUrl, caption = '') {
        try {
            console.log('📤 Uploading image to Facebook:', imageUrl);
            
            const response = await axios.post(
                `${this.baseURL}/${this.pageId}/photos`,
                {
                    url: imageUrl,
                    caption: caption,
                    access_token: this.pageAccessToken
                },
                {
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            console.log('✅ Image uploaded to Facebook successfully:', response.data);

            return {
                success: true,
                data: {
                    id: response.data.id,
                    postId: response.data.post_id,
                    permalink: `https://www.facebook.com/${this.pageId}/posts/${response.data.post_id}`
                }
            };
        } catch (error) {
            console.error('❌ Facebook image upload failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }
}

module.exports = FacebookService;
