const axios = require('axios');
const { TwitterApi } = require('twitter-api-v2');

class TwitterService {
    constructor() {
        this.apiKey = process.env.TWITTER_API_KEY;
        this.apiSecret = process.env.TWITTER_API_SECRET;
        this.accessToken = process.env.TWITTER_ACCESS_TOKEN;
        this.accessTokenSecret = process.env.TWITTER_ACCESS_TOKEN_SECRET;
        this.bearerToken = process.env.TWITTER_BEARER_TOKEN;
        
        // Initialize Twitter API client with OAuth 1.0a
        this.client = new TwitterApi({
            appKey: this.apiKey,
            appSecret: this.apiSecret,
            accessToken: this.accessToken,
            accessSecret: this.accessTokenSecret,
        });
        
        console.log('🔍 Twitter Service Initialization:');
        console.log('API Key:', this.apiKey ? '✅ SET' : '❌ NOT SET');
        console.log('API Secret:', this.apiSecret ? '✅ SET' : '❌ NOT SET');
        console.log('Access Token:', this.accessToken ? '✅ SET' : '❌ NOT SET');
        console.log('Access Token Secret:', this.accessTokenSecret ? '✅ SET' : '❌ NOT SET');
        console.log('Bearer Token:', this.bearerToken ? '✅ SET' : '❌ NOT SET');
    }

    /**
     * Get authentication headers for Twitter API
     * @returns {Object} - Headers with bearer token
     */
    getAuthHeaders() {
        return {
            'Authorization': `Bearer ${this.bearerToken}`,
            'Content-Type': 'application/json'
        };
    }

    /**
     * Get OAuth 2.0 User Context headers for Twitter API v2
     * @returns {Object} - Headers with OAuth 2.0 User Context
     */
    getOAuth2Headers() {
        return {
            'Authorization': `Bearer ${this.bearerToken}`,
            'Content-Type': 'application/json'
        };
    }

    /**
     * Test Twitter API connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testConnection() {
        try {
            if (!this.accessToken || !this.accessTokenSecret) {
                return {
                    success: false,
                    error: 'Twitter Access Token and Secret are not configured'
                };
            }

            console.log('🔍 Testing Twitter connection...');
            
            // Test with Twitter API v2 using the client
            const user = await this.client.v2.me();

            console.log('✅ Twitter connection successful');

            return {
                success: true,
                data: {
                    message: 'Twitter API connection successful',
                    user: {
                        id: user.data.id,
                        name: user.data.name,
                        username: user.data.username
                    }
                }
            };
        } catch (error) {
            console.error('❌ Twitter connection failed:', error.data || error.message);
            return {
                success: false,
                error: error.data || error.message
            };
        }
    }

    /**
     * Upload image to Twitter
     * @param {string} imageUrl - URL of the image to upload
     * @returns {Promise<Object>} - Upload result with media ID
     */
    async uploadImage(imageUrl) {
        try {
            console.log('📤 Uploading image to Twitter:', imageUrl);
            
            // Download the image
            const imageResponse = await axios.get(imageUrl, {
                responseType: 'arraybuffer'
            });

            // Upload using Twitter API v2 client
            const mediaId = await this.client.v1.uploadMedia(Buffer.from(imageResponse.data), {
                mimeType: 'image/png'
            });

            console.log('✅ Image uploaded to Twitter successfully, media ID:', mediaId);

            return {
                success: true,
                data: {
                    mediaId: mediaId.toString()
                }
            };
        } catch (error) {
            console.error('❌ Twitter image upload failed:', error.data || error.message);
            return {
                success: false,
                error: error.data || error.message
            };
        }
    }

    /**
     * Post tweet to Twitter
     * @param {string} text - Text content of the tweet
     * @param {string} imageUrl - URL of the image to post
     * @param {Array} hashtags - Array of hashtags
     * @returns {Promise<Object>} - Posting result
     */
    async postTweet(text, imageUrl, hashtags = []) {
        try {
            console.log('🐦 Posting tweet to Twitter...');
            
            let mediaId = null;
            
            // Upload image if provided
            if (imageUrl) {
                const uploadResult = await this.uploadImage(imageUrl);
                if (uploadResult.success) {
                    mediaId = uploadResult.data.mediaId;
                } else {
                    console.warn('⚠️ Image upload failed, posting text only');
                }
            }

            // Prepare tweet text
            let tweetText = text;
            if (hashtags.length > 0) {
                tweetText += '\n\n' + hashtags.join(' ');
            }

            // Ensure tweet is within character limit
            if (tweetText.length > 280) {
                tweetText = tweetText.substring(0, 277) + '...';
            }

            // Create tweet payload
            const tweetPayload = {
                text: tweetText
            };

            // Add media if available
            if (mediaId) {
                tweetPayload.media = {
                    media_ids: [mediaId]
                };
            }

            console.log('🐦 Twitter tweet payload:', JSON.stringify(tweetPayload, null, 2));

            // Post tweet using Twitter API v2 client
            const tweetOptions = {
                text: tweetText
            };

            // Add media if available
            if (mediaId) {
                tweetOptions.media = {
                    media_ids: [mediaId]
                };
            }

            const response = await this.client.v2.tweet(tweetOptions);

            console.log('✅ Tweet posted successfully:', response.data);

            return {
                success: true,
                data: {
                    id: response.data.data.id,
                    text: response.data.data.text,
                    permalink: `https://twitter.com/user/status/${response.data.data.id}`,
                    message: 'Successfully posted to Twitter'
                }
            };
        } catch (error) {
            console.error('❌ Twitter posting failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Get Twitter user information
     * @returns {Promise<Object>} - User info
     */
    async getUserInfo() {
        try {
            const response = await axios.get(
                `${this.baseURL}/users/me`,
                {
                    headers: this.getAuthHeaders(),
                    params: {
                        'user.fields': 'id,name,username,description,public_metrics,verified'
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
     * Get recent tweets from user
     * @returns {Promise<Object>} - Recent tweets
     */
    async getRecentTweets() {
        try {
            const userResponse = await this.getUserInfo();
            if (!userResponse.success) {
                return userResponse;
            }

            const userId = userResponse.data.id;

            const response = await axios.get(
                `${this.baseURL}/users/${userId}/tweets`,
                {
                    headers: this.getAuthHeaders(),
                    params: {
                        'tweet.fields': 'id,text,created_at,public_metrics',
                        'max_results': 10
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

module.exports = TwitterService;
