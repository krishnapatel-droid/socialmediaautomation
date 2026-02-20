const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const company = require('../config/company');

/**
 * Image Analysis Service - Hybrid AI Approach
 * 
 * Uses GPT-4o Vision for image analysis and Claude Sonnet 4 for caption generation.
 * This service is used when users manually upload images to generate relevant
 * social media captions with hashtags.
 */
class ImageAnalysisService {
    constructor() {
        this.openai = null;
        this.anthropic = null;
    }

    // ============================================================
    // UTILITY: Get OpenAI Client (GPT-4o Vision)
    // ============================================================
    getOpenAIClient() {
        if (!this.openai && process.env.OPENAI_API_KEY) {
            this.openai = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }
        return this.openai;
    }

    // ============================================================
    // UTILITY: Get Anthropic Client (Claude Sonnet 4)
    // ============================================================
    getAnthropicClient() {
        if (!this.anthropic && process.env.CLAUDE_API_KEY) {
            this.anthropic = new Anthropic({
                apiKey: process.env.CLAUDE_API_KEY
            });
        }
        return this.anthropic;
    }

    // ============================================================
    // GPT-4o VISION: Analyze Image
    // Extracts context, elements, keywords, and caption themes from image
    // ============================================================
    async analyzeImage(imageUrl) {
        console.log('🔍 Analyzing image with GPT-4o Vision:', imageUrl.substring(0, 80) + '...');
        
        const openai = this.getOpenAIClient();
        if (!openai) {
            throw new Error('OpenAI API key not configured');
        }

        try {
            const response = await openai.chat.completions.create({
                model: 'gpt-4o',
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert image analyst for a healthcare marketing company (myOnsite Healthcare).
Your job is to analyze images and extract context for social media caption generation.

Respond ONLY with valid JSON in this exact format:
{
    "topic": "Brief topic description (5-10 words)",
    "category": "healthcare|technology|business|events|lifestyle|general",
    "elements": ["element1", "element2", "element3"],
    "setting": "Description of the environment/setting",
    "mood": "Emotional tone of the image",
    "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"],
    "captionThemes": ["theme1", "theme2", "theme3"],
    "isHealthcareRelated": true/false,
    "suggestedAngle": "Best angle for social media content",
    "confidence": 0.0-1.0
}

Be specific and actionable. Focus on what would make engaging social media content.`
                    },
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'text',
                                text: 'Analyze this image and provide context for social media caption generation. Focus on identifying the main subject, setting, mood, and themes that would work well for healthcare/professional social media posts.'
                            },
                            {
                                type: 'image_url',
                                image_url: {
                                    url: imageUrl,
                                    detail: 'high'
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
            let analysis;
            try {
                // Extract JSON from response (handle markdown code blocks)
                const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || 
                                 content.match(/```\s*([\s\S]*?)\s*```/) ||
                                 [null, content];
                analysis = JSON.parse(jsonMatch[1] || content);
            } catch (parseError) {
                console.error('Failed to parse GPT-4o response as JSON:', content);
                // Return a basic analysis structure
                analysis = {
                    topic: 'Uploaded image content',
                    category: 'general',
                    elements: ['subject', 'background'],
                    setting: 'Professional environment',
                    mood: 'Professional',
                    keywords: ['quality', 'professional', 'service'],
                    captionThemes: ['quality service', 'professional care'],
                    isHealthcareRelated: false,
                    suggestedAngle: 'Professional and informative',
                    confidence: 0.5
                };
            }

            console.log('✅ GPT-4o Vision analysis complete:', {
                topic: analysis.topic,
                category: analysis.category,
                keywordCount: analysis.keywords?.length || 0,
                confidence: analysis.confidence
            });

            return analysis;

        } catch (error) {
            console.error('❌ GPT-4o Vision analysis failed:', error.message);
            throw error;
        }
    }

    // ============================================================
    // CLAUDE SONNET 4: Generate Captions from Analysis
    // Creates platform-specific captions with hashtags
    // ============================================================
    async generateCaptionsFromAnalysis(analysis, platforms, existingTopic = null) {
        console.log('✨ Generating captions with Claude Sonnet 4 for platforms:', platforms);
        
        const anthropic = this.getAnthropicClient();
        if (!anthropic) {
            throw new Error('Anthropic API key not configured');
        }

        // Get company context for healthcare-related content
        const companyContext = analysis.isHealthcareRelated ? company.getContextForPrompt() : '';
        
        // Use existing topic if provided, otherwise use analyzed topic
        const topic = existingTopic || analysis.topic;

        const platformLimits = {
            instagram: { chars: 2200, hashtags: '3-5', tone: 'engaging, visual-focused, inspiring' },
            facebook: { chars: 500, hashtags: '2-3', tone: 'conversational, community-focused' },
            twitter: { chars: 280, hashtags: '1-2', tone: 'concise, punchy, attention-grabbing' },
            linkedin: { chars: 700, hashtags: '2-3', tone: 'professional, thought-leadership' }
        };

        const platformInstructions = platforms.map(platform => {
            const limits = platformLimits[platform] || platformLimits.instagram;
            return `
**${platform.toUpperCase()}:**
- Character limit: ${limits.chars}
- Hashtags: ${limits.hashtags} relevant hashtags
- Tone: ${limits.tone}
- Include a call-to-action appropriate for ${platform}`;
        }).join('\n');

        const prompt = `You are a social media content expert creating captions for uploaded images.

IMAGE ANALYSIS:
- Topic: ${topic}
- Category: ${analysis.category}
- Elements: ${analysis.elements?.join(', ') || 'various elements'}
- Setting: ${analysis.setting || 'professional setting'}
- Mood: ${analysis.mood || 'professional'}
- Keywords: ${analysis.keywords?.join(', ') || 'quality, professional'}
- Caption Themes: ${analysis.captionThemes?.join(', ') || 'quality service'}
- Suggested Angle: ${analysis.suggestedAngle || 'professional and informative'}

${companyContext ? `COMPANY CONTEXT:\n${companyContext}\n` : ''}

Create engaging social media captions for EACH of these platforms:
${platformInstructions}

CRITICAL RULES:
1. Each caption MUST be unique and optimized for its platform
2. Include relevant hashtags at the end of each caption
3. Use emojis appropriately (more for Instagram, fewer for LinkedIn)
4. Stay within character limits
5. Make content feel authentic and human, not AI-generated
6. Reference the image content naturally
7. Include a clear call-to-action

Respond ONLY with valid JSON in this exact format:
{
    "instagram": {
        "content": "Caption text here...",
        "hashtags": "#Hashtag1 #Hashtag2 #Hashtag3"
    },
    "facebook": {
        "content": "Caption text here...",
        "hashtags": "#Hashtag1 #Hashtag2"
    },
    "twitter": {
        "content": "Caption text here...",
        "hashtags": "#Hashtag1 #Hashtag2"
    },
    "linkedin": {
        "content": "Caption text here...",
        "hashtags": "#Hashtag1 #Hashtag2"
    }
}

Only include platforms that were requested: ${platforms.join(', ')}`;

        try {
            const response = await anthropic.messages.create({
                model: 'claude-sonnet-4-20250514',
                max_tokens: 1500,
                temperature: 0.75,
                messages: [
                    {
                        role: 'user',
                        content: prompt
                    }
                ]
            });

            const content = response.content[0]?.text;
            if (!content) {
                throw new Error('Claude returned empty response');
            }

            // Parse JSON response
            let captions;
            try {
                // Extract JSON from response (handle markdown code blocks)
                const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || 
                                 content.match(/```\s*([\s\S]*?)\s*```/) ||
                                 [null, content];
                captions = JSON.parse(jsonMatch[1] || content);
            } catch (parseError) {
                console.error('Failed to parse Claude response as JSON:', content);
                throw new Error('Failed to parse caption response');
            }

            // Validate and clean captions
            const validatedCaptions = {};
            for (const platform of platforms) {
                if (captions[platform]) {
                    validatedCaptions[platform] = {
                        content: captions[platform].content || '',
                        hashtags: captions[platform].hashtags || ''
                    };
                    
                    // Ensure content meets character limits
                    const limit = platformLimits[platform]?.chars || 2200;
                    if (validatedCaptions[platform].content.length > limit) {
                        validatedCaptions[platform].content = 
                            validatedCaptions[platform].content.substring(0, limit - 3) + '...';
                    }
                }
            }

            console.log('✅ Claude caption generation complete:', {
                platforms: Object.keys(validatedCaptions),
                contentLengths: Object.fromEntries(
                    Object.entries(validatedCaptions).map(([k, v]) => [k, v.content.length])
                )
            });

            return validatedCaptions;

        } catch (error) {
            console.error('❌ Claude caption generation failed:', error.message);
            throw error;
        }
    }

    // ============================================================
    // MAIN: Analyze Image and Generate Captions (Combined)
    // Single method for the full hybrid AI flow
    // ============================================================
    async analyzeAndGenerateCaptions(imageUrl, platforms, existingTopic = null) {
        console.log('🚀 Starting hybrid AI image analysis and caption generation');
        console.log('   Image URL:', imageUrl.substring(0, 80) + '...');
        console.log('   Platforms:', platforms);
        console.log('   Existing Topic:', existingTopic || 'None (will use analyzed topic)');

        // Step 1: Analyze image with GPT-4o Vision
        const analysis = await this.analyzeImage(imageUrl);

        // Step 2: Generate captions with Claude Sonnet 4
        const captions = await this.generateCaptionsFromAnalysis(analysis, platforms, existingTopic);

        return {
            success: true,
            analysis,
            captions,
            metadata: {
                imageUrl: imageUrl,
                platforms: platforms,
                analyzedAt: new Date().toISOString(),
                models: {
                    analysis: 'gpt-4o',
                    captions: 'claude-sonnet-4-20250514'
                }
            }
        };
    }
}

module.exports = new ImageAnalysisService();



