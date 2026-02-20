const axios = require('axios');

class ClaudeVerificationService {
    constructor() {
        this.apiKey = process.env.CLAUDE_API_KEY;
        this.baseUrl = 'https://api.anthropic.com/v1';
        this.model = 'claude-sonnet-4-20250514';
        
        if (!this.apiKey) {
            console.warn('⚠️ Claude API key not found. Content verification will be disabled.');
        }
    }

    // Verify blog content against custom topic requirements
    async verifyBlogContent(blogContent, customTopicData) {
        if (!this.apiKey) {
            return { error: 'Claude API key not configured' };
        }

        try {
            const prompt = this.createBlogVerificationPrompt(blogContent, customTopicData);
            
            const response = await this.callClaude(prompt);
            
            return this.parseBlogVerificationResponse(response);
        } catch (error) {
            console.error('Claude blog verification error:', error.message);
            return {
                error: 'Verification failed',
                details: error.message
            };
        }
    }

    // Verify blog content against trending topic using web search results
    async verifyTrendingTopicContent(blogContent, trendingTopic, webSearchResults) {
        if (!this.apiKey) {
            return { error: 'Claude API key not configured' };
        }

        try {
            const prompt = this.createTrendingVerificationPrompt(blogContent, trendingTopic, webSearchResults);
            
            const response = await this.callClaude(prompt);
            
            return this.parseTrendingVerificationResponse(response);
        } catch (error) {
            console.error('Claude trending verification error:', error.message);
            return {
                error: 'Verification failed',
                details: error.message
            };
        }
    }

    // Verify image relevance to topic
    async verifyImageRelevance(imageUrls, topic, context) {
        if (!this.apiKey) {
            return { error: 'Claude API key not configured' };
        }

        try {
            const verificationResults = [];
            
            for (const imageUrl of imageUrls) {
                const prompt = this.createImageVerificationPrompt(imageUrl, topic, context);
                const response = await this.callClaude(prompt, true, imageUrl); // Enable vision with actual image
                const result = this.parseImageVerificationResponse(response, imageUrl);
                verificationResults.push(result);
                
                // Add small delay to avoid rate limiting
                await this.sleep(500);
            }
            
            return {
                success: true,
                results: verificationResults,
                summary: this.createImageVerificationSummary(verificationResults)
            };
        } catch (error) {
            console.error('Claude image verification error:', error.message);
            return {
                error: 'Image verification failed',
                details: error.message
            };
        }
    }

    // Verify social media posts alignment with topic
    async verifySocialMediaPosts(socialMediaContent, topic, customTopicData, contentType) {
        if (!this.apiKey) {
            return { error: 'Claude API key not configured' };
        }

        try {
            const prompt = this.createSocialMediaPostsVerificationPrompt(socialMediaContent, topic, customTopicData, contentType);
            
            const response = await this.callClaude(prompt);
            
            return this.parseSocialMediaVerificationResponse(response);
        } catch (error) {
            console.error('Claude social media verification error:', error.message);
            return {
                error: 'Social media verification failed',
                details: error.message
            };
        }
    }

    // Create prompt for blog content verification against custom topic
    createBlogVerificationPrompt(blogContent, customTopicData) {
        return `You are an expert content analyst. Please verify if the following blog content meets the specified requirements.

**BLOG CONTENT TO VERIFY:**
${blogContent}

**REQUIRED SPECIFICATIONS:**
- Topic: ${customTopicData.topic || 'Not specified'}
- Key Points: ${Array.isArray(customTopicData.keyPoints) ? customTopicData.keyPoints.join(', ') : customTopicData.keyPoints || 'Not specified'}
- Keywords: ${Array.isArray(customTopicData.keywords) ? customTopicData.keywords.join(', ') : customTopicData.keywords || 'Not specified'}

**VERIFICATION CRITERIA:**
1. Topic Coverage: Does the blog adequately cover the specified topic?
2. Key Points Inclusion: Are all specified key points addressed in the content?
3. Keyword Integration: Are the specified keywords naturally integrated into the content?
4. Content Quality: Is the content well-structured, coherent, and informative?
5. Relevance: How relevant is the content to the specified requirements?

**RESPONSE FORMAT (JSON only):**
{
    "overallScore": [0-100],
    "topicCoverage": {
        "score": [0-100],
        "details": "explanation"
    },
    "keyPointsInclusion": {
        "score": [0-100],
        "details": "explanation",
        "missingPoints": ["list of missing key points"]
    },
    "keywordIntegration": {
        "score": [0-100],
        "details": "explanation",
        "missingKeywords": ["list of missing keywords"]
    },
    "contentQuality": {
        "score": [0-100],
        "details": "explanation"
    },
    "recommendations": ["list of improvement suggestions"],
    "regenerationSuggestions": {
        "shouldRegenerate": [true/false - true if score below 80%],
        "primaryIssues": ["main problems that need addressing"],
        "specificImprovements": {
            "contentStructure": "specific guidance for better structure",
            "topicFocus": "guidance for better topic alignment",
            "keywordUsage": "guidance for better keyword integration",
            "additionalContent": "suggestions for missing content areas"
        },
        "regenerationPrompt": "enhanced prompt suggestions for regeneration"
    },
    "meetsThreshold": [true/false for 80% threshold]
}`;
    }

    // Create prompt for trending topic verification
    createTrendingVerificationPrompt(blogContent, trendingTopic, webSearchResults) {
        const searchContext = webSearchResults.map(result => 
            `Title: ${result.title}\nSnippet: ${result.snippet}\nSource: ${result.source}`
        ).join('\n\n');

        return `You are an expert fact-checker. Please verify if the blog content about a trending topic is accurate and up-to-date based on current web search results.

**BLOG CONTENT TO VERIFY:**
${blogContent}

**TRENDING TOPIC:** ${trendingTopic}

**CURRENT WEB SEARCH RESULTS:**
${searchContext}

**VERIFICATION CRITERIA:**
1. Factual Accuracy: Are the facts in the blog accurate based on current information?
2. Currency: Is the information current and up-to-date?
3. Completeness: Does the blog cover the important aspects of the trending topic?
4. Source Alignment: Does the blog content align with reputable sources?
5. Trending Relevance: How well does the content capture the current trending aspects?

**RESPONSE FORMAT (JSON only):**
{
    "overallScore": [0-100],
    "factualAccuracy": {
        "score": [0-100],
        "details": "explanation"
    },
    "currency": {
        "score": [0-100],
        "details": "explanation"
    },
    "completeness": {
        "score": [0-100],
        "details": "explanation"
    },
    "sourceAlignment": {
        "score": [0-100],
        "details": "explanation"
    },
    "trendingRelevance": {
        "score": [0-100],
        "details": "explanation"
    },
    "factualIssues": ["list of any factual concerns"],
    "recommendations": ["list of improvement suggestions"],
    "meetsThreshold": [true/false for 80% threshold]
}`;
    }

    // Create prompt for social media posts verification
    createSocialMediaPostsVerificationPrompt(socialMediaContent, topic, customTopicData, contentType) {
        const topicInfo = contentType === 'custom' 
            ? `Topic: ${customTopicData?.topic || topic}
Key Points: ${Array.isArray(customTopicData?.keyPoints) ? customTopicData.keyPoints.join(', ') : customTopicData?.keyPoints || 'Not specified'}
Keywords: ${Array.isArray(customTopicData?.keywords) ? customTopicData.keywords.join(', ') : customTopicData?.keywords || 'Not specified'}`
            : `Trending Topic: ${topic}`;

        return `You are an expert social media content analyst. Please verify if the following social media posts align with the specified topic and follow platform-specific best practices.

**SOCIAL MEDIA POSTS TO VERIFY:**
${socialMediaContent}

**TOPIC REQUIREMENTS:**
${topicInfo}

**VERIFICATION CRITERIA:**
1. Topic Alignment: Do all posts accurately reflect and stay relevant to the specified topic?
2. Platform Optimization: Are posts optimized for each platform's audience and format requirements?
3. Content Consistency: Is the core message consistent across all platforms while adapting to platform-specific styles?
4. Engagement Potential: Do the posts have good potential for engagement (likes, shares, comments)?
5. Hashtag Relevance: Are hashtags relevant and appropriate for the topic and platform?
6. Professional Quality: Are the posts well-written, error-free, and professional?

**PLATFORM-SPECIFIC ANALYSIS:**
- Twitter: Concise, engaging, appropriate hashtags
- Facebook: Conversational, community-focused
- Instagram: Visual-friendly, lifestyle-oriented, engaging hashtags
- LinkedIn: Professional, industry-focused, thought-leadership tone

**RESPONSE FORMAT (JSON only):**
{
    "overallScore": [0-100],
    "topicAlignment": {
        "score": [0-100],
        "details": "explanation of topic relevance across all posts"
    },
    "platformOptimization": {
        "score": [0-100],
        "details": "assessment of platform-specific adaptations",
        "platformBreakdown": {
            "twitter": {"score": [0-100], "feedback": "specific feedback"},
            "facebook": {"score": [0-100], "feedback": "specific feedback"},
            "instagram": {"score": [0-100], "feedback": "specific feedback"},
            "linkedin": {"score": [0-100], "feedback": "specific feedback"}
        }
    },
    "contentConsistency": {
        "score": [0-100],
        "details": "assessment of message consistency"
    },
    "engagementPotential": {
        "score": [0-100],
        "details": "evaluation of engagement factors"
    },
    "hashtagRelevance": {
        "score": [0-100],
        "details": "assessment of hashtag usage and relevance"
    },
    "professionalQuality": {
        "score": [0-100],
        "details": "assessment of writing quality and professionalism"
    },
    "recommendations": ["list of improvement suggestions"],
    "regenerationSuggestions": {
        "shouldRegenerate": [true/false - true if score below 80%],
        "primaryIssues": ["main problems that need addressing"],
        "specificImprovements": {
            "topicAlignment": "guidance for better topic relevance",
            "platformOptimization": "platform-specific improvement suggestions",
            "contentStyle": "suggestions for better platform-appropriate content",
            "engagement": "suggestions for improving engagement potential",
            "hashtags": "hashtag optimization suggestions"
        },
        "platformSpecificSuggestions": {
            "twitter": "specific improvements for Twitter posts",
            "facebook": "specific improvements for Facebook posts",
            "instagram": "specific improvements for Instagram posts",
            "linkedin": "specific improvements for LinkedIn posts"
        },
        "regenerationPrompt": "enhanced prompt suggestions for regeneration"
    },
    "meetsThreshold": [true/false for 80% threshold]
}`;
    }

    // Create prompt for image verification
    createImageVerificationPrompt(imageUrl, topic, context) {
        return `You are an expert visual content analyst. Please analyze the provided image and determine its relevance to the specified topic and context.

**IMAGE TO ANALYZE:** ${imageUrl}

**TOPIC:** ${topic}

**CONTEXT:** ${context}

**ANALYSIS CRITERIA:**
1. Visual Relevance: How well does the image relate to the topic visually?
2. Contextual Appropriateness: Is the image appropriate for the given context?
3. Content Alignment: Does the image support or enhance the topic discussion?
4. Professional Quality: Is the image of professional quality and suitable for publication?
5. Message Clarity: Does the image clearly communicate or support the topic?

**RESPONSE FORMAT (JSON only):**
{
    "relevanceScore": [0-100],
    "visualRelevance": {
        "score": [0-100],
        "details": "explanation"
    },
    "contextualAppropriateness": {
        "score": [0-100],
        "details": "explanation"
    },
    "contentAlignment": {
        "score": [0-100],
        "details": "explanation"
    },
    "professionalQuality": {
        "score": [0-100],
        "details": "explanation"
    },
    "messageClarity": {
        "score": [0-100],
        "details": "explanation"
    },
    "imageDescription": "brief description of what you see in the image",
    "recommendations": ["suggestions for improvement or replacement"],
    "regenerationSuggestions": {
        "shouldRegenerate": [true/false - true if score below 80%],
        "primaryIssues": ["main visual problems that need addressing"],
        "specificImprovements": {
            "visualElements": "guidance for better visual composition",
            "topicRelevance": "suggestions for more topic-relevant imagery",
            "professionalQuality": "suggestions for improving image quality",
            "contextAlignment": "guidance for better context fit"
        },
        "newImagePrompt": "enhanced image generation prompt for better results"
    },
    "meetsThreshold": [true/false for 80% threshold]
}`;
    }

    // Call Claude API
    async callClaude(prompt, includeVision = false, imageUrl = null) {
        const headers = {
            'Content-Type': 'application/json',
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01'
        };

        let messages;
        if (includeVision && imageUrl) {
            // For image analysis, fetch and encode the image for Claude Vision API
            let imageContent = [];
            
            try {
                // Handle base64 data URLs directly
                if (imageUrl.startsWith('data:image/')) {
                    const matches = imageUrl.match(/^data:image\/([a-zA-Z+]+);base64,(.+)$/);
                    if (matches) {
                        imageContent.push({
                            type: 'image',
                            source: {
                                type: 'base64',
                                media_type: `image/${matches[1]}`,
                                data: matches[2]
                            }
                        });
                    }
                } else {
                    // Fetch image from URL and convert to base64
                    const imageResponse = await axios.get(imageUrl, {
                        responseType: 'arraybuffer',
                        timeout: 30000
                    });
                    const base64Data = Buffer.from(imageResponse.data).toString('base64');
                    const contentType = imageResponse.headers['content-type'] || 'image/jpeg';
                    
                    imageContent.push({
                        type: 'image',
                        source: {
                            type: 'base64',
                            media_type: contentType,
                            data: base64Data
                        }
                    });
                }
                console.log('✅ Image fetched and encoded for Claude Vision analysis');
            } catch (imgError) {
                console.error('⚠️ Failed to fetch image for vision analysis:', imgError.message);
                // Fall back to text-only if image fetch fails
            }
            
            messages = [
                {
                    role: 'user',
                    content: [
                        ...imageContent,
                        {
                            type: 'text',
                            text: prompt
                        }
                    ]
                }
            ];
        } else {
            messages = [
                {
                    role: 'user',
                    content: prompt
                }
            ];
        }

        const payload = {
            model: this.model,
            max_tokens: 4000,
            messages: messages,
            temperature: 0.1 // Low temperature for consistent, analytical responses
        };

        try {
            const response = await axios.post(`${this.baseUrl}/messages`, payload, { headers });
            
            if (response.data && response.data.content && response.data.content[0]) {
                return response.data.content[0].text;
            } else {
                throw new Error('Invalid response format from Claude API');
            }
        } catch (error) {
            if (error.response) {
                if (error.response.status === 529) {
                    console.warn('⚠️ Claude API is overloaded (529). Returning minimal verification.');
                    return JSON.stringify({
                        verificationStatus: 'skipped',
                        reason: 'Claude API overloaded',
                        timestamp: new Date().toISOString()
                    });
                } else if (error.response.status === 401) {
                    throw new Error('Claude API authentication failed. Check your API key.');
                } else if (error.response.status === 429) {
                    throw new Error('Claude API rate limit exceeded.');
                }
            }
            throw error;
        }
    }

    // Parse blog verification response
    parseBlogVerificationResponse(response) {
        try {
            const cleanResponse = this.extractJsonFromResponse(response);
            const result = JSON.parse(cleanResponse);
            
            return {
                success: true,
                type: 'blog_verification',
                timestamp: new Date().toISOString(),
                ...result
            };
        } catch (error) {
            console.error('Error parsing blog verification response:', error.message);
            return {
                error: 'Failed to parse verification results',
                rawResponse: response
            };
        }
    }

    // Parse trending verification response
    parseTrendingVerificationResponse(response) {
        try {
            const cleanResponse = this.extractJsonFromResponse(response);
            const result = JSON.parse(cleanResponse);
            
            return {
                success: true,
                type: 'trending_verification',
                timestamp: new Date().toISOString(),
                ...result
            };
        } catch (error) {
            console.error('Error parsing trending verification response:', error.message);
            return {
                error: 'Failed to parse verification results',
                rawResponse: response
            };
        }
    }

    // Parse image verification response
    parseImageVerificationResponse(response, imageUrl) {
        try {
            const cleanResponse = this.extractJsonFromResponse(response);
            const result = JSON.parse(cleanResponse);
            
            return {
                success: true,
                imageUrl: imageUrl,
                timestamp: new Date().toISOString(),
                ...result
            };
        } catch (error) {
            console.error('Error parsing image verification response:', error.message);
            return {
                success: false,
                imageUrl: imageUrl,
                error: 'Failed to parse verification results',
                rawResponse: response
            };
        }
    }

    // Parse social media verification response
    parseSocialMediaVerificationResponse(response) {
        try {
            const cleanResponse = this.extractJsonFromResponse(response);
            const result = JSON.parse(cleanResponse);
            
            return {
                success: true,
                type: 'social_media_verification',
                timestamp: new Date().toISOString(),
                ...result
            };
        } catch (error) {
            console.error('Error parsing social media verification response:', error.message);
            return {
                success: false,
                error: 'Failed to parse social media verification results',
                rawResponse: response
            };
        }
    }

    // Create summary for image verification results
    createImageVerificationSummary(results) {
        const validResults = results.filter(r => r.success && r.relevanceScore !== undefined);
        
        if (validResults.length === 0) {
            return {
                averageScore: 0,
                totalImages: results.length,
                passedThreshold: 0,
                overallStatus: 'failed'
            };
        }

        const averageScore = validResults.reduce((sum, r) => sum + r.relevanceScore, 0) / validResults.length;
        const passedThreshold = validResults.filter(r => r.meetsThreshold).length;
        
        return {
            averageScore: Math.round(averageScore),
            totalImages: results.length,
            validImages: validResults.length,
            passedThreshold: passedThreshold,
            overallStatus: passedThreshold >= validResults.length * 0.8 ? 'passed' : 'needs_improvement'
        };
    }

    // Extract JSON from Claude response (handles cases where response includes extra text)
    extractJsonFromResponse(response) {
        try {
            // First try to parse the entire response
            const trimmed = response.trim();
            JSON.parse(trimmed);
            return trimmed;
        } catch (e) {
            // Try to find JSON object in the response
            const jsonMatches = response.match(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g);
            if (jsonMatches) {
                // Try each match to find valid JSON
                for (const match of jsonMatches) {
                    try {
                        JSON.parse(match);
                        return match;
                    } catch (e) {
                        continue;
                    }
                }
            }
            
            // Try to extract JSON between code blocks
            const codeBlockMatch = response.match(/```json?\s*([\s\S]*?)```/);
            if (codeBlockMatch && codeBlockMatch[1]) {
                return codeBlockMatch[1].trim();
            }
            
            // Last resort - return trimmed response
            return response.trim();
        }
    }

    // Sleep utility
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Check if service is available
    isAvailable() {
        return !!this.apiKey;
    }
}

module.exports = new ClaudeVerificationService();