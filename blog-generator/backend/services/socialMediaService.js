const OpenAI = require('openai');
const researchService = require('./researchService');
const company = require('../config/company');

class SocialMediaService {
    constructor() {
        this.openai = null;
    }

    getOpenAIClient() {
        if (!this.openai && process.env.OPENAI_API_KEY) {
            this.openai = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }
        return this.openai;
    }

    // Analyze topic to determine category and appropriate humanization context
    analyzeTopicForHumanization(topic) {
        const topicLower = (topic || '').toLowerCase();
        
        // Healthcare detection
        if (/phlebotomy|blood|patient|medical|health|doctor|nurse|hospital|clinic|therapy|treatment|medicare|insurance|healthcare|wellness/.test(topicLower)) {
            return {
                category: 'healthcare',
                tone: 'empathetic, professional, patient-focused',
                companyContext: true
            };
        }
        
        // Technology
        if (/ai|software|app|hackathon|coding|developer|tech|digital|automation|programming|startup/.test(topicLower)) {
            return {
                category: 'technology',
                tone: 'innovative, practical, forward-thinking',
                companyContext: false
            };
        }
        
        // Events/Festivals
        if (/festival|christmas|diwali|celebration|holiday|event|party|wedding|anniversary/.test(topicLower)) {
            return {
                category: 'events',
                tone: 'warm, festive, engaging, celebratory',
                companyContext: false
            };
        }
        
        // Business
        if (/business|marketing|sales|entrepreneur|strategy|growth|revenue|leadership/.test(topicLower)) {
            return {
                category: 'business',
                tone: 'strategic, results-oriented, professional',
                companyContext: false
            };
        }
        
        // Default
        return {
            category: 'general',
            tone: 'informative, engaging, accessible',
            companyContext: false
        };
    }

    // Build dynamic humanization prompt for social media
    buildSocialMediaHumanizationPrompt(topic, platform, topicAnalysis) {
        const { tone, companyContext } = topicAnalysis;
        
        let prompt = `Write in a ${tone} voice that feels genuine and human.

CRITICAL ANTI-AI RULES - MUST FOLLOW:
- Vary sentence lengths dramatically (mix 5-word punchy lines with longer ones)
- Use contractions naturally (we're, you'll, it's)

ABSOLUTELY FORBIDDEN PUNCTUATION (will cause errors if used):
- NEVER use em-dashes (—) - THIS IS BANNED
- NEVER use en-dashes (–) - THIS IS BANNED  
- NEVER use double-hyphens (--) - THIS IS BANNED
- NEVER write patterns like "topic—explanation" or "word—word"
- INSTEAD use: commas, periods, colons, or separate sentences
- Example BAD: "sustainable practices—how are you contributing"
- Example GOOD: "sustainable practices. How are you contributing"

OTHER RULES:
- NEVER use: "Furthermore", "Moreover", "In conclusion", "It's worth noting"
- Include a conversational hook or question
- Sound like a real person sharing valuable information
- Keep punctuation simple: periods, commas, colons, exclamation marks, question marks only`;

        if (companyContext) {
            prompt += `

When relevant, reference ${company.name} naturally:
- ${company.patientsServed ? Number(company.patientsServed).toLocaleString() + '+ patients served' : 'Thousands of patients served'} since ${company.foundedYear || '2004'}
- ${company.satisfactionRate || '99'}% patient satisfaction rate
- Specialists in ${company.primaryService}`;
        }

        return prompt;
    }

    // Remove AI artifacts and make content more human-friendly
    cleanupAIArtifacts(content) {
        if (!content) return content;
        
        let cleaned = content;
        
        // Remove horizontal rule dashes (3+ dashes on a line)
        cleaned = cleaned.replace(/^-{3,}$/gm, '');
        cleaned = cleaned.replace(/^_{3,}$/gm, '');
        
        // Remove double dashes
        cleaned = cleaned.replace(/\s*--\s*/g, ', ');
        
        // AGGRESSIVELY remove ALL em-dashes and en-dashes (common AI pattern)
        // Using Unicode escapes for reliability: \u2014 = em-dash (—), \u2013 = en-dash (–)
        
        // Pattern 1: "Word—Word" (no spaces) -> "Word: Word" (e.g., "OpenAI—ChatGPT" -> "OpenAI: ChatGPT")
        cleaned = cleaned.replace(/([A-Za-z])[\u2014\u2013]([A-Za-z])/g, '$1: $2');
        
        // Pattern 2: Em-dash/en-dash with spaces -> comma or period
        cleaned = cleaned.replace(/\s*[\u2014]\s*/g, '. ');  // em-dash with spaces -> period
        cleaned = cleaned.replace(/\s*[\u2013]\s*/g, ', ');  // en-dash with spaces -> comma
        
        // Pattern 3: Any remaining em-dashes/en-dashes (fallback)
        cleaned = cleaned.replace(/[\u2014]/g, ': ');  // remaining em-dash -> colon
        cleaned = cleaned.replace(/[\u2013]/g, ', ');  // remaining en-dash -> comma
        
        // Also handle the literal characters in case of encoding differences
        cleaned = cleaned.replace(/([A-Za-z])—([A-Za-z])/g, '$1: $2');
        cleaned = cleaned.replace(/([A-Za-z])–([A-Za-z])/g, '$1: $2');
        cleaned = cleaned.replace(/\s*—\s*/g, '. ');
        cleaned = cleaned.replace(/\s*–\s*/g, ', ');
        cleaned = cleaned.replace(/—/g, ': ');
        cleaned = cleaned.replace(/–/g, ', ');
        
        // Remove dashes used as separators WITHIN a line (space-dash-space pattern)
        // This is an AI pattern - humans don't write like "topic - explanation"
        // Preserve: bullet points at line start, hyphenated words, date ranges
        // Process line by line to avoid affecting bullet points
        cleaned = cleaned.split('\n').map(line => {
            const trimmedLine = line.trim();
            // Skip lines that start with bullet point (dash, asterisk, or bullet character)
            if (trimmedLine.match(/^[-*\u2022]/)) {
                return line;
            }
            // Remove space-dash-space within the line (hyphen, en-dash, em-dash)
            let processedLine = line.replace(/\s+[\-\u2013\u2014]\s+/g, ', ');
            // Remove standalone em-dash/en-dash separators
            processedLine = processedLine.replace(/\s*[\u2014\u2013]\s*/g, ', ');
            return processedLine;
        }).join('\n');
        
        // Clean up any resulting double commas or comma-period
        cleaned = cleaned.replace(/,\s*,/g, ',');
        cleaned = cleaned.replace(/,\s*\./g, '.');
        cleaned = cleaned.replace(/\.\s*,/g, '.');
        cleaned = cleaned.replace(/\.\s*\./g, '.');
        
        // Remove robotic transition words at start of sentences
        const roboticTransitions = [
            /(?:^|\.\s+)Furthermore,?\s+/gim,
            /(?:^|\.\s+)Moreover,?\s+/gim,
            /(?:^|\.\s+)Additionally,?\s+/gim,
            /(?:^|\.\s+)In conclusion,?\s+/gim,
            /(?:^|\.\s+)To summarize,?\s+/gim,
            /(?:^|\.\s+)In summary,?\s+/gim,
            /(?:^|\.\s+)Thus,?\s+/gim,
            /(?:^|\.\s+)Hence,?\s+/gim,
            /(?:^|\.\s+)Consequently,?\s+/gim,
        ];
        
        roboticTransitions.forEach(pattern => {
            cleaned = cleaned.replace(pattern, (match) => {
                return match.startsWith('.') ? '. ' : '';
            });
        });
        
        // Remove ChatGPT-style filler phrases (match with optional punctuation after)
        const chatgptPhrases = [
            // Common AI filler phrases
            /It's worth noting that[,\s]+/gi,
            /It is worth noting that[,\s]+/gi,
            /It is important to note that[,\s]+/gi,
            /It's important to note that[,\s]+/gi,
            /As mentioned earlier[,\s]+/gi,
            /As previously mentioned[,\s]+/gi,
            /In today's world[,\s]+/gi,
            /In this day and age[,\s]+/gi,
            /When it comes to\s+/gi,
            /At the end of the day[,\s]+/gi,
            /It goes without saying that[,\s]+/gi,
            /Needless to say[,\s]+/gi,
            /The fact of the matter is[,\s]+/gi,
            /All things considered[,\s]+/gi,
            /With that being said[,\s]+/gi,
            /That being said[,\s]+/gi,
            /Having said that[,\s]+/gi,
            // Additional AI-detectable phrases
            /In the realm of\s+/gi,
            /It is essential to\s+/gi,
            /One cannot overlook[,\s]+/gi,
            /This serves as\s+/gi,
            /It is crucial to\s+/gi,
            /plays a pivotal role/gi,
            /In the context of\s+/gi,
            /serves as a testament/gi,
            /It is no secret that[,\s]+/gi,
            /In light of[,\s]+/gi,
            /With that in mind[,\s]+/gi,
            /To put it simply[,\s]+/gi,
            /As such[,\s]+/gi,
            /In essence[,\s]+/gi,
            /Ultimately[,\s]+/gi,
            /Interestingly[,\s]+/gi,
            /Notably[,\s]+/gi,
            /Importantly[,\s]+/gi,
            /Significantly[,\s]+/gi,
            /It is widely known that[,\s]+/gi,
            /As we all know[,\s]+/gi,
            /One thing is certain[,\s]+/gi,
            /There is no doubt that[,\s]+/gi,
            /It is safe to say that[,\s]+/gi,
            /For all intents and purposes[,\s]+/gi,
            /In a nutshell[,\s]+/gi,
            /First and foremost[,\s]+/gi,
            /Last but not least[,\s]+/gi,
        ];
        
        chatgptPhrases.forEach(pattern => {
            cleaned = cleaned.replace(pattern, '');
        });
        
        // Fix capitalization after removals
        cleaned = cleaned.replace(/\.\s+([a-z])/g, (match, letter) => {
            return '. ' + letter.toUpperCase();
        });
        
        // Remove multiple spaces
        // Remove multiple SPACES on the same line (not newlines)
        cleaned = cleaned.replace(/[ \t]{2,}/g, ' ');
        
        // Remove excess line breaks
        cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
        
        return cleaned.trim();
    }

    // Clean all posts in a result set
    cleanupPostsContent(posts) {
        if (!posts) return posts;
        
        // Handle both array and object formats
        if (Array.isArray(posts)) {
            // If posts is already an array, clean each post
            return posts.map(post => {
                if (post && post.caption) {
                    return {
                        ...post,
                        caption: this.cleanupAIArtifacts(post.caption)
                    };
                }
                return post;
            });
        }
        
        // If posts is an object, convert to array after cleaning
        const cleanedArray = [];
        for (const [platform, postData] of Object.entries(posts)) {
            if (postData && postData.caption) {
                cleanedArray.push({
                    ...postData,
                    platform: platform,
                    caption: this.cleanupAIArtifacts(postData.caption)
                });
            } else if (postData) {
                cleanedArray.push({
                    ...postData,
                    platform: platform
                });
            }
        }
        
        console.log('🧹 AI artifacts cleanup applied to social media posts');
        return cleanedArray;
    }

    async generateSocialMediaPosts(type, data) {
        try {
            console.log('Starting social media post generation:', { type, data });
            
            // Extract model and humanize settings
            const model = data.model || 'gpt-3.5-turbo';
            const humanize = data.humanize ?? true;
            console.log(`📱 Using AI model: ${model}, Humanize: ${humanize}`);
            
            let research;
            
            // Step 1: Research based on type OR use blog content
            if (type === 'from-blog') {
                // Use blog content instead of research
                const { topic, blogContent, platforms = [] } = data;
                research = {
                    content: blogContent,
                    citations: [],
                    source: 'blog'
                };
                console.log('Using blog content for social media generation');
            } else if (type === 'custom') {
                const { topic, keypoints = [], keywords = [], platforms = [], additionalInfo = '' } = data;
                research = await researchService.researchCustomTopic(topic, keypoints, keywords, additionalInfo);
            } else if (type === 'trending') {
                const { topic, description = '', additionalInfo = '', platforms = [] } = data;
                research = await researchService.researchTrendingTopic(topic, description, additionalInfo);
            } else {
                throw new Error('Invalid social media generation type. Must be "custom", "trending", or "from-blog"');
            }

            console.log('Research completed for social media, source:', research.source);

            // Step 2: Generate social media posts using research
            const formattedResearch = researchService.formatResearchForBlog(research);
            
            let socialMediaPosts;
            if (type === 'from-blog') {
                socialMediaPosts = await this.generatePostsFromBlogContent(
                    data.topic,
                    data.blogContent,
                    data.platforms || ['twitter', 'facebook', 'instagram', 'linkedin'],
                    1, // Always 1 post per platform
                    formattedResearch,
                    model,
                    humanize
                );
            } else if (type === 'custom') {
                socialMediaPosts = await this.generatePostsFromCustomTopic(
                    data.topic,
                    data.keypoints || [],
                    data.keywords || [],
                    data.platforms || ['twitter', 'facebook', 'instagram', 'linkedin'],
                    1, // Always 1 post per platform
                    data.additionalInfo || '',
                    formattedResearch,
                    model,
                    humanize
                );
            } else if (type === 'trending') {
                socialMediaPosts = await this.generatePostsFromTrendingTopic(
                    data.topic,
                    data.description || '',
                    data.platforms || ['twitter', 'facebook', 'instagram', 'linkedin'],
                    1, // Always 1 post per platform
                    data.additionalInfo || '',
                    formattedResearch,
                    model,
                    humanize
                );
            }

            // Apply AI artifact cleanup to all posts
            const cleanedPosts = this.cleanupPostsContent(socialMediaPosts);
            
            // Create summary for frontend display
            const summary = this.createPostsSummary(cleanedPosts, data.platforms);

            return {
                posts: cleanedPosts,
                summary: summary,
                research: {
                    content: research.content,
                    citations: research.citations,
                    source: research.source
                }
            };

        } catch (error) {
            console.error('Error in generateSocialMediaPosts:', error.message);
            throw error;
        }
    }

    async generatePostsFromCustomTopic(topic, keypoints, keywords, platforms, postCount, additionalInfo, research, model = 'gpt-3.5-turbo', humanize = true) {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                throw new Error('OpenAI API key not configured');
            }

            const prompt = this.buildSocialMediaPrompt(topic, keypoints, keywords, platforms, postCount, additionalInfo, research, false);

            // Analyze topic for dynamic humanization
            const topicAnalysis = this.analyzeTopicForHumanization(topic);
            console.log(`Generating custom social media posts for platforms: ${platforms} with model: ${model}, category: ${topicAnalysis.category}`);
            
            // Adjust parameters based on topic category
            const aiParams = {
                temperature: topicAnalysis.category === 'events' ? 0.9 : 0.85,
                top_p: 0.95,
                frequency_penalty: 0.4,
                presence_penalty: 0.5
            };
            
            // Build dynamic system prompt based on topic
            const humanizationContext = this.buildSocialMediaHumanizationPrompt(topic, platforms, topicAnalysis);
            const systemPrompt = `You are a social media expert who writes like a real person, not a corporate bot. Create engaging, authentic posts that feel personal and conversational.

${humanizationContext}

Platform best practices with STRICT character limits:
- Twitter/X: MAX 200 characters total (including hashtags), concise, punchy, 3 hashtags max
- Facebook: MAX 500 characters total, conversational, community-focused, 5 hashtags max
- Instagram: MAX 400 characters total (including hashtags), visual storytelling, emotive captions, 15 hashtags max
- LinkedIn: MAX 800 characters total, professional but personable, industry insights, 5 hashtags max

IMPORTANT: Stay within these character limits. Include relevant hashtags and natural call-to-actions. NEVER use em-dashes (—) or en-dashes (–).`;
            
            const response = await openai.chat.completions.create({
                model: model,
                messages: [
                    {
                        role: 'system',
                        content: systemPrompt
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                max_tokens: 2000,
                ...aiParams
            });

            if (!response.choices || !response.choices[0] || !response.choices[0].message) {
                throw new Error('Invalid response from OpenAI API');
            }

            return this.parseSocialMediaResponse(response.choices[0].message.content, platforms, postCount);

        } catch (error) {
            console.error('Error generating custom social media posts:', error.message);
            throw error;
        }
    }

    async generatePostsFromTrendingTopic(topic, description, platforms, postCount, additionalInfo, research, model = 'gpt-3.5-turbo', humanize = true) {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                throw new Error('OpenAI API key not configured');
            }

            const prompt = this.buildSocialMediaPrompt(topic, [], [], platforms, postCount, additionalInfo, research, true, description);

            // Analyze topic for dynamic humanization
            const topicAnalysis = this.analyzeTopicForHumanization(topic);
            console.log(`Generating trending social media posts for platforms: ${platforms} with model: ${model}, category: ${topicAnalysis.category}`);
            
            // Adjust parameters for trending content
            const aiParams = {
                temperature: 0.9,
                top_p: 0.95,
                frequency_penalty: 0.4,
                presence_penalty: 0.5
            };
            
            // Build dynamic system prompt based on topic
            const humanizationContext = this.buildSocialMediaHumanizationPrompt(topic, platforms, topicAnalysis);
            const systemPrompt = `You are a social media expert who writes like a real person commenting on trending topics. Create engaging, timely posts that feel spontaneous and authentic.

${humanizationContext}

For trending content:
- React naturally to the news/trend
- Share a genuine perspective or insight
- Use conversational language and occasional humor
- Avoid sounding like a news anchor or corporate bot
- NEVER use em-dashes (—) or en-dashes (–) - use commas, colons, or periods instead

Platform best practices with STRICT character limits:
- Twitter/X: MAX 200 characters total (including hashtags), concise, punchy, 3 hashtags max
- Facebook: MAX 500 characters total, conversational, community-focused, 5 hashtags max
- Instagram: MAX 400 characters total (including hashtags), visual storytelling, emotive, 15 hashtags max
- LinkedIn: MAX 800 characters total, professional but personable, 5 hashtags max

IMPORTANT: Stay within these character limits. Include relevant hashtags and natural call-to-actions. NEVER use em-dashes or en-dashes.`;
            
            const response = await openai.chat.completions.create({
                model: model,
                messages: [
                    {
                        role: 'system',
                        content: systemPrompt
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                max_tokens: 2000,
                ...aiParams
            });

            if (!response.choices || !response.choices[0] || !response.choices[0].message) {
                throw new Error('Invalid response from OpenAI API');
            }

            return this.parseSocialMediaResponse(response.choices[0].message.content, platforms, postCount);

        } catch (error) {
            console.error('Error generating trending social media posts:', error.message);
            throw error;
        }
    }

    async generatePostsFromBlogContent(topic, blogContent, platforms, postCount, formattedResearch, model = 'gpt-3.5-turbo', humanize = true) {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                throw new Error('OpenAI API key not configured');
            }

            const prompt = this.buildSocialMediaPromptFromBlog(topic, blogContent, platforms, postCount);

            // Analyze topic for dynamic humanization
            const topicAnalysis = this.analyzeTopicForHumanization(topic);
            console.log(`Generating social media posts from blog content for platforms: ${platforms} with model: ${model}, category: ${topicAnalysis.category}`);
            
            // Adjust parameters based on topic category
            const aiParams = {
                temperature: 0.88,
                top_p: 0.95,
                frequency_penalty: 0.4,
                presence_penalty: 0.5
            };
            
            // Build dynamic system prompt based on topic
            const humanizationContext = this.buildSocialMediaHumanizationPrompt(topic, platforms, topicAnalysis);
            const systemPrompt = `You are a social media expert who reads blog posts and turns them into relatable, human-sounding social media content. Write like you're sharing something interesting with friends, not like corporate marketing copy.

${humanizationContext}

When converting blog content:
- Extract the most engaging points
- Add your own natural reaction or take
- Use conversational language
- Include relevant hashtags
- Create platform-appropriate formats
- NEVER use em-dashes (—) or en-dashes (–) - use commas, colons, or periods instead

Platform guidelines with STRICT character limits:
- Twitter/X: MAX 200 characters total (including hashtags), concise, punchy, 3 hashtags max
- Facebook: MAX 500 characters total, conversational, community-focused, 5 hashtags max
- Instagram: MAX 400 characters total (including hashtags), visual storytelling, emotive, 15 hashtags max
- LinkedIn: MAX 800 characters total, professional but personable, 5 hashtags max

IMPORTANT: Stay within these character limits. NEVER use em-dashes or en-dashes.`;
            
            const response = await openai.chat.completions.create({
                model: model,
                messages: [
                    {
                        role: 'system',
                        content: systemPrompt
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                max_tokens: 2000,
                ...aiParams
            });

            if (!response.choices || !response.choices[0] || !response.choices[0].message) {
                throw new Error('Invalid response from OpenAI API');
            }

            return this.parseSocialMediaResponse(response.choices[0].message.content, platforms, postCount);

        } catch (error) {
            console.error('Error generating social media posts from blog content:', error.message);
            throw error;
        }
    }

    buildSocialMediaPrompt(topic, keypoints, keywords, platforms, postCount, additionalInfo, research, isTrending = false, description = '') {
        const totalPosts = platforms.length; // Only 1 post per platform
        
        let prompt = `Create exactly 1 engaging social media post about "${topic}"${isTrending ? ' (currently trending)' : ''} for EACH of the following platforms: ${platforms.join(', ')}.

IMPORTANT: Generate exactly 1 post for EACH platform (total: ${totalPosts} posts).
Each platform should get 1 post with the same core content about "${topic}" but optimized for that specific platform.

Target Platforms: ${platforms.join(', ')}

Requirements:
- Create exactly 1 post for EACH selected platform (${totalPosts} total posts)
- All posts should cover the same core information about "${topic}" but be optimized for each platform
- Use the same message/content across platforms but adapt format and style for each platform
- Include relevant hashtags (3-10 per post depending on platform)
- Add engaging call-to-actions appropriate for each platform
- Make posts shareable and engaging
- Use current trends and popular formats
- Include emojis where appropriate

Platform Guidelines with STRICT Character Limits:
- Twitter: MAX 200 characters total (including hashtags), 3 hashtags max, concise, punchy, engaging questions
- Facebook: MAX 500 characters total, 5 hashtags max, storytelling, community building, conversational
- Instagram: MAX 400 characters total (including hashtags), 15 hashtags max, visual-focused, lifestyle angle, emoji-heavy
- LinkedIn: MAX 800 characters total, 5 hashtags max, professional tone, industry insights, formal

CRITICAL: Each post MUST stay within its character limit. Count characters before finalizing.

`;

        if (isTrending && description) {
            prompt += `Trending Context: ${description}

`;
        }

        if (keypoints && keypoints.length > 0) {
            prompt += `Key points to include in ALL posts:
${keypoints.map(point => `- ${point}`).join('\n')}

`;
        }

        if (keywords && keywords.length > 0) {
            prompt += `Important keywords to incorporate in ALL posts: ${keywords.join(', ')}

`;
        }

        if (additionalInfo) {
            prompt += `Additional context to include in ALL posts: ${additionalInfo}

`;
        }

        if (research) {
            prompt += `Research information to incorporate in ALL posts: ${research.substring(0, 1000)}...

`;
        }

        prompt += `Please format your response as follows, creating exactly 1 post for EACH platform:

${platforms.map((platform, platformIndex) => {
            return `**POST ${platformIndex + 1} - ${platform.toUpperCase()}**
[Platform-optimized content for ${platform} about "${topic}"]
**Hashtags:** #hashtag1 #hashtag2 #hashtag3
**Platform:** ${platform}
**Style:** [Educational/Entertaining/Inspirational/etc.]

`;
        }).join('')}

Remember: Each platform should get exactly 1 post with the same core information but optimized formatting.`;

        return prompt;
    }

    buildSocialMediaPromptFromBlog(topic, blogContent, platforms, postCount) {
        const totalPosts = platforms.length; // Only 1 post per platform
        
        // Truncate blog content if it's too long to fit in the prompt
        const maxBlogLength = 3000; // Keep reasonable length for API
        const truncatedBlog = blogContent.length > maxBlogLength 
            ? blogContent.substring(0, maxBlogLength) + '...'
            : blogContent;
        
        let prompt = `Create exactly 1 engaging social media post about "${topic}" for EACH of the following platforms: ${platforms.join(', ')}.

IMPORTANT: Generate exactly 1 post for EACH platform (total: ${totalPosts} posts).
Each platform should get 1 post with the same core content about "${topic}" but optimized for that specific platform.

Target Platforms: ${platforms.join(', ')}

BLOG CONTENT TO BASE POSTS ON:
"${truncatedBlog}"

Requirements:
- Create exactly 1 post for EACH selected platform (${totalPosts} total posts)
- Base the posts on the key points and insights from the blog content above
- Extract the most engaging and shareable points from the blog
- Adapt the tone and format for each platform while keeping the core message consistent
- Include relevant hashtags (3-10 per post depending on platform)
- Add engaging call-to-actions appropriate for each platform
- Make posts shareable and engaging
- Use emojis where appropriate

Platform-specific guidelines with STRICT Character Limits:
- Twitter: MAX 200 characters total (including hashtags), 3 hashtags max, concise, punchy, engaging questions
- Facebook: MAX 500 characters total, 5 hashtags max, narrative style, storytelling, community engagement
- Instagram: MAX 400 characters total (including hashtags), 15 hashtags max, visual focus, lifestyle angle, inspiring tone
- LinkedIn: MAX 800 characters total, 5 hashtags max, professional insights, industry expertise, thought leadership

CRITICAL: Each post MUST stay within its character limit.

Format each post exactly like this:

**POST 1**
[Post content here]

**Hashtags:** [hashtags]
**Platform:** [platform name]
**Style:** [Brief style description]

${platforms.map((platform, index) => `
**POST ${index + 1}**
[Create engaging ${platform} post based on blog content]

**Hashtags:** [${platform} appropriate hashtags]
**Platform:** ${platform}
**Style:** [Educational/Entertaining/Inspirational/etc.]

`).join('')}

Remember: Each platform should get exactly 1 post with the same core information from the blog but optimized formatting.`;

        return prompt;
    }

    parseSocialMediaResponse(response, platforms, postCount) {
        console.log(`Parsing response for ${platforms.length} platforms:`, platforms);
        const posts = [];
        const postBlocks = response.split('**POST ').filter(block => block.trim());
        console.log(`Found ${postBlocks.length} post blocks in AI response`);

        postBlocks.forEach((block, index) => {
            try {
                // Extract post content
                const lines = block.split('\n').filter(line => line.trim());
                let content = '';
                let hashtags = '';
                let platform = '';
                let style = '';

                let contentStarted = false;
                for (const line of lines) {
                    if (line.includes('**Hashtags:**')) {
                        hashtags = line.replace('**Hashtags:**', '').trim();
                    } else if (line.includes('**Platform:**')) {
                        platform = line.replace('**Platform:**', '').trim().toLowerCase();
                    } else if (line.includes('**Style:**')) {
                        style = line.replace('**Style:**', '').trim();
                    } else if (!line.startsWith('**') && !line.includes(' - [') && line.trim()) {
                        if (!contentStarted) {
                            contentStarted = true;
                        }
                        if (contentStarted && !line.includes('**')) {
                            content += line.trim() + '\n';
                        }
                    }
                }

                if (content.trim()) {
                    posts.push({
                        id: posts.length + 1,
                        content: content.trim(),
                        hashtags: hashtags,
                        platform: platform || (platforms[index % platforms.length] || 'general'),
                        style: style || 'engaging',
                        characterCount: content.trim().length,
                        timestamp: new Date().toISOString()
                    });
                }
            } catch (parseError) {
                console.warn('Error parsing post block:', parseError.message);
            }
        });

        // If parsing failed, create fallback posts
        if (posts.length === 0) {
            return this.createFallbackPosts(platforms, 1);
        }

        // Calculate expected number of posts (1 per platform)
        const expectedPosts = platforms.length;
        
        // Ensure we have exactly one post per platform
        const finalPosts = [];
        const usedPlatforms = new Set();

        // First, add successfully parsed posts
        posts.forEach(post => {
            if (finalPosts.length < expectedPosts && !usedPlatforms.has(post.platform.toLowerCase())) {
                usedPlatforms.add(post.platform.toLowerCase());
                finalPosts.push(post);
            }
        });

        // If we're missing posts for some platforms, create them
        if (finalPosts.length < expectedPosts) {
            console.warn(`Only got ${finalPosts.length} posts, expected ${expectedPosts} for platforms: ${platforms.join(', ')}. Filling in missing posts.`);
            
            platforms.forEach((platform, index) => {
                if (!usedPlatforms.has(platform.toLowerCase()) && finalPosts.length < expectedPosts) {
                    // Create a basic post for this platform
                    const fallbackContent = this.createSingleFallbackPost(platform, posts[0]?.content || "Exciting developments in this space!");
                    finalPosts.push(fallbackContent);
                    usedPlatforms.add(platform.toLowerCase());
                }
            });
        }

        return finalPosts.slice(0, expectedPosts);
    }

    createFallbackPosts(platforms, postCount = 1) {
        const fallbackPosts = [];
        const baseTemplate = {
            content: "🚀 Exciting developments in this space! What are your thoughts on the latest trends? Share your perspective below! 👇",
            hashtags: "#trending #innovation #discussion",
            style: "engaging"
        };

        // Create exactly 1 post for each platform
        platforms.forEach((platform, platformIndex) => {
            const platformOptimizedContent = this.optimizeContentForPlatform(baseTemplate.content, platform);
            
            fallbackPosts.push({
                id: platformIndex + 1,
                content: platformOptimizedContent,
                hashtags: baseTemplate.hashtags,
                platform: platform,
                style: baseTemplate.style,
                characterCount: platformOptimizedContent.length,
                timestamp: new Date().toISOString()
            });
        });

        return fallbackPosts;
    }

    createSingleFallbackPost(platform, baseContent) {
        const optimizedContent = this.optimizeContentForPlatform(baseContent, platform);
        
        return {
            id: Date.now() + Math.random(), // Unique ID
            content: optimizedContent,
            hashtags: "#trending #innovation #discussion",
            platform: platform,
            style: "engaging",
            characterCount: optimizedContent.length,
            timestamp: new Date().toISOString()
        };
    }

    optimizeContentForPlatform(content, platform) {
        switch (platform.toLowerCase()) {
            case 'twitter':
                // Shorten for Twitter's character limit
                return content.length > 240 ? content.substring(0, 240) + '...' : content;
            case 'linkedin':
                // Make more professional
                return content.replace(/🚀|🌟|💡/g, '').replace(/👇/g, '');
            case 'instagram':
                // Add more emojis
                return content + ' ✨';
            case 'facebook':
                // Keep as is for Facebook
                return content;
            default:
                return content;
        }
    }

    createPostsSummary(posts, platforms) {
        // Handle both object and array formats
        const postsArray = Array.isArray(posts) 
            ? posts 
            : Object.values(posts);
        
        const totalPosts = postsArray.length;
        let totalChars = 0;

        // Calculate total characters
        postsArray.forEach(post => {
            totalChars += post.characterCount || (post.caption ? post.caption.length : 0);
        });

        const averageLength = totalPosts > 0 ? Math.round(totalChars / totalPosts) : 0;

        return {
            totalPosts: totalPosts,
            averageLength: averageLength,
            platforms: platforms || postsArray.map(post => post.platform)
        };
    }

    getPlatformLimits(platform) {
        // Optimized character limits for best engagement
        // These match the UI display and AI prompt instructions
        const limits = {
            'twitter': { maxLength: 200, hashtagLimit: 3 },   // Short, punchy tweets
            'facebook': { maxLength: 500, hashtagLimit: 5 },  // Community-focused, conversational
            'instagram': { maxLength: 400, hashtagLimit: 15 }, // Visual storytelling with hashtags
            'linkedin': { maxLength: 800, hashtagLimit: 5 }   // Professional, thought leadership
        };

        return limits[platform.toLowerCase()] || { maxLength: 500, hashtagLimit: 5 };
    }

    validatePost(post, platform) {
        const limits = this.getPlatformLimits(platform);
        
        return {
            isValid: post.content.length <= limits.maxLength,
            characterCount: post.content.length,
            maxLength: limits.maxLength,
            hashtagCount: (post.hashtags.match(/#/g) || []).length,
            maxHashtags: limits.hashtagLimit
        };
    }
}

module.exports = new SocialMediaService();