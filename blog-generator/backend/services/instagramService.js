const axios = require('axios');

class InstagramService {
    constructor() {
        this.accessToken = process.env.INSTAGRAM_ACCESS_TOKEN;
        this.businessAccountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
        this.baseURL = 'https://graph.instagram.com';
        
        console.log('🔍 Instagram Service Initialization:');
        console.log('Access Token:', this.accessToken ? '✅ SET' : '❌ NOT SET');
        console.log('Business Account ID:', this.businessAccountId ? '✅ SET' : '❌ NOT SET');
    }

    /**
     * Post an image to Instagram
     * @param {string} imageUrl - URL of the image to post
     * @param {string} caption - Caption for the post
     * @param {Array} hashtags - Array of hashtags
     * @returns {Promise<Object>} - Response with media ID and permalink
     */
    async uploadImage(imageUrl, caption, hashtags = []) {
        try {
            // Validate required parameters
            if (!this.accessToken) {
                throw new Error('Instagram access token is not configured');
            }
            
            if (!this.businessAccountId) {
                throw new Error('Instagram business account ID is not configured');
            }
            
            if (!imageUrl) {
                throw new Error('Image URL is required for Instagram posting');
            }

            console.log('Uploading image to Instagram:', imageUrl);
            console.log('🔍 Using Business Account ID:', this.businessAccountId);
            console.log('🔍 Using Access Token:', this.accessToken ? 'SET' : 'NOT SET');

            // Step 1: Create media container
            const containerResponse = await axios.post(
                `${this.baseURL}/${this.businessAccountId}/media`,
                {
                    image_url: imageUrl,
                    caption: caption,
                    access_token: this.accessToken
                }
            );

            const mediaId = containerResponse.data.id;
            console.log('Instagram media container created:', mediaId);

            // Step 2: Publish the media
            const publishResponse = await axios.post(
                `${this.baseURL}/${this.businessAccountId}/media_publish`,
                {
                    creation_id: mediaId,
                    access_token: this.accessToken
                }
            );

            const publishedMediaId = publishResponse.data.id;
            console.log('Instagram post published:', { id: publishedMediaId });

            // Return consistent data structure
            return {
                success: true,
                data: {
                    mediaId: publishedMediaId,
                    permalink: `https://www.instagram.com/p/${publishedMediaId}/`,
                    message: 'Successfully posted to Instagram'
                }
            };

        } catch (error) {
            console.error('❌ Instagram posting failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Test Instagram API connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testConnection() {
        try {
            if (!this.accessToken || !this.businessAccountId) {
                return {
                    success: false,
                    error: 'Instagram credentials not configured'
                };
            }

            const response = await axios.get(
                `${this.baseURL}/${this.businessAccountId}`,
                {
                    params: {
                        fields: 'id,username,account_type',
                        access_token: this.accessToken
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
     * Get Instagram account information
     * @returns {Promise<Object>} - Account info
     */
    async getAccountInfo() {
        try {
            const response = await axios.get(
                `${this.baseURL}/${this.businessAccountId}`,
                {
                    params: {
                        fields: 'id,username,account_type,media_count,followers_count',
                        access_token: this.accessToken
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
     * Get recent posts from Instagram account
     * @returns {Promise<Object>} - Recent posts
     */
    async getRecentPosts() {
        try {
            const response = await axios.get(
                `${this.baseURL}/${this.businessAccountId}/media`,
                {
                    params: {
                        fields: 'id,media_type,media_url,permalink,caption,timestamp',
                        limit: 10,
                        access_token: this.accessToken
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
}

module.exports = InstagramService;
