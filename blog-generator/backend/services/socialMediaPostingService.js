const InstagramService = require('./instagramService');
const LinkedInService = require('./linkedinService');
const TwitterService = require('./twitterService');
const FacebookService = require('./facebookService');

class SocialMediaPostingService {
    constructor() {
        this.instagramService = new InstagramService();
        this.linkedinService = new LinkedInService();
        this.twitterService = new TwitterService();
        this.facebookService = new FacebookService();
        
        this.platforms = {
            instagram: {
                name: 'Instagram',
                service: this.instagramService,
                enabled: !!process.env.INSTAGRAM_ACCESS_TOKEN && !!process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID
            },
            linkedin: {
                name: 'LinkedIn',
                service: this.linkedinService,
                enabled: !!process.env.LINKEDIN_ACCESS_TOKEN
            },
            twitter: {
                name: 'Twitter',
                service: this.twitterService,
                enabled: !!process.env.TWITTER_ACCESS_TOKEN && !!process.env.TWITTER_BEARER_TOKEN
            },
            facebook: {
                name: 'Facebook',
                service: this.facebookService,
                enabled: !!process.env.FACEBOOK_PAGE_ACCESS_TOKEN && !!process.env.FACEBOOK_PAGE_ID
            }
        };
    }

    /**
     * Get available social media platforms
     * @returns {Object} - Available platforms with their status
     */
    getAvailablePlatforms() {
        const availablePlatforms = {};
        
        Object.entries(this.platforms).forEach(([key, platform]) => {
            availablePlatforms[key] = {
                name: platform.name,
                enabled: platform.enabled
            };
        });
        
        return availablePlatforms;
    }

    /**
     * Test connections for all platforms
     * @returns {Promise<Object>} - Connection test results
     */
    async testPlatformConnections() {
        const results = {};
        
        for (const [platformId, platform] of Object.entries(this.platforms)) {
            if (platform.enabled) {
                try {
                    const result = await this.testPlatformConnection(platformId);
                    results[platformId] = result;
                } catch (error) {
                    results[platformId] = {
                        success: false,
                        error: error.message
                    };
                }
            } else {
                results[platformId] = {
                    success: false,
                    error: `${platform.name} not configured`
                };
            }
        }
        
        return results;
    }

    /**
     * Test connection for a specific platform
     * @param {string} platformId - Platform identifier
     * @returns {Promise<Object>} - Connection test result
     */
    async testPlatformConnection(platformId) {
        switch (platformId) {
            case 'instagram':
                return await this.testInstagramConnection();
            case 'linkedin':
                return await this.testLinkedInConnection();
            case 'twitter':
                return await this.testTwitterConnection();
            case 'facebook':
                return await this.testFacebookConnection();
            default:
                return {
                    success: false,
                    error: `Platform ${platformId} not supported`
                };
        }
    }

    /**
     * Post to a specific platform
     * @param {string} platformId - Platform identifier
     * @param {Object} postData - Post data
     * @returns {Promise<Object>} - Posting result
     */
    async postToPlatform(platformId, postData) {
        switch (platformId) {
            case 'instagram':
                return await this.postToInstagram(postData);
            case 'linkedin':
                return await this.postToLinkedIn(postData);
            case 'twitter':
                return await this.postToTwitter(postData);
            case 'facebook':
                return await this.postToFacebook(postData);
            default:
                return {
                    success: false,
                    error: `Platform ${platformId} not supported`
                };
        }
    }

    /**
     * Post to Instagram platform
     * @param {Object} postData - Post data including imageUrl, caption, hashtags
     * @returns {Promise<Object>} - Posting result
     */
    async postToInstagram(postData) {
        try {
            const { imageUrl, caption, hashtags } = postData;
            
            if (!this.platforms.instagram.enabled) {
                return {
                    success: false,
                    error: 'Instagram not configured - missing access token or business account ID'
                };
            }

            const result = await this.instagramService.uploadImage(imageUrl, caption, hashtags);
            return result;
        } catch (error) {
            console.error('Instagram posting error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Test Instagram connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testInstagramConnection() {
        try {
            if (!this.platforms.instagram.enabled) {
                return {
                    success: false,
                    error: 'Instagram not configured'
                };
            }

            const result = await this.instagramService.testConnection();
            return result;
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Post to LinkedIn platform
     * @param {Object} postData - Post data including imageUrl, caption, hashtags
     * @returns {Promise<Object>} - Posting result
     */
    async postToLinkedIn(postData) {
        try {
            const { imageUrl, caption, hashtags } = postData;
            
            if (!this.platforms.linkedin.enabled) {
                return {
                    success: false,
                    error: 'LinkedIn not configured - missing access token'
                };
            }

            const result = await this.linkedinService.postContent(caption, imageUrl, hashtags);
            return result;
        } catch (error) {
            console.error('LinkedIn posting error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Test LinkedIn connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testLinkedInConnection() {
        try {
            if (!this.platforms.linkedin.enabled) {
                return {
                    success: false,
                    error: 'LinkedIn not configured'
                };
            }

            const result = await this.linkedinService.testConnection();
            return result;
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Post to Twitter platform
     * @param {Object} postData - Post data including imageUrl, caption, hashtags
     * @returns {Promise<Object>} - Posting result
     */
    async postToTwitter(postData) {
        try {
            const { imageUrl, caption, hashtags } = postData;
            
            if (!this.platforms.twitter.enabled) {
                return {
                    success: false,
                    error: 'Twitter not configured - missing access token or bearer token'
                };
            }

            const result = await this.twitterService.postTweet(caption, imageUrl, hashtags);
            return result;
        } catch (error) {
            console.error('Twitter posting error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Test Twitter connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testTwitterConnection() {
        try {
            if (!this.platforms.twitter.enabled) {
                return {
                    success: false,
                    error: 'Twitter not configured'
                };
            }

            const result = await this.twitterService.testConnection();
            return result;
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Post to Facebook platform
     * @param {Object} postData - Post data including imageUrl, caption, hashtags
     * @returns {Promise<Object>} - Posting result
     */
    async postToFacebook(postData) {
        try {
            const { imageUrl, caption, hashtags } = postData;
            
            if (!this.platforms.facebook.enabled) {
                return {
                    success: false,
                    error: 'Facebook not configured - missing page access token or page ID'
                };
            }

            const result = await this.facebookService.postContent(caption, imageUrl, hashtags);
            return result;
        } catch (error) {
            console.error('Facebook posting error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Test Facebook connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testFacebookConnection() {
        try {
            if (!this.platforms.facebook.enabled) {
                return {
                    success: false,
                    error: 'Facebook not configured'
                };
            }

            const result = await this.facebookService.testConnection();
            return result;
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }
}

module.exports = SocialMediaPostingService;
