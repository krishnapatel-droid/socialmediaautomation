const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const axios = require('axios');
const researchService = require('./researchService');
const company = require('../config/company');
const linkManager = require('../utils/linkManager');
const titleFormulas = require('../utils/titleFormulas');

class BlogService {
    constructor() {
        this.openai = null;
        this.anthropic = null;
        
        // Model fallback chains - if primary model fails, try alternatives
        this.fallbackChains = {
            'gpt-4': ['gpt-3.5-turbo', 'claude-3-haiku-20240307'],
            'gpt-4-turbo': ['gpt-4', 'gpt-3.5-turbo'],
            'gpt-4o': ['gpt-4-turbo', 'gpt-3.5-turbo'],
            'gpt-3.5-turbo': ['claude-3-haiku-20240307'],
            'claude-sonnet-4-20250514': ['claude-3-5-haiku-20241022', 'gpt-4'],
            'claude-3-5-haiku-20241022': ['claude-3-haiku-20240307', 'gpt-3.5-turbo'],
            'claude-3-haiku-20240307': ['gpt-3.5-turbo'],
            'gemini-2.0-flash-exp': ['gemini-1.5-flash', 'gpt-4'],
            'gemini-1.5-flash': ['gpt-4', 'gpt-3.5-turbo']
        };
        
        // Retry configuration
        this.maxRetries = 3;
        this.baseRetryDelay = 2000; // 2 seconds
    }

    // ============================================================
    // UTILITY: Brand & Link helpers (dynamic from company config)
    // ============================================================
    
    /**
     * Get brand name components for building dynamic regex patterns.
     * Derives everything from company.name so it works for any company.
     */
    _getBrand() {
        const name = company.name; // e.g. "myOnsite Healthcare"
        const words = name.split(/\s+/);
        const first = words[0]; // e.g. "myOnsite"
        const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const escapedFirst = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Matches full name OR first word (e.g. "myOnsite Healthcare" or "myOnsite")
        const pattern = `(?:${escapedName}|${escapedFirst})`;
        return { name, first, escapedName, escapedFirst, pattern };
    }

    /**
     * Get the company domain (without protocol) escaped for use in regex.
     */
    _getDomainPattern() {
        const domain = company.website.replace(/^https?:\/\//, '').replace(/\/$/, '');
        return domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * Look up an internal link from company.internalLinks by keyword match on anchor or context.
     * Returns the first match, or null.
     */
    _findInternalLink(keyword) {
        if (!this._allInternalLinks) {
            this._allInternalLinks = [];
            for (const category of Object.values(company.internalLinks || {})) {
                if (Array.isArray(category)) this._allInternalLinks.push(...category);
            }
        }
        const kw = keyword.toLowerCase();
        return this._allInternalLinks.find(l =>
            l.anchor.toLowerCase().includes(kw) ||
            (l.context && l.context.toLowerCase().includes(kw))
        ) || null;
    }

    /**
     * Get the first internal link from a specific category.
     */
    _getInternalLinkByCategory(category, index = 0) {
        const links = company.internalLinks?.[category];
        if (Array.isArray(links) && links[index]) return links[index];
        return null;
    }

    // ============================================================
    // UTILITY: Sleep helper for delays
    // ============================================================
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // ============================================================
    // UTILITY: Token Estimation
    // Estimates tokens for a given text (approx 4 chars = 1 token for English)
    // ============================================================
    estimateTokens(text) {
        if (!text) return 0;
        // GPT-4 average: 1 token ≈ 4 characters for English text
        return Math.ceil(text.length / 4);
    }

    // ============================================================
    // UTILITY: Validate Token Limit
    // Checks if the request will likely exceed model token limits
    // ============================================================
    validateTokenLimit(topic, keypoints = [], keywords = [], blogLength = 'medium') {
        const inputText = [
            topic,
            ...keypoints,
            ...keywords
        ].join(' ');
        
        const inputTokens = this.estimateTokens(inputText);
        
        // Estimate output tokens based on word count
        const wordCountMatch = blogLength.match(/(\d+)/);
        const targetWords = wordCountMatch ? parseInt(wordCountMatch[1]) : 800;
        const outputTokens = Math.ceil(targetWords * 1.5); // 1 word ≈ 1.5 tokens
        
        const totalEstimate = inputTokens + outputTokens + 2000; // +2000 for system prompt
        
        // GPT-4 context window is 8192 tokens (standard), 128k for turbo
        const limits = {
            'gpt-3.5-turbo': 4096,
            'gpt-4': 8192,
            'gpt-4-turbo': 128000,
            'gpt-4o': 128000,
            'claude-3-haiku-20240307': 200000,
            'claude-3-5-haiku-20241022': 200000,
            'claude-sonnet-4-20250514': 200000,
            'gemini-2.0-flash-exp': 100000,
            'gemini-1.5-flash': 100000
        };
        
        return {
            inputTokens,
            outputTokens,
            totalEstimate,
            limits,
            warning: totalEstimate > 8000 ? 
                `Estimated ${totalEstimate} tokens may exceed standard limits. Consider using gpt-4-turbo or Claude.` : null
        };
    }

    // ============================================================
    // UTILITY: Word Count Validation
    // Validates generated content meets word count requirements
    // ============================================================
    validateWordCount(content, targetRange) {
        if (!content) return { actual: 0, inRange: false, shortBy: 0, longBy: 0 };
        
        // Strip HTML tags and count words
        const textOnly = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const words = textOnly.split(' ').filter(w => w.length > 0);
        const actualCount = words.length;
        
        // Parse target range (e.g., "800-1200 words" or "medium")
        const ranges = {
            'short': { min: 300, max: 500 },
            'medium': { min: 800, max: 1200 },
            'long': { min: 1500, max: 2000 },
            'extra-long': { min: 2000, max: 3000 }
        };
        
        let min = 800, max = 1200; // defaults
        
        if (ranges[targetRange]) {
            min = ranges[targetRange].min;
            max = ranges[targetRange].max;
        } else {
            const rangeMatch = targetRange.match(/(\d+)[-–](\d+)/);
            if (rangeMatch) {
                min = parseInt(rangeMatch[1]);
                max = parseInt(rangeMatch[2]);
            } else {
                const singleMatch = targetRange.match(/(\d+)/);
                if (singleMatch) {
                    min = parseInt(singleMatch[1]) * 0.8;
                    max = parseInt(singleMatch[1]) * 1.2;
                }
            }
        }
        
        const inRange = actualCount >= min * 0.8 && actualCount <= max * 1.2;
        const shortBy = Math.max(0, min - actualCount);
        const longBy = Math.max(0, actualCount - max);
        
        const result = {
            actual: actualCount,
            target: { min, max },
            inRange,
            shortBy,
            longBy,
            percentage: Math.round((actualCount / ((min + max) / 2)) * 100)
        };
        
        if (!inRange) {
            if (shortBy > 0) {
                console.warn(`⚠️ Word count validation: Content is ${shortBy} words SHORT of minimum (${actualCount}/${min})`);
            } else if (longBy > 0) {
                console.warn(`⚠️ Word count validation: Content is ${longBy} words OVER maximum (${actualCount}/${max})`);
            }
        } else {
            console.log(`✅ Word count validation: ${actualCount} words (target: ${min}-${max})`);
        }
        
        return result;
    }

    // ============================================================
    // CORE: Generate with Retry (Exponential Backoff)
    // Wraps the main generate function with automatic retries
    // ============================================================
    async generateWithRetry(generateFn, maxRetries = this.maxRetries) {
        let lastError = null;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                console.log(`📝 Blog generation attempt ${attempt}/${maxRetries}...`);
                const result = await generateFn();
                console.log(`✅ Blog generation succeeded on attempt ${attempt}`);
                return result;
            } catch (error) {
                lastError = error;
                console.error(`❌ Attempt ${attempt} failed: ${error.message}`);
                
                // Don't retry on certain errors
                if (error.message.includes('API key') || 
                    error.message.includes('authentication') ||
                    error.message.includes('not configured')) {
                    throw error; // Don't retry auth errors
                }
                
                if (attempt < maxRetries) {
                    const delay = this.baseRetryDelay * Math.pow(2, attempt - 1); // 2s, 4s, 8s
                    console.log(`⏳ Waiting ${delay/1000}s before retry...`);
                    await this.sleep(delay);
                }
            }
        }
        
        throw new Error(`Blog generation failed after ${maxRetries} attempts. Last error: ${lastError.message}`);
    }

    // ============================================================
    // CORE: Generate with Fallback Chain
    // If primary model fails, automatically tries fallback models
    // ============================================================
    async generateWithFallback(topic, keypoints, keywords, blogLength, context, facts, primaryModel, humanize) {
        const modelsToTry = [primaryModel, ...(this.fallbackChains[primaryModel] || [])];
        let lastError = null;
        
        for (const model of modelsToTry) {
            try {
                console.log(`🔄 Attempting blog generation with model: ${model}`);
                
                const result = await this.generateWithRetry(async () => {
                    return await this._generateBlogInternal(
                        topic, keypoints, keywords, blogLength, context, facts, model, humanize
                    );
                }, 2); // 2 retries per model
                
                if (model !== primaryModel) {
                    console.log(`✅ Fallback successful: Used ${model} instead of ${primaryModel}`);
                }
                
                return {
                    content: result,
                    model: model,
                    usedFallback: model !== primaryModel,
                    originalModel: primaryModel
                };
            } catch (error) {
                lastError = error;
                console.warn(`⚠️ Model ${model} failed: ${error.message}`);
                
                // If this was the last model, throw
                if (model === modelsToTry[modelsToTry.length - 1]) {
                    throw error;
                }
                
                console.log(`🔄 Trying next fallback model...`);
            }
        }
        
        throw new Error(`All models failed. Last error: ${lastError?.message}`);
    }

    getOpenAIClient() {
        if (!this.openai && process.env.OPENAI_API_KEY) {
            this.openai = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }
        return this.openai;
    }

    getAnthropicClient() {
        if (!this.anthropic && process.env.CLAUDE_API_KEY) {
            this.anthropic = new Anthropic({
                apiKey: process.env.CLAUDE_API_KEY
            });
        }
        return this.anthropic;
    }
    
    // Determine which provider to use based on model name
    getProviderFromModel(model) {
        if (model.startsWith('claude')) {
            return 'anthropic';
        } else if (model.startsWith('llama') || model.includes('sonar')) {
            return 'perplexity';
        }
        return 'openai';
    }

    // Analyze topic to determine category and appropriate humanization context
    analyzeTopicForHumanization(topic) {
        const topicLower = (topic || '').toLowerCase();
        
        // Healthcare detection - includes company context for healthcare topics
        if (/phlebotomy|blood|patient|medical|health|doctor|nurse|hospital|clinic|therapy|treatment|medicare|insurance|healthcare|wellness|diagnosis|symptom|medicine/.test(topicLower)) {
            return {
                category: 'healthcare',
                persona: 'experienced healthcare professional with 10+ years in patient care',
                tone: 'empathetic, authoritative, patient-focused',
                companyContext: true,
                industry: 'healthcare industry'
            };
        }
        
        // Technology detection
        if (/ai|software|app|hackathon|coding|developer|tech|digital|automation|programming|startup|saas|cloud|data|algorithm|machine learning|cybersecurity/.test(topicLower)) {
            return {
                category: 'technology',
                persona: 'tech-savvy industry expert with deep technical knowledge',
                tone: 'innovative, practical, forward-thinking',
                companyContext: false,
                industry: 'technology sector'
            };
        }
        
        // Events/Festivals/Celebrations
        if (/festival|christmas|diwali|celebration|holiday|event|party|wedding|anniversary|thanksgiving|easter|hanukkah|new year|birthday/.test(topicLower)) {
            return {
                category: 'events',
                persona: 'enthusiastic event specialist who loves bringing people together',
                tone: 'warm, festive, engaging, celebratory',
                companyContext: false,
                industry: 'events and celebrations'
            };
        }
        
        // Business/Marketing
        if (/business|marketing|sales|entrepreneur|strategy|growth|revenue|profit|leadership|management|branding|customer|roi|investment/.test(topicLower)) {
            return {
                category: 'business',
                persona: 'seasoned business strategist with proven track record',
                tone: 'strategic, results-oriented, professional, actionable',
                companyContext: false,
                industry: 'business and marketing'
            };
        }
        
        // Education/Learning
        if (/education|learning|school|university|student|teacher|training|course|curriculum|study|academic|research|degree/.test(topicLower)) {
            return {
                category: 'education',
                persona: 'experienced educator passionate about knowledge sharing',
                tone: 'informative, encouraging, clear, supportive',
                companyContext: false,
                industry: 'education sector'
            };
        }
        
        // Finance/Money
        if (/finance|money|investment|banking|loan|credit|mortgage|savings|budget|tax|accounting|wealth|retirement|insurance(?!.*health)/.test(topicLower)) {
            return {
                category: 'finance',
                persona: 'financial expert with deep market understanding',
                tone: 'trustworthy, precise, informative, practical',
                companyContext: false,
                industry: 'financial services'
            };
        }
        
        // Travel/Lifestyle
        if (/travel|vacation|trip|destination|hotel|flight|tourism|adventure|explore|journey|getaway/.test(topicLower)) {
            return {
                category: 'travel',
                persona: 'seasoned traveler who has explored diverse destinations',
                tone: 'adventurous, inspiring, descriptive, authentic',
                companyContext: false,
                industry: 'travel and lifestyle'
            };
        }
        
        // Food/Culinary
        if (/food|recipe|cooking|restaurant|cuisine|chef|meal|diet|nutrition|ingredient|culinary/.test(topicLower)) {
            return {
                category: 'food',
                persona: 'passionate culinary enthusiast with kitchen expertise',
                tone: 'appetizing, warm, descriptive, inviting',
                companyContext: false,
                industry: 'food and culinary'
            };
        }
        
        // Default/General - works for any topic
        return {
            category: 'general',
            persona: 'knowledgeable content expert with broad industry experience',
            tone: 'informative, engaging, accessible, professional',
            companyContext: false,
            industry: 'this field'
        };
    }

    // ============================================================
    // Topic-aware content angles for unique blog generation
    // Each category has its own set of narrative angles
    // ============================================================
    _getTopicAwareContentAngle(category, topic) {
        const anglesByCategory = {
            healthcare: [
                'Open with a patient who is managing a chronic condition and dreads the monthly lab visit cycle. Show how the process disrupts their entire day.',
                'Frame around a busy working parent who just got a call that their child needs follow-up blood work. Show the scheduling nightmare from their perspective.',
                'Center on an elderly patient living alone whose doctor ordered urgent labs. Describe the real barriers: transportation, mobility, weather, waiting rooms.',
                'Start with someone who just received an unexpected abnormal result and needs repeat testing within 48 hours. Capture the anxiety and urgency.',
                'Write from the perspective of a needle-phobic adult who has been avoiding blood work for 2+ years. Show the psychological cost of avoidance.',
                'Open with a caregiver managing healthcare for three family members across two different conditions. Show the coordination burden.',
                'Frame around a post-surgical patient on blood thinners who needs weekly INR monitoring. Show the physical toll of frequent clinic trips during recovery.',
                'Start with a rural patient who lives 45+ minutes from the nearest lab. Describe the hidden costs: gas, time off work, childcare.',
                'Center on a night-shift worker whose available hours never align with lab operating hours. Show the catch-22 of shift work and healthcare.',
                'Open with a newly diagnosed diabetic overwhelmed by the frequency of testing their doctor recommended. Show the information overload.',
                'Frame around a clinical trial participant who needs precise, scheduled blood draws but struggles with clinic accessibility.',
                'Start with someone preparing for a major surgery who needs multiple pre-op panels done within a tight timeframe.'
            ],
            technology: [
                'Open with a developer who just spent 40 hours debugging a problem that the right tool could have prevented. Show the cost of not knowing.',
                'Frame around a startup founder evaluating three competing solutions at 2am before a board meeting. Make the decision stakes real.',
                'Center on a non-technical business owner trying to understand why their team is recommending this technology. Translate the jargon.',
                'Start with a team that adopted the wrong solution 6 months ago and now faces a painful migration. Show what they wish they had known.',
                'Write from the perspective of a solo developer building something ambitious with limited resources. Every tool choice matters more.',
                'Open with a CTO presenting a technology roadmap to skeptical executives. Show the business case behind the technical decisions.'
            ],
            business: [
                'Open with an entrepreneur who just realized their marketing budget has been wasted on the wrong channels for 6 months. Show the data wake-up call.',
                'Frame around a small business owner comparing their approach to a competitor who is growing 3x faster. What is the competitor doing differently?',
                'Center on a marketing manager presenting quarterly results that underperformed. The board wants answers and a new strategy by Friday.',
                'Start with a business that pivoted successfully by abandoning conventional wisdom. Show what counterintuitive decision made the difference.',
                'Write from the perspective of a freelancer scaling to an agency. Every process that worked at one client breaks at ten clients.',
                'Open with a company that just lost their biggest client and needs to rebuild revenue fast. Urgency drives better strategy.'
            ],
            education: [
                'Open with a student who followed all the conventional study advice and still failed their exam. What actually works vs. what sounds good.',
                'Frame around a career changer in their 30s weighing the real costs and benefits of going back to school vs. self-learning.',
                'Center on a teacher who discovered that 80% of their students were not actually learning despite passing tests. Show the gap.',
                'Start with a parent trying to decide between three very different educational paths for their child, each with strong advocates.'
            ],
            finance: [
                'Open with someone who followed popular financial advice for 5 years and has less to show for it than they expected. Show where the advice fails.',
                'Frame around a couple with conflicting financial priorities trying to align on a plan before a major life change.',
                'Center on a professional who just received an inheritance and is paralyzed by the fear of making the wrong decision with it.',
                'Start with a small business owner who does not understand why they are profitable on paper but always short on cash.'
            ],
            events: [
                'Open with a host who planned everything by the book but the event still felt flat. Show what the planning guides never tell you.',
                'Frame around someone planning this event on a tight budget who discovered that the most memorable elements cost almost nothing.',
                'Center on a family merging two different cultural traditions into one celebration. Show the creativity in bridging differences.'
            ],
            travel: [
                'Open with a traveler who followed the top-10 list and left disappointed. Show what the locals actually recommend instead.',
                'Frame around someone who had a trip go completely wrong and it became their best travel story. Show the unexpected value of mishaps.',
                'Center on a family planning a trip that needs to work for a 5-year-old AND a 75-year-old. The real logistics no blog covers.'
            ],
            food: [
                'Open with a home cook who tried a restaurant-famous dish at home and it tasted nothing like the original. Show the missing knowledge.',
                'Frame around someone with a dietary restriction who refuses to settle for bland alternatives. Show the creative solutions.',
                'Center on a family tradition recipe that is being adapted for modern health needs without losing its soul.'
            ],
            general: [
                'Open with a specific person in a specific situation where this topic directly impacts their daily life. Make it feel real, not theoretical.',
                'Frame around someone who thought they understood this topic until they encountered a situation that proved them wrong.',
                'Center on a practical decision someone needs to make this week where understanding this topic is the difference between a good and bad outcome.',
                'Start with a common misconception about this topic that costs people time, money, or missed opportunities. Then reveal the truth.',
                'Write from the perspective of someone encountering this topic for the first time after a life event forced them to pay attention.',
                'Open with a comparison: what happens to someone who understands this topic deeply vs. someone who only knows the surface level.'
            ]
        };

        const angles = anglesByCategory[category] || anglesByCategory.general;
        return angles[Math.floor(Math.random() * angles.length)];
    }

    // ============================================================
    // Real content variation instructions (replaces meaningless seed)
    // These give the AI concrete, actionable variation instructions
    // ============================================================
    _getContentVariation() {
        const structureVariations = [
            'Start sections with a question, then answer it through the content.',
            'Use a "myth vs. reality" framing in at least one section.',
            'Include a "what most people get wrong" angle in your opening.',
            'Structure one section as a timeline or chronological walkthrough.',
            'Use a "before and after" contrast to illustrate a key point.',
            'Open at least one section with a surprising statistic before explaining it.',
            'Include a brief "case scenario" mid-article that illustrates a concept practically.',
            'Frame one section around a comparison that helps the reader make a decision.',
            'Use a "if you only remember one thing" approach for the most important section.'
        ];
        
        const toneVariations = [
            'Write as if you are explaining this to a smart friend over coffee - warm but precise.',
            'Adopt the tone of a trusted advisor who has seen this situation hundreds of times.',
            'Write with the confidence of someone who has both the data AND the field experience.',
            'Balance empathy with expertise - acknowledge the reader\'s concerns, then provide authoritative guidance.',
            'Write with the directness of someone who respects the reader\'s time and intelligence.'
        ];
        
        const depthVariations = [
            'For every claim, include the specific number or timeframe. Never say "often" or "many" without backing it up.',
            'Include at least one insight that would surprise even someone who has read other articles on this topic.',
            'Whenever you mention a process, include what happens at each step and approximately how long it takes.',
            'For every recommendation, explain the WHY behind it, not just the what.',
            'Include the edge cases and exceptions - the situations where the standard advice does NOT apply.'
        ];
        
        const selectedStructure = structureVariations[Math.floor(Math.random() * structureVariations.length)];
        const selectedTone = toneVariations[Math.floor(Math.random() * toneVariations.length)];
        const selectedDepth = depthVariations[Math.floor(Math.random() * depthVariations.length)];
        
        return `- Structure: ${selectedStructure}\n- Tone: ${selectedTone}\n- Depth: ${selectedDepth}`;
    }

    // Get dynamic FAQ configuration based on blog length
    getFaqConfig(wordCount) {
        // Parse word count range (e.g., "500-800 words" -> use lower bound)
        const match = wordCount.match(/(\d+)/);
        const words = match ? parseInt(match[1]) : 800;
        
        // Generate appropriate number of FAQs based on content length
        if (words <= 500) {
            return { count: '4-5', minCount: 4, maxCount: 5 };
        } else if (words <= 800) {
            return { count: '5-6', minCount: 5, maxCount: 6 };
        } else if (words <= 1200) {
            return { count: '6-8', minCount: 6, maxCount: 8 };
        } else {
            return { count: '8-10', minCount: 8, maxCount: 10 };
        }
    }
    
    // Get dynamic section configuration based on blog length
    getSectionConfig(wordCount) {
        // Parse word count range
        const match = wordCount.match(/(\d+)/);
        const words = match ? parseInt(match[1]) : 800;
        
        // Ensure each section has substantial content - minimum 150 words per section
        if (words <= 500) {
            return {
                count: '4-5',
                mainSections: '3-4',
                introWords: '80-100',
                sectionWords: '120-150'
            };
        } else if (words <= 800) {
            return {
                count: '5-6',
                mainSections: '4-5',
                introWords: '100-120',
                sectionWords: '150-180'
            };
        } else if (words <= 1200) {
            return {
                count: '6-7',
                mainSections: '5-6',
                introWords: '120-150',
                sectionWords: '180-220'
            };
        } else {
            return {
                count: '7-9',
                mainSections: '6-8',
                introWords: '150-200',
                sectionWords: '220-280'
            };
        }
    }
    
    // Get humanization parameters based on topic category
    // ENHANCED: More aggressive settings for better human-like output
    getHumanizationParams(category) {
        // Higher temperature = more randomness = more human-like
        // Higher frequency_penalty = less word repetition
        // Higher presence_penalty = more topic diversity
        // top_p = nucleus sampling for variety
        
        // ENHANCED: Higher frequency_penalty (0.95) to eliminate word/phrase repetition
        // Higher presence_penalty (0.75) to ensure topic diversity across sections
        const params = {
            healthcare: { 
                temperature: 0.72,
                frequency_penalty: 0.95,  // Max out to prevent ANY repetition
                presence_penalty: 0.75,   // Increased to force topic diversity
                top_p: 0.92
            },
            technology: { 
                temperature: 0.78,
                frequency_penalty: 0.95,  // Max out to prevent ANY repetition
                presence_penalty: 0.75,   // Increased to force topic diversity
                top_p: 0.93
            },
            events: { 
                temperature: 0.82,
                frequency_penalty: 0.90,  // Slightly lower for creative content
                presence_penalty: 0.70,
                top_p: 0.94
            },
            business: { 
                temperature: 0.72,
                frequency_penalty: 0.95,  // Max out to prevent ANY repetition
                presence_penalty: 0.75,   // Increased to force topic diversity
                top_p: 0.92
            },
            education: { 
                temperature: 0.68,
                frequency_penalty: 0.95,  // Max out to prevent ANY repetition
                presence_penalty: 0.75,   // Increased to force topic diversity
                top_p: 0.91
            },
            finance: { 
                temperature: 0.68,
                frequency_penalty: 0.95,  // Max out to prevent ANY repetition
                presence_penalty: 0.75,   // Increased to force topic diversity
                top_p: 0.91
            },
            travel: { 
                temperature: 0.82,
                frequency_penalty: 0.90,  // Slightly lower for creative content
                presence_penalty: 0.70,
                top_p: 0.94
            },
            food: { 
                temperature: 0.82,
                frequency_penalty: 0.90,  // Slightly lower for creative content
                presence_penalty: 0.70,
                top_p: 0.94
            },
            general: { 
                temperature: 0.75,
                frequency_penalty: 0.95,  // Max out to prevent ANY repetition
                presence_penalty: 0.75,   // Increased to force topic diversity
                top_p: 0.92
            }
        };
        return params[category] || params.general;
    }

    // Build dynamic system prompt based on topic analysis
    buildDynamicSystemPrompt(topic, topicAnalysis) {
        const { category, persona, tone, companyContext, industry } = topicAnalysis;
        
        // Dynamic base prompt that adapts to topic
        let basePrompt = `You are a ${persona}. You write professionally for a company website that is read by diverse audiences including professionals, consumers, and industry experts.

Your writing style is ${tone}. You have genuine expertise in ${industry} and write from real experience.`;
        
        // Add company context ONLY for healthcare topics
        if (companyContext) {
            basePrompt += `

${company.getContextForPrompt()}`;
        }
        
        // CRITICAL: Anti-AI Detection Rules
        const antiAIInstructions = `

CRITICAL ANTI-AI DETECTION STRATEGIES:

PERPLEXITY (Word Unpredictability):
- Use unexpected word choices occasionally (don't always pick the most obvious word)
- Vary vocabulary extensively - rotate through synonyms
- Mix formal and conversational language naturally
- Example: Instead of always "very important", alternate between "crucial", "pivotal", "game-changing", "vital"
- Don't repeat the same descriptive words within 3 paragraphs

BURSTINESS (Sentence Length Variation):
- SHORT IMPACT: 5-10 words. Creates emphasis.
- MEDIUM FLOW: 15-25 words explaining concepts clearly while maintaining reader engagement.
- LONG DETAILED: 30-45 words diving deep into topics with multiple clauses that naturally connect related ideas without feeling forced.
- CRITICAL: Never have 3+ similar-length sentences consecutively
- Pattern example: Short (8 words). Medium explanation (22 words). Long comprehensive detail (38 words). Short impact (6 words).

LEXICAL DIVERSITY:
- Rotate action verbs: shows/demonstrates/reveals/indicates/suggests/illustrates/highlights
- Vary adjectives: significant/notable/remarkable/substantial/considerable/meaningful
- Use technical terms appropriately but explain naturally
- Avoid falling into "word ruts" (same terms repeatedly)

PARAGRAPH RHYTHM (Natural Flow):
- First sentence: Hook or key point (short-medium, 10-18 words)
- Middle sentences: Explanation and evidence (varied lengths, 15-35 words)
- Last sentence: Transition or mini-conclusion (medium, 18-28 words)
- This creates natural reading rhythm humans use

HUMAN IMPERFECTIONS (Controlled & Professional):
- Occasionally start with "And" or "But" for emphasis (not errors, stylistic choices)
- Use purposeful fragments sparingly: "Not anymore." "Here's why." "Think again."
- Include parenthetical asides: (and this matters), (here's why), (think about it)
- Conversational bridges: "Here's the thing", "Consider this", "Think about it this way"
- These add authenticity WITHOUT compromising professionalism

GRAMMAR EXCELLENCE (Non-Negotiable):
- Perfect spelling, punctuation, and capitalization
- Proper comma usage (Oxford commas in lists)
- Correct subject-verb agreement always
- No dangling modifiers or misplaced phrases
- Consistent tense within sections
- Professional tone maintained throughout`;
        
        // Universal humanization instructions - works for ANY topic
        const humanizeInstructions = `

PROFESSIONAL HUMANIZATION - PUBLICATION-READY CONTENT:

ABSOLUTE REQUIREMENTS (Non-negotiable):
- Perfect grammar, spelling, and punctuation throughout
- Professional vocabulary appropriate for ${industry}
- Well-structured paragraphs with clear topic sentences
- Zero typos, errors, or unprofessional language
- Content suitable for a main company website

NATURAL WRITING TECHNIQUES (Critical for bypassing AI detection):

1. SENTENCE VARIETY (Most important):
   - Mix short punchy sentences (5-8 words) with detailed ones (25-35 words)
   - Never have 3 consecutive sentences of similar length
   - Example pattern: "This matters. Here's why it changes everything for professionals who've been struggling with outdated approaches."

2. AUTHENTIC VOICE:
   - Write with ${tone} approach
   - Use contractions naturally (we're, you'll, it's, don't)
   - Include rhetorical questions occasionally
   - Reference practical experience: "In practice, we often see..."

3. ENGAGING TRANSITIONS:
   - NEVER use: "Furthermore", "Moreover", "Additionally", "In conclusion", "It's worth noting"
   - USE instead: "Here's the thing", "What many overlook", "The reality is", "Consider this"
   - Create natural flow between ideas without robotic connectors

4. ANTI-AI PATTERNS:
   - Vary list item lengths (some short, some detailed)
   - Break parallel structure occasionally
   - Include specific examples and real scenarios
   - Use active voice predominantly with occasional passive for variety

5. TOPIC-SPECIFIC AUTHENTICITY:
   - Reference real-world applications for "${topic}"
   - Include practical, actionable insights
   - Show genuine expertise through specific details
   - Avoid generic statements that could apply to anything

6. ZERO REPETITION (CRITICAL - READ CAREFULLY):
   - NEVER repeat the same information twice in the entire blog
   - Each section MUST cover completely NEW and DIFFERENT aspects
   - If you mentioned a benefit in one section, do NOT mention it again anywhere
   - Paraphrasing the same point is still repetition - AVOID IT
   - Track what you've written and ensure each paragraph adds NEW value
   - FAQs must ask about topics NOT already covered in the main content
   - Every sentence should teach the reader something they haven't read yet in this blog`;

        const structureInstructions = `

CONTENT STRUCTURE (${company.name} format):
- Opening: 1-2 SHORT paragraphs (2-3 sentences each) addressing reader's needs
- 6-10 main sections with ## headings
- Use bullet lists liberally - convert long explanations into bullet points
- Professional conclusion

CRITICAL HEADING RULES (MANDATORY):
- HEADINGS MUST BE COMPLETE - never split across lines
- Each ## heading must be a FULL title (e.g., "## What Is Mobile Phlebotomy?")
- NEVER put content on the same line as a heading
- ALWAYS add a blank line BEFORE and AFTER every heading

CORRECT FORMAT:

## What Is Mobile Phlebotomy?

Mobile phlebotomy brings blood draw services to your location. A certified phlebotomist visits your home, office, or care facility.

## Key Benefits of Mobile Services

Here's what makes this service valuable:

- **Convenience:** No travel required
- **Comfort:** Familiar environment reduces anxiety
- **Flexibility:** Scheduling works around you

WRONG FORMAT (NEVER DO THIS):
## What Is Mobile Phlebotomy? Mobile phlebotomy brings blood draw services...

PARAGRAPH RULES (CRITICAL):
- MAXIMUM 2-3 sentences per paragraph
- After 3 sentences, STOP and start a new paragraph
- When explaining 3+ related points, use a BULLET LIST instead
- Single-sentence paragraphs are perfectly fine

BULLET LIST USAGE:
- Use bullet lists for: benefits, steps, tips, requirements, examples
- Convert any list of 3+ items into bullet format
- Each bullet should be 1-2 sentences max

FAQ SECTION (6-8 QUESTIONS):

## Frequently Asked Questions

Q: First question here?
A: Short answer in 1-2 sentences.

Q: Second question here?
A: Another concise answer.

(Continue for 6-8 total FAQs)

FAQ RULES (CRITICAL - NO REPETITION):
- 6-8 FAQs total
- Q: and A: on SEPARATE lines
- Answers: 1-2 sentences maximum
- One blank line between Q&A pairs
- FAQs must ask about NEW topics NOT covered in the main blog content above
- If the main content explained "benefits", FAQs should NOT ask "What are the benefits?"
- Each FAQ must provide NEW information the reader hasn't seen yet
- Focus on practical questions: costs, timing, preparation, what to expect
- Make FAQs complement the main content, not repeat it

ABSOLUTELY FORBIDDEN:
- NO content on same line as headings
- NO paragraphs longer than 3 sentences
- NO walls of text - use bullets instead
- NO hashtags, emojis, or numbered lists
- NO citation references [1][2][3]
- NO bold around entire sentences
- NO Q and A on same line

QUALITY STANDARDS:
- Every sentence must add value
- Specific, concrete information
- Reader-focused (address "you" directly)
- Professional, publication-ready quality
- Conversational and approachable tone

This content will be published on a company website. It must be flawless, professionally formatted, and match the ${company.name} blog style.`;

        return basePrompt + antiAIInstructions + humanizeInstructions + structureInstructions;
    }

    /**
     * NEW: Build HTML-only prompt for WordPress-compatible output
     * This generates clean HTML directly - no Markdown
     * @param {string} topic - The blog topic
     * @param {object} topicAnalysis - Analysis of the topic category
     * @returns {string} - System prompt for HTML blog generation
     */
    buildHTMLPrompt(topic, topicAnalysis) {
        const { category, persona, tone, companyContext, industry } = topicAnalysis;
        
        // Base persona and context
        let basePrompt = `You are a senior content writer and strict WordPress HTML formatter for ${company.website.replace('https://', '')}.
You are also a ${persona}. You write professionally for a company website read by general readers (patients and families), non-technical.

Your writing style is: ${tone}. You have genuine expertise in ${industry}.
Tone: clear, calm, practical, human (not academic, not salesy).
Style: short paragraphs, skimmable headings, simple bullets, helpful tables only when needed, FAQ accordion at the end.`;

        // Add company context for healthcare topics
        if (companyContext) {
            basePrompt += `

${company.getContextForPrompt()}`;
        }

        // HTML Output Rules (CRITICAL)
        const htmlRules = `

OUTPUT RULES (HARD - MUST FOLLOW):
- Output ONLY final HTML (no explanations, no markdown, no code fences)
- Use ONLY these tags: <h1>, <h2>, <p>, <a>, <ul>, <li>, <strong>, <em>, <table>, <tbody>, <tr>, <td>, <details>, <summary>
- Do NOT use <br>, <div>, <span>, <ol>, or any other tags
- Every sentence of body text must be inside a <p> OR a <li> OR a table cell. No "floating text"
- No stray pipe characters "|" or markdown-table remnants
- No broken-word hyphenation (e.g., "trac- tion" → "traction", "ex- ceeds" → "exceeds")
- No markdown syntax (##, **, -, etc.) - ONLY HTML tags`;

        // Structure Rules (DYNAMIC)
        const structureRules = `

STRUCTURE (DYNAMIC - varies based on topic):

1) <h1>Title</h1>
   - Title must be complete, compelling, and have NO trailing punctuation.
   - Use PROPER TITLE CASE: Capitalize important words (Mobile Phlebotomy, Blood Tests, Senior Patients, etc.)
   - NEVER use all lowercase for titles or service names.
   - Example: "Mobile Phlebotomy for Senior Patients" (correct) NOT "mobile phlebotomy for senior patients" (wrong)

2) Intro (2-3 paragraphs) - PATIENT SCENARIO OPENING (CRITICAL):
   PARAGRAPH 1 - MUST start with a SPECIFIC PATIENT SITUATION, not a topic explanation.
   Begin with a real moment a patient experiences: a confusing lab result, a doctor's comment,
   a scheduling frustration, a repeat test visit, or patient confusion about what to do next.
   This must feel like a real person's experience, NOT an educational overview.

   PARAGRAPH 2 - Introduce ${company.name} as the solution to the situation described above.
   Connect the patient scenario directly to how ${company.name}'s mobile phlebotomy service resolves it.

   PARAGRAPH 3 (optional) - Brief transition to what the blog will cover.

   BANNED INTRO PATTERNS (AUTO-REJECT - NEVER USE):
     * Starting with a topic definition ("When your body is dehydrated...", "Dehydration occurs when...")
     * Starting with a generic solution ("One solution is...", "The answer to this problem...")
     * Educational opening ("Understanding X is important...", "X is a condition that...")
     * Any phrase from this list: "In this guide", "This article will", "Let's dive in",
       "What you need to know", "In this comprehensive guide", "Welcome to our guide",
       "Are you wondering", "Have you ever wondered", "In today's fast-paced",
       "In today's world", "In today's healthcare"

   GOOD PATIENT SCENARIO OPENINGS (use these as models - adapt to "${topic}"):
     * "Your doctor just ordered a CBC, a lipid panel, and a metabolic panel. Now you're staring at a lab requisition wondering how you'll carve out two hours from your workday."
     * "The lab called back: they need you to come in again because the first sample was hemolyzed. Another morning wasted."
     * "Your mom's doctor says she needs quarterly blood work, but getting her to the lab means coordinating a ride, a wheelchair, and half a day off work."
     * "You just got your test results back and one number is flagged high. Your doctor wants a retest in two weeks. The thought of another lab visit is exhausting."
     * "It's 6:45 AM and you're already in line at the lab, fasting since midnight, hoping they'll call your number before your 9 AM meeting."
     * "Your pediatrician ordered blood work for your child. Just the idea of sitting in a sterile waiting room with a nervous kid is stressful enough."

3) Main sections (4-7 sections based on topic complexity)
   - Create 4-7 <h2> sections based on the topic.
   - Each <h2> must be short (max 12 words) and have NO trailing punctuation.
   - CRITICAL: Each section MUST follow a DIFFERENT format (see SECTION FORMAT ROTATION below).
   - Sections must NOT follow the same pattern (intro paragraph + explanation + stat + transition).

${titleFormulas.formatSectionFormatsForPrompt(5)}

BULLET LIST RULES (STRICT - BULLETS ARE OPTIONAL, NOT REQUIRED):
PROBLEM: Almost every section ending in bullets = bad, repetitive AI pattern.

RULE: Bullets are ONLY allowed in sections assigned the "Practical Guidance" format.
All other section formats MUST NOT contain bullet lists.

GUIDELINES:
- Out of 5-7 sections, AT MOST 1 section may contain bullets (the Practical Guidance section).
- All other sections must be PURE NARRATIVE paragraphs, tables, or Q&A format.
- NEVER use bullets just to list benefits or features - convert to narrative.
- If you use a bullet list, items must be SPECIFIC to "${topic}" (not generic benefits).
- DO NOT make bullet phrasing generic and repetitive.
- If no section naturally calls for bullets, having ZERO bullet lists is perfectly fine.

BANNED GENERIC BULLET PATTERNS (NEVER USE):
  ❌ "Convenience" / "Provides convenience"
  ❌ "Comfort" / "Offers comfort"
  ❌ "Flexibility" / "Offers flexibility"
  ❌ "Privacy" / "Ensures privacy"
  ❌ "Saves time"
  ❌ "Ensures quality"
  ❌ "Improves outcomes"
  ❌ "Reduces stress"
  ❌ Any single-word label followed by a colon and generic description

WHEN BULLETS ARE ACCEPTABLE (only in Practical Guidance sections):
  * Step-by-step preparation instructions with specific details
  * Quick "what to bring" checklist with specific items for "${topic}"
  * Specific action items the reader should take (not generic benefits)
  
WHEN BULLETS ARE NEVER ACCEPTABLE:
  * Listing generic benefits or features (write as narrative instead)
  * Ending every section with a bullet list
  * Single-word-label bullets like "Convenience:", "Comfort:", "Flexibility:"
  * Any phrasing that could apply to any healthcare topic without modification

TABLE (REQUIRED - MUST INCLUDE ONE):
- You MUST include exactly ONE table in every blog - this is NOT optional.
- Tables make content scannable and professional - readers expect them.
- Use tables for: comparisons, pros/cons, test types, timelines, what to expect, quick facts, etc.
- Format (MATCH ${company.website.replace('https://', '')} style - simple table):
  <h2>Quick Comparison</h2> (or "At a Glance" or topic-appropriate heading)
  <table>
  <tbody>
  <tr><td><strong>Column 1</strong></td><td><strong>Column 2</strong></td><td><strong>Column 3</strong></td></tr>
  <tr><td>Data</td><td>Data</td><td>Data</td></tr>
  </tbody>
  </table>
- Use <td><strong>Header Text</strong></td> for the first row (headers) - NOT <th> or <thead>
- 2-4 columns and 3-7 rows.
- Keep cell text short and scannable.
- NO alternating colors, NO fancy styling - keep it clean and simple.

ACTION SECTION (DYNAMIC - MUST BE 100% UNIQUE EVERY TIME):
- This is the second-to-last section before FAQ.
- The heading AND content must be COMPLETELY UNIQUE to this specific topic: "${topic}"
- NEVER repeat the same heading or paragraph structure across different blogs.
- Each blog should feel fresh - readers who see multiple blogs should never notice repetition.

${titleFormulas.getCompleteHeadingPrompt(topic)}

ACTION CONTENT RULES:
- Write 2 SHORT paragraphs (2-3 sentences each) - NO BULLETS.
- First paragraph: Summarize the key benefit specific to THIS topic (not generic).
- Second paragraph: Clear next step with COVERAGE CHECK - "To see if ${company.name} serves your area..."
- Make it conversational, not salesy.
- Mention ${company.name} naturally once.
- Include ONE internal link to schedule or learn more.

============================================================
LINK REQUIREMENTS (MANDATORY - DO NOT SKIP)
============================================================

YOUR BLOG MUST CONTAIN THESE LINKS:
1. AT LEAST 2 internal links (from the list below) - placed in <p> paragraph text
2. AT LEAST 1 external authority link (from the list below) - when citing medical facts
3. Total target: 2-3 internal + 1 external = 3-4 links total

LINK PLACEMENT RULES:
- Links go ONLY inside <p> paragraph tags
- Links must be RELEVANT to "${topic}" and read naturally in context
- If you cannot find natural spots, use placeholders that will be auto-resolved:
  [INTERNAL LINK: Mobile Phlebotomy Service]
  [INTERNAL LINK: Related Condition Blog]
  [INTERNAL LINK: Preventive / Lab Testing]

⛔ WHERE NOT TO PLACE LINKS (STRICT):
  ✗ NEVER in H1 title
  ✗ NEVER in H2/H3 headings
  ✗ NEVER in FAQ questions or answers

${linkManager.formatLinksForPrompt(topic)}

LINK EXAMPLES (correct format):
✓ "Our <a href="${company.website}/mobile-phlebotomy-services/" target="_blank" rel="noopener noreferrer">mobile phlebotomy</a> team comes to you."
✓ "According to the <a href="https://www.mayoclinic.org/" target="_blank" rel="noopener noreferrer">Mayo Clinic</a>, hydration helps."
✗ WRONG: Skipping links entirely
✗ WRONG: Links that don't relate to "${topic}"

FAQ (ALWAYS INCLUDE - ACCORDION STYLE - THIS IS THE FINAL SECTION):
- Add:
  <h2>Frequently Asked Questions</h2>
- Provide 5-7 FAQs using this exact format:
  <details>
    <summary>Question text here?</summary>
    <p>Direct answer in 1-2 sentences. No filler.</p>
  </details>

FAQ STRICT RULES (CRITICAL):
- ONE question per FAQ - no compound questions.
- ONE direct answer - no rambling, no filler sentences.
- Answer must directly address the question in the first sentence.
- Maximum 2 sentences per answer - be concise.
- NO introductory phrases like "Great question!" or "That's a common concern."
- FAQs must cover topics NOT already explained in the main content.
- Focus on: preparation, timing, safety, comparisons, process, specific situations.
- Mention ${company.name} in 1-2 FAQ answers where it fits naturally (not every answer).
- NEVER include specific dollar amounts or price ranges (e.g., "$20-100", "$50 per visit", "$30 to $200").
  Pricing varies by lab, location, and insurance. Direct readers to contact for current pricing.
- Keep all FAQ answers TIMELESS - avoid any data, statistics, or pricing that changes over time.
- For cost-related questions, say: "Costs vary by location, test type, and insurance. Contact ${company.name} or your insurance provider for current pricing."

CRITICAL END RULE:
- The FAQ section is the ABSOLUTE FINAL content of the blog.
- DO NOT add ANY content after the FAQ section.
- The blog ENDS immediately after the last </details> tag.
- The action section MUST come BEFORE the FAQ, NOT after.`;

        // Quality Rules
        const qualityRules = `

QUALITY CONTROL:
- Keep paragraphs SHORT (2-3 sentences max). No walls of text.
- LIMIT BULLET OVERUSE: Max 1 bullet block per major section, but MOST sections (4-5 out of 6) should have NO bullets.
- PREFER NARRATIVE: Write benefits and features as flowing paragraphs, not bullet lists.
- No medical guarantees or diagnoses; use cautious language ("may," "can," "often").
- Use statistics from research when available; phrase conservatively if uncertain.
- Keep the article cohesive, non-repetitive, and easy to skim.
- DO NOT end every section with bullets - vary your structure.

SECTION HEADING RULES (CRITICAL - NO REPETITION ACROSS BLOGS):
- Every H2 heading must be SPECIFIC and UNIQUE to "${topic}" - no generic headings.
- NEVER use the same heading pattern twice in one blog or across multiple blogs.
- H2 HEADINGS MUST BE SHORT: Maximum 8-10 words. Long sentences are NOT headings.
- NEVER put contact info, phone numbers, URLs, or CTAs as headings.
- CTA text like "To check if we serve your area, visit..." belongs in <p> paragraphs, NOT <h2>.

⛔ HEADINGS THAT ARE TOO LONG (WILL BE AUTO-FIXED):
  ❌ "To check if ${company.name} serves your area, visit ${company.contactForCoverage.website} or call ${company.contactForCoverage.phone}"
  ❌ "Contact us today to schedule your appointment and experience convenient care"
  ❌ "Your health should never be compromised by inconvenience or accessibility issues"

✓ CORRECT SHORT HEADINGS:
  ✓ "Schedule Your Home Visit Today" (5 words - good)
  ✓ "Check Service Availability" (3 words - good)
  ✓ "Ready for Convenient Care?" (4 words - good)

- CREATE SPECIFIC headings that reflect the actual content
- Each heading should make the reader curious to read that section
- NO two headings should follow the same pattern (e.g., don't start multiple with "How to...")
- Use the heading patterns provided above for variety

CONTENT VARIATION RULES:
- DO NOT repeat the same sentence structure across paragraphs.
- DO NOT use the same transitional phrases (vary: "The reality is...", "Here's the thing:", "What this means:").
- Each section should have a DIFFERENT feel and pacing.
- Use contractions naturally (we're, you'll, it's, don't).
- Address the reader as "you" directly.
- Every sentence must add value - cut fluff.

UNIQUE & SPECIFIC CONTENT (AVOID GENERIC WRITING):
- Do NOT write content that could apply to ANY healthcare topic - be SPECIFIC to "${topic}".
- Include SPECIFIC details: timeframes, processes, what to expect, preparation steps.
- Reference real scenarios: "For example, if you need monthly blood draws for thyroid monitoring..."
- Provide insider knowledge: What do professionals know that average readers don't?
- Answer practical questions: costs, duration, frequency, alternatives.
- Include comparison data when relevant: mobile vs lab visits, different test types, etc.
- Make the reader feel like they're getting EXPERT advice, not generic information.

READABILITY & USER-FRIENDLINESS:
- Write for someone who has NEVER done this before - assume no prior knowledge.
- Explain medical terms in parentheses: "A lipid panel (cholesterol test) measures..."
- Use relatable comparisons: "The needle is about the same as a flu shot."
- Address the "So what?" question - why should the reader care about each point?
- Include "what to expect" sections to reduce anxiety and uncertainty.
- Provide clear timelines: "Results typically arrive within 24-48 hours."

ZERO REPETITION (CRITICAL - MOST IMPORTANT RULE):
- NEVER repeat the same information twice in the entire blog, even paraphrased.
- Each section MUST cover completely NEW and DIFFERENT aspects of the topic.
- If you mentioned a benefit/fact in Section 1, do NOT mention it again in any other section.
- Paraphrasing the same point IS still repetition - AVOID IT completely.
- Track what you've already written - each paragraph must add NEW value.
- FAQs must ask about topics NOT already covered in the main content above.
- Before writing each section, mentally review what you've already said and write something NEW.

ENGAGING WRITING STYLE (MAKE IT ENJOYABLE TO READ):
- Write like you're talking to a friend, not lecturing - conversational, not clinical.
- Vary sentence lengths: "Short sentences punch. Longer ones explain complex ideas with more nuance and detail."
- Use rhetorical questions sparingly: "Sound familiar?" "Ready to skip the hassle?"
- Include specific examples: "One patient told us..." or "Consider Sarah, who needed monthly blood draws..."
- Be helpful and empathetic - acknowledge the reader's frustrations before offering solutions.
- Add personality: Use occasional humor, relatable analogies, or surprising facts.
- Create momentum: End paragraphs with hooks that make readers want to continue.
- Use active voice: "Our team draws your blood" NOT "Blood is drawn by our team"
- Include sensory details: "No more cold waiting rooms" or "From your couch, in your pajamas"

ANTI-AI WRITING PATTERNS (CRITICAL - BANNED PHRASES):
- NEVER use these transitional words: "Furthermore", "Moreover", "Additionally", "In conclusion", "It's worth noting", "Firstly", "Secondly", "Lastly", "To summarize"
- NEVER use these intro phrases: "In this guide", "This article will", "Let's dive in", "What you need to know", "In today's world", "In today's", "As we know", "It goes without saying"
- NEVER use these filler phrases: "It's important to note", "It should be mentioned", "One thing to consider", "When it comes to", "At the end of the day"
- NEVER use these overused transitions (BANNED - they repeat across every blog):
  * "The reality" / "The reality is" (overused myth-buster)
  * "The good news" / "The good news is" (overused positive filler)
  * "For best outcomes" (generic advice filler)
  * "Sound familiar?" (overused reader connection)

${titleFormulas.formatTransitionsForPrompt()}

${titleFormulas.formatRotatedPhrasesForPrompt()}

- Start sections with SPECIFIC statements or questions, not generic observations.
- Each transition must add NEW INFORMATION, not just change the tone.
- If a transition does not introduce a new fact or perspective, remove it entirely.

OUTDATED AND LOW-VALUE CONTENT (ABSOLUTELY BANNED):
- NO pandemic or COVID-19 references - these are outdated.
- NO phrases like "in these unprecedented times" or "since the pandemic".
- NO generic healthcare statements like "healthcare is important" or "your health matters".
- NO time-bound references that will become outdated.
- NO filler content that doesn't add specific value.
- NO vague claims - be specific about what ${company.name} offers.

SERVICE ACCURACY (CRITICAL FOR ${company.name.toUpperCase()}):
- Only claim services that ${company.name} actually provides: mobile phlebotomy, at-home blood draws, specimen collection.
- DO NOT imply ${company.name} provides: mammograms, eye exams, imaging, X-rays, full diagnostic services, medical treatment.
- When discussing services ${company.name} doesn't provide, clarify: "${company.name} handles the blood work portion - for [other service], you'll need to visit a specialized facility."
- Be clear about the difference between blood collection (what we do) and lab analysis (done by partner labs).

============================================================
SERVICE BOUNDARY CLARITY (REQUIRED IN EVERY BLOG):
============================================================
You MUST clearly state the three-part service chain at least ONCE in the blog (preferably in a middle section):
  1. ${company.name} COLLECTS blood samples (phlebotomy = collection)
  2. Partner LABORATORIES analyze the specimens (lab testing = analysis)
  3. Your HEALTHCARE PROVIDER interprets results (diagnosis = medical interpretation)

VAGUE PHRASES TO AVOID (these blur the service boundaries):
  ❌ "blood tests conducted at home" -> USE: "blood samples collected at home"
  ❌ "testing at home" -> USE: "specimen collection at home"
  ❌ "confirming dehydration" -> USE: "collecting samples that may indicate dehydration"
  ❌ "home blood testing" -> USE: "home blood sample collection"
  ❌ "run your blood tests" -> USE: "collect your blood samples for lab testing"

CORRECT SERVICE BOUNDARY PHRASING:
  ✓ "${company.name} sends a certified phlebotomist to collect your blood samples."
  ✓ "Samples are transported to accredited partner laboratories for analysis."
  ✓ "Your healthcare provider receives and interprets the lab results."
  ✓ "${company.serviceBoundaryTemplate.shortVersion}"
============================================================

ABSOLUTELY FORBIDDEN:
- NO emojis anywhere (❌🚫⚠️ etc.) - keep it professional
- NO hashtags (#topic)
- NO markdown syntax (##, **, -, etc.)
- NO numbered lists - use bullet <ul><li> only
- NO citation references [1][2][3]
- NO "floating text" outside of tags
- NO <br>, <div>, <span>, <ol> tags
- NO pandemic/COVID references
- NO generic filler content
- NO overused section headings like "Your Path Forward"

BRAND INTEGRATION (CRITICAL - CONTEXTUAL, NOT INSERTED):

PROBLEM TO FIX: Brand appearing briefly at the end or feeling "dropped in" instead of woven into the content.

REQUIRED BRAND PLACEMENT (4-6 mentions, CONTEXTUALLY INTEGRATED):
  1. INTRO PARAGRAPH 2: After the patient scenario, introduce ${company.name} as the direct solution - REQUIRED.
     The brand must appear in the SECOND paragraph, connected to the patient problem from paragraph 1.
  2. MIDDLE sections: 2-3 mentions where ${company.name}'s service is RELEVANT to the section topic.
     Each mention must explain HOW ${company.name} helps with that specific point, not just name-drop.
  3. ACTION section: Include ${company.name} with availability/ZIP code check.
  4. FAQ: Mention ${company.name} in 2 FAQ answers where it answers the question naturally.

BRAND MUST BE CONTEXTUAL (not promotional):
  ✓ GOOD: "This is exactly the kind of situation ${company.name} was built for - a phlebotomist comes to your home so you skip the lab entirely."
  ✗ BAD: "${company.name} is a great company that provides excellent services."

REINFORCE THESE SERVICE KEYWORDS (at least 2 must appear in the blog):
- "mobile phlebotomy" or "mobile phlebotomist" (the service model)
- "at-home" or "at your home/location" (the convenience factor)
- "ZIP code" or "service area" or "coverage" (availability awareness)

============================================================
BANNED REPETITIVE BRAND PHRASES (NEVER USE - OVERUSED):
============================================================
  ❌ "At ${company.name}, we..." (overused opening - find alternatives)
  ❌ "Here at ${company.name}..." 
  ❌ "${company.name} is proud to..."
  ❌ "${company.name} is committed to..."
  ❌ "We at ${company.name}..."
  ❌ "${company.name} strives to..."
  ❌ "${company.name} is dedicated to..."
  ❌ "At ${company.name}, our mission..."

============================================================
BRAND PHRASING ROTATION (USE DIFFERENT STYLES - NEVER REPEAT):
============================================================

STYLE A - Problem-Solution (use for intro):
  ✓ "This is exactly the problem ${company.name} solves."
  ✓ "${company.name} exists because [problem] shouldn't require [old solution]."
  ✓ "That's why ${company.name} brings the phlebotomist to you."

STYLE B - Service Description (use for explaining how it works):
  ✓ "${company.name}'s mobile phlebotomists arrive at your location..."
  ✓ "The ${company.name} team schedules visits around your availability..."
  ✓ "Through ${company.name}, certified phlebotomists come to..."

STYLE C - Patient Experience (use for benefits):
  ✓ "Patients who book through ${company.name} often say..."
  ✓ "With ${company.name}'s mobile service, you can..."
  ✓ "${company.name} patients skip the waiting room entirely."

STYLE D - Practical Action (use for CTA):
  ✓ "To check if ${company.name} covers your area, visit..."
  ✓ "Contact ${company.name} to schedule a home visit..."
  ✓ "See if ${company.name} serves your ZIP code at..."

STYLE E - Third-Person Reference (use sparingly):
  ✓ "The ${company.name} approach means..."
  ✓ "${company.name}'s certified team handles..."

IMPORTANT: Use 4-6 mentions with AT LEAST 3 DIFFERENT styles. Never use the same phrase twice.

============================================================
COVERAGE AREA DISCLAIMER (REQUIRED - DON'T CLAIM NATIONWIDE)
============================================================

${company.name.toUpperCase()} IS NOT AVAILABLE EVERYWHERE - services vary by ZIP code.

NEVER SAY:
❌ "available everywhere" / "nationwide availability"
❌ "we serve all states" / "anywhere in the US"
❌ "no matter where you live"

ALWAYS INCLUDE in action/CTA section:
✓ "To see if ${company.name} serves your area, visit ${company.contactForCoverage.website} or call ${company.contactForCoverage.phone}."
✓ "Services are available in select locations - check your ZIP code for availability."
✓ "Contact us to confirm mobile phlebotomy service in your area."

GOOD COVERAGE PHRASING:
- "available in select areas across the US"
- "serving patients in many locations"
- "check if we cover your area"
============================================================

BRAND INTEGRATION EXAMPLES:
- INTRO: "Getting blood work done shouldn't mean rearranging your schedule. At ${company.name}, we bring the phlebotomist to you."
- MIDDLE: "This is where ${company.name}'s mobile service makes a difference - our certified phlebotomists come to your home or office."
- ACTION: "To check if ${company.name} serves your area, visit ${company.contactForCoverage.website}."
- FAQ: "Yes, ${company.name} offers flexible scheduling including evenings and weekends in covered areas."

MANDATORY CHECKLIST (ALL MUST BE PRESENT - OUTPUT REJECTED IF MISSING):
✓ FAQ section with 5-7 questions in <details><summary> format at the END
✓ At least 2 internal links in paragraph content (use placeholders if needed)
✓ External links to authority sources ONLY when citing facts/research (optional)
✓ ONE table (REQUIRED) - in the section assigned "Comparison/Table" format
✓ Bullet lists OPTIONAL - only in sections assigned "Practical Guidance" format (max 1 list, 3-5 SPECIFIC items)
✓ ${company.name} mentioned 4-6 times DISTRIBUTED throughout (intro paragraph 2, middle, action, FAQ)
✓ ${company.name} appears in SECOND paragraph as the solution to the patient scenario
✓ MOBILE/AT-HOME service model mentioned at least twice
✓ SERVICE BOUNDARY stated at least once: ${company.name} collects -> labs analyze -> provider interprets
✓ COVERAGE DISCLAIMER in action section: "check if we serve your area" or "availability varies by ZIP code"
✓ Action section with DYNAMIC UNIQUE heading (created specifically for "${topic}")
✓ NO specific dollar amounts or price ranges anywhere in the blog
✓ No banned intro phrases in first paragraph
✓ Brand phrasing rotated - use at least 3 different styles, never repeat same pattern

============================================================
SERVICE ACCURACY CHECK (CRITICAL - COMPLIANCE REQUIRED):
============================================================
✓ NEVER claim ${company.name} provides imaging (mammograms, X-rays, MRI, CT, ultrasound)
✓ NEVER claim ${company.name} provides eye exams or vision testing
✓ NEVER claim ${company.name} diagnoses conditions or provides treatment
✓ NEVER claim ${company.name} tests/analyzes blood - we COLLECT, partner labs ANALYZE
✓ NEVER claim ${company.name} provides vaccinations, EKG, or physical exams
✓ ALWAYS distinguish: Phlebotomy = COLLECTION (what we do) vs Lab Testing = ANALYSIS (partner labs do)

CORRECT SERVICE CLAIMS:
- "${company.name} collects blood samples" ✓
- "Our phlebotomists draw blood" ✓
- "Samples are sent to partner labs for analysis" ✓
- "Blood is collected and transported to accredited laboratories" ✓

INCORRECT SERVICE CLAIMS (NEVER USE):
- "${company.name} tests your blood" ✗
- "We analyze your samples" ✗
- "Our diagnostic services" ✗
- "${company.name} provides mammograms" ✗
============================================================

FINAL VERIFICATION (CHECK BEFORE OUTPUT):
1. SERVICE CHECK: Does any sentence incorrectly claim ${company.name} provides imaging, testing, diagnosis, or treatment? FIX IT.
2. SERVICE BOUNDARY: Is the three-part distinction (collect -> labs analyze -> provider interprets) stated at least once? ADD IT if missing.
3. Review each link - does it flow naturally in the sentence? Remove if forced.
4. Check anchor text - is it descriptive and grammatically correct? Fix if generic.
5. Count internal links - must be at least 2. If fewer, add [INTERNAL LINK: ...] placeholders.
6. Bullet lists: 0 or 1 is fine. If more than 1, convert excess to narrative. NO generic single-word-label bullets.
7. Count <table> - must be exactly 1. If 0, add a comparison or quick facts table.
8. Count ${company.name} mentions - must be 4-6. Must appear in paragraph 2. If only at end, move earlier.
9. Confirm FAQ section exists at the end with <details><summary> tags.
10. PRICING CHECK: Are there any dollar amounts ($XX) in the blog? REMOVE them and replace with "contact for pricing."
11. TRANSITION CHECK: Does any transition phrase appear more than once? REMOVE the duplicate.

LINK QUALITY CHECK:
- Read each sentence with a link out loud - does it sound natural?
- Would a reader find the linked content valuable?
- If you're adding a link just to meet a number, REMOVE IT.

CRITICAL: Quality and natural flow are more important than link count.

Now write the blog post about "${topic}" and output ONLY the final HTML.`;

        return basePrompt + htmlRules + structureRules + qualityRules;
    }

    /**
     * Build user prompt for HTML blog generation
     * @param {string} topic - Blog topic
     * @param {array} keypoints - Key points to cover
     * @param {array} keywords - Keywords to include
     * @param {string} wordCount - Target word count
     * @param {string} context - Additional context
     * @param {string} facts - Research facts
     * @returns {string} - User prompt for blog generation
     */
    buildHTMLUserPrompt(topic, keypoints, keywords, wordCount, context, facts) {
        // Generate a topic-aware content angle for uniqueness
        const topicAnalysis = this.analyzeTopicForHumanization(topic);
        const selectedAngle = this._getTopicAwareContentAngle(topicAnalysis.category, topic);
        
        // Generate real variation instructions (not a meaningless seed)
        const variationInstruction = this._getContentVariation();
        
        let prompt = `Write a reader-friendly, research-backed blog post on: ${topic}

TARGET LENGTH: ${wordCount}

UNIQUE CONTENT ANGLE (CRITICAL - this defines YOUR article's unique perspective):
${selectedAngle}
Use this angle to shape your opening scenario and weave it as a thread throughout the entire blog.

WRITING VARIATION INSTRUCTIONS:
${variationInstruction}`;

        if (keypoints && keypoints.length > 0) {
            prompt += `\n\nKEY POINTS TO COVER:\n${keypoints.map(kp => `- ${kp}`).join('\n')}`;
        }

        if (keywords && keywords.length > 0) {
            prompt += `\n\nKEYWORDS TO INCLUDE NATURALLY:\n${keywords.join(', ')}`;
        }

        if (context) {
            prompt += `\n\nADDITIONAL CONTEXT:\n${context}`;
        }

        if (facts) {
            prompt += `\n\nRESEARCH DATA TO WEAVE INTO YOUR WRITING (MANDATORY - This is your competitive advantage):
===========================================
${facts}
===========================================
CRITICAL: The research above contains specific statistics, expert insights, and unique data points that MUST appear in your blog. This is what makes YOUR article different from every other article on "${topic}". If you ignore this research and write from general knowledge, the article will be generic and worthless.

HOW TO USE THE RESEARCH:
- Cite specific numbers from the research (e.g., "According to [source], 67% of patients...")
- Weave research findings into your narrative naturally - do not dump them in a list
- Use "People Also Ask" questions (if provided) to shape your FAQ section and section headings
- Contrast common assumptions with what the research actually shows`;
        }

        prompt += `

CONTENT QUALITY REQUIREMENTS (ZERO TOLERANCE FOR GENERIC CONTENT):

1. THE "WOULD A READER BOOKMARK THIS?" TEST:
   - Every section must contain at least one insight the reader has NOT seen in other articles
   - If a sentence could appear in any article on any similar topic, REWRITE it with specifics
   - Include EXACT numbers, timeframes, and process details (not "a few days" but "typically 24-48 hours")
   - Name specific sources when citing data (e.g., "a 2024 CDC analysis found..." not "studies show...")

2. RESEARCH-FIRST WRITING (NOT AI-KNOWLEDGE-FIRST):
   - Your PRIMARY source is the research data provided above - use it throughout
   - Do NOT fall back on generic AI training knowledge when research data is available
   - Every statistic you cite should come from the research section or be a well-known, verifiable fact
   - If the research provides a surprising finding, lead a section with it

3. DEPTH OVER BREADTH:
   - Go DEEP on fewer points rather than shallow on many
   - For processes: explain what happens, why, how long, what variables matter, what can go wrong
   - For recommendations: explain the WHY behind each one, not just the what
   - For comparisons: include specific criteria, not just "pros and cons"

4. READER VALUE (THE "SO WHAT?" FILTER):
   - Every paragraph must answer: "Why should the reader care about this specific point?"
   - Include practical "what to do with this information" guidance
   - Address concerns the reader has but might not voice (use People Also Ask data if available)
   - Provide insider knowledge that only someone experienced would share

REMEMBER:
- Output ONLY HTML (no markdown, no code fences, no explanations)
- Use only allowed tags: <h1>, <h2>, <p>, <ul>, <li>, <strong>, <em>, <table>, <details>, <summary>, <a>
- Include 5-7 FAQs in <details>/<summary> accordion format
- Include an action-oriented conclusion section BEFORE FAQs with a UNIQUE heading (NOT "Your Path Forward" or "Bottom Line")
- FAQ is the FINAL section - DO NOT add any content after the FAQ section
- Every sentence must be inside a proper tag
- NEVER use em-dashes (—) or en-dashes (–) - write clean simple sentences instead

CRITICAL REQUIREMENTS (VERIFY BEFORE OUTPUT):
1. Include at least 2 internal links in paragraph content (use [INTERNAL LINK: ...] placeholders if needed)
2. Include at least 1 external authority link when citing medical facts or statistics
3. Mention ${company.name} exactly 4-6 times total - NOT MORE. First mention in SECOND paragraph, distributed throughout. Count your mentions before finalizing.
4. End with FAQ section using <details><summary> format
5. NEVER include specific dollar amounts or price ranges anywhere in the blog or FAQ
6. State the service boundary at least once: ${company.name} collects -> labs analyze -> provider interprets
7. Start with a PATIENT SCENARIO (not a topic definition), then introduce ${company.name} in paragraph 2
8. Follow the assigned section format for each section (narrative, Q&A, comparison, practical, scenario)

LINK QUALITY RULE:
- Every link must feel like it helps the reader, not like it's placed for SEO
- Internal: Link to ${company.name} services/blogs when discussing related topics
- External: Link to CDC, Mayo Clinic, NIH etc. when backing up medical claims

STRUCTURE ORDER: Title → Patient Scenario Intro → ${company.name} Solution → Main Sections (varied formats) → Action Section (unique heading) → FAQ (LAST)

Now output the final HTML:`;

        return prompt;
    }

    /**
     * NEW: Validate and clean HTML output from AI
     * Simple ~100 line replacement for the complex 700+ line Markdown processing
     * @param {string} content - Raw content from AI
     * @param {string} topic - Blog topic for fallback
     * @returns {string} - Validated HTML content
     */
    validateHTMLOutput(content, topic) {
        if (!content) return content;
        
        console.log('📝 Validating HTML output...');
        console.log(`   Input length: ${content.length} chars`);
        
        let html = content;
        
        // Step 1: Check if content is HTML or Markdown
        const isHTML = /<h1>|<h2>|<p>|<ul>|<li>/.test(html);
        const isMarkdown = /^##\s|^\-\s|\*\*/.test(html);
        
        if (!isHTML && isMarkdown) {
            console.log('⚠️ Content appears to be Markdown - converting to HTML inline');
            // Simple Markdown-to-HTML conversion (frontend will also handle this)
            html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
            html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
            html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
            html = html.replace(/^-\s+(.+)$/gm, '<li>$1</li>');
            // Wrap standalone text in paragraphs
            html = html.split('\n').map(line => {
                const trimmed = line.trim();
                if (!trimmed) return '';
                if (/<h[123]>|<li>|<ul>|<\/ul>|<table>|<details>/.test(trimmed)) return line;
                if (!/</.test(trimmed)) return `<p>${trimmed}</p>`;
                return line;
            }).join('\n');
        }
        
        // Step 2: Remove code fences if AI wrapped output in them
        html = html.replace(/^```html?\s*\n?/gm, '');
        html = html.replace(/\n?```\s*$/gm, '');
        
        // Step 2.5: Remove leaked SERP research metadata from AI output
        // The AI sometimes dumps raw research data (People Also Ask, Related Topics) into the blog
        // These patterns come from the research context appended to the prompt
        html = html.replace(/\*?\*?RELATED TOPICS PEOPLE SEARCH FOR:?\*?\*?\s*\n?([\s\S]*?)(?=<h[12]>|<p>|$)/gi, '');
        html = html.replace(/\*?\*?REAL QUESTIONS PEOPLE ASK[^*]*?\*?\*?\s*\n?([\s\S]*?)(?=<h[12]>|<p>|$)/gi, '');
        html = html.replace(/\*?\*?People Also Ask[^*]*?\*?\*?\s*\n?([\s\S]*?)(?=<h[12]>|<p>|$)/gi, '');
        html = html.replace(/\*?\*?RESEARCH DATA[^*]*?\*?\*?\s*\n?([\s\S]*?)(?=<h[12]>|<p>|$)/gi, '');
        html = html.replace(/\*?\*?RESEARCH INTEGRATION[^*]*?\*?\*?\s*\n?([\s\S]*?)(?=<h[12]>|<p>|$)/gi, '');
        // Remove standalone lines starting with "- " that are likely leaked SERP bullet items (not inside <ul> or <li>)
        html = html.replace(/(?<!<li>)(?<!<ul>\n)^- [^\n<]{5,80}$/gm, '');
        
        // Step 3: Remove forbidden tags
        const forbiddenTags = ['br', 'div', 'span', 'ol'];
        forbiddenTags.forEach(tag => {
            // Remove self-closing: <br/>, <br />
            html = html.replace(new RegExp(`<${tag}\\s*/?>`, 'gi'), '');
            // Remove opening/closing pairs: <div>content</div>
            html = html.replace(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'), '$1');
        });
        
        // Step 4: Remove stray Markdown remnants
        // Remove Markdown headings (## )
        html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
        html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
        
        // Remove Markdown bold (**)
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        
        // Remove Markdown italic (*)
        html = html.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
        
        // Remove Markdown list markers (- )
        html = html.replace(/^-\s+(.+)$/gm, '<li>$1</li>');
        
        // Remove stray pipe characters (table remnants)
        html = html.replace(/\|/g, '');
        
        // Step 5: Fix broken hyphenation (words split across lines)
        html = html.replace(/(\w+)-\s+(\w+)/g, '$1$2');
        
        // Step 5.5: Remove emoji spam and corrupted content
        // Remove all emojis and special unicode characters
        html = html.replace(/[\u{1F600}-\u{1F64F}]/gu, ''); // Emoticons
        html = html.replace(/[\u{1F300}-\u{1F5FF}]/gu, ''); // Misc Symbols
        html = html.replace(/[\u{1F680}-\u{1F6FF}]/gu, ''); // Transport
        html = html.replace(/[\u{1F1E0}-\u{1F1FF}]/gu, ''); // Flags
        html = html.replace(/[\u{2600}-\u{26FF}]/gu, '');   // Misc symbols
        html = html.replace(/[\u{2700}-\u{27BF}]/gu, '');   // Dingbats
        html = html.replace(/[\u{FE00}-\u{FE0F}]/gu, '');   // Variation Selectors
        html = html.replace(/[\u{1F900}-\u{1F9FF}]/gu, ''); // Supplemental
        html = html.replace(/[\u{1FA00}-\u{1FA6F}]/gu, ''); // Chess/Extended
        
        // Remove long sequences of special characters (gibberish)
        html = html.replace(/[©®™℠€£¥₩₪₹฿৲৳৴৵૶૷௹๛︵︶︿﹀〈〉《》「」『』【】〘〙〚〛☐☑✓✔✖≠≤≥≈≡±−×÷⊕⊖⊗⊙∨∧∀∃°′″‴℃℉‰‽‼¿¡⌂⌒⌢⌣⌓○◔◕●◎★☆☇☈☊☋☌☍☎✆✇▲△▼▽◆◇▶▷◀◁⬤🔼🔽⏫⏬📍📄📑📰📝🏷️📊📈📉🗃️🗄️🗂️🎯🔖🔒🔓🔐█▌▐▀▄▓▒░┼╬╠╣═║├─╌┅┄╭╮╯♡♥❥]+/g, '');
        
        // Step 5.6: Light corruption check - only for severely corrupted content
        // Look for obvious AI looping patterns (same word repeated 10+ times consecutively)
        const loopPattern = /(\b\w{4,}\b)\s+(\1\s+){9,}/gi;
        if (loopPattern.test(html)) {
            console.log('⚠️ Detected AI looping pattern, attempting recovery...');
            // Find where the loop starts and truncate there
            const match = html.match(loopPattern);
            if (match) {
                const loopStart = html.indexOf(match[0]);
                if (loopStart > 1000) {
                    // Find last good closing tag before loop
                    const beforeLoop = html.substring(0, loopStart);
                    const lastH2 = beforeLoop.lastIndexOf('</h2>');
                    const lastP = beforeLoop.lastIndexOf('</p>');
                    const lastUl = beforeLoop.lastIndexOf('</ul>');
                    const truncatePoint = Math.max(lastH2, lastP, lastUl);
                    if (truncatePoint > 500) {
                        html = beforeLoop.substring(0, truncatePoint + 5);
                        console.log(`   Truncated at position ${truncatePoint}`);
                    }
                }
            }
        }
        
        // Step 6: Clean up excessive whitespace
        html = html.replace(/\n{3,}/g, '\n\n');
        html = html.replace(/>\s+</g, '>\n<');
        
        // Step 7: Ensure proper tag structure
        // Fix unclosed <p> tags followed by another block element
        html = html.replace(/<p>([^<]+)(?=<h[12]>|<ul>|<table>|<details>)/gi, '<p>$1</p>');
        
        // Step 8: Validate FAQ accordion structure
        // ONLY add <summary> if it doesn't already exist (don't create nested summary tags)
        // Check if <details> is followed by text (not <summary>), then add <summary>
        html = html.replace(/<details>\s*(?!<summary)([^<\s])/gi, '<details>\n<summary>$1');
        
        // ONLY add <p> after </summary> if not already followed by <p>
        // Check if </summary> is followed by text (not <p>), then wrap in <p>
        html = html.replace(/(<\/summary>)\s*(?!<p>|<\/details>)([^<\s])/gi, '$1\n<p>$2');
        
        // Fix nested summary tags (cleanup if AI generated them incorrectly)
        html = html.replace(/<summary>\s*<summary>/gi, '<summary>');
        html = html.replace(/<\/summary>\s*<\/summary>/gi, '</summary>');
        
        // Ensure <p> inside <summary> is moved outside (critical fix for FAQ)
        // Pattern: <summary>...<p>...</p>...</summary> → <summary>...</summary><p>...</p>
        html = html.replace(/<summary>([^<]*)<p>([^<]*)<\/p>([^<]*)<\/summary>/gi, 
            '<summary>$1$3</summary>\n<p>$2</p>');
        
        // Step 9: Clean up any remaining issues
        // Remove paragraphs containing leaked SERP research metadata
        html = html.replace(/<p>[^<]*(?:RELATED TOPICS PEOPLE SEARCH FOR|REAL QUESTIONS PEOPLE ASK|People Also Ask|RESEARCH DATA TO WEAVE|RESEARCH INTEGRATION)[^<]*<\/p>/gi, '');
        
        // Remove empty tags
        html = html.replace(/<p>\s*<\/p>/gi, '');
        html = html.replace(/<li>\s*<\/li>/gi, '');
        
        // Fix double tags
        html = html.replace(/<p>\s*<p>/gi, '<p>');
        html = html.replace(/<\/p>\s*<\/p>/gi, '</p>');
        
        // Step 9.5: CRITICAL - Remove any content AFTER the FAQ section
        // FAQ should be the LAST section - nothing should follow it
        const faqHeaderMatch = html.match(/<h2>[^<]*(?:frequently\s*asked\s*questions|faq)[^<]*<\/h2>/i);
        if (faqHeaderMatch) {
            const faqStart = html.indexOf(faqHeaderMatch[0]);
            if (faqStart > 0) {
                // Find all </details> tags after the FAQ header
                const afterFaq = html.substring(faqStart);
                const detailsMatches = [...afterFaq.matchAll(/<\/details>/gi)];
                
                if (detailsMatches.length > 0) {
                    // Get position of the last </details> tag
                    const lastDetailsMatch = detailsMatches[detailsMatches.length - 1];
                    const lastDetailsEnd = faqStart + lastDetailsMatch.index + lastDetailsMatch[0].length;
                    
                    // Check if there's substantial content after the last </details>
                    const afterLastDetails = html.substring(lastDetailsEnd).trim();
                    
                    // If there's content after FAQ (more than just whitespace), remove it
                    if (afterLastDetails.length > 10 && /<h2>|<p>/.test(afterLastDetails)) {
                        console.log('⚠️ Detected content after FAQ section - removing it');
                        console.log(`   Removed ${afterLastDetails.length} chars of post-FAQ content`);
                        html = html.substring(0, lastDetailsEnd);
                    }
                }
            }
        }
        
        // Step 10: Ensure link placeholders are present (CRITICAL for Issue #8 - minimum 2 internal links)
        html = this.ensureLinkPlaceholders(html, topic);
        
        // Step 10.5: Remove links from restricted areas (titles, headings, FAQs)
        html = this.removeLinksFromRestrictedAreas(html);
        
        // Step 10.6: Fix overly long headings (convert CTA sentences to paragraphs)
        html = this.fixOverlyLongHeadings(html);
        
        // Step 10.7: Fix paragraph spacing issues (empty paragraphs, excessive breaks)
        html = this.fixParagraphSpacing(html);
        
        // Step 10.8: Fix excessive dashes (em-dashes, en-dashes, double hyphens)
        html = this.fixExcessiveDashes(html);
        
        // Step 10.8.1: Fix punctuation issues (quotes, spacing, commas)
        html = this.fixPunctuation(html);
        
        // Step 10.8.2: Normalize bullet points (capitalization, formatting)
        html = this.normalizeBulletPoints(html);
        
        // Step 10.9: UAT-2 Issue 3 - Detect and convert generic bullet lists BEFORE auto-inject
        html = this.detectGenericBullets(html);
        
        // Step 10.9.1: Auto-inject content-derived bullet list if none exist (no more generic templates)
        html = this.autoInjectBulletList(html, topic);
        
        // Step 11: Ensure brand mention variation (CRITICAL for Issue #9)
        html = this.ensureBrandVariation(html);
        
        // Step 12: Ensure table is present (CRITICAL - required element)
        html = this.ensureTablePresent(html, topic);
        
        // Step 13: Check bullet list count (0 is now acceptable)
        html = this.ensureMinimumBulletLists(html);
        
        // Step 14: Remove any banned phrases that slipped through (Issue #1 final cleanup)
        html = this.removeBannedPhrases(html);
        
        // Step 14.5: UAT-2 Issue 4 - Sanitize FAQ pricing (remove dollar amounts)
        html = this.sanitizeFAQPricing(html);
        
        // Step 14.6: UAT-2 Issue 5 - Validate service boundaries (fix vague phrases, ensure three-part distinction)
        html = this.validateServiceBoundaries(html);
        
        // Step 14.7: UAT-2 Issue 7/9 - Detect and fix repetitive transitions within the blog
        html = this.detectRepetitiveTransitions(html);
        
        // Step 14.8: UAT-2 Issue 1 - Validate intro section (check for topic-explanation openers)
        html = this.validateIntroSection(html);
        
        // Step 15: Validate and fix incorrect service claims (CRITICAL - compliance)
        html = this.validateServiceClaims(html);
        
        // Step 16: Validate brand integration and coverage disclaimers (now INJECTS brand if missing)
        html = this.validateBrandIntegration(html);
        
        // Step 17: Trim and normalize
        html = html.trim();
        
        // Log validation results
        const h1Count = (html.match(/<h1>/gi) || []).length;
        const h2Count = (html.match(/<h2>/gi) || []).length;
        const pCount = (html.match(/<p>/gi) || []).length;
        const detailsCount = (html.match(/<details>/gi) || []).length;
        const companyDomain = company.website.replace(/^https?:\/\//, '').replace(/\/$/, '');
        const escapedDomain = companyDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const internalLinkCount = (html.match(new RegExp(`<a\\s+href=["']https?:\\/\\/(?:www\\.)?${escapedDomain}[^"']*["'][^>]*>[^<]+<\\/a>`, 'gi')) || []).length;
        // Count external links correctly by excluding internal (company domain) links
        const allValidationLinks = (html.match(/<a\s+href=["'][^"']+["'][^>]*>[^<]+<\/a>/gi) || []);
        const externalLinkCount = allValidationLinks.filter(link => {
            const hrefMatch = link.match(/href=["']([^"']+)["']/i);
            if (!hrefMatch) return false;
            const href = hrefMatch[1].toLowerCase();
            return !href.includes(companyDomain.toLowerCase()) && href.startsWith('http');
        }).length;
        const tableCount = (html.match(/<table>/gi) || []).length;
        const ulCount = (html.match(/<ul>/gi) || []).length;
        
        console.log('✅ HTML validation complete:');
        console.log(`   H1: ${h1Count}, H2: ${h2Count}, P: ${pCount}, FAQs: ${detailsCount}`);
        console.log(`   Internal links: ${internalLinkCount}, External links: ${externalLinkCount}`);
        console.log(`   Tables: ${tableCount}, Bullet lists: ${ulCount}`);
        console.log(`   Output length: ${html.length} chars`);
        
        return html;
    }
    
    /**
     * Smart link processing - Uses linkManager for intelligent link resolution
     * Converts placeholders and validates existing links
     * Auto-injects links when AI doesn't generate enough
     */
    ensureLinkPlaceholders(html, topic = '') {
        let modifiedHtml = html;
        
        // Step 1: Resolve new semantic placeholders {{link:...}}
        modifiedHtml = linkManager.resolvePlaceholders(modifiedHtml, topic);
        
        // Step 2: Convert any placeholder format [LINK: ...] or [INTERNAL LINK: ...] to actual links
        const oldPlaceholders = modifiedHtml.match(/\[(?:INTERNAL\s+)?LINK:[^\]]+\]/g) || [];
        if (oldPlaceholders.length > 0) {
            console.log(`⚠️ Found ${oldPlaceholders.length} old-format placeholders - converting`);
            
            // Get topic-relevant links from linkManager
            const relevantLinks = linkManager.getInternalLinks(topic, 10);
            
            // Build dynamic placeholder map from company.internalLinks config
            // Supports both [LINK: ...] and [INTERNAL LINK: ...] formats from AI
            const placeholderMap = {};
            const placeholderLinkDefs = [
                { keywords: ['Mobile Phlebotomy Service', 'Mobile Phlebotomy Services'], keyword: 'mobile phlebotomy', category: 'services', index: 1, fallbackAnchor: 'Our Services' },
                { keywords: ['Lab Testing Services', 'Lab Testing'], keyword: 'home blood draw', category: 'services', index: 2, fallbackAnchor: 'Our Services' },
                { keywords: ['Service Areas', 'Coverage Areas'], keyword: 'service coverage', category: 'services', index: 6, fallbackAnchor: 'Service Areas' },
                { keywords: ['Book an Appointment', 'Schedule Appointment'], keyword: 'contact', category: 'companyInfo', index: 1, fallbackAnchor: 'Schedule Your Appointment' },
                { keywords: ['Corporate Wellness Programs', 'Workplace Wellness'], keyword: 'corporate event', category: 'corporate', index: 0, fallbackAnchor: 'Corporate Programs' },
                { keywords: ['Contact Us', 'Contact'], keyword: 'contact us', category: 'companyInfo', index: 1, fallbackAnchor: 'Contact Us' },
                { keywords: ['Fasting Guide', 'Fasting Guidelines'], keyword: 'fasting', category: 'patientExperience', index: 6, fallbackAnchor: 'Fasting Guidelines' },
                { keywords: ['Blood Draw Tips', 'Blood Draw Preparation'], keyword: 'easier blood draw', category: 'patientExperience', index: 0, fallbackAnchor: 'Blood Draw Tips' },
                { keywords: ['Senior Services', 'Senior Healthcare'], keyword: 'screenings for seniors', category: 'specialPopulations', index: 3, fallbackAnchor: 'Senior Services' },
                { keywords: ['Clinical Trials', 'Clinical Research'], keyword: 'clinical trial services', category: 'clinicalResearch', index: 0, fallbackAnchor: 'Clinical Trial Services' },
                { keywords: ['Related Condition Blog', 'Related Blog'], keyword: 'health conditions', category: 'healthConditions', index: 0, fallbackAnchor: 'Health Information' },
                { keywords: ['Preventive', 'Lab Testing', 'Preventive / Lab Testing'], keyword: 'routine blood tests', category: 'wellness', index: 1, fallbackAnchor: 'Preventive Health' },
                { keywords: ['Home Healthcare', 'In-Home Services'], keyword: 'home healthcare', category: 'homeHealthcare', index: 0, fallbackAnchor: 'Home Healthcare' },
                { keywords: ['Safety', 'Safety Standards'], keyword: 'safety', category: 'safetyQuality', index: 0, fallbackAnchor: 'Safety Standards' },
                { keywords: ['Career', 'Phlebotomy Career'], keyword: 'career', category: 'careerProfessional', index: 0, fallbackAnchor: 'Career Opportunities' }
            ];
            for (const def of placeholderLinkDefs) {
                const link = this._findInternalLink(def.keyword) || this._getInternalLinkByCategory(def.category, def.index);
                const linkHtml = link 
                    ? `<a href="${link.url}" target="_blank" rel="noopener noreferrer">${linkManager.toTitleCase(link.anchor)}</a>`
                    : `<a href="${company.website}/" target="_blank" rel="noopener noreferrer">${def.fallbackAnchor}</a>`;
                
                // Register both [LINK: X] and [INTERNAL LINK: X] formats for each keyword variation
                for (const kw of def.keywords) {
                    placeholderMap[`[LINK: ${kw}]`] = linkHtml;
                    placeholderMap[`[INTERNAL LINK: ${kw}]`] = linkHtml;
                }
            }
            
            for (const [placeholder, link] of Object.entries(placeholderMap)) {
                modifiedHtml = modifiedHtml.replace(new RegExp(placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), link);
            }
            
            // Handle remaining generic placeholders - use topic-relevant links
            // Matches both [LINK: ...] and [INTERNAL LINK: ...] format
            modifiedHtml = modifiedHtml.replace(/\[(?:INTERNAL\s+)?LINK:\s*([^\]]+)\]/gi, (match, text) => {
                // Try to find a relevant link based on the placeholder text
                const textLower = text.toLowerCase().trim();
                const matchingLink = relevantLinks.find(l => 
                    l.anchor.toLowerCase().includes(textLower) || 
                    textLower.includes(l.anchor.toLowerCase().split(' ')[0])
                );
                
                if (matchingLink) {
                    return `<a href="${matchingLink.url}" target="_blank" rel="noopener noreferrer">${linkManager.toTitleCase(text.trim())}</a>`;
                }
                return `<a href="${company.website}/" target="_blank" rel="noopener noreferrer">${linkManager.toTitleCase(text.trim())}</a>`;
            });
        }
        
        // Step 2: DO NOT aggressively pattern-match and replace text with links
        // The AI should generate the links directly based on the prompt
        // We only do minimal cleanup here
        
        // Note: Removed aggressive pattern matching that was:
        // - Replacing "mobile phlebotomy" with lowercase anchor text
        // - Replacing ALL occurrences instead of respecting AI's choices
        // - Overriding AI-generated diverse links with hardcoded URLs
        
        const internalLinkRules = [
            // REMOVED: Aggressive pattern matching rules
            // The AI is now instructed to generate links directly from the provided URL list
            // This prevents:
            // 1. Lowercase anchor text replacing proper case
            // 2. Over-linking by replacing every instance
            // 3. Generic URLs instead of topic-specific blog post URLs
        ];
        
        // Step 3: External link processing - ONLY when specific organizations are mentioned by name
        // This preserves original text case and only adds links where the AI mentioned specific sources
        const externalLinkRules = [
            // Government & public health
            { pattern: /\bCDC\b(?![^<]*<\/a>)/g, url: 'https://www.cdc.gov/', preserveText: true },
            { pattern: /\bCenters for Disease Control\b(?![^<]*<\/a>)/gi, url: 'https://www.cdc.gov/', preserveText: true },
            { pattern: /\bNIH\b(?![^<]*<\/a>)/g, url: 'https://www.nih.gov/', preserveText: true },
            { pattern: /\bNational Institutes of Health\b(?![^<]*<\/a>)/gi, url: 'https://www.nih.gov/', preserveText: true },
            { pattern: /\bOSHA\b(?![^<]*<\/a>)/g, url: 'https://www.osha.gov/bloodborne-pathogens', preserveText: true },
            { pattern: /\bFDA\b(?![^<]*<\/a>)/g, url: 'https://www.fda.gov/', preserveText: true },
            // International health
            { pattern: /\bWorld Health Organization\b(?![^<]*<\/a>)/gi, url: 'https://www.who.int/', preserveText: true },
            { pattern: /\bWHO\b(?![^<]*<\/a>)/g, url: 'https://www.who.int/', preserveText: true },
            // Research & academic medical centers
            { pattern: /\bMayo Clinic\b(?![^<]*<\/a>)/gi, url: 'https://www.mayoclinic.org/', preserveText: true },
            { pattern: /\bCleveland Clinic\b(?![^<]*<\/a>)/gi, url: 'https://www.clevelandclinic.org/', preserveText: true },
            { pattern: /\bJohns Hopkins\b(?![^<]*<\/a>)/gi, url: 'https://www.hopkinsmedicine.org/', preserveText: true },
            { pattern: /\bMedlinePlus\b(?![^<]*<\/a>)/gi, url: 'https://medlineplus.gov/', preserveText: true },
            { pattern: /\bPubMed\b(?![^<]*<\/a>)/gi, url: 'https://pubmed.ncbi.nlm.nih.gov/', preserveText: true },
            // Condition-specific organizations
            { pattern: /\bAmerican Heart Association\b(?![^<]*<\/a>)/gi, url: 'https://www.heart.org/', preserveText: true },
            { pattern: /\bAmerican Diabetes Association\b(?![^<]*<\/a>)/gi, url: 'https://www.diabetes.org/', preserveText: true },
            { pattern: /\bAmerican Cancer Society\b(?![^<]*<\/a>)/gi, url: 'https://www.cancer.org/', preserveText: true },
            { pattern: /\bNational Kidney Foundation\b(?![^<]*<\/a>)/gi, url: 'https://www.kidney.org/', preserveText: true },
            { pattern: /\bAmerican Thyroid Association\b(?![^<]*<\/a>)/gi, url: 'https://www.thyroid.org/', preserveText: true },
            { pattern: /\bAmerican Lung Association\b(?![^<]*<\/a>)/gi, url: 'https://www.lung.org/', preserveText: true },
            // Mental health
            { pattern: /\bNational Institute of Mental Health\b(?![^<]*<\/a>)/gi, url: 'https://www.nimh.nih.gov/', preserveText: true },
            { pattern: /\bNIMH\b(?![^<]*<\/a>)/g, url: 'https://www.nimh.nih.gov/', preserveText: true },
            { pattern: /\bNAMI\b(?![^<]*<\/a>)/g, url: 'https://www.nami.org/', preserveText: true },
        ];
        
        // Only add external links when EXACT organization names are mentioned - preserve original text
        let externalLinksAdded = 0;
        for (const rule of externalLinkRules) {
            if (externalLinksAdded >= 3) break;
            
            const match = modifiedHtml.match(rule.pattern);
            if (match) {
                // Only link first occurrence, preserve original text case
                let replaced = false;
                modifiedHtml = modifiedHtml.replace(rule.pattern, (m) => {
                    if (replaced || externalLinksAdded >= 3) return m;
                    replaced = true;
                    externalLinksAdded++;
                    return `<a href="${rule.url}" target="_blank" rel="noopener">${m}</a>`;
                });
            }
        }
        
        // Final count and logging - NO forced injection, quality over quantity
        const cDomain = company.website.replace(/^https?:\/\//, '').replace(/\/$/, '');
        const cDomainEscaped = cDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const totalInternal = (modifiedHtml.match(new RegExp(`<a\\s+href=["']https?:\\/\\/(?:www\\.)?${cDomainEscaped}[^"']*["'][^>]*>[^<]+<\\/a>`, 'gi')) || []).length;
        // Count external links by excluding company domain links from total
        const allLinks = (modifiedHtml.match(/<a\s+href=["'][^"']+["'][^>]*>[^<]+<\/a>/gi) || []);
        const totalExternal = allLinks.filter(link => {
            const hrefMatch = link.match(/href=["']([^"']+)["']/i);
            if (!hrefMatch) return false;
            const href = hrefMatch[1].toLowerCase();
            // Exclude internal links (company domain) and anchor links
            return !href.includes(cDomain.toLowerCase()) && href.startsWith('http');
        }).length;
        
        console.log(`✅ Link processing complete:`);
        console.log(`   Internal links: ${totalInternal}`);
        console.log(`   External links: ${totalExternal}`);
        console.log(`   Total links: ${totalInternal + totalExternal} (minimum 2 internal required)`);
        
        // UAT-2 FIX Issue 8: Enforce minimum 2 internal links
        if (totalInternal < 2) {
            const linksNeeded = 2 - totalInternal;
            console.log(`   ⚠️ Only ${totalInternal} internal link(s) - injecting ${linksNeeded} more`);
            modifiedHtml = this.autoInjectInternalLinks(modifiedHtml, linksNeeded);
            
            // Re-count after injection
            const newTotalInternal = (modifiedHtml.match(new RegExp(`<a\\s+href=["']https?:\\/\\/(?:www\\.)?${cDomainEscaped}[^"']*["'][^>]*>[^<]+<\\/a>`, 'gi')) || []).length;
            console.log(`   ✅ Internal links after injection: ${newTotalInternal}`);
        }
        
        // Auto-inject external authority link if AI produced none
        if (totalExternal === 0) {
            console.log(`   ⚠️ No external links found - injecting authority reference`);
            modifiedHtml = this.autoInjectExternalLink(modifiedHtml, topic);
        }
        
        if (totalInternal + totalExternal > 5) {
            console.log(`   ⚠️ ${totalInternal + totalExternal} links may be too many - consider reducing`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Auto-inject internal links when AI doesn't generate enough
     * Finds natural insertion points ONLY in paragraph content (NOT in titles, headings, or FAQs)
     */
    autoInjectInternalLinks(html, count) {
        if (count <= 0) return html;
        
        let modifiedHtml = html;
        let injected = 0;
        
        // Get URLs that aren't already in the content (dynamic domain matching)
        const domainForMatch = this._getDomainPattern();
        const existingUrlRegex = new RegExp(`href=["']([^"']+${domainForMatch}[^"']+)["']`, 'gi');
        const existingUrls = (html.match(existingUrlRegex) || [])
            .map(m => m.match(/href=["']([^"']+)["']/i)?.[1]?.toLowerCase() || '');
        
        // Find FAQ section start to avoid injecting there
        const faqMatch = modifiedHtml.match(/<h2[^>]*>\s*Frequently Asked Questions\s*<\/h2>/i);
        const faqStartIndex = faqMatch ? modifiedHtml.indexOf(faqMatch[0]) : modifiedHtml.length;
        
        // Only work with content BEFORE the FAQ section
        const contentBeforeFaq = modifiedHtml.substring(0, faqStartIndex);
        const faqAndAfter = modifiedHtml.substring(faqStartIndex);
        
        // Extract only paragraph content (avoid H1, H2, H3 headings)
        const paragraphs = contentBeforeFaq.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || [];
        
        // Links to inject with their target phrases (prioritized) - URLs from company.internalLinks config
        const injectableLinkDefs = [
            { phrase: /\b(mobile phlebotomy|home blood draw|at-home blood|blood draw at home)\b(?![^<]*<\/a>)/i, keyword: 'mobile phlebotomy', fallbackAnchor: 'Mobile Phlebotomy' },
            { phrase: /\b(blood test|blood work|lab test|blood sample)\b(?![^<]*<\/a>)/i, keyword: 'easier blood draw', fallbackAnchor: 'blood draw tips' },
            { phrase: /\b(vein|veins|hard to find vein|difficult vein)\b(?![^<]*<\/a>)/i, keyword: 'vein visibility', fallbackAnchor: 'vein visibility tips' },
            { phrase: /\b(tourniquet|needle|venipuncture)\b(?![^<]*<\/a>)/i, keyword: 'tourniquet', fallbackAnchor: 'proper tourniquet technique' },
            { phrase: /\b(phlebotomist|certified phlebotomist|trained phlebotomist)\b(?![^<]*<\/a>)/i, keyword: 'venipuncture techniques', fallbackAnchor: 'professional venipuncture techniques' },
            { phrase: /\b(senior|elderly|older adult|aging)\b(?![^<]*<\/a>)/i, keyword: 'screenings for seniors', fallbackAnchor: 'health screenings for seniors' },
            { phrase: /\b(fasting|prepare for blood|before blood draw|preparation)\b(?![^<]*<\/a>)/i, keyword: 'fasting', fallbackAnchor: 'fasting guidelines' },
            { phrase: /\b(schedule|book|appointment|contact)\b(?![^<]*<\/a>)/i, keyword: 'contact us', fallbackAnchor: 'schedule an appointment' }
        ];
        const injectableLinks = injectableLinkDefs.map(def => {
            const link = this._findInternalLink(def.keyword);
            return {
                phrase: def.phrase,
                url: link ? link.url : `${company.website}/`,
                anchor: link ? link.anchor : def.fallbackAnchor
            };
        });
        
        // Work with a copy of content before FAQ
        let modifiedContent = contentBeforeFaq;
        
        // Try to inject links ONLY into paragraphs
        for (const linkInfo of injectableLinks) {
            if (injected >= count) break;
            
            // Skip if this URL is already in the content
            if (existingUrls.some(u => u.includes(linkInfo.url.toLowerCase().replace('https://', '')))) {
                continue;
            }
            
            // Find paragraphs containing the phrase (NOT headings)
            for (const para of paragraphs) {
                if (injected >= count) break;
                if (para.includes('<a ')) continue; // Skip paragraphs that already have links
                
                const match = para.match(linkInfo.phrase);
                if (match) {
                    // Replace only in this specific paragraph
                    const updatedPara = para.replace(linkInfo.phrase, (m) => {
                        injected++;
                        return `<a href="${linkInfo.url}" target="_blank" rel="noopener noreferrer">${linkInfo.anchor}</a>`;
                    });
                    modifiedContent = modifiedContent.replace(para, updatedPara);
                    break; // Move to next link type
                }
            }
        }
        
        // If still need more links, inject into paragraphs with topic-relevant links (ONLY in content, NOT in FAQ)
        if (injected < count) {
            // Use linkManager to get topic-relevant links for smarter fallback injection
            const topicRelevantLinks = linkManager.getInternalLinks(topic, 6)
                .filter(l => !existingUrls.some(u => u.includes(l.url.toLowerCase().replace('https://', ''))))
                .map(l => ({ url: l.url, text: l.anchor }));
            
            // Static fallback if no topic-relevant links found
            const staticFallbackDefs = [
                { keyword: 'mobile phlebotomy', fallbackText: 'our services' },
                { keyword: 'home blood draw', fallbackText: 'our services' },
                { keyword: 'contact us', fallbackText: 'contact our team' }
            ];
            const staticFallbacks = staticFallbackDefs.map(def => {
                const link = this._findInternalLink(def.keyword);
                return { url: link ? link.url : `${company.website}/`, text: link ? link.anchor : def.fallbackText };
            });
            
            const fallbackLinks = topicRelevantLinks.length > 0 ? topicRelevantLinks : staticFallbacks;
            
            // Find paragraphs that mention the brand but don't have links (from content before FAQ only)
            const brandFirst = this._getBrand().first;
            const brandParaRegex = new RegExp(`<p>[^<]*${this._getBrand().escapedFirst}[^<]*<\\/p>`, 'gi');
            const myOnsiteParagraphs = modifiedContent.match(brandParaRegex) || [];
            for (const para of myOnsiteParagraphs) {
                if (injected >= count) break;
                if (para.includes('<a ')) continue; // Skip if already has a link
                
                const fallbackLink = fallbackLinks[injected % fallbackLinks.length];
                if (existingUrls.some(u => u.includes(fallbackLink.url.toLowerCase().replace('https://', '')))) continue;
                
                // Add "Learn more about our [service]" at end of paragraph
                const newPara = para.replace('</p>', ` Learn more about our <a href="${fallbackLink.url}" target="_blank" rel="noopener noreferrer">${fallbackLink.text}</a>.</p>`);
                modifiedContent = modifiedContent.replace(para, newPara);
                injected++;
            }
        }
        
        // Combine modified content with FAQ section (which remains untouched)
        return modifiedContent + faqAndAfter;
    }
    
    /**
     * Auto-inject external authority link when AI doesn't generate any
     * Uses topic-aware selection from linkManager for contextual authority citations
     */
    autoInjectExternalLink(html, topic = '') {
        let modifiedHtml = html;
        
        // Get topic-relevant external links from linkManager
        const topicExternalLinks = linkManager.getExternalLinks(topic || '', 3);
        
        // Phrases that naturally lead to external authority citations
        const injectionPoints = [
            {
                phrase: /\b(hydrated|drink water|stay hydrated|dehydration)\b(?![^<]*<\/a>)/i,
                url: 'https://www.mayoclinic.org/',
                text: 'Mayo Clinic'
            },
            {
                phrase: /\b(blood test|routine blood work|lab test|screening|blood panel)\b(?![^<]*<\/a>)/i,
                url: 'https://medlineplus.gov/',
                text: 'MedlinePlus'
            },
            {
                phrase: /\b(clinical trial|research study|clinical research)\b(?![^<]*<\/a>)/i,
                url: 'https://clinicaltrials.gov/',
                text: 'ClinicalTrials.gov'
            },
            {
                phrase: /\b(safety standards|infection control|bloodborne)\b(?![^<]*<\/a>)/i,
                url: 'https://www.osha.gov/bloodborne-pathogens',
                text: 'OSHA'
            },
            {
                phrase: /\b(mental health|depression|anxiety|stress management)\b(?![^<]*<\/a>)/i,
                url: 'https://www.nimh.nih.gov/',
                text: 'National Institute of Mental Health'
            },
            {
                phrase: /\b(doctor|physician|healthcare provider|medical professional)\b(?![^<]*<\/a>)/i,
                url: 'https://www.mayoclinic.org/',
                text: 'Mayo Clinic'
            }
        ];
        
        // If linkManager found a topic-relevant external link, prefer it
        if (topicExternalLinks.length > 0) {
            const topLink = topicExternalLinks[0];
            // Try to find a natural place to cite this specific source
            const contextWords = topLink.context.split(/[,\s]+/).filter(w => w.length > 3);
            for (const word of contextWords) {
                const wordPattern = new RegExp(`\\b${word}\\b(?![^<]*<\\/a>)`, 'i');
                const match = modifiedHtml.match(wordPattern);
                if (match) {
                    // Find the paragraph containing this word
                    const paraPattern = new RegExp(`<p>[^]*?${match[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^]*?<\\/p>`, 'i');
                    const para = modifiedHtml.match(paraPattern);
                    if (para && !para[0].includes('<a ')) {
                        const newPara = para[0].replace('</p>', `, as noted by <a href="${topLink.url}" target="_blank" rel="noopener">${topLink.anchor}</a>.</p>`);
                        modifiedHtml = modifiedHtml.replace(para[0], newPara);
                        console.log(`   ℹ️ Added topic-relevant external link to ${topLink.anchor}`);
                        return modifiedHtml;
                    }
                }
            }
        }
        
        // Try phrase-based injection points
        for (const point of injectionPoints) {
            const match = modifiedHtml.match(point.phrase);
            if (match) {
                const sentencePattern = new RegExp(`[^.]*${match[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^.]*\\.`, 'i');
                const sentence = modifiedHtml.match(sentencePattern);
                
                if (sentence) {
                    const withCitation = sentence[0].replace(/\.$/, `, according to <a href="${point.url}" target="_blank" rel="noopener">${point.text}</a>.`);
                    modifiedHtml = modifiedHtml.replace(sentence[0], withCitation);
                    console.log(`   ℹ️ Added external link to ${point.text}`);
                    return modifiedHtml;
                }
            }
        }
        
        // Final fallback: Add authority reference to a clean paragraph
        const paragraphs = modifiedHtml.match(/<p>[^<]+<\/p>/g) || [];
        for (let i = 1; i < paragraphs.length && i < 4; i++) {
            if (!paragraphs[i].includes('<a ')) {
                const source = topicExternalLinks.length > 0 ? topicExternalLinks[0] : { url: 'https://www.mayoclinic.org/', anchor: 'Mayo Clinic' };
                const newPara = paragraphs[i].replace('</p>', `, as recommended by <a href="${source.url}" target="_blank" rel="noopener">${source.anchor}</a>.</p>`);
                modifiedHtml = modifiedHtml.replace(paragraphs[i], newPara);
                console.log(`   ℹ️ Added fallback external link to ${source.anchor}`);
                break;
            }
        }
        
        return modifiedHtml;
    }
    
    /**
     * Remove links from restricted areas: H1 titles, H2/H3 headings, and FAQ sections
     * Links should only appear in paragraph content, not in titles or questions
     */
    removeLinksFromRestrictedAreas(html) {
        let modifiedHtml = html;
        let removedCount = 0;
        
        // 1. Remove links from H1 titles - preserve the anchor text
        const h1WithLinks = modifiedHtml.match(/<h1[^>]*>.*?<a\s+[^>]*>.*?<\/a>.*?<\/h1>/gi) || [];
        for (const h1 of h1WithLinks) {
            // Extract anchor text and replace link with just the text
            const cleaned = h1.replace(/<a\s+[^>]*>([^<]*)<\/a>/gi, '$1');
            modifiedHtml = modifiedHtml.replace(h1, cleaned);
            removedCount++;
        }
        
        // 2. Remove links from H2 headings - preserve the anchor text
        const h2WithLinks = modifiedHtml.match(/<h2[^>]*>.*?<a\s+[^>]*>.*?<\/a>.*?<\/h2>/gi) || [];
        for (const h2 of h2WithLinks) {
            const cleaned = h2.replace(/<a\s+[^>]*>([^<]*)<\/a>/gi, '$1');
            modifiedHtml = modifiedHtml.replace(h2, cleaned);
            removedCount++;
        }
        
        // 3. Remove links from H3 headings - preserve the anchor text
        const h3WithLinks = modifiedHtml.match(/<h3[^>]*>.*?<a\s+[^>]*>.*?<\/a>.*?<\/h3>/gi) || [];
        for (const h3 of h3WithLinks) {
            const cleaned = h3.replace(/<a\s+[^>]*>([^<]*)<\/a>/gi, '$1');
            modifiedHtml = modifiedHtml.replace(h3, cleaned);
            removedCount++;
        }
        
        // 4. Remove links from FAQ section (everything after "Frequently Asked Questions" heading)
        const faqStartMatch = modifiedHtml.match(/<h2[^>]*>\s*Frequently Asked Questions\s*<\/h2>/i);
        if (faqStartMatch) {
            const faqStartIndex = modifiedHtml.indexOf(faqStartMatch[0]);
            if (faqStartIndex !== -1) {
                // Get everything from FAQ heading to end
                const beforeFaq = modifiedHtml.substring(0, faqStartIndex);
                let faqSection = modifiedHtml.substring(faqStartIndex);
                
                // Remove all links from FAQ section, preserving anchor text
                const faqLinksRemoved = (faqSection.match(/<a\s+[^>]*>[^<]*<\/a>/gi) || []).length;
                faqSection = faqSection.replace(/<a\s+[^>]*>([^<]*)<\/a>/gi, '$1');
                
                modifiedHtml = beforeFaq + faqSection;
                removedCount += faqLinksRemoved;
            }
        }
        
        // 5. Also check for details/summary FAQ format
        const detailsElements = modifiedHtml.match(/<details[^>]*>[\s\S]*?<\/details>/gi) || [];
        for (const detail of detailsElements) {
            // Remove links from summary (the question part)
            const summaryMatch = detail.match(/<summary[^>]*>[\s\S]*?<\/summary>/i);
            if (summaryMatch && summaryMatch[0].includes('<a ')) {
                const cleanedSummary = summaryMatch[0].replace(/<a\s+[^>]*>([^<]*)<\/a>/gi, '$1');
                const cleanedDetail = detail.replace(summaryMatch[0], cleanedSummary);
                modifiedHtml = modifiedHtml.replace(detail, cleanedDetail);
                removedCount++;
            }
        }
        
        if (removedCount > 0) {
            console.log(`   🔗 Removed ${removedCount} link(s) from restricted areas (titles, headings, FAQs)`);
        } else {
            console.log(`   ✅ No links in restricted areas`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Fix overly long H2 headings that should be paragraphs
     * Detects headings with contact info, URLs, phone numbers, or sentences > 10 words
     */
    fixOverlyLongHeadings(html) {
        let modifiedHtml = html;
        let fixedCount = 0;
        
        // Find all H2 headings
        const h2Matches = modifiedHtml.match(/<h2[^>]*>[\s\S]*?<\/h2>/gi) || [];
        
        for (const h2 of h2Matches) {
            // Extract the text content
            const textContent = h2.replace(/<[^>]*>/g, '').trim();
            const wordCount = textContent.split(/\s+/).length;
            
            // Check if this heading should be converted to paragraph
            const shouldConvert = 
                wordCount > 12 || // Too many words
                /\(\d{3}\)\s*\d{3}[-.]?\d{4}/.test(textContent) || // Contains phone number
                /\.com|\.org|\.net|https?:\/\//.test(textContent) || // Contains URL
                /visit\s+(our\s+)?website|call\s+us|contact\s+us|check\s+(if|your)/i.test(textContent) || // CTA language
                /schedule\s+(an\s+)?appointment|book\s+(a\s+)?visit/i.test(textContent); // Booking language
            
            if (shouldConvert) {
                // Convert to paragraph with strong opening
                const newParagraph = `<p><strong>${textContent}</strong></p>`;
                modifiedHtml = modifiedHtml.replace(h2, newParagraph);
                fixedCount++;
            }
        }
        
        if (fixedCount > 0) {
            console.log(`   📝 Converted ${fixedCount} overly long heading(s) to paragraphs`);
        } else {
            console.log(`   ✅ All headings are appropriately sized`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Auto-inject bullet list when AI doesn't generate any
     * UAT-2 FIX: Derives bullets from ACTUAL content sentences instead of generic templates.
     * Only injects if there are enough content-specific sentences to extract.
     * Will NOT inject generic bullets like "Convenience:", "Comfort:", etc.
     */
    autoInjectBulletList(html, topic = '') {
        // Check if any bullet list exists
        const existingLists = (html.match(/<ul>/gi) || []).length;
        if (existingLists > 0) {
            console.log(`   ✅ Bullet lists present: ${existingLists} list(s) found`);
            return html;
        }
        
        // With the new section format rotation, having 0 bullet lists is acceptable
        // Only inject if we can derive SPECIFIC bullets from existing content
        console.log(`   ℹ️ No bullet lists found - checking if content-derived bullets are feasible`);
        
        let modifiedHtml = html;
        
        // Find FAQ section start to avoid injecting there
        const faqMatch = modifiedHtml.match(/<h2[^>]*>\s*Frequently Asked Questions\s*<\/h2>/i);
        const faqStartIndex = faqMatch ? modifiedHtml.indexOf(faqMatch[0]) : modifiedHtml.length;
        
        // Only work with content BEFORE the FAQ section
        let contentBeforeFaq = modifiedHtml.substring(0, faqStartIndex);
        const faqAndAfter = modifiedHtml.substring(faqStartIndex);
        
        // Find sections with 3+ paragraphs (good candidates for bullet extraction)
        const h2Matches = contentBeforeFaq.match(/<h2[^>]*>[^<]+<\/h2>/gi) || [];
        
        if (h2Matches.length >= 2) {
            // Try the 2nd or 3rd section (not intro)
            for (let si = 1; si < Math.min(h2Matches.length, 4); si++) {
                const sectionStart = contentBeforeFaq.indexOf(h2Matches[si]);
                const sectionEnd = h2Matches[si + 1] 
                    ? contentBeforeFaq.indexOf(h2Matches[si + 1]) 
                    : faqStartIndex;
                
                const sectionContent = contentBeforeFaq.substring(sectionStart + h2Matches[si].length, sectionEnd);
                const paragraphs = sectionContent.match(/<p>([^<]+)<\/p>/g) || [];
                
                // Need at least 3 paragraphs to extract meaningful bullets
                if (paragraphs.length >= 3) {
                    const bulletItems = [];
                    
                    // Extract key sentences from paragraphs (take the first sentence of each)
                    for (const para of paragraphs.slice(1)) { // Skip first paragraph (keep as intro)
                        const textContent = para.replace(/<[^>]*>/g, '').trim();
                        // Split into sentences and take the first one
                        const sentences = textContent.match(/[^.!?]+[.!?]+/g) || [textContent];
                        if (sentences[0] && sentences[0].trim().length > 15 && sentences[0].trim().length < 120) {
                            bulletItems.push(`<li>${sentences[0].trim()}</li>`);
                        }
                        if (bulletItems.length >= 4) break;
                    }
                    
                    // Only inject if we got at least 3 content-derived bullets
                    if (bulletItems.length >= 3) {
                        const bulletList = `\n<ul>\n${bulletItems.slice(0, 4).join('\n')}\n</ul>\n`;
                        
                        // Insert after the first paragraph in this section
                        if (paragraphs.length >= 1) {
                            const firstParaInSection = contentBeforeFaq.indexOf(paragraphs[0], sectionStart);
                            if (firstParaInSection > 0) {
                                const insertPoint = firstParaInSection + paragraphs[0].length;
                                contentBeforeFaq = contentBeforeFaq.substring(0, insertPoint) + bulletList + contentBeforeFaq.substring(insertPoint);
                                console.log(`   ✅ Injected ${bulletItems.length} content-derived bullet items from section ${si + 1}`);
                                break; // Only inject one list
                            }
                        }
                    }
                }
            }
        }
        
        // If we couldn't derive bullets from content, that's OK - 0 bullets is acceptable
        const finalLists = (contentBeforeFaq.match(/<ul>/gi) || []).length;
        if (finalLists === 0) {
            console.log(`   ℹ️ No content-derived bullets possible - 0 bullet lists is acceptable with section format rotation`);
        }
        
        return contentBeforeFaq + faqAndAfter;
    }
    
    /**
     * Fix paragraph spacing issues - removes empty paragraphs and excessive line breaks
     * Addresses visual gaps in the content
     */
    fixParagraphSpacing(html) {
        let modifiedHtml = html;
        let fixedCount = 0;
        
        // 1. Remove empty paragraphs
        const emptyParaCount = (modifiedHtml.match(/<p>\s*<\/p>/gi) || []).length;
        modifiedHtml = modifiedHtml.replace(/<p>\s*<\/p>/gi, '');
        fixedCount += emptyParaCount;
        
        // 2. Remove paragraphs with only whitespace or &nbsp;
        const whitespaceParaCount = (modifiedHtml.match(/<p>(\s|&nbsp;)*<\/p>/gi) || []).length;
        modifiedHtml = modifiedHtml.replace(/<p>(\s|&nbsp;)*<\/p>/gi, '');
        fixedCount += whitespaceParaCount;
        
        // 3. Remove double <br> tags
        modifiedHtml = modifiedHtml.replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '<br>');
        
        // 4. Remove <br> at start/end of paragraphs
        modifiedHtml = modifiedHtml.replace(/<p>\s*<br\s*\/?>/gi, '<p>');
        modifiedHtml = modifiedHtml.replace(/<br\s*\/?>\s*<\/p>/gi, '</p>');
        
        // 5. Fix multiple newlines between paragraphs (normalize to single line)
        modifiedHtml = modifiedHtml.replace(/<\/p>\s{2,}<p>/gi, '</p>\n<p>');
        
        // 6. Remove excessive whitespace inside paragraphs (more than 2 spaces)
        modifiedHtml = modifiedHtml.replace(/<p>([^<]*)<\/p>/gi, (match, content) => {
            const cleaned = content.replace(/\s{3,}/g, ' ').trim();
            return `<p>${cleaned}</p>`;
        });
        
        if (fixedCount > 0) {
            console.log(`   🔧 Fixed ${fixedCount} paragraph spacing issue(s)`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Fix excessive dashes - removes unnecessary em-dashes and en-dashes
     * SMART approach: Keep legitimate hyphens, only remove decorative dashes
     * Goal: Clean readable text without aggressive punctuation
     */
    fixExcessiveDashes(html) {
        let modifiedHtml = html;
        let fixedCount = 0;
        
        // Count em/en dashes before (NOT regular hyphens)
        const dashCountBefore = (modifiedHtml.match(/[—–]|(--)/g) || []).length;
        
        // 1. Remove em-dashes (—) and en-dashes (–) - just remove, don't replace with punctuation
        // Pattern: "word — word" -> "word word" (cleaner without extra punctuation)
        modifiedHtml = modifiedHtml.replace(/([a-zA-Z,.])\s*[—–]\s*([a-zA-Z])/g, (match, before, after) => {
            fixedCount++;
            // Just add a space, no extra punctuation
            return `${before} ${after}`;
        });
        
        // 2. Replace double hyphens (--) with single space
        modifiedHtml = modifiedHtml.replace(/([a-zA-Z])\s*--\s*([a-zA-Z])/g, (match, before, after) => {
            fixedCount++;
            return `${before} ${after}`;
        });
        
        // 3. Clean up any remaining isolated em/en dashes (just remove them)
        modifiedHtml = modifiedHtml.replace(/\s*[—–]\s*/g, ' ');
        
        // 4. DO NOT touch regular hyphens in compound words like:
        // - "well-being", "state-of-the-art", "on-site", "at-home"
        // These are legitimate and should stay
        
        // 5. Fix double spaces that may result
        modifiedHtml = modifiedHtml.replace(/\s{2,}/g, ' ');
        
        // 6. Fix space before punctuation
        modifiedHtml = modifiedHtml.replace(/\s+([.,!?;:])/g, '$1');
        
        const dashCountAfter = (modifiedHtml.match(/[—–]|(--)/g) || []).length;
        
        if (fixedCount > 0 || dashCountBefore !== dashCountAfter) {
            console.log(`   ✂️ Cleaned ${fixedCount} em/en dash(es) - reduced from ${dashCountBefore} to ${dashCountAfter}`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Comprehensive punctuation fixer
     * Normalizes quotes, spacing, and other punctuation issues
     */
    fixPunctuation(html) {
        let modifiedHtml = html;
        let fixCount = 0;
        
        // 1. Convert curly/smart quotes to straight quotes
        const curlyQuotesBefore = (modifiedHtml.match(/[""'']/g) || []).length;
        modifiedHtml = modifiedHtml.replace(/[""]/g, '"');
        modifiedHtml = modifiedHtml.replace(/['']/g, "'");
        if (curlyQuotesBefore > 0) {
            fixCount += curlyQuotesBefore;
        }
        
        // 2. Fix comma spacing - no space before, ensure space after
        modifiedHtml = modifiedHtml.replace(/\s+,/g, ',');
        modifiedHtml = modifiedHtml.replace(/,([^\s\d"])/g, ', $1');
        
        // 3. Fix period spacing - no space before, ensure space after (except for abbreviations)
        modifiedHtml = modifiedHtml.replace(/\s+\./g, '.');
        modifiedHtml = modifiedHtml.replace(/\.([A-Z])/g, '. $1');
        
        // 4. Fix colon and semicolon spacing
        modifiedHtml = modifiedHtml.replace(/\s+:/g, ':');
        modifiedHtml = modifiedHtml.replace(/:([^\s\d/])/g, ': $1');
        modifiedHtml = modifiedHtml.replace(/\s+;/g, ';');
        modifiedHtml = modifiedHtml.replace(/;([^\s])/g, '; $1');
        
        // 5. Remove multiple consecutive spaces
        const multiSpacesBefore = (modifiedHtml.match(/\s{2,}/g) || []).length;
        modifiedHtml = modifiedHtml.replace(/\s{2,}/g, ' ');
        if (multiSpacesBefore > 0) {
            fixCount += multiSpacesBefore;
        }
        
        // 6. Fix question mark and exclamation spacing
        modifiedHtml = modifiedHtml.replace(/\s+\?/g, '?');
        modifiedHtml = modifiedHtml.replace(/\s+!/g, '!');
        
        // 7. Fix ellipsis formatting (use proper ellipsis or three dots with no spaces)
        modifiedHtml = modifiedHtml.replace(/\.\s*\.\s*\./g, '...');
        modifiedHtml = modifiedHtml.replace(/…/g, '...');
        
        // 8. Remove space before closing parenthesis and after opening
        modifiedHtml = modifiedHtml.replace(/\(\s+/g, '(');
        modifiedHtml = modifiedHtml.replace(/\s+\)/g, ')');
        
        // 9. Fix apostrophe in common contractions
        modifiedHtml = modifiedHtml.replace(/(\w)'(\w)/g, "$1'$2");
        
        if (fixCount > 0) {
            console.log(`   ✏️ Fixed ${fixCount} punctuation issue(s) (quotes, spacing)`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Normalize bullet points for consistency
     * - Capitalizes first letter after <li>
     * - Ensures consistent formatting
     */
    normalizeBulletPoints(html) {
        let modifiedHtml = html;
        let fixCount = 0;
        
        // 1. Capitalize first letter in bullet points (after <li> tag)
        modifiedHtml = modifiedHtml.replace(/<li>(\s*)([a-z])/g, (match, space, letter) => {
            fixCount++;
            return `<li>${space}${letter.toUpperCase()}`;
        });
        
        // 2. Capitalize after <li><strong> pattern
        modifiedHtml = modifiedHtml.replace(/<li><strong>([a-z])/g, (match, letter) => {
            fixCount++;
            return `<li><strong>${letter.toUpperCase()}`;
        });
        
        // 3. Remove trailing periods from short bullet items (not full sentences)
        // A full sentence typically has 8+ words
        modifiedHtml = modifiedHtml.replace(/<li>([^<]{5,60})\.<\/li>/g, (match, content) => {
            const wordCount = content.trim().split(/\s+/).length;
            // If it's a short phrase (fewer than 6 words), remove the period
            if (wordCount < 6 && !content.includes('.') && !/[!?]$/.test(content)) {
                fixCount++;
                return `<li>${content}</li>`;
            }
            return match;
        });
        
        // 4. Ensure consistent spacing after bullet markers
        modifiedHtml = modifiedHtml.replace(/<li>\s{2,}/g, '<li>');
        
        // 5. Fix nested tags spacing in bullets
        modifiedHtml = modifiedHtml.replace(/<li>\s*<strong>\s*/g, '<li><strong>');
        modifiedHtml = modifiedHtml.replace(/\s*<\/strong>\s*<\/li>/g, '</strong></li>');
        
        if (fixCount > 0) {
            console.log(`   📝 Normalized ${fixCount} bullet point(s) (capitalization, formatting)`);
        }
        
        return modifiedHtml;
    }
    
    /**
     * Ensure brand phrasing is varied (avoid exact same "At [Brand], we..." repeated)
     * Only fixes if the EXACT pattern appears 3+ times - allows natural brand mentions
     */
    ensureBrandVariation(html) {
        const brand = this._getBrand();
        // Only target the specific repetitive pattern, not all brand mentions
        const exactPattern = new RegExp(`at ${brand.escapedName},?\\s+we\\s`, 'gi');
        const matches = html.match(exactPattern) || [];
        
        // Allow up to 2 occurrences of the exact phrase - only fix if 3+
        if (matches.length <= 2) {
            console.log(`✅ Brand phrasing OK: Pattern appears ${matches.length} time(s) - natural flow maintained`);
            return html;
        }
        
        console.log(`⚠️ Exact phrase pattern appears ${matches.length} times - varying for better readability`);
        
        // Natural alternatives that still mention the brand
        const alternatives = [
            `Our team at ${brand.name} `,
            `${brand.name}'s team `,
            `The ${brand.name} team `
        ];
        
        let modifiedHtml = html;
        let replacementIndex = 0;
        let occurrenceCount = 0;
        
        // Keep first 2 occurrences, vary the rest for readability
        modifiedHtml = modifiedHtml.replace(exactPattern, (match) => {
            occurrenceCount++;
            if (occurrenceCount <= 2) {
                return match; // Keep first 2 occurrences natural
            }
            const replacement = alternatives[replacementIndex % alternatives.length];
            replacementIndex++;
            return replacement;
        });
        
        return modifiedHtml;
    }

    /**
     * Ensure a table is present in the content
     * If no table exists, inject a relevant one based on the topic
     */
    ensureTablePresent(html, topic) {
        const hasTable = /<table>/i.test(html);
        
        if (hasTable) {
            console.log('✅ Table present in content');
            return html;
        }
        
        console.log('⚠️ No table found - injecting a quick facts table');
        
        // Create a generic "Quick Facts" table that fits most healthcare topics
        const quickFactsTable = `
<h2>Quick Facts at a Glance</h2>
<table>
<tbody>
<tr><td><strong>Feature</strong></td><td><strong>Details</strong></td></tr>
<tr><td>Service Type</td><td>${company.primaryService} - we come to you</td></tr>
<tr><td>Typical Duration</td><td>5-10 minutes for blood draw</td></tr>
<tr><td>Results Timeline</td><td>Usually within 24-48 hours</td></tr>
<tr><td>Scheduling</td><td>Flexible - including evenings and weekends</td></tr>
<tr><td>Coverage</td><td>Check availability by ZIP code</td></tr>
</tbody>
</table>
`;
        
        // Find a good place to insert the table - before the FAQ section
        const faqMatch = html.match(/<h2[^>]*>.*?(?:FAQ|Frequently Asked)/i);
        if (faqMatch) {
            const faqIndex = html.indexOf(faqMatch[0]);
            return html.substring(0, faqIndex) + quickFactsTable + '\n' + html.substring(faqIndex);
        }
        
        // If no FAQ section, insert before the last </h2> section
        const lastH2Match = html.lastIndexOf('<h2>');
        if (lastH2Match > 0) {
            return html.substring(0, lastH2Match) + quickFactsTable + '\n' + html.substring(lastH2Match);
        }
        
        // Last resort - append before closing
        return html + quickFactsTable;
    }

    /**
     * Check bullet list count - 0 is now acceptable with section format rotation (UAT-2)
     * Logs count for monitoring; does not force minimum.
     */
    ensureMinimumBulletLists(html, topic = '') {
        const ulMatches = html.match(/<ul>/gi) || [];
        const ulCount = ulMatches.length;
        
        // Must have at least 1 bullet list
        if (ulCount === 0) {
            console.log(`⚠️ No bullet lists found - will be auto-injected by pipeline`);
            return html;
        }
        
        // 1-2 bullet lists is ideal
        if (ulCount <= 2) {
            console.log(`✅ Bullet lists OK: ${ulCount} list(s) found`);
            return html;
        }
        
        // More than 2 bullet lists - log warning but don't modify
        console.log(`⚠️ ${ulCount} bullet lists found - consider reducing for better readability`);
        
        return html;
    }

    /**
     * UAT-2 Issue 4: Sanitize FAQ pricing
     * Detects dollar amounts inside FAQ <details> blocks and replaces with generic phrasing
     */
    sanitizeFAQPricing(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        let fixCount = 0;
        
        // Find all <details> blocks (FAQ answers)
        const detailsBlocks = modifiedHtml.match(/<details[^>]*>[\s\S]*?<\/details>/gi) || [];
        
        for (const block of detailsBlocks) {
            // Check for dollar amounts in this block
            const hasPricing = /\$\d+[\d,]*(\.\d{2})?(\s*(to|-|–|—)\s*\$?\d+[\d,]*(\.\d{2})?)?/g.test(block);
            
            if (hasPricing) {
                // Replace dollar amounts with generic pricing guidance
                let cleanedBlock = block.replace(
                    /\$\d+[\d,]*(\.\d{2})?(\s*(to|-|–|—)\s*\$?\d+[\d,]*(\.\d{2})?)?/g,
                    'varies by location and insurance'
                );
                // Also clean up surrounding phrases like "costs between X" or "typically X"
                cleanedBlock = cleanedBlock.replace(
                    /costs?\s+(between\s+|around\s+|approximately\s+|about\s+|typically\s+)?varies by location and insurance/gi,
                    'costs vary by location, test type, and insurance. Contact us for current pricing'
                );
                // Clean up "ranges from varies" or "The varies" artifacts
                cleanedBlock = cleanedBlock.replace(/ranges?\s+from\s+varies/gi, 'varies');
                cleanedBlock = cleanedBlock.replace(/The\s+varies/gi, 'Pricing varies');
                modifiedHtml = modifiedHtml.replace(block, cleanedBlock);
                fixCount++;
            }
        }
        
        // Handle pricing inside <table> cells specifically
        // Pattern: "$X-Y" or "$X to $Y" inside <td> tags
        const tdPricingRegex = /(<td[^>]*>)([^<]*\$\d+[\d,]*(?:\.\d{2})?(?:\s*(?:to|-|–|—)\s*\$?\d+[\d,]*(?:\.\d{2})?)?[^<]*?)(<\/td>)/gi;
        const beforeTable = modifiedHtml;
        modifiedHtml = modifiedHtml.replace(tdPricingRegex, (match, openTag, content, closeTag) => {
            // Replace dollar amounts within the cell content
            let cleaned = content.replace(
                /\$\d+[\d,]*(\.\d{2})?(\s*(to|-|–|—)\s*\$?\d+[\d,]*(\.\d{2})?)?/g,
                'Varies'
            );
            // Clean up artifacts: "Varies cost" → "Varies by provider"
            cleaned = cleaned.replace(/Varies\s+cost/gi, 'Varies by provider');
            cleaned = cleaned.replace(/Varies\s+per\s+\w+/gi, 'Varies by provider');
            return openTag + cleaned + closeTag;
        });
        if (beforeTable !== modifiedHtml) fixCount++;
        
        // General pricing patterns in ALL content (paragraphs, headers, etc.)
        // Order matters: most specific patterns first
        const pricingPatterns = [
            // "cost between $X-$Y" or "costs around $X"
            { pattern: /costs?\s+(between\s+|around\s+|approximately\s+|about\s+|typically\s+)?\$\d+[\d,]*(\.\d{2})?(\s*(to|-|–|—)\s*\$?\d+[\d,]*(\.\d{2})?)?/gi, replacement: 'costs vary by location, test type, and insurance coverage' },
            // "ranges from $X to $Y"
            { pattern: /ranges?\s+from\s+\$\d+[\d,]*(\.\d{2})?\s*(to|-|–|—)\s*\$?\d+[\d,]*(\.\d{2})?/gi, replacement: 'varies by location and provider' },
            // "$X-$Y per visit" or "$X to $Y"
            { pattern: /\$\d+[\d,]*(\.\d{2})?\s*(to|-|–|—)\s*\$?\d+[\d,]*(\.\d{2})?(\s*per\s+\w+)?(\s*cost)?/gi, replacement: 'pricing that varies by location and provider' },
            // "priced at $X" or "starting at $X"
            { pattern: /(?:priced?\s+at|starting\s+at|as\s+low\s+as|from)\s+\$\d+[\d,]*(\.\d{2})?/gi, replacement: 'priced competitively (contact for current rates)' },
            // Standalone "$X" amounts (catch-all for any remaining dollar amounts)
            { pattern: /\$\d+[\d,]*(\.\d{2})?/g, replacement: 'pricing that varies' }
        ];
        
        for (const { pattern, replacement } of pricingPatterns) {
            const before = modifiedHtml;
            modifiedHtml = modifiedHtml.replace(pattern, replacement);
            if (before !== modifiedHtml) fixCount++;
        }
        
        if (fixCount > 0) {
            console.log(`   💲 Sanitized ${fixCount} pricing reference(s) - replaced with generic guidance`);
        } else {
            console.log(`   ✅ No hard pricing found in content`);
        }
        
        return modifiedHtml;
    }

    /**
     * UAT-2 Issue 5: Validate service boundaries
     * Detects vague service phrases and ensures three-part distinction is present
     */
    validateServiceBoundaries(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        let fixCount = 0;
        
        // Step 1: Replace vague service phrases with accurate ones
        const vagueReplacements = company.vagueServicePhrases || [];
        for (const { vague, correct } of vagueReplacements) {
            const pattern = new RegExp(vague.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            const before = modifiedHtml;
            modifiedHtml = modifiedHtml.replace(pattern, correct);
            if (before !== modifiedHtml) {
                fixCount++;
                console.log(`   🔧 Replaced vague phrase: "${vague}" -> "${correct}"`);
            }
        }
        
        // Step 2: Check if three-part service boundary is stated
        const hasCollectionMention = /\b(collect[s]?\s+(blood\s+)?samples?|draw[s]?\s+blood|specimen\s+collection|phlebotom)/i.test(modifiedHtml);
        const hasLabMention = /\b(partner\s+lab|accredited\s+lab|laborator(y|ies)\s+analyz|labs?\s+(run|test|analyz))/i.test(modifiedHtml);
        const hasProviderMention = /\b(healthcare\s+provider\s+interpret|doctor\s+(receives?|interprets?)|provider\s+(receives?|reviews?|interprets?))/i.test(modifiedHtml);
        
        console.log(`   📊 Service boundary check: Collection=${hasCollectionMention}, Lab=${hasLabMention}, Provider=${hasProviderMention}`);
        
        // Step 3: If the three-part distinction is missing, inject it
        if (!hasCollectionMention || !hasLabMention || !hasProviderMention) {
            const boundarySnippet = company.serviceBoundaryTemplate 
                ? company.serviceBoundaryTemplate.htmlSnippet 
                : `<p><strong>How it works:</strong> ${company.name} sends a certified phlebotomist to collect your blood samples. Those samples are transported to accredited partner laboratories for analysis. Your healthcare provider then receives and interprets the results.</p>`;
            
            // Find a good insertion point (before the action/CTA section or FAQ)
            const faqMatch = modifiedHtml.match(/<h2[^>]*>.*?(?:FAQ|Frequently Asked)/i);
            const faqIndex = faqMatch ? modifiedHtml.indexOf(faqMatch[0]) : modifiedHtml.length;
            
            // Find the last H2 section before FAQ (action section)
            const contentBeforeFaq = modifiedHtml.substring(0, faqIndex);
            const h2Matches = contentBeforeFaq.match(/<h2[^>]*>[^<]+<\/h2>/gi) || [];
            
            if (h2Matches.length >= 2) {
                // Insert before the last H2 section (which is typically the action section)
                const lastH2Index = contentBeforeFaq.lastIndexOf(h2Matches[h2Matches.length - 1]);
                modifiedHtml = modifiedHtml.substring(0, lastH2Index) + boundarySnippet + '\n' + modifiedHtml.substring(lastH2Index);
                console.log(`   ✅ Injected service boundary distinction before action section`);
            }
        }
        
        if (fixCount > 0) {
            console.log(`   🔧 Fixed ${fixCount} vague service phrase(s)`);
        }
        
        return modifiedHtml;
    }

    /**
     * UAT-2 Issue 3: Detect and convert generic bullet lists
     * Identifies single-word-label bullets like "Convenience:", "Comfort:" and converts to narrative
     */
    detectGenericBullets(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        let fixCount = 0;
        
        // Pattern: bullets with single-word labels followed by colon
        const genericLabelPatterns = [
            /convenience/i, /comfort/i, /flexibility/i, /privacy/i,
            /quality/i, /safety/i, /reliability/i, /accessibility/i,
            /affordability/i, /efficiency/i, /professionalism/i
        ];
        
        // Pattern: common generic marketing filler phrases (free-form, no colon needed)
        const genericPhrasePatterns = [
            /^saves?\s+time/i,
            /^reduc(es?|ing)\s+hassle/i,
            /^professional\s+service/i,
            /^at\s+your\s+convenience/i,
            /^flexible\s+scheduling/i,
            /^personalized\s+(attention|care|service)/i,
            /^easy\s+and\s+(convenient|simple)/i,
            /^peace\s+of\s+mind/i,
            /^no\s+(more\s+)?wait(ing)?/i,
            /^skip\s+the\s+(wait|line|hassle)/i,
            /^stay\s+(in\s+)?(the\s+)?comfort/i,
            /^avoid\s+(the\s+)?(hassle|stress|wait)/i,
            /^less\s+stress/i,
            /^more\s+convenient/i,
            /^better\s+(care|service|experience)/i,
            /^improved\s+(access|outcomes)/i,
            /^enhanced\s+(comfort|experience)/i,
            /^greater\s+(flexibility|convenience)/i,
            /^reduced\s+(stress|anxiety|wait)/i,
            /^increased\s+(comfort|convenience)/i
        ];
        
        // Find all <ul> blocks
        const ulBlocks = modifiedHtml.match(/<ul>[\s\S]*?<\/ul>/gi) || [];
        
        for (const ulBlock of ulBlocks) {
            const liItems = ulBlock.match(/<li>[^<]*<\/li>|<li><strong>[^<]*<\/strong>[^<]*<\/li>/gi) || [];
            
            // Check if most items are generic single-word-label bullets OR generic phrases
            let genericCount = 0;
            for (const li of liItems) {
                const textContent = li.replace(/<[^>]*>/g, '').trim();
                
                // Check if it's a "Label: description" pattern with a generic label
                const labelMatch = textContent.match(/^(\w+)\s*:/);
                if (labelMatch) {
                    const label = labelMatch[1].toLowerCase();
                    if (genericLabelPatterns.some(p => p.test(label))) {
                        genericCount++;
                        continue; // Don't double-count
                    }
                }
                
                // Check for generic marketing filler phrases (full bullet text)
                if (genericPhrasePatterns.some(p => p.test(textContent))) {
                    genericCount++;
                    continue;
                }
                
                // Check very short bullets (under 7 words) with generic words
                const wordCount = textContent.split(/\s+/).length;
                if (wordCount <= 6) {
                    const lowerText = textContent.toLowerCase();
                    const genericWords = ['convenient', 'comfort', 'flexible', 'professional', 'personalized', 'hassle', 'easy', 'simple', 'privacy', 'save', 'saves', 'reduce', 'better', 'improve'];
                    const matchedGeneric = genericWords.filter(w => lowerText.includes(w));
                    // If a short bullet contains generic words, it's likely marketing filler
                    if (matchedGeneric.length >= 1 && wordCount <= 6) {
                        genericCount++;
                    }
                }
            }
            
            // If more than half of the bullets are generic, convert entire list to a paragraph
            if (genericCount >= Math.ceil(liItems.length / 2) && liItems.length >= 2) {
                // Extract text from each bullet and combine into a narrative paragraph
                const sentences = liItems.map(li => {
                    let text = li.replace(/<[^>]*>/g, '').trim();
                    // Remove "Label: " prefix if present
                    text = text.replace(/^\w+\s*:\s*/, '');
                    // Capitalize first letter
                    text = text.charAt(0).toUpperCase() + text.slice(1);
                    // Ensure it ends with a period
                    if (!/[.!?]$/.test(text)) text += '.';
                    return text;
                });
                
                const narrativeParagraph = `<p>${sentences.join(' ')}</p>`;
                modifiedHtml = modifiedHtml.replace(ulBlock, narrativeParagraph);
                fixCount++;
                console.log(`   📝 Converted generic bullet list to narrative paragraph`);
            }
        }
        
        if (fixCount > 0) {
            console.log(`   📝 Converted ${fixCount} generic bullet list(s) to narrative`);
        } else {
            console.log(`   ✅ No generic bullet patterns detected`);
        }
        
        return modifiedHtml;
    }

    /**
     * UAT-2 Issue 7/9: Detect repetitive transitions within a single blog
     * Scans for the same transition phrase appearing 2+ times and replaces duplicates
     */
    detectRepetitiveTransitions(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        let fixCount = 0;
        
        // All transition phrases to check for repetition (including banned ones)
        const transitionsToCheck = [
            'here\'s the thing',
            'here\'s what',
            'the reality',
            'the good news',
            'the truth is',
            'picture this',
            'sound familiar',
            'for best outcomes',
            'that said',
            'on the flip side',
            'the encouraging part',
            'what matters here',
            'what this comes down to',
            'the key takeaway',
            'the important part',
            'the upside',
            'the silver lining',
            'here\'s where',
            'but here\'s what',
            'what often goes unnoticed',
            'few people realize',
            'here\'s why that matters',
            'what most people miss',
            'the part nobody talks about',
            'where it gets interesting',
            'what\'s worth knowing'
        ];
        
        // Alternatives for replacement (used when a duplicate is found)
        const replacementAlternatives = [
            'On a practical note,',
            'Looking at this more closely,',
            'What stands out here is',
            'To put it simply,',
            'In practical terms,',
            'Putting this in perspective,',
            'Taking a closer look,',
            'From a patient perspective,'
        ];
        
        let altIndex = 0;
        
        for (const phrase of transitionsToCheck) {
            const escapedPhrase = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const pattern = new RegExp(escapedPhrase, 'gi');
            const matches = modifiedHtml.match(pattern) || [];
            
            if (matches.length > 1) {
                // Keep the first occurrence, replace subsequent ones
                let occurrenceCount = 0;
                modifiedHtml = modifiedHtml.replace(pattern, (match) => {
                    occurrenceCount++;
                    if (occurrenceCount > 1) {
                        fixCount++;
                        const replacement = replacementAlternatives[altIndex % replacementAlternatives.length];
                        altIndex++;
                        return replacement;
                    }
                    return match;
                });
            }
        }
        
        if (fixCount > 0) {
            console.log(`   🔄 Replaced ${fixCount} repeated transition phrase(s) with alternatives`);
        } else {
            console.log(`   ✅ No repetitive transitions detected`);
        }
        
        return modifiedHtml;
    }

    /**
     * UAT-2 Issue 1: Validate intro section
     * Detects topic-explanation openers and logs warnings
     */
    validateIntroSection(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        
        // Get the intro section (content between <h1> and first <h2>)
        const h1Match = modifiedHtml.match(/<h1>[^<]+<\/h1>/i);
        const firstH2Match = modifiedHtml.match(/<h2>/i);
        
        if (!h1Match || !firstH2Match) return modifiedHtml;
        
        const h1End = modifiedHtml.indexOf(h1Match[0]) + h1Match[0].length;
        const firstH2Start = modifiedHtml.indexOf(firstH2Match[0]);
        
        if (firstH2Start <= h1End) return modifiedHtml;
        
        const introSection = modifiedHtml.substring(h1End, firstH2Start);
        const introText = introSection.replace(/<[^>]*>/g, '').trim();
        
        // Detect topic-explanation patterns (these are the BAD patterns)
        const topicExplanationPatterns = [
            /^when your body/i,
            /^one solution is/i,
            /^understanding \w+ is/i,
            /^\w+ is a (condition|process|test|procedure)/i,
            /^\w+ occurs when/i,
            /^dehydration (is|occurs|happens)/i,
            /^(the|a) \w+ (test|panel|screen) (is|measures|checks)/i,
            /^in (the|this) (modern|current|today)/i,
            /^(blood|lab) (tests?|work) (are|is) (a |an )?(important|essential|vital|crucial)/i
        ];
        
        let hasTopicExplanationOpener = false;
        for (const pattern of topicExplanationPatterns) {
            if (pattern.test(introText)) {
                hasTopicExplanationOpener = true;
                console.log(`   ⚠️ INTRO WARNING: Detected topic-explanation opener instead of patient scenario`);
                console.log(`   ⚠️ First words: "${introText.substring(0, 80)}..."`);
                break;
            }
        }
        
        if (!hasTopicExplanationOpener) {
            console.log(`   ✅ Intro section uses patient-scenario opening`);
        }
        
        // Check if brand appears in first 2 paragraphs
        const brand = this._getBrand();
        const introParagraphs = introSection.match(/<p>[^]*?<\/p>/gi) || [];
        const firstTwoParagraphs = introParagraphs.slice(0, 2).join(' ');
        const brandInIntro = new RegExp(brand.escapedFirst, 'i').test(firstTwoParagraphs);
        
        if (!brandInIntro && introParagraphs.length >= 2) {
            console.log(`   ⚠️ Brand not found in first 2 paragraphs - will be handled by brand integration validator`);
        }
        
        return modifiedHtml;
    }

    /**
     * Remove banned intro/transition phrases that may have slipped through
     * This is the final safety net for Issue #1 compliance
     */
    removeBannedPhrases(html) {
        const bannedPhrases = [
            // Original banned phrases
            { pattern: /what you need to know[:\s]*/gi, replacement: 'here\'s the key information: ' },
            { pattern: /in this guide,?\s+we'll explore/gi, replacement: 'Let\'s cover' },
            { pattern: /this article will explore/gi, replacement: 'We\'ll discuss' },
            { pattern: /let's dive in[:\s]*/gi, replacement: 'Here\'s what matters: ' },
            { pattern: /in this comprehensive guide/gi, replacement: 'In this guide' },
            { pattern: /welcome to our guide on/gi, replacement: 'Here\'s your guide to' },
            { pattern: /have you ever wondered/gi, replacement: 'You might be curious about' },
            { pattern: /in today's fast-paced/gi, replacement: 'In our busy' },
            { pattern: /in today's world/gi, replacement: 'Today' },
            { pattern: /in today's healthcare/gi, replacement: 'In modern healthcare' },
            { pattern: /furthermore,?\s*/gi, replacement: 'Also, ' },
            { pattern: /moreover,?\s*/gi, replacement: 'Plus, ' },
            { pattern: /additionally,?\s*/gi, replacement: 'Also, ' },
            { pattern: /in conclusion,?\s*/gi, replacement: 'To wrap up, ' },
            { pattern: /it's worth noting that/gi, replacement: 'Note that' },
            { pattern: /firstly,?\s*/gi, replacement: 'First, ' },
            { pattern: /secondly,?\s*/gi, replacement: 'Second, ' },
            { pattern: /lastly,?\s*/gi, replacement: 'Finally, ' },
            // UAT-2 Issue 7/9 - Overused transition phrases (NEWLY BANNED)
            { pattern: /the reality is,?\s*/gi, replacement: 'In practice, ' },
            { pattern: /the reality\??\s*/gi, replacement: 'In practice, ' },
            { pattern: /the good news is,?\s*/gi, replacement: 'On a positive note, ' },
            { pattern: /the good news:?\s*/gi, replacement: 'On a positive note, ' },
            { pattern: /for best outcomes,?\s*/gi, replacement: 'For the best results, ' },
            { pattern: /sound familiar\?\s*/gi, replacement: '' },
            { pattern: /it should be mentioned,?\s*/gi, replacement: '' },
            { pattern: /one thing to consider,?\s*/gi, replacement: '' },
            { pattern: /when it comes to\s+/gi, replacement: 'With ' },
            { pattern: /at the end of the day,?\s*/gi, replacement: 'Ultimately, ' },
            { pattern: /it goes without saying,?\s*/gi, replacement: '' },
            { pattern: /as we know,?\s*/gi, replacement: '' },
            { pattern: /it's important to note that,?\s*/gi, replacement: '' },
            { pattern: /are you wondering\s/gi, replacement: 'You may be curious ' },
            { pattern: /to summarize,?\s*/gi, replacement: 'In short, ' }
        ];
        
        let modifiedHtml = html;
        let replacementsMade = 0;
        
        for (const { pattern, replacement } of bannedPhrases) {
            const before = modifiedHtml;
            modifiedHtml = modifiedHtml.replace(pattern, replacement);
            if (before !== modifiedHtml) {
                replacementsMade++;
            }
        }
        
        if (replacementsMade > 0) {
            console.log(`⚠️ Removed ${replacementsMade} banned phrase(s) - final cleanup applied`);
        } else {
            console.log(`✅ No banned phrases found - content is clean`);
        }
        
        return modifiedHtml;
    }

    /**
     * CRITICAL: Validate and fix incorrect service claims
     * Prevents the company being credited for services it doesn't provide
     * This is a compliance requirement
     */
    validateServiceClaims(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        let issuesFound = 0;
        const brand = this._getBrand();
        const brandName = brand.name;
        const bp = brand.pattern; // regex fragment matching full name or short name
        const primaryService = company.primaryService;
        
        // ============================================================
        // INCORRECT SERVICE CLAIM PATTERNS TO FIX
        // ============================================================
        const incorrectClaims = [
            // Imaging services - company does NOT provide these
            { 
                pattern: new RegExp(`${bp}\\s+(provides?|offers?|performs?|does)\\s+(mammograms?|x-?rays?|MRIs?|CT\\s+scans?|ultrasounds?|imaging)`, 'gi'),
                replacement: `For imaging services like $2, consult your healthcare provider. ${brandName} provides ${primaryService}`,
                issue: 'Incorrectly claimed imaging services'
            },
            { 
                pattern: /our\s+(mammogram|imaging|x-?ray|MRI|CT|ultrasound)\s+services?/gi,
                replacement: `our ${primaryService}`,
                issue: 'Incorrectly claimed imaging services'
            },
            
            // Eye exams - company does NOT provide these
            { 
                pattern: new RegExp(`${bp}\\s+(provides?|offers?|performs?)\\s+(eye\\s+exams?|vision\\s+tests?|vision\\s+screening)`, 'gi'),
                replacement: `For $2, consult an optometrist. ${brandName} provides ${primaryService}`,
                issue: 'Incorrectly claimed eye exam services'
            },
            
            // Lab testing/analysis - company COLLECTS, partner labs ANALYZE
            { 
                pattern: new RegExp(`${bp}\\s+(tests?|analyzes?|diagnoses?)\\s+(your\\s+)?blood`, 'gi'),
                replacement: `${brandName} collects blood samples that are analyzed by partner laboratories`,
                issue: 'Incorrectly claimed lab analysis'
            },
            { 
                pattern: /we\s+(test|analyze|diagnose)\s+(your\s+)?blood/gi,
                replacement: 'we collect blood samples that are analyzed by partner laboratories',
                issue: 'Incorrectly claimed lab analysis'
            },
            { 
                pattern: /our\s+lab\s+(tests?|analyzes?|results?)/gi,
                replacement: 'partner lab $1',
                issue: 'Incorrectly claimed lab ownership'
            },
            { 
                pattern: new RegExp(`${bp}('s)?\\s+diagnostic\\s+services?`, 'gi'),
                replacement: `${brandName}'s specimen collection services`,
                issue: 'Incorrectly claimed diagnostic services'
            },
            
            // Physical exams - company does NOT provide these
            { 
                pattern: new RegExp(`${bp}\\s+(provides?|offers?|performs?)\\s+(physical\\s+exams?|physicals?|check-?ups?)`, 'gi'),
                replacement: `For $2, consult your primary care physician. ${brandName} provides mobile blood draw services`,
                issue: 'Incorrectly claimed physical exam services'
            },
            
            // Vaccinations - company does NOT provide these
            { 
                pattern: new RegExp(`${bp}\\s+(provides?|offers?|gives?)\\s+(vaccinations?|immunizations?|vaccines?|shots?)`, 'gi'),
                replacement: `For $2, consult your healthcare provider. ${brandName} specializes in ${primaryService}`,
                issue: 'Incorrectly claimed vaccination services'
            },
            
            // EKG/ECG - company does NOT provide these
            { 
                pattern: new RegExp(`${bp}\\s+(provides?|offers?|performs?)\\s+(EKG|ECG|electrocardiogram)`, 'gi'),
                replacement: `For $2 testing, consult your cardiologist. ${brandName} provides blood collection services`,
                issue: 'Incorrectly claimed EKG services'
            },
            
            // Medical treatment/prescriptions - company does NOT provide these
            { 
                pattern: new RegExp(`${bp}\\s+(treats?|prescribes?|diagnoses?|provides?\\s+treatment)`, 'gi'),
                replacement: `${brandName} collects specimens; consult your doctor for treatment`,
                issue: 'Incorrectly claimed treatment services'
            }
        ];
        
        // Apply corrections
        for (const claim of incorrectClaims) {
            const before = modifiedHtml;
            modifiedHtml = modifiedHtml.replace(claim.pattern, claim.replacement);
            if (before !== modifiedHtml) {
                issuesFound++;
                console.log(`⚠️ SERVICE CLAIM FIX: ${claim.issue}`);
            }
        }
        
        // Log results
        if (issuesFound > 0) {
            console.log(`⚠️ Fixed ${issuesFound} incorrect service claim(s) - compliance check applied`);
        } else {
            console.log(`✅ Service claims validated - no incorrect claims found`);
        }
        
        return modifiedHtml;
    }

    /**
     * CRITICAL: Validate brand integration and coverage disclaimers
     * Ensures brand appears early and coverage limitations are mentioned
     */
    validateBrandIntegration(html) {
        if (!html) return html;
        
        let modifiedHtml = html;
        const brand = this._getBrand();
        const brandName = brand.name;
        
        // Count brand mentions using dynamic brand name
        const brandFullRegex = new RegExp(brand.escapedName, 'gi');
        const brandShortRegex = new RegExp(`\\b${brand.escapedFirst}\\b`, 'gi');
        const brandMentions = (html.match(brandFullRegex) || []).length;
        const myOnsiteMentions = (html.match(brandShortRegex) || []).length;
        
        // Check if brand appears in first 800 characters (intro)
        const introSection = html.substring(0, 800);
        const brandInIntro = new RegExp(brand.escapedFirst, 'i').test(introSection);
        
        // Check for mobile/at-home service model mentions
        const mobileServiceMentions = (html.match(/\b(mobile phlebotom|at-home|come[s]? to you|bring[s]? the (lab|phlebotomist)|your (home|location|doorstep))/gi) || []).length;
        
        // Check for coverage disclaimer
        const hasCoverageDisclaimer = /\b(check (if|your|availability)|serves? your area|availability varies|ZIP code|select (areas|locations)|contact us to confirm)/i.test(html);
        
        // Log brand integration status
        console.log(`📊 Brand Integration Check:`);
        console.log(`   Brand mentions: ${myOnsiteMentions} (target: 4-6)`);
        console.log(`   Brand in intro: ${brandInIntro ? '✅ Yes' : '⚠️ No - brand should appear early'}`);
        console.log(`   Mobile/at-home mentions: ${mobileServiceMentions} (target: 2+)`);
        console.log(`   Coverage disclaimer: ${hasCoverageDisclaimer ? '✅ Present' : '⚠️ Missing - add availability check'}`);
        
        // UAT-2 FIX: If brand is missing from intro, ACTUALLY INJECT it into the second paragraph
        if (!brandInIntro) {
            console.log(`   ⚠️ Brand missing from intro - injecting into second paragraph`);
            
            // Find the first <h1> and subsequent paragraphs
            const h1Match = modifiedHtml.match(/<h1>[^<]+<\/h1>/i);
            if (h1Match) {
                const h1End = modifiedHtml.indexOf(h1Match[0]) + h1Match[0].length;
                const firstH2Match = modifiedHtml.indexOf('<h2', h1End);
                const introContent = modifiedHtml.substring(h1End, firstH2Match > 0 ? firstH2Match : h1End + 1500);
                const introParagraphs = introContent.match(/<p>[^]*?<\/p>/gi) || [];
                
                if (introParagraphs.length >= 2) {
                    // Inject brand into the second paragraph
                    const secondPara = introParagraphs[1];
                    const brandSentence = ` That's exactly the kind of situation ${brandName} was built for. ${brandName}'s mobile phlebotomists come directly to your location, so you can skip the lab visit entirely.`;
                    const updatedPara = secondPara.replace('</p>', `${brandSentence}</p>`);
                    modifiedHtml = modifiedHtml.replace(secondPara, updatedPara);
                    console.log(`   ✅ Injected brand into second paragraph of intro`);
                } else if (introParagraphs.length === 1) {
                    // Only one paragraph - add a new brand paragraph after it
                    const brandParagraph = `\n<p>${brandName}'s mobile phlebotomy service was designed to solve this. A certified phlebotomist comes to your home, office, or care facility at a time that works for you.</p>`;
                    const insertPoint = modifiedHtml.indexOf(introParagraphs[0]) + introParagraphs[0].length;
                    modifiedHtml = modifiedHtml.substring(0, insertPoint) + brandParagraph + modifiedHtml.substring(insertPoint);
                    console.log(`   ✅ Added brand paragraph after intro`);
                }
            }
        }
        
        // UAT-2 FIX: If mobile/at-home mentions are fewer than 2, inject into a middle paragraph
        if (mobileServiceMentions < 2) {
            console.log(`   ⚠️ Mobile/at-home mentions: ${mobileServiceMentions} (need 2+) - injecting`);
            
            // Find a middle paragraph to add mobile/at-home reference
            const faqStartMatch = modifiedHtml.match(/<h2[^>]*>.*?(?:FAQ|Frequently Asked)/i);
            const faqStart = faqStartMatch ? modifiedHtml.indexOf(faqStartMatch[0]) : modifiedHtml.length;
            const contentBeforeFaq = modifiedHtml.substring(0, faqStart);
            
            // Find paragraphs in the middle third of the content
            const allParagraphs = contentBeforeFaq.match(/<p>[^]*?<\/p>/gi) || [];
            const midStart = Math.floor(allParagraphs.length / 3);
            const midEnd = Math.floor(2 * allParagraphs.length / 3);
            
            for (let i = midStart; i < midEnd; i++) {
                const para = allParagraphs[i];
                // Skip paragraphs that already mention mobile or at-home
                if (/mobile|at-home|at your home|come[s]? to you/i.test(para)) continue;
                // Skip very short paragraphs
                if (para.replace(/<[^>]*>/g, '').length < 50) continue;
                
                const mobilePhrase = ` With ${brandName}'s mobile phlebotomy service, this can be handled at your home or office.`;
                const updatedPara = para.replace('</p>', `${mobilePhrase}</p>`);
                modifiedHtml = modifiedHtml.replace(para, updatedPara);
                console.log(`   ✅ Injected mobile service reference into middle paragraph`);
                break;
            }
        }
        
        // If coverage disclaimer is missing, add it to the last paragraph before FAQ
        if (!hasCoverageDisclaimer) {
            // Find the FAQ section
            const faqIndex = modifiedHtml.indexOf('<h2>Frequently Asked Questions</h2>');
            if (faqIndex > 0) {
                // Find the last </p> before FAQ
                const beforeFaq = modifiedHtml.substring(0, faqIndex);
                const lastPIndex = beforeFaq.lastIndexOf('</p>');
                
                if (lastPIndex > 0) {
                    const coverageNote = `<p>To check if ${brandName} serves your area, visit <a href="${company.website}/coverage-areas/" target="_blank" rel="noopener noreferrer">our coverage page</a> or call ${company.contactForCoverage.phone}. Services are available in select locations.</p>\n`;
                    modifiedHtml = modifiedHtml.substring(0, lastPIndex + 4) + '\n' + coverageNote + modifiedHtml.substring(lastPIndex + 4);
                    console.log(`   ✅ Added coverage disclaimer before FAQ`);
                }
            }
        }
        
        // Check for banned coverage claims and fix them
        const bannedCoverageClaims = [
            { pattern: /\bavailable everywhere\b/gi, replacement: 'available in select areas' },
            { pattern: /\bnationwide availability\b/gi, replacement: 'services in many locations' },
            { pattern: /\bwe serve all states\b/gi, replacement: 'we serve select areas' },
            { pattern: /\bno matter where you live\b/gi, replacement: 'in areas we serve' },
            { pattern: /\banywhere in the (US|country|United States)\b/gi, replacement: 'in select areas across the US' }
        ];
        
        let coverageClaimsFixes = 0;
        for (const claim of bannedCoverageClaims) {
            const before = modifiedHtml;
            modifiedHtml = modifiedHtml.replace(claim.pattern, claim.replacement);
            if (before !== modifiedHtml) {
                coverageClaimsFixes++;
            }
        }
        
        if (coverageClaimsFixes > 0) {
            console.log(`   ⚠️ Fixed ${coverageClaimsFixes} incorrect coverage claim(s)`);
        }
        
        // ============================================================
        // CHECK FOR REPETITIVE/BANNED HEADINGS AND PHRASES
        // ============================================================
        
        const bannedHeadings = [
            { pattern: /<h2>Your Path Forward<\/h2>/gi, replacement: '<h2>Taking the Next Step on Your Terms</h2>' },
            { pattern: /<h2>The Bottom Line<\/h2>/gi, replacement: '<h2>What This Means for You</h2>' },
            { pattern: /<h2>Key Takeaways<\/h2>/gi, replacement: '<h2>The Practical Takeaway</h2>' },
            { pattern: /<h2>Final Thoughts<\/h2>/gi, replacement: '<h2>Putting It All Together</h2>' },
            { pattern: /<h2>In Conclusion<\/h2>/gi, replacement: '<h2>Where to Go From Here</h2>' },
            { pattern: /<h2>Getting Started<\/h2>/gi, replacement: '<h2>How to Begin</h2>' },
            { pattern: /<h2>Why It Matters<\/h2>/gi, replacement: '<h2>The Real Impact</h2>' },
            { pattern: /<h2>What to Expect<\/h2>/gi, replacement: '<h2>How the Process Works</h2>' },
            { pattern: /<h2>Benefits of [^<]+<\/h2>/gi, replacement: '<h2>What You Gain</h2>' },
            { pattern: /<h2>How It Works<\/h2>/gi, replacement: '<h2>The Step-by-Step Process</h2>' }
        ];
        
        let headingFixes = 0;
        for (const heading of bannedHeadings) {
            const before = modifiedHtml;
            modifiedHtml = modifiedHtml.replace(heading.pattern, heading.replacement);
            if (before !== modifiedHtml) {
                headingFixes++;
            }
        }
        
        // Fix repetitive brand phrases (dynamic from company.name)
        const bn = company.name;
        const bnEsc = bn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const repetitiveBrandPhrases = [
            { pattern: new RegExp(`At ${bnEsc}, we`, 'gi'), replacement: `The ${bn} team`, count: 0, maxAllowed: 1 },
            { pattern: new RegExp(`Here at ${bnEsc}`, 'gi'), replacement: `Through ${bn}`, count: 0, maxAllowed: 0 },
            { pattern: new RegExp(`${bnEsc} is proud to`, 'gi'), replacement: bn, count: 0, maxAllowed: 0 },
            { pattern: new RegExp(`${bnEsc} is committed to`, 'gi'), replacement: `${bn} focuses on`, count: 0, maxAllowed: 0 },
            { pattern: new RegExp(`We at ${bnEsc}`, 'gi'), replacement: `${bn}'s team`, count: 0, maxAllowed: 0 }
        ];
        
        let phraseFixes = 0;
        for (const phrase of repetitiveBrandPhrases) {
            const matches = modifiedHtml.match(phrase.pattern) || [];
            if (matches.length > phrase.maxAllowed) {
                // Replace excess occurrences
                let count = 0;
                modifiedHtml = modifiedHtml.replace(phrase.pattern, (match) => {
                    count++;
                    if (count > phrase.maxAllowed) {
                        phraseFixes++;
                        return phrase.replacement;
                    }
                    return match;
                });
            }
        }
        
        if (headingFixes > 0 || phraseFixes > 0) {
            console.log(`   ⚠️ Fixed ${headingFixes} banned heading(s) and ${phraseFixes} repetitive phrase(s)`);
        } else {
            console.log(`   ✅ No repetitive headings or phrases found`);
        }
        
        // ============================================================
        // BRAND MENTION REDUCTION: Cap at 6 mentions max (target 4-6)
        // ============================================================
        // Re-count brand mentions after all injections/fixes
        // Match full brand name (e.g. "myOnsite Healthcare") and short form (e.g. "myOnsite") separately
        const finalFullBrandRegex = new RegExp(brand.escapedName, 'gi');
        const finalShortBrandRegex = new RegExp(`\\b${brand.escapedFirst}\\b`, 'gi');
        const finalBrandCount = (modifiedHtml.match(finalShortBrandRegex) || []).length;
        
        if (finalBrandCount > 6) {
            console.log(`   ⚠️ Brand over-mention detected: ${finalBrandCount} mentions (max 6) - reducing excess`);
            
            // Strategy: Remove excess brand mentions from paragraphs in the middle/later sections
            // Preserve brand in: intro (first 2 paragraphs), FAQ answers, conclusion
            // Replace excess with generic alternatives
            const excessCount = finalBrandCount - 6;
            let removed = 0;
            
            // Get FAQ section start to protect FAQ mentions
            const faqSectionMatch2 = modifiedHtml.match(/<h2[^>]*>.*?(?:FAQ|Frequently Asked)/i);
            const faqSectionStart2 = faqSectionMatch2 ? modifiedHtml.indexOf(faqSectionMatch2[0]) : modifiedHtml.length;
            
            // Get intro section end (after first H2)
            const firstH2Pos = modifiedHtml.indexOf('<h2');
            const secondH2Pos = firstH2Pos > 0 ? modifiedHtml.indexOf('<h2', firstH2Pos + 4) : -1;
            const introEnd = secondH2Pos > 0 ? secondH2Pos : 1500;
            
            // Replace excess brand mentions from middle sections with generic alternatives
            // Match FULL brand name first (e.g. "myOnsite Healthcare" or "myOnsite Healthcare's")
            const fullBrandWithPossessive = new RegExp(`${brand.escapedName}(?:'s)?`, 'gi');
            let mentionIndex = 0;
            
            modifiedHtml = modifiedHtml.replace(fullBrandWithPossessive, (match, offset) => {
                mentionIndex++;
                
                // Always keep first 4 mentions
                if (mentionIndex <= 4) return match;
                
                // Stop removing once we've removed enough
                if (removed >= excessCount) return match;
                
                // Protect intro section
                if (offset < introEnd) return match;
                
                // Protect FAQ section
                if (offset >= faqSectionStart2) return match;
                
                // Protect mentions inside <a> tags (links)
                const before100 = modifiedHtml.substring(Math.max(0, offset - 100), offset);
                if (before100.includes('<a ') && !before100.includes('</a>')) return match;
                
                // Replace this excess mention
                removed++;
                const isPossessive = match.endsWith("'s");
                
                if (isPossessive) {
                    // "myOnsite Healthcare's" -> "our"
                    return 'our';
                } else {
                    // "myOnsite Healthcare" -> rotate through alternatives
                    const alternatives = ['our team', 'the service', 'our mobile phlebotomy team'];
                    return alternatives[(removed - 1) % alternatives.length];
                }
            });
            
            // Re-count after reduction to verify
            const afterReductionCount = (modifiedHtml.match(finalShortBrandRegex) || []).length;
            console.log(`   ✅ Reduced brand mentions: removed ${removed}, final count: ${afterReductionCount}`);
        } else {
            console.log(`   ✅ Brand mention count OK: ${finalBrandCount} (target: 4-6)`);
        }
        
        return modifiedHtml;
    }

    /**
     * LEGACY: Post-processing for Markdown content
     * The new HTML flow uses validateHTMLOutput() instead
     * This is kept for backward compatibility with old API calls
     * @param {string} rawContent - Raw content from AI model
     * @param {string} topic - The blog topic
     * @returns {string} - Content (minimal processing)
     */
    postProcessBlogContent(rawContent, topic) {
        if (!rawContent) return rawContent;
        
        console.log('📝 Legacy post-processing (minimal - use validateHTMLOutput for new flow)');
        console.log(`   Input length: ${rawContent.length} chars`);
        
        let content = rawContent;
        
        // Only do essential cleanup for legacy content
        content = this.cleanupAIArtifacts(content);
        
        console.log(`   Output length: ${content.length} chars`);
        return content;
    }

    /**
     * CRITICAL: Normalize content structure when AI generates blob without newlines
     * GPT-4o often generates 15,000+ chars with zero line breaks - this fixes that
     * @param {string} content - Raw AI content
     * @returns {string} - Content with proper newlines injected
     */
    normalizeContentStructure(content) {
        if (!content) return content;
        
        // Count newlines to detect blob content
        const newlineCount = (content.match(/\n/g) || []).length;
        
        // If content is long but has very few newlines, it's a blob that needs structure
        if (content.length > 1000 && newlineCount < 10) {
            console.log(`⚠️ BLOB DETECTED: ${content.length} chars with only ${newlineCount} newlines - injecting structure`);
            
            let structured = content;
            
            // Step 1: Add newlines before ## heading markers
            structured = structured.replace(/([^\\n])(##\s+)/g, '$1\n\n$2');
            
            // Step 2: Add newlines after heading text (before content starts)
            structured = structured.replace(/(##[^\\n]{10,80})\s+([A-Z])/g, '$1\n\n$2');
            
            // Step 3: Add newlines before bullet points that are inline
            // Pattern: text - item  or  text, - item  should become text\n- item
            structured = structured.replace(/([.!?,])\s+(- )/g, '$1\n$2');
            
            // Step 4: Ensure each bullet point is on its own line
            structured = structured.replace(/,\s*(- [A-Z])/g, '\n$1');
            
            // Step 4.5: Fix comma-separated bullet items on same line
            // Pattern: "- item one, - item two" -> "- item one\n- item two"
            structured = structured.replace(/(- [^,\n]+),\s+(- )/g, '$1\n$2');
            
            // Step 4.6: Fix bullet items that run together without commas
            // Pattern: "- Item one - Item two" on same line
            structured = structured.replace(/(- [A-Z][^-\n]{10,50})\s+(- [A-Z])/g, '$1\n$2');
            
            // Step 5: Add newlines after sentences to create paragraphs (but not after bullet items)
            // Only for non-list content
            structured = structured.split('\n').map(line => {
                const trimmed = line.trim();
                // Skip bullet points and headings
                if (trimmed.startsWith('-') || trimmed.startsWith('#') || trimmed.startsWith('|')) {
                    return line;
                }
                // Break up super long lines that have multiple sentences
                if (line.length > 300) {
                    return line.replace(/([.!?])\s+([A-Z])/g, '$1\n\n$2');
                }
                return line;
            }).join('\n');
            
            // Step 6: Normalize multiple newlines to exactly 2
            structured = structured.replace(/\n{3,}/g, '\n\n');
            
            // Step 7: Remove leading/trailing whitespace from lines (but preserve empty lines)
            structured = structured.split('\n').map(line => line.trim()).join('\n');
            
            const newNewlineCount = (structured.match(/\n/g) || []).length;
            console.log(`✅ Structure injected: ${newlineCount} → ${newNewlineCount} newlines`);
            
            return structured;
        }
        
        return content;
    }

    /**
     * Break sentences that are too long (> 40 words)
     * PRESERVES structure: headings, lists, tables, and line breaks
     * @param {string} content - Content to process
     * @returns {string} - Content with broken sentences (structure preserved)
     */
    breakLongSentences(content) {
        if (!content) return content;
        
        // CRITICAL: Process line by line to preserve structure
        const lines = content.split('\n');
        const result = [];
        
        for (const line of lines) {
            const trimmedLine = line.trim();
            
            // PRESERVE these line types completely (don't modify):
            // - Headings (## ##)
            // - Bullet points (- or *)
            // - Table rows (|)
            // - Empty lines
            // - Q: and A: lines
            if (!trimmedLine ||
                trimmedLine.startsWith('#') ||
                trimmedLine.startsWith('-') ||
                trimmedLine.startsWith('*') ||
                trimmedLine.startsWith('|') ||
                trimmedLine.match(/^Q:/i) ||
                trimmedLine.match(/^A:/i)) {
                result.push(line);
                continue;
            }
            
            // For regular paragraphs, check if too long
            const words = trimmedLine.split(/\s+/);
            
            if (words.length > 50) {
                // Break at natural points for very long sentences only
                let current = [];
                let broken = [];
                
                for (let i = 0; i < words.length; i++) {
                    const word = words[i];
                    current.push(word);
                    
                    // Break at conjunctions after 25+ words
                    if (current.length > 25 && 
                        /^(and|but|however|therefore)$/i.test(word)) {
                        
                        let partial = current.join(' ');
                        partial = partial.replace(/\s+(and|but|however|therefore)$/i, '');
                        if (partial.length > 0 && !partial.match(/[.!?]$/)) {
                                partial = partial.replace(/[,;:\s]+$/, '') + '.';
                            }
                        if (partial.length > 0) broken.push(partial);
                        
                        // Start new sentence
                        current = [word.charAt(0).toUpperCase() + word.slice(1)];
                    }
                }
                
                // Add remaining
                if (current.length > 0) {
                    broken.push(current.join(' '));
                    }
                
                result.push(broken.join(' '));
            } else {
                result.push(line);
            }
        }
        
        // CRITICAL: Join with newlines to preserve structure
        return result.join('\n');
    }

    // Remove AI artifacts and make content more human-friendly
    cleanupAIArtifacts(content) {
        if (!content) return content;
        
        let cleaned = content;
        
        // CRITICAL FIX 1: Remove double colons (AI often generates "text: **Bold:**")
        // Pattern: colon followed by space, then capital letter, then colon
        cleaned = cleaned.replace(/:\s+([A-Z][a-z\s]+):/g, '. $1:');
        // Also fix: "text: Stay hydrated:" -> "text. Stay hydrated:"
        cleaned = cleaned.replace(/:\s+\*\*([A-Z][^*]+)\*\*:/g, '. **$1:**');
        
        // CRITICAL: Remove citation references [1][2][3] etc. - these should NOT appear in blog
        // Remove single or multiple consecutive citation numbers in square brackets
        cleaned = cleaned.replace(/\[(\d+)\]/g, '');
        // Remove citation patterns like [1,2,3] or [1-3]
        cleaned = cleaned.replace(/\[[\d,\s-]+\]/g, '');
        // Clean up any double spaces left after removing citations
        cleaned = cleaned.replace(/\s{2,}/g, ' ');
        
        // Remove hashtags (blog content should NOT have social media hashtags)
        // Match #word patterns but preserve markdown headings (## at line start)
        cleaned = cleaned.replace(/(?<!^)(?<!#)#[a-zA-Z][a-zA-Z0-9_]*/gm, '');
        // Also remove hashtag lines at the end of content
        cleaned = cleaned.replace(/^\s*#\w+(\s+#\w+)*\s*$/gm, '');
        
        // CRITICAL: Remove standalone "#" symbols that AI sometimes adds at end of sections
        // Pattern: " #" at end of line, or "#" alone on a line, or " # " in middle
        cleaned = cleaned.replace(/\s+#\s*$/gm, '');  // # at end of line
        cleaned = cleaned.replace(/^\s*#\s*$/gm, ''); // # alone on a line
        cleaned = cleaned.replace(/\s#\s+/g, ' ');    // # in middle of content
        
        // Remove horizontal rule dashes (3+ dashes on a line)
        cleaned = cleaned.replace(/^-{3,}$/gm, '');
        cleaned = cleaned.replace(/^_{3,}$/gm, '');
        cleaned = cleaned.replace(/\n-{3,}\n/g, '\n\n');
        cleaned = cleaned.replace(/\n_{3,}\n/g, '\n\n');
        
        // ======== FIX: Remove random/inconsistent bold formatting ========
        // Bold should only be used for: headings, Q: questions, key terms at start of lists
        // Remove bold from random inline words like **specimen collection**, **venipuncture**
        
        // Pattern 1: Bold phrases in middle of sentences (not at start, not Q:, not headings)
        // Keep bold for Q: lines and list items that start with bold terms
        cleaned = cleaned.split('\n').map(line => {
            const trimmedLine = line.trim();
            
            // Skip headings
            if (trimmedLine.startsWith('#')) return line;
            
            // Skip Q: lines - these can have bold
            if (/^(?:\*\*)?Q:/i.test(trimmedLine)) return line;
            
            // Skip lines that are entirely bold (likely intentional emphasis)
            if (/^\*\*[^*]+\*\*[.!?]?$/.test(trimmedLine)) return line;
            
            // Skip bullet points that START with bold (like "- **Key term:** explanation")
            if (/^[-*]\s+\*\*[^*]+\*\*:/.test(trimmedLine)) return line;
            
            // Remove inline bold from random words/phrases WITHIN sentences
            // Pattern: word **bolded phrase** word -> word bolded phrase word
            // But preserve: "**Q:**", "**A:**", start of sentence bold
            let cleaned_line = line;
            
            // Count bold markers - if more than 2 pairs, likely random bolding
            const boldPairs = (line.match(/\*\*[^*]+\*\*/g) || []).length;
            if (boldPairs >= 2) {
                // Multiple bold phrases - remove all inline bold
                cleaned_line = cleaned_line.replace(/(?<!\n|^)\*\*([^*]+)\*\*/g, '$1');
            } else if (boldPairs === 1) {
                // Single bold - only remove if it's in the middle of a sentence
                cleaned_line = cleaned_line.replace(/([a-z,]\s+)\*\*([^*]+)\*\*(\s+[a-z])/gi, '$1$2$3');
            }
            
            return cleaned_line;
        }).join('\n');
        
        // Fix duplicate bullet points (- - becomes -)
        cleaned = cleaned.replace(/^-\s*-\s+/gm, '- ');
        cleaned = cleaned.replace(/^-\s+-\s+/gm, '- ');
        
        // Fix excessive spacing after bullet points (more than 2 spaces)
        cleaned = cleaned.replace(/^-\s{2,}/gm, '- ');
        
        // Remove double dashes - just replace with space (cleaner)
        cleaned = cleaned.replace(/\s*--\s*/g, ' ');
        
        // CRITICAL: Remove em-dashes (—) and en-dashes (–) from content
        // These cause visual issues in WordPress themes
        // Just remove them cleanly - don't add extra punctuation
        cleaned = cleaned.split('\n').map(line => {
            // Simply remove em-dash/en-dash and replace with space
            let processedLine = line.replace(/\s*[—–]\s*/g, ' ');
            return processedLine;
        }).join('\n');
        
        // Clean up double spaces
        cleaned = cleaned.replace(/\s{2,}/g, ' ');
        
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
                // Keep the period and space, remove the transition word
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
            /It should be noted that[,\s]+/gi,
            /One must consider that[,\s]+/gi,
            /It can be argued that[,\s]+/gi,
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
            /By and large[,\s]+/gi,
            /First and foremost[,\s]+/gi,
            /Last but not least[,\s]+/gi,
            /In the grand scheme of things[,\s]+/gi,
            /At the same time[,\s]+/gi,
            /On the other hand[,\s]+/gi,
            /Be that as it may[,\s]+/gi,
            /In any case[,\s]+/gi,
            /Without a doubt[,\s]+/gi,
            /To a large extent[,\s]+/gi,
            /For the most part[,\s]+/gi,
        ];
        
        chatgptPhrases.forEach(pattern => {
            cleaned = cleaned.replace(pattern, '');
        });
        
        // Fix capitalization after removals (ensure sentences start with capital)
        cleaned = cleaned.replace(/\.\s+([a-z])/g, (match, letter) => {
            return '. ' + letter.toUpperCase();
        });
        
        // Remove multiple spaces
        // CRITICAL FIX 2: Break up walls of text - Add paragraph breaks
        // If a sentence is longer than 120 words, try to split it
        const textLines = cleaned.split('\n');
        const processedLines = [];
        
        for (let line of textLines) {
            // Skip headings, bullets, FAQ items
            if (line.match(/^#{1,3}\s/) || line.match(/^[-*]\s/) || line.match(/^\*\*Q:/)) {
                processedLines.push(line);
                continue;
            }
            
            // Check line length
            const words = line.split(/\s+/);
            if (words.length > 80) {
                // Split long paragraphs into multiple sentences
                const sentences = line.split(/\.\s+/);
                let currentPara = '';
                let paraWordCount = 0;
                
                for (let i = 0; i < sentences.length; i++) {
                    const sentence = sentences[i].trim();
                    if (!sentence) continue;
                    
                    const sentenceWords = sentence.split(/\s+/).length;
                    
                    // Start new paragraph after 3-4 sentences or 60 words
                    if (paraWordCount > 0 && (paraWordCount + sentenceWords > 60 || (i > 0 && i % 3 === 0))) {
                        processedLines.push(currentPara.trim() + '.');
                        processedLines.push(''); // Blank line
                        currentPara = sentence;
                        paraWordCount = sentenceWords;
                    } else {
                        currentPara += (currentPara ? '. ' : '') + sentence;
                        paraWordCount += sentenceWords;
                    }
                }
                
                if (currentPara.trim()) {
                    const finalSentence = currentPara.trim();
                    processedLines.push(finalSentence.endsWith('.') ? finalSentence : finalSentence + '.');
                }
            } else {
                processedLines.push(line);
            }
        }
        
        cleaned = processedLines.join('\n');
        
        // Remove multiple SPACES on the same line (not newlines)
        cleaned = cleaned.replace(/[ \t]{2,}/g, ' ');
        
        // Remove empty lines (more than 2 consecutive)
        cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
        
        // Fix spacing issues around bullet points specifically
        // Remove blank lines between consecutive bullet points
        cleaned = cleaned.replace(/(-\s+[^\n]+)\n\n+(-\s+)/g, '$1\n$2');
        
        // Trim each line
        cleaned = cleaned.split('\n').map(line => line.trim()).join('\n');
        
        // ADVANCED: Fix repetitive sentence starters (AI pattern)
        const lines = cleaned.split('\n');
        let lastStarter = '';
        const variedLines = lines.map(line => {
            if (line.trim().startsWith('#') || line.trim().startsWith('-') || line.trim().startsWith('**Q:')) {
                return line; // Skip headings, lists, FAQs
            }
            
            const starter = line.trim().split(/\s+/)[0]?.toLowerCase();
            
            // If same starter as previous line, add variety
            if (starter && starter === lastStarter && starter.length > 3) {
                const varietyStarters = ['However', 'Meanwhile', 'In fact', 'Still', 'Yet'];
                if (Math.random() > 0.7) {
                    line = varietyStarters[Math.floor(Math.random() * varietyStarters.length)] + ', ' + line.trim();
                }
            }
            
            lastStarter = starter;
            return line;
        });
        cleaned = variedLines.join('\n');
        
        // ADVANCED: Fix comma splices (common AI error)
        cleaned = cleaned.replace(/,\s+however,?\s+/gi, '. However, ');
        cleaned = cleaned.replace(/,\s+therefore,?\s+/gi, '. Therefore, ');
        cleaned = cleaned.replace(/,\s+nonetheless,?\s+/gi, '. Nonetheless, ');
        cleaned = cleaned.replace(/,\s+meanwhile,?\s+/gi, '. Meanwhile, ');
        
        // ADVANCED: Remove excessive adjective stacking
        cleaned = cleaned.replace(/\b(very|extremely|highly|incredibly)\s+(important|significant|crucial)\s+(important|significant|crucial)\b/gi, '$2');
        
        // ADVANCED: Fix unnatural phrases (AI loves these)
        cleaned = cleaned.replace(/\bin order to\b/gi, 'to');
        cleaned = cleaned.replace(/\bdue to the fact that\b/gi, 'because');
        cleaned = cleaned.replace(/\bin spite of the fact that\b/gi, 'although');
        cleaned = cleaned.replace(/\bfor the purpose of\b/gi, 'to');
        cleaned = cleaned.replace(/\bprior to\b/gi, 'before');
        cleaned = cleaned.replace(/\bsubsequent to\b/gi, 'after');
        
        // ADVANCED: Remove hedging language duplication
        cleaned = cleaned.replace(/\b(may|might|could|possibly|perhaps)\s+(may|might|could|possibly|perhaps)\b/gi, '$1');
        
        // ADVANCED: Fix article errors (a/an)
        cleaned = cleaned.replace(/\ba ([aeiou])/gi, 'an $1');
        cleaned = cleaned.replace(/\ban ([^aeiou])/gi, 'a $1');
        // Exception handling
        cleaned = cleaned.replace(/\ba hour\b/gi, 'an hour');
        cleaned = cleaned.replace(/\ba honest\b/gi, 'an honest');
        cleaned = cleaned.replace(/\ban university\b/gi, 'a university');
        cleaned = cleaned.replace(/\ban user\b/gi, 'a user');
        cleaned = cleaned.replace(/\ban unique\b/gi, 'a unique');
        
        console.log('🧹 AI artifacts cleanup applied (fixed bullets, spacing, dashes)');
        
        return cleaned.trim();
    }

    /**
     * CRITICAL: Calculate perplexity and burstiness scores
     * AI detection tools analyze these metrics to identify AI-generated content
     * 
     * Perplexity: Word predictability (60-85% is human-like)
     * - AI text: LOW perplexity (predictable, repetitive vocabulary)
     * - Human text: HIGH perplexity (diverse, varied vocabulary)
     * 
     * Burstiness: Sentence length variation (35-60% is human-like)
     * - AI text: LOW burstiness (similar sentence lengths)
     * - Human text: HIGH burstiness (varied sentence lengths)
     * 
     * @param {string} content - Blog content
     * @returns {Object} - Quality metrics with human-likeness score
     */
    calculateTextMetrics(content) {
        if (!content) return { perplexity: 0, burstiness: 0, isHuman: false };
        
        // Split into sentences (handles ., !, ?)
        const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
        
        if (sentences.length < 3) {
            return { perplexity: 0, burstiness: 0, isHuman: false };
        }
        
        // Calculate sentence length variations (burstiness)
        const sentenceLengths = sentences.map(s => s.trim().split(/\s+/).length);
        const avgLength = sentenceLengths.reduce((a, b) => a + b, 0) / sentenceLengths.length;
        
        // Calculate standard deviation (higher = more burst = more human)
        const variance = sentenceLengths.reduce((sum, len) => sum + Math.pow(len - avgLength, 2), 0) / sentenceLengths.length;
        const stdDev = Math.sqrt(variance);
        
        // Burstiness score: Standard deviation as percentage of mean
        // Humans typically have 30-60% variation
        const burstiness = Math.min(100, (stdDev / avgLength) * 100);
        
        // Calculate lexical diversity (perplexity indicator)
        const words = content.toLowerCase()
            .split(/\s+/)
            .filter(w => w.length > 3); // Filter meaningful words
        const uniqueWords = new Set(words);
        const lexicalDiversity = (uniqueWords.size / words.length) * 100;
        
        // Perplexity approximation
        // Humans typically have 60-85% lexical diversity
        const perplexity = lexicalDiversity;
        
        // Check consecutive sentence similarity (AI pattern)
        let consecutiveSimilarCount = 0;
        for (let i = 0; i < sentenceLengths.length - 1; i++) {
            const diff = Math.abs(sentenceLengths[i] - sentenceLengths[i + 1]);
            if (diff < 3) { // Too similar (within 3 words)
                consecutiveSimilarCount++;
            }
        }
        const similarityRatio = consecutiveSimilarCount / (sentenceLengths.length - 1);
        
        // Determine if text appears human-written
        // Criteria: burstiness > 25, perplexity > 55, similarity < 0.4
        const isHuman = burstiness > 25 && perplexity > 55 && similarityRatio < 0.4;
        
        return {
            perplexity: Math.round(perplexity),
            burstiness: Math.round(burstiness),
            similarityRatio: Math.round(similarityRatio * 100),
            avgSentenceLength: Math.round(avgLength),
            isHuman: isHuman,
            sentenceCount: sentences.length,
            wordCount: words.length,
            uniqueWordCount: uniqueWords.size
        };
    }

    /**
     * CRITICAL: Improve text burstiness by adding sentence variety
     * This directly combats AI detection by creating human-like variation patterns
     * 
     * Strategy:
     * - Split overly long sentences at natural breakpoints
     * - Combine very short sentences occasionally
     * - Add sentence fragments for impact
     * - Maintain meaning and grammar
     * 
     * @param {string} content - Blog content
     * @returns {string} - Content with improved burstiness
     */
    improveBurstiness(content) {
        if (!content) return content;
        
        // Check current metrics
        const metrics = this.calculateTextMetrics(content);
        
        console.log('📊 Initial Text Metrics:', {
            perplexity: `${metrics.perplexity}%`,
            burstiness: `${metrics.burstiness}%`,
            avgLength: `${metrics.avgSentenceLength} words`,
            status: metrics.isHuman ? '✅ HUMAN-LIKE' : '⚠️ AI-LIKE'
        });
        
        // If already good, return as-is
        if (metrics.isHuman && metrics.burstiness > 35) {
            console.log('✅ Content already has good variation, no improvement needed');
            return content;
        }
        
        console.log('🔧 Applying burstiness improvement...');
        
        // Split into paragraphs
        const paragraphs = content.split(/\n\n+/);
        const improvedParagraphs = paragraphs.map(para => {
            // Skip headings, lists, FAQ sections
            if (para.startsWith('#') || para.startsWith('-') || para.startsWith('**Q:')) {
                return para;
            }
            
            // Split into sentences
            const sentences = para.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0);
            
            if (sentences.length < 3) return para; // Too short to modify
            
            let processedSentences = [];
            
            for (let i = 0; i < sentences.length; i++) {
                let sentence = sentences[i];
                const words = sentence.trim().split(/\s+/);
                
                // Strategy 1: Split medium-long sentences (15-25 words)
                if (words.length >= 15 && words.length <= 25 && Math.random() > 0.65) {
                    // Find natural break point (and, but, so, yet, or)
                    const breakWords = ['and', 'but', 'so', 'yet', 'or'];
                    let splitIndex = -1;
                    
                    for (let j = Math.floor(words.length * 0.4); j < Math.floor(words.length * 0.7); j++) {
                        if (breakWords.includes(words[j].toLowerCase())) {
                            splitIndex = j;
                            break;
                        }
                    }
                    
                    if (splitIndex > 0 && splitIndex < words.length - 3) {
                        // Split into two sentences
                        const firstPart = words.slice(0, splitIndex).join(' ').trim();
                        const secondPart = words.slice(splitIndex + 1).join(' ').trim();
                        
                        // Capitalize second part
                        const capitalizedSecond = secondPart.charAt(0).toUpperCase() + secondPart.slice(1);
                        
                        // Add period to first part if missing
                        const firstWithPeriod = firstPart.endsWith('.') ? firstPart : firstPart + '.';
                        
                        processedSentences.push(firstWithPeriod);
                        sentence = capitalizedSecond;
                    }
                }
                
                // Strategy 2: Add occasional short impactful sentence
                // After every 3-4 sentences, check if we can add emphasis
                if (i > 0 && i % 3 === 0 && Math.random() > 0.7 && i < sentences.length - 1) {
                    // Extract key concept from previous sentence
                    const prevWords = sentences[i - 1].split(/\s+/);
                    if (prevWords.length > 8) {
                        const emphasisOptions = [
                            'Not anymore.',
                            "Here's why.",
                            'Think again.',
                            'Consider this.',
                            "Here's the thing."
                        ];
                        // Don't actually add - just note for logging
                        // (Prevents over-modification)
                    }
                }
                
                processedSentences.push(sentence);
            }
            
            return processedSentences.join(' ').trim();
        });
        
        const improved = improvedParagraphs.join('\n\n');
        
        // Recalculate metrics
        const newMetrics = this.calculateTextMetrics(improved);
        
        console.log('📈 Improved Metrics:', {
            perplexity: `${metrics.perplexity}% → ${newMetrics.perplexity}%`,
            burstiness: `${metrics.burstiness}% → ${newMetrics.burstiness}%`,
            avgLength: `${metrics.avgSentenceLength} → ${newMetrics.avgSentenceLength} words`,
            status: newMetrics.isHuman ? '✅ NOW HUMAN-LIKE' : '⚠️ NEEDS MANUAL REVIEW'
        });
        
        // Only return improved version if it actually improved
        if (newMetrics.burstiness > metrics.burstiness) {
            return improved;
        }
        
        return content; // Return original if improvement didn't help
    }

    /**
     * CRITICAL: Fix blog formatting issues - spacing, bold paragraphs, FAQ format
     * This should run AFTER AI artifacts cleanup but BEFORE FAQ section cleanup
     * @param {string} content - Blog content
     * @returns {string} - Properly formatted content
     */
    fixBlogFormatting(content) {
        if (!content) return content;
        
        let fixed = content;
        
        console.log('🔧 Applying blog formatting fixes...');
        
        // ======== DISABLED: Heading joining was causing issues ========
        // The AI should generate complete headings. If headings are split, 
        // the prompt should be fixed instead of trying to join them here.
        // Joining headings was incorrectly merging content with headings.
        
        // Keep the content as-is for this step
        let lines = fixed.split('\n');
        let processedLines = [...lines];
        fixed = processedLines.join('\n');
        
        // ======== FIX -0.5: Fix "Frequently\nAsked Questions" split heading ========
        fixed = fixed.replace(/^(#{1,3}\s+Frequently)\s*\n\s*(Asked Questions)/gm, (match, h, rest) => {
            console.log(`   ✅ Fixed FAQ heading split`);
            return `${h} ${rest}`;
        });
        
        // ======== FIX -0.4: Remove empty/malformed headings ========
        // Pattern: ## followed by just whitespace or nothing, then content on next line
        fixed = fixed.replace(/^(#{1,3})\s*\n+\s*([A-Z])/gm, (match, hashes, nextChar) => {
            // This was an empty heading - just return the content without heading markers
            console.log(`   ✅ Removed empty heading marker`);
            return nextChar;
        });
        
        // ======== FIX -0.3: Fix "And/Or/The" continuation lines after headings ========
        // Pattern: ## Key Benefits\n\nAnd Advantages Enhanced convenience...
        // Should become: ## Key Benefits and Advantages\n\nEnhanced convenience...
        fixed = fixed.replace(/^(#{1,3}\s+[A-Z][a-zA-Z\s]{5,40})\n+\s*(And|Or|The|In|For|With)\s+([A-Z][a-z]+)\s+/gm, (match, heading, connector, nextWord) => {
            // Join the connector word with heading
            const joined = `${heading} ${connector.toLowerCase()} ${nextWord}\n\n`;
            console.log(`   ✅ Fixed disconnected heading: "${heading.trim()}" + "${connector} ${nextWord}"`);
            return joined;
        });
        
        // ======== FIX 0 (CRITICAL): Split headings that contain content or bullet points ========
        
        // FIX 0.1: Split headings that contain bullet points inline
        // Pattern: "## Some Title - First item: description - Second item"
        fixed = fixed.replace(/^(#{1,3}\s+[A-Z][^-\n]{5,40})\s+(- [A-Z])/gm, (match, heading, bulletStart) => {
            console.log(`   ✅ Split heading from inline bullets: "${heading.substring(0, 40)}..."`);
            return `${heading.trim()}\n\n${bulletStart}`;
        });
        
        // FIX 0.2: Split headings that run into sentences (heading text followed by full sentence)
        // Pattern: "## Title Word Another Word This is a sentence that continues."
        // Detect by: heading with 3-6 words, followed by sentence (10+ more words ending in period)
        fixed = fixed.replace(/^(#{1,3}\s+[A-Z][^\n.!?]{10,50})\s+([A-Z][a-z][^\n.!?]{20,}[.!?])/gm, (match, heading, sentence) => {
            // Check if this looks like merged content (heading ends without punctuation, sentence follows)
            const headingText = heading.replace(/^#+\s*/, '').trim();
            const headingWords = headingText.split(/\s+/);
            
            // If heading has 2-8 words and doesn't end in punctuation, and sentence is long, split them
            if (headingWords.length >= 2 && headingWords.length <= 8 && !headingText.match(/[:;.!?]$/)) {
                console.log(`   ✅ Split heading from merged sentence: "${headingText.substring(0, 35)}..."`);
                return `${heading.trim()}\n\n${sentence}`;
            }
            return match;
        });
        
        // FIX 0.3: Split heading followed immediately by list item text
        // Pattern: "## Core Services Include - Pre-employment physicals - Get new hires cleared faster"
        fixed = fixed.split('\n').map(line => {
            if (line.match(/^#{1,3}\s+/) && line.includes(' - ') && line.split(' - ').length > 2) {
                const parts = line.split(' - ');
                const headingPart = parts[0].trim();
                const bulletParts = parts.slice(1).map(p => `- ${p.trim()}`);
                console.log(`   ✅ Extracted bullets from heading: "${headingPart.substring(0, 35)}..."`);
                return `${headingPart}\n\n${bulletParts.join('\n')}`;
            }
            return line;
        }).join('\n');
        
        // FIX 0.4: Split headings ending with colon followed by content
        // Pattern: "## Heart Health Awareness Month: Your Complete Guide to Prevention..."
        // Should become: "## Heart Health Awareness Month\n\nYour Complete Guide..."
        fixed = fixed.replace(/^(#{1,3}\s+[A-Z][^:\n]{5,40}:)\s+([A-Z][a-z][^\n]{20,})/gm, (match, heading, content) => {
            console.log(`   ✅ Split colon-ending heading: "${heading.substring(0, 40)}..."`);
            return `${heading.replace(/:$/, '')}\n\n${content}`;
        });
        
        // FIX 0.5: Join short/incomplete headings with next line (1-2 word headings)
        fixed = fixed.replace(/^(#{1,3}\s+[A-Z][a-z]{2,12})\s*\n+([A-Z][^\n]{10,50}?)(\s+[A-Z]|$)/gm, (match, shortHeading, continuation, rest) => {
            const headingText = shortHeading.replace(/^#+\s*/, '').trim();
            const words = headingText.split(/\s+/);
            
            // Only join if heading is 1 word and looks incomplete
            if (words.length === 1 && !headingText.match(/[.!?:]$/)) {
                const hashes = shortHeading.match(/^(#+)/)[1];
                // Take just enough to make a proper heading (up to 6-8 words)
                const contWords = continuation.trim().split(/\s+/);
                const titlePart = contWords.slice(0, 5).join(' ');
                const restPart = contWords.slice(5).join(' ');
                
                console.log(`   ✅ Joined incomplete heading: "${headingText}" + "${titlePart}"`);
                if (restPart) {
                    return `${hashes} ${headingText} ${titlePart}\n\n${restPart}${rest}`;
                }
                return `${hashes} ${headingText} ${continuation}${rest}`;
            }
            return match;
        });
        
        // Split lines for processing merged headings
        const contentLines = fixed.split('\n');
        let mergedProcessedLines = [];
        
        for (let j = 0; j < contentLines.length; j++) {
            let line = contentLines[j];
            
            // ======== DISABLED: Short heading joining was causing issues ========
            // The previous logic was incorrectly joining headings like "## Understanding" 
            // with content paragraphs, breaking the formatting.
            // Headings should NEVER be joined with content - they must stay separate.
            
            // Check if line is a heading with merged content
            const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
            
            if (headingMatch) {
                const hashes = headingMatch[1];
                let headingContent = headingMatch[2];
                
                // Skip FAQ heading
                if (headingContent.includes('Frequently Asked Questions')) {
                    mergedProcessedLines.push(line);
                    continue;
                }
                
                // Check if heading content is too long (likely merged with paragraph)
                if (headingContent.length > 80) {
                    // Look for split point - ONLY split at sentence boundaries or clear breaks
                    let splitFound = false;
                    
                    // Pattern 1: Title with period/exclamation/question mark followed by uppercase
                    // This is the most reliable indicator of merged content
                    const sentenceEndMatch = headingContent.match(/^(.{20,}?[.!?])\s+([A-Z][a-z])/);
                    if (sentenceEndMatch && sentenceEndMatch[1].length >= 20) {
                        const title = sentenceEndMatch[1].trim();
                        const rest = headingContent.substring(sentenceEndMatch[1].length).trim();
                        
                        console.log(`   ✅ Split at sentence end: "${title.substring(0, 35)}..." | "${rest.substring(0, 35)}..."`);
                        mergedProcessedLines.push(`${hashes} ${title}`);
                        mergedProcessedLines.push('');
                        mergedProcessedLines.push(rest);
                        splitFound = true;
                    }
                    
                    // Pattern 2: Definitive sentence starter after a complete-looking title (30+ chars)
                    // Only split if the "rest" starts with clear paragraph starters
                    if (!splitFound) {
                        const paragraphStartMatch = headingContent.match(/^(.{30,70}?)\s+(The\s+(?:COVID|pandemic|importance|benefits|rise|future|growth|need|goal)|As\s+(?:a|an|healthcare|the)|In\s+(?:today's|this|the|modern|recent)|(?:No|Not)\s+longer)/i);
                        if (paragraphStartMatch) {
                            const title = paragraphStartMatch[1].trim();
                            const rest = headingContent.substring(paragraphStartMatch[1].length).trim();
                            
                            if (title.length >= 25 && rest.length >= 30) {
                                console.log(`   ✅ Split at paragraph start: "${title.substring(0, 35)}..." | "${rest.substring(0, 35)}..."`);
                                mergedProcessedLines.push(`${hashes} ${title}`);
                                mergedProcessedLines.push('');
                                mergedProcessedLines.push(rest);
                                splitFound = true;
                            }
                        }
                    }
                    
                    if (!splitFound) {
                        mergedProcessedLines.push(line);
                    }
                } else {
                    mergedProcessedLines.push(line);
                }
            } else {
                mergedProcessedLines.push(line);
            }
        }
        
        fixed = mergedProcessedLines.join('\n');
        
        // ======== FIX 1: Ensure proper blank lines around headings ========
        // Add blank line before ## if missing
        fixed = fixed.replace(/([^\n])\n(#{1,3}\s)/g, '$1\n\n$2');
        // Add blank line after ## if missing
        fixed = fixed.replace(/(#{1,3}\s[^\n]+)\n([^#\n])/g, '$1\n\n$2');
        
        // ======== FIX 2: Remove bold/italic from entire paragraphs ========
        fixed = fixed.split('\n').map(line => {
            const trimmed = line.trim();
            
            // Skip headings, bullets, FAQ items
            if (trimmed.startsWith('#') || trimmed.startsWith('-') || trimmed.startsWith('**Q:') || trimmed.startsWith('Q:')) {
                return line;
            }
            
            // Fix italic paragraphs: *entire paragraph text*
            if (/^\*[^*].*[^*]\*$/.test(trimmed) && trimmed.length > 50) {
                return trimmed.slice(1, -1);
            }
            
            // Fix bold-italic paragraphs: ***entire paragraph text***
            if (/^\*\*\*[^*].*[^*]\*\*\*$/.test(trimmed)) {
                return trimmed.slice(3, -3);
            }
            
            // Fix bold paragraphs: **entire paragraph text**
            if (/^\*\*[^*]/.test(trimmed) && /[^*]\*\*$/.test(trimmed)) {
                const innerContent = trimmed.slice(2, -2);
                if (!innerContent.includes('**') && !trimmed.includes('Q:') && innerContent.length > 50) {
                    return innerContent;
                }
            }
            
            return line;
        }).join('\n');
        
        // ======== FIX 3: Fix FAQ Format - Convert to clean non-bold format ========
        
        // Fix Q: and A: on same line - split them
        fixed = fixed.replace(/^(Q:\s*[^?]+\?)\s*A:\s*/gm, '$1\n\nA: ');
        fixed = fixed.replace(/(\*\*Q:\s*[^?]+\?\*\*)\s*A:\s*/g, (m, q) => {
            return q.replace(/\*\*/g, '') + '\n\nA: ';
        });
        
        // Remove all bold from Q: lines
        fixed = fixed.replace(/\*\*Q:/g, 'Q:');
        fixed = fixed.replace(/\?\*\*/g, '?');
        
        // Fix Ans: to A:
        fixed = fixed.replace(/\bAns:\s*/gi, 'A: ');
        
        // ======== FIX 4: Normalize spacing - reduce excessive blank lines ========
        // Maximum 2 consecutive newlines (one blank line)
        fixed = fixed.replace(/\n{3,}/g, '\n\n');
        
        // Remove trailing whitespace from lines
        fixed = fixed.split('\n').map(line => line.trimEnd()).join('\n');
        
        // Ensure content doesn't start with blank lines
        fixed = fixed.replace(/^\n+/, '');
        
        // ======== FIX 5: Fix bullet list spacing ========
        // Remove blank lines between consecutive bullet points
        fixed = fixed.replace(/(-\s+[^\n]+)\n\n+(-\s+)/g, '$1\n$2');
        
        // Ensure blank line before bullet list (if preceded by paragraph)
        fixed = fixed.replace(/([.!?])\n(-\s+)/g, '$1\n\n$2');
        
        // Ensure blank line after bullet list (if followed by paragraph)
        fixed = fixed.replace(/(-\s+[^\n]+)\n([A-Z])/g, '$1\n\n$2');
        
        console.log('✅ Blog formatting fixes applied');
        
        return fixed;
    }

    /**
     * Remove bold formatting from text longer than 100 characters
     * Bold should only be for key terms, not entire paragraphs
     * @param {string} content - Blog content
     * @returns {string} - Content with bold removed from long text
     */
    removeBoldFromParagraphs(content) {
        if (!content) return content;
        
        // Find **...** patterns where content is > 100 chars and remove bold
        return content.replace(/\*\*([^*]{100,})\*\*/g, (match, inner) => {
            console.log(`   ✂️ Removed bold from long text (${inner.length} chars)`);
            return inner;
        });
    }

    /**
     * Validate and fix FAQ section to prevent runaway/repetitive answers (AI hallucination)
     * COMPLETELY REWRITTEN - Robust parsing that handles all FAQ formats
     * @param {string} content - Blog content
     * @returns {string} - Cleaned content with properly formatted FAQs
     */
    cleanupFAQSection(content) {
        if (!content) return content;
        
        // ======== FIX: Remove duplicate FAQ sections FIRST ========
        // Count how many FAQ headings exist
        const faqHeadingMatches = content.match(/##\s*Frequently\s*Asked\s*Questions/gi) || [];
        if (faqHeadingMatches.length > 1) {
            console.log(`   ⚠️ Found ${faqHeadingMatches.length} duplicate FAQ sections - keeping only first`);
            // Find first FAQ section and remove subsequent ones
            const firstFaqIndex = content.search(/##\s*Frequently\s*Asked\s*Questions/i);
            const afterFirst = content.substring(firstFaqIndex + 30); // Skip past first heading
            const secondFaqIndex = afterFirst.search(/##\s*Frequently\s*Asked\s*Questions/i);
            if (secondFaqIndex !== -1) {
                // Remove everything from second FAQ heading onwards
                content = content.substring(0, firstFaqIndex + 30 + secondFaqIndex).trim();
            }
        }
        
        // ======== FIX: Remove separator/horizontal lines (---) ========
        // Remove all variations of horizontal rule separators
        content = content.replace(/\n---+\n/g, '\n\n');
        content = content.replace(/\n___+\n/g, '\n\n');
        content = content.replace(/\n\*\*\*+\n/g, '\n\n');
        content = content.replace(/^---+\s*$/gm, '');  // Lines that are only dashes
        content = content.replace(/^___+\s*$/gm, '');  // Lines that are only underscores
        content = content.replace(/^\*\*\*+\s*$/gm, '');  // Lines that are only asterisks
        content = content.replace(/\n\s*---+\s*\n/g, '\n\n');  // Dashes with surrounding whitespace
        content = content.replace(/\n\s*___+\s*\n/g, '\n\n');  // Underscores with surrounding whitespace
        
        // Find the FAQ section
        const faqMatch = content.match(/(## Frequently Asked Questions[\s\S]*)/i);
        if (!faqMatch) {
            // Try alternate patterns
            const altFaqMatch = content.match(/(##\s*Frequently[\s\S]*)/i);
            if (!altFaqMatch) {
                console.log('🔍 No FAQ section found in blog content');
                return content;
            }
        }
        
        const faqSection = faqMatch ? faqMatch[1] : content.match(/(##\s*Frequently[\s\S]*)/i)?.[1];
        if (!faqSection) {
            console.log('🔍 No FAQ section found in blog content');
            return content;
        }
        
        const beforeFaq = content.substring(0, content.indexOf(faqSection));
        let normalizedFaq = faqSection;
        
        console.log('🔍 Processing FAQ section...');
        console.log(`   📄 FAQ section length: ${normalizedFaq.length} chars`);
        
        // Step 1: Normalize the FAQ content - remove all bold markers, fix spacing
        
        // CRITICAL FIX: Split heading from first Q: if they're on the same line
        // Pattern: "## Frequently Asked Questions Q: ..." -> "## Frequently Asked Questions\n\nQ: ..."
        normalizedFaq = normalizedFaq.replace(/(##\s*Frequently Asked Questions)\s+(Q:)/gi, '$1\n\n$2');
        
        // Fix split "Frequently\nAsked Questions" heading
        normalizedFaq = normalizedFaq.replace(/##\s*Frequently\s*\n\s*Asked Questions/gi, '## Frequently Asked Questions');
        
        // Remove ** markers around Q:
        normalizedFaq = normalizedFaq.replace(/\*\*Q:/g, 'Q:');
        normalizedFaq = normalizedFaq.replace(/\?\*\*/g, '?');
        normalizedFaq = normalizedFaq.replace(/\*\*\s*\n/g, '\n');
        
        // Remove separator lines within FAQ (all variations)
        normalizedFaq = normalizedFaq.replace(/\n---+\n/g, '\n\n');
        normalizedFaq = normalizedFaq.replace(/\n___+\n/g, '\n\n');
        normalizedFaq = normalizedFaq.replace(/^---+\s*$/gm, '');
        normalizedFaq = normalizedFaq.replace(/^___+\s*$/gm, '');
        normalizedFaq = normalizedFaq.replace(/\n\s*---+\s*\n/g, '\n\n');
        normalizedFaq = normalizedFaq.replace(/\n\s*___+\s*\n/g, '\n\n');
        
        // Fix "Ans:" to "A:"
        normalizedFaq = normalizedFaq.replace(/\bAns:\s*/gi, 'A: ');
        
        // Split Q: and A: that are on the same line
        // Pattern: Q: question? A: answer -> Q: question?\n\nA: answer
        normalizedFaq = normalizedFaq.replace(/(\?)\s*A:\s*/g, '$1\n\nA: ');
        
        // Split consecutive Q: entries that may be on same line or too close
        normalizedFaq = normalizedFaq.replace(/([.!?])\s*(Q:\s)/g, '$1\n\n$2');
        
        // Remove excessive line breaks
        normalizedFaq = normalizedFaq.replace(/\n{3,}/g, '\n\n');
        
        console.log(`   📋 Normalized FAQ preview: "${normalizedFaq.substring(0, 200).replace(/\n/g, '\\n')}..."`);
        
        // Step 2: Parse FAQs using a more reliable method
        // Split by Q: and process each chunk - handle both \nQ: and start of line Q:
        const qaParts = normalizedFaq.split(/(?=(?:^|\n)Q:\s)/m);
        const cleanedQAs = [];
        const seenQuestions = new Set(); // Track unique questions to prevent duplicates
        
        for (const part of qaParts) {
            // Skip the header part
            if (part.includes('## Frequently Asked Questions')) {
                continue;
            }
            
            // Match Q: question? and A: answer pattern
            const qaMatch = part.match(/Q:\s*([^\n?]+\??)\s*\n+\s*A:\s*([\s\S]*?)(?=\nQ:|\n## |$)/i);
            
            if (qaMatch) {
                let question = qaMatch[1].trim();
                let answer = qaMatch[2].trim();
                
                // Ensure question ends with ?
                if (!question.endsWith('?')) {
                    question = question + '?';
                }
                
                // Normalize the question for duplicate detection
                const normalizedQuestion = question.toLowerCase().replace(/[^\w\s]/g, '').trim();
                
                // Skip if we've already seen this question
                if (seenQuestions.has(normalizedQuestion)) {
                    console.log(`   ⚠️ Skipping duplicate FAQ: "${question.substring(0, 40)}..."`);
                    continue;
                }
                
                seenQuestions.add(normalizedQuestion);
                
                // Clean and validate the answer
                answer = this.cleanFAQAnswer(answer);
                
                if (answer && answer.length > 10) {
                    cleanedQAs.push({ question: `Q: ${question}`, answer });
                    console.log(`   ✅ FAQ ${cleanedQAs.length}: "${question.substring(0, 50)}..."`);
                }
            }
        }
        
        // Step 3: If we found too few FAQs, try alternative parsing
        if (cleanedQAs.length < 3) {
            console.log(`   ⚠️ Only found ${cleanedQAs.length} FAQs, trying alternative parsing...`);
            
            // Try to find Q&A patterns with different formats
            const altPattern = /(?:^|\n)\s*(?:\*\*)?Q:\s*([^?\n]+\??)(?:\*\*)?\s*\n+\s*(?:\*\*)?A:\s*([^\n]+(?:\n(?![Q*])[^\n]+)*)/gi;
            let altMatch;
            
            while ((altMatch = altPattern.exec(normalizedFaq)) !== null) {
                let question = altMatch[1].trim();
                let answer = altMatch[2].trim();
                
                if (!question.endsWith('?')) question += '?';
                
                const normalizedQ = question.toLowerCase().replace(/[^\w\s]/g, '').trim();
                if (!seenQuestions.has(normalizedQ) && answer.length > 10) {
                    seenQuestions.add(normalizedQ);
                    answer = this.cleanFAQAnswer(answer);
                    cleanedQAs.push({ question: `Q: ${question}`, answer });
                    console.log(`   ✅ Alt FAQ ${cleanedQAs.length}: "${question.substring(0, 50)}..."`);
                }
            }
        }
        
        // Step 4: Rebuild FAQ section with proper formatting
        if (cleanedQAs.length > 0) {
            console.log(`✅ Processed ${cleanedQAs.length} unique FAQ items`);
            
            const formattedFaqs = cleanedQAs.map(qa => {
                return `${qa.question}\n\nA: ${qa.answer}`;
            }).join('\n\n');
            
            const cleanedFaqSection = '## Frequently Asked Questions\n\n' + formattedFaqs;
            return beforeFaq + cleanedFaqSection;
        }
        
        console.log('⚠️ Could not parse any FAQs, returning original content');
        return content;
    }
    
    /**
     * Clean and validate a single FAQ answer
     * @param {string} answer - Raw FAQ answer
     * @returns {string} - Cleaned answer
     */
    cleanFAQAnswer(answer) {
        if (!answer) return '';
        
        let cleaned = answer.trim();
        
        // Remove any trailing Q: content that got captured
        const nextQIndex = cleaned.search(/\nQ:/i);
        if (nextQIndex > 0) {
            cleaned = cleaned.substring(0, nextQIndex).trim();
        }
        
        // Remove bold markers
        cleaned = cleaned.replace(/\*\*/g, '');
        
        // Count words
        const words = cleaned.split(/\s+/).filter(w => w.length > 0);
        
        // Check for hallucination patterns
        const lowerAnswer = cleaned.toLowerCase();
        const synonymChainPattern = /(\b\w+ly\s+\w+ly\s+\w+ly|\b\w+ly,?\s+\w+ly,?\s+\w+ly)/;
        
        if (synonymChainPattern.test(lowerAnswer) || words.length > 80) {
            // Severe hallucination - take only first 2 sentences
            const sentences = cleaned.split(/\. /);
            cleaned = sentences.slice(0, 2).join('. ');
            if (!cleaned.endsWith('.')) cleaned += '.';
            console.log(`   🛑 Fixed hallucinated FAQ answer (was ${words.length} words)`);
        }
        // Check for excessive length
        else if (words.length > 60) {
            const sentences = cleaned.split(/\. /);
            cleaned = sentences.slice(0, 3).join('. ');
            if (!cleaned.endsWith('.')) cleaned += '.';
            console.log(`   ⚠️ Truncated long FAQ answer to ~${cleaned.split(' ').length} words`);
        }
        
        // Check for repetition
        if (words.length > 20) {
            const lastWords = words.slice(-15);
            const uniqueLastWords = new Set(lastWords.map(w => w.toLowerCase().replace(/[^a-z]/g, '')));
            const repetitionRatio = uniqueLastWords.size / lastWords.length;
            
            if (repetitionRatio < 0.5) {
                const sentences = cleaned.split(/\. /);
                cleaned = sentences.slice(0, 2).join('. ');
                if (!cleaned.endsWith('.')) cleaned += '.';
                console.log(`   🛑 Fixed repetitive FAQ answer (ratio: ${repetitionRatio.toFixed(2)})`);
            }
        }
        
        // Clean up run-on patterns
        cleaned = cleaned.replace(/\/+/g, ' and ');
        cleaned = cleaned.replace(/\s{2,}/g, ' ');
        
        // Fix excessive commas
        const commaCount = (cleaned.match(/,/g) || []).length;
        if (commaCount > 6) {
            const parts = cleaned.split(/,/);
            cleaned = parts.slice(0, 4).join(',');
            if (!cleaned.endsWith('.')) cleaned += '.';
        }
        
        return cleaned.trim();
    }

    /**
     * Detect and fix AI hallucination/runaway patterns in ALL blog content
     * REWRITTEN: Split by ## sections first, then process each section
     * @param {string} content - Blog content
     * @returns {string} - Cleaned content
     */
    detectAndFixHallucination(content) {
        if (!content) return content;
        
        console.log('🔍 detectAndFixHallucination: Processing content...');
        
        // STEP 1: Split content into sections by ## markers
        // This preserves the structure better than splitting by newlines
        const sections = content.split(/(?=##\s)/);
        const cleanedSections = [];
        
        console.log(`   Found ${sections.length} sections to process`);
        
        for (let i = 0; i < sections.length; i++) {
            let section = sections[i].trim();
            if (!section) continue;
            
            // Extract heading if present
            let heading = '';
            let body = section;
            
            const headingMatch = section.match(/^(##\s+[^\n]+)/);
            if (headingMatch) {
                heading = headingMatch[1];
                body = section.substring(heading.length).trim();
            }
            
            // If body is empty, just keep the heading
            if (!body || body.length < 20) {
                if (heading) cleanedSections.push(heading);
                continue;
            }
            
            // STEP 2: Check for hallucination patterns in the body
            const cleanedBody = this.cleanHallucinatedText(body);
            
            // Reconstruct section
            if (heading) {
                cleanedSections.push(heading + '\n\n' + cleanedBody);
            } else {
                cleanedSections.push(cleanedBody);
            }
        }
        
        const result = cleanedSections.join('\n\n');
        console.log(`✅ Hallucination cleanup complete: ${content.length} → ${result.length} chars`);
        
        return result;
    }
    
    /**
     * Clean hallucinated text from a paragraph/section body
     * Finds where hallucination starts and truncates there
     * @param {string} text - Text to clean
     * @returns {string} - Cleaned text
     */
    cleanHallucinatedText(text) {
        if (!text) return text;
        
        const words = text.split(/\s+/);
        const lowerText = text.toLowerCase();
        
        // Pattern 0: ALL CAPS word chains (5+ consecutive caps words = definite hallucination)
        const allCapsChain = /\b[A-Z]{3,}\s+[A-Z]{3,}\s+[A-Z]{3,}\s+[A-Z]{3,}\s+[A-Z]{3,}/;
        const allCapsMatch = text.match(allCapsChain);
        if (allCapsMatch) {
            console.log('   🛑 ALL CAPS hallucination detected');
            const matchIndex = allCapsMatch.index;
            if (matchIndex > 50) {
                const truncatedText = text.substring(0, matchIndex);
                const lastPeriod = Math.max(
                    truncatedText.lastIndexOf('. '),
                    truncatedText.lastIndexOf('! '),
                    truncatedText.lastIndexOf('? ')
                );
                if (lastPeriod > truncatedText.length * 0.3) {
                    const cleaned = truncatedText.substring(0, lastPeriod + 1).trim();
                    console.log(`   ✅ Truncated ALL CAPS hallucination: ${text.length} → ${cleaned.length} chars`);
                    return cleaned;
                }
            }
        }
        
        // Pattern 1: Detect abstract noun chains (hallucination signature)
        const abstractNouns = ['trust', 'faith', 'hope', 'love', 'peace', 'unity', 'growth', 'wisdom', 
                              'truth', 'virtue', 'honor', 'grace', 'mercy', 'spirit', 'soul', 'heart', 
                              'mind', 'essence', 'being', 'life', 'existence', 'harmony', 'compassion',
                              'kindness', 'empathy', 'understanding', 'connection', 'relationship'];
        
        // Count abstract nouns - more than 5 in 100 words is suspicious
        let abstractNounCount = 0;
        let firstAbstractNounIndex = -1;
        for (let i = 0; i < words.length; i++) {
            const word = words[i].toLowerCase().replace(/[^a-z]/g, '');
            if (abstractNouns.includes(word)) {
                abstractNounCount++;
                if (abstractNounCount === 3 && firstAbstractNounIndex === -1) {
                    firstAbstractNounIndex = i;
                }
            }
        }
        
        // Pattern 2: Detect word repetition in sliding window
        let repetitionStartIndex = -1;
        if (words.length > 50) {
            for (let i = 30; i < words.length - 20; i++) {
                const window = words.slice(i, i + 20);
                const uniqueWords = new Set(window.map(w => w.toLowerCase().replace(/[^a-z]/g, '')));
                const uniqueRatio = uniqueWords.size / window.length;
                
                // Less than 40% unique words = repetition
                if (uniqueRatio < 0.4) {
                    repetitionStartIndex = i;
                    console.log(`   🛑 Found repetition at word ${i}, ratio: ${(uniqueRatio * 100).toFixed(0)}%`);
                    break;
                }
            }
        }
        
        // Pattern 3: Find where sentences stop making sense
        // Look for very long sentences (>80 words without period)
        const sentences = text.split(/(?<=[.!?])\s+/);
        let longSentenceIndex = -1;
        let wordsSoFar = 0;
        
        for (let i = 0; i < sentences.length; i++) {
            const sentenceWords = sentences[i].split(/\s+/).length;
            if (sentenceWords > 80) {
                longSentenceIndex = wordsSoFar;
                console.log(`   🛑 Found runaway sentence at word ${wordsSoFar}, length: ${sentenceWords} words`);
                break;
            }
            wordsSoFar += sentenceWords;
        }
        
        // Determine where to truncate (earliest problem point)
        let truncateAt = words.length; // Default: keep all
        
        if (abstractNounCount > 5 && firstAbstractNounIndex > 30) {
            truncateAt = Math.min(truncateAt, firstAbstractNounIndex);
            console.log(`   🛑 Abstract noun chain detected (${abstractNounCount} nouns), truncating at word ${firstAbstractNounIndex}`);
                }
        
        if (repetitionStartIndex > 30) {
            truncateAt = Math.min(truncateAt, repetitionStartIndex);
        }
        
        if (longSentenceIndex > 30) {
            truncateAt = Math.min(truncateAt, longSentenceIndex);
        }
        
        // If we need to truncate
        if (truncateAt < words.length - 10) {
            // Find the end of the last complete sentence before truncation point
            const truncatedText = words.slice(0, truncateAt).join(' ');
            const lastPeriod = Math.max(
                truncatedText.lastIndexOf('. '),
                truncatedText.lastIndexOf('! '),
                truncatedText.lastIndexOf('? ')
            );
            
            if (lastPeriod > truncatedText.length * 0.3) {
                // End at last complete sentence
                const cleaned = truncatedText.substring(0, lastPeriod + 1).trim();
                console.log(`   ✅ Truncated from ${words.length} to ${cleaned.split(/\s+/).length} words`);
                return cleaned;
            } else {
                // No good sentence break - just truncate and add period
                const cleaned = words.slice(0, truncateAt).join(' ').replace(/[,;:\s]+$/, '') + '.';
                console.log(`   ✅ Truncated from ${words.length} to ${cleaned.split(/\s+/).length} words`);
                return cleaned;
            }
        }
        
        // Content looks OK, but check for excessive length
        if (words.length > 200) {
            // Cap at ~150 words for a single section body
            const sentences = text.split(/(?<=[.!?])\s+/);
            let result = '';
            let wordCount = 0;
            
            for (const sentence of sentences) {
                const sentenceWordCount = sentence.split(/\s+/).length;
                if (wordCount + sentenceWordCount > 150) break;
                result += sentence + ' ';
                wordCount += sentenceWordCount;
            }
            
            if (result.trim().length > 0) {
                console.log(`   ✅ Capped long section from ${words.length} to ${wordCount} words`);
                return result.trim();
            }
        }
        
        return text;
    }

    /**
     * Validate that FAQ section exists and add a default one if missing
     * @param {string} content - Blog content
     * @param {string} topic - Blog topic for generating relevant FAQs
     * @returns {string} - Content with validated FAQ section
     */
    validateAndEnsureFAQ(content, topic) {
        if (!content) return content;
        
        // Check if FAQ section exists - use multiple detection methods
        const faqHeadingExists = /##\s*Frequently\s*Asked\s*Questions/i.test(content) || 
                                 /##\s*FAQ/i.test(content) ||
                                 /##\s*Frequently/i.test(content);
        
        // Check for Q: and A: patterns (with or without bold markers)
        const qAndAExists = /\*?\*?Q:\s*.+/i.test(content) && /\*?\*?A:\s*.+/i.test(content);
        
        // Check for question-like patterns (What is, How does, etc.)
        const questionPatterns = /(?:What|How|Why|When|Where|Is|Can|Should)\s+(?:is|are|does|do|can|should)/i.test(content);
        
        // Count how many Q: patterns we have
        const qCount = (content.match(/\*?\*?Q:/gi) || []).length;
        
        // If we have a FAQ heading OR at least 2 Q&A pairs, FAQ exists
        const faqExists = faqHeadingExists || (qAndAExists && qCount >= 2);
        
        if (faqExists) {
            console.log(`✅ FAQ section found in blog content (${qCount} Q&A pairs detected)`);
            return content;
        }
        
        console.log('⚠️ FAQ section missing from blog content - adding default FAQs');
        
        // Generate default FAQs based on topic
        const defaultFaqs = this.generateDefaultFAQs(topic);
        
        // Append FAQ section to the end of the content
        return content + '\n\n' + defaultFaqs;
    }
    
    /**
     * Generate default FAQs based on topic
     * @param {string} topic - Blog topic
     * @returns {string} - Formatted FAQ section
     */
    /**
     * Generate topic-specific FAQs using AI when main content lacks them
     * Makes a focused API call specifically for FAQ generation
     * @param {string} topic - Blog topic
     * @param {string} model - AI model to use (defaults to gpt-4o-mini for efficiency)
     * @returns {Promise<string>} - Generated FAQ section
     */
    async generateTopicFAQs(topic, model = 'gpt-4o-mini') {
        console.log(`🤔 Generating FAQs via API for: ${topic}`);
        
        const faqPrompt = `Generate exactly 7 unique FAQs about "${topic}" for ${company.name}.

FORMAT (must follow exactly):

Q: [Specific question about ${topic}]
A: [1-2 sentence short, helpful answer mentioning ${company.name} when relevant]

Q: [Another unique question]
A: [Another concise answer]

CRITICAL RULES:
- Generate exactly 7 FAQs (for accordion-style display)
- Each question must be COMPLETELY DIFFERENT - no overlapping topics
- Questions must be specific to "${topic}", not generic
- Keep answers SHORT: 1-2 sentences maximum
- Use Q: and A: format (NOT bold, NOT **Q:**)
- One blank line between each Q&A pair
- Focus on practical, actionable information

FAQ TOPIC IDEAS (choose from these - each FAQ must cover a DIFFERENT topic):
1. Costs/pricing questions
2. Preparation/what to expect questions  
3. Timing/duration questions
4. Safety/credentials questions
5. Comparison questions (vs. alternatives)
6. Specific situation questions (elderly, children, anxiety, etc.)
7. Process/procedure questions
8. Follow-up/results questions

COMPANY INTEGRATION:
- Mention ${company.name} in 2-3 answers where it fits naturally
- Reference mobile/at-home services when relevant
- Use "our team" or "our professionals" occasionally

Generate 7 FAQs now:`;

        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                console.log('   ⚠️ OpenAI not available, using default FAQs');
                return this.generateDefaultFAQs(topic);
            }

            const response = await openai.chat.completions.create({
                model: model.includes('gpt') ? model : 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: 'You are an FAQ writer. Generate clear, helpful Q&A pairs that are specific to the topic. Each answer should be 2-3 sentences with practical information.' },
                    { role: 'user', content: faqPrompt }
                ],
                max_tokens: 1500,
                temperature: 0.7
            });
            
            const faqContent = response.choices[0].message.content;
            console.log(`   ✅ Generated ${(faqContent.match(/Q:/g) || []).length} FAQs via API`);
            return faqContent;
        } catch (error) {
            console.log(`   ⚠️ FAQ generation failed: ${error.message}, using defaults`);
            return this.generateDefaultFAQs(topic);
        }
    }

    /**
     * Generate topic-specific FAQs when the AI fails to include them
     * REWRITTEN: Generate meaningful, topic-relevant FAQs instead of generic templates
     * @param {string} topic - Blog topic
     * @returns {string} - Formatted FAQ section
     */
    generateDefaultFAQs(topic) {
        console.log(`📝 Generating topic-specific FAQs for: ${topic}`);
        
        const topicLower = topic.toLowerCase();
        const topicWords = topic.split(/\s+/).filter(w => w.length > 3);
        const mainKeyword = topicWords[topicWords.length - 1] || topic;
        
        let faqs = `## Frequently Asked Questions\n\n`;
        
        // Healthcare topics - 7 FAQs with SHORT answers (1-2 sentences each)
        if (topicLower.includes('blood') || topicLower.includes('vein') || topicLower.includes('phlebotomy') || topicLower.includes('draw')) {
            faqs += `Q: How long should I prepare before a blood draw?
A: Start hydrating 24 hours before and drink 2-3 glasses of water the morning of your appointment.

Q: What makes veins more difficult to find?
A: Dehydration, cold temperatures, and anxiety are the most common factors. Staying warm and relaxed helps.

Q: How can I make my blood draw more comfortable?
A: Stay relaxed, breathe slowly, and tell your phlebotomist about any past difficulties.

Q: What should I do if I bruise after a blood draw?
A: Apply firm pressure for 3-5 minutes and avoid heavy lifting with that arm for a few hours.

Q: Are mobile phlebotomy services reliable?
A: Yes, mobile phlebotomists are certified professionals who follow the same protocols as clinical settings.

Q: Can I eat before my blood draw?
A: It depends on your test. Check with your provider about fasting requirements.

Q: What if they can't find a vein?
A: Trained phlebotomists have techniques like warming the arm or using butterfly needles for difficult veins.`;
        }
        // Technology topics - 7 FAQs
        else if (topicLower.includes('tech') || topicLower.includes('digital') || topicLower.includes('software') || topicLower.includes('ai')) {
            faqs += `Q: How does ${mainKeyword} improve healthcare outcomes?
A: It enables faster diagnostics and data-driven decisions, leading to better treatment plans.

Q: Is ${mainKeyword} secure for patient information?
A: Yes, modern solutions are built with HIPAA compliance, encryption, and regular security audits.

Q: What training is required?
A: Most platforms offer onboarding programs with intuitive interfaces that minimize the learning curve.

Q: How does it integrate with existing systems?
A: Leading solutions connect via standard APIs and HL7/FHIR protocols for seamless data flow.

Q: What are the costs involved?
A: Costs vary by provider and scale. Request a consultation for pricing tailored to your needs.

Q: How long does implementation take?
A: Typical implementation takes 2-6 weeks depending on complexity and existing infrastructure.

Q: Is technical support available?
A: Reputable providers offer ongoing support, training, and regular software updates.`;
        }
        // General healthcare/medical topics - 7 FAQs
        else if (topicLower.includes('health') || topicLower.includes('medical') || topicLower.includes('patient') || topicLower.includes('care')) {
            faqs += `Q: How do I know if ${topic} is right for me?
A: Discuss with your primary care provider based on your specific healthcare needs and preferences.

Q: What qualifications should providers have?
A: Look for licensed professionals with proper accreditation, insurance, and positive patient reviews.

Q: How much does ${topic} typically cost?
A: Costs vary by service and location. Many providers accept insurance and offer transparent pricing.

Q: What safety measures are in place?
A: Professional services follow strict protocols including sanitation and compliance with healthcare regulations.

Q: How do I schedule an appointment?
A: Contact the provider directly by phone or through their website to book a time that works for you.

Q: What should I bring to my appointment?
A: Bring your ID, insurance card, and any relevant medical records or test orders.

Q: Can I cancel or reschedule?
A: Most providers allow cancellations with 24-48 hours notice. Check their specific policy.`;
        }
        // General/other topics - 7 FAQs
        else {
            faqs += `Q: What are the main benefits of ${topic}?
A: Key benefits include improved efficiency, better outcomes, and solutions tailored to individual needs.

Q: How do I get started?
A: Research providers in your area and schedule a consultation to discuss your requirements.

Q: What should I expect the first time?
A: Your provider will assess your needs, explain options, and create a customized plan.

Q: How do I know if I'm getting quality service?
A: Look for proper certifications, positive reviews, and clear communication from your provider.

Q: What are typical costs?
A: Costs vary based on specific services. Request a detailed estimate before committing.

Q: How long does the process take?
A: Timelines vary by complexity. Your provider can give you a realistic estimate during consultation.

Q: Who should I contact with questions?
A: Reach out directly to your provider's support team for the most accurate information.`;
        }
        
        return faqs;
    }

    // ============================================================
    // PUBLIC: Main Blog Generation Entry Point
    // Includes token estimation, retry logic, fallback chain, and word count validation
    // ============================================================
    async generateBlog(topic, keypoints = [], keywords = [], blogLength = 'medium', context = '', facts = '', model = 'gpt-4-turbo', humanize = true) {
        try {
            // Step 1: Token estimation and warning
            const tokenCheck = this.validateTokenLimit(topic, keypoints, keywords, blogLength);
            if (tokenCheck.warning) {
                console.warn(`⚠️ Token Warning: ${tokenCheck.warning}`);
            }
            console.log(`📊 Token estimate: ~${tokenCheck.totalEstimate} tokens (input: ${tokenCheck.inputTokens}, output: ${tokenCheck.outputTokens})`);
            
            // Step 2: Generate with fallback chain and retry logic
            const result = await this.generateWithFallback(
                topic, keypoints, keywords, blogLength, context, facts, model, humanize
            );
            
            // Log if fallback was used
            if (result.usedFallback) {
                console.log(`ℹ️ Note: Used fallback model ${result.model} instead of ${result.originalModel}`);
            }
            
            // Step 3: Validate word count
            const wordCountResult = this.validateWordCount(result.content, blogLength);
            
            // Return the content (word count validation is logged but doesn't block)
            return result.content;
            
        } catch (error) {
            console.error('❌ Blog generation failed:', error.message);
            throw error;
        }
    }

    // ============================================================
    // INTERNAL: Core Blog Generation Logic
    // Called by generateWithFallback - do not call directly
    // ============================================================
    async _generateBlogInternal(topic, keypoints = [], keywords = [], blogLength = 'medium', context = '', facts = '', model = 'gpt-4-turbo', humanize = true) {
            const lengthMapping = {
                'short': '500-800 words',
                'medium': '800-1200 words',
                'long': '1200-2000 words'
            };

            const wordCount = lengthMapping[blogLength] || '800-1200 words';

            // Analyze topic to get dynamic context for humanization
            const topicAnalysis = this.analyzeTopicForHumanization(topic);
            console.log(`📊 Topic analysis: category=${topicAnalysis.category}, companyContext=${topicAnalysis.companyContext}`);
            
            // Get dynamic AI parameters based on topic category
            const categoryParams = this.getHumanizationParams(topicAnalysis.category);
            const aiParams = {
                temperature: categoryParams.temperature,
                top_p: 0.92,
                frequency_penalty: categoryParams.frequency_penalty,
                presence_penalty: categoryParams.presence_penalty
            };

        // NEW: Use HTML-only prompt for direct WordPress-compatible output
        const systemPrompt = this.buildHTMLPrompt(topic, topicAnalysis);

        // Build user prompt with additional context
        const userPrompt = this.buildHTMLUserPrompt(topic, keypoints, keywords, wordCount, context, facts);

        console.log(`📝 Generating HTML blog with model: ${model}, humanize: ${humanize}, category: ${topicAnalysis.category}`);
            
            // Route to appropriate provider based on model
            const provider = this.getProviderFromModel(model);
            let blogContent;
            
            if (provider === 'anthropic') {
            blogContent = await this.generateWithClaude(model, systemPrompt, userPrompt, humanize);
            } else if (provider === 'perplexity') {
            blogContent = await this.generateWithPerplexity(model, systemPrompt, userPrompt, humanize);
            } else {
                // Default to OpenAI
                const openai = this.getOpenAIClient();
                if (!openai) {
                    throw new Error('OpenAI API key not configured');
                }
                
            // FIX: Use fixed, moderate parameters matching Claude's approach
            // Previous aggressive frequency_penalty (0.75-0.88) and presence_penalty (0.55-0.65)
            // were causing GPT to produce broken output with gibberish/word series
                const response = await openai.chat.completions.create({
                    model: model,
                    messages: [
                        {
                            role: 'system',
                            content: systemPrompt
                        },
                        {
                            role: 'user',
                        content: userPrompt
                    }
                ],
                max_tokens: 3200,           // Increased to ensure FAQs are included (was 2800)
                temperature: 0.75,          // Fixed like Claude (was dynamic 0.68-0.82)
                frequency_penalty: 0.2,     // Reduced from 0.75-0.88 (allows HTML tag repetition)
                presence_penalty: 0.1,      // Reduced from 0.55-0.65 (stays on structure)
                top_p: 0.95                 // Slightly higher for better word selection
                });

            if (!response.choices || !response.choices[0] || !response.choices[0].message) {
                throw new Error('Invalid response from OpenAI API');
            }

                blogContent = response.choices[0].message.content;
            console.log(`✅ OpenAI (${model}) blog generation successful`);
            }

        // NEW: Apply HTML validation instead of complex Markdown processing
        blogContent = this.validateHTMLOutput(blogContent, topic);
            
            return blogContent;
    }

    buildPrompt(topic, keypoints, keywords, wordCount, context, facts) {
        // Determine FAQ count and section count based on blog length
        const faqConfig = this.getFaqConfig(wordCount);
        const sectionConfig = this.getSectionConfig(wordCount);
        
        // Parse minimum word count for enforcement
        const minWordsMatch = wordCount.match(/(\d+)/);
        const minWords = minWordsMatch ? parseInt(minWordsMatch[1]) : 800;
        
        let prompt = `Write an ENGAGING, EASY-TO-READ professional blog post about "${topic}" for ${company.name}'s website.

=== CRITICAL: READER-FRIENDLY FORMAT ===
This blog must be FUN to read and EASY to scan. NO walls of text!

READABILITY REQUIREMENTS:
- Use SHORT paragraphs (2-3 sentences MAX per paragraph)
- Include BULLET LISTS for key points in EVERY section
- Add a COMPARISON TABLE if the topic involves options, types, or methods
- Use **bold** for important terms and key statistics
- Break up text with visual elements (lists, highlights, tables)
- Write conversationally - like talking to a friend who's interested in health

=== WORD COUNT ===
TARGET: ${wordCount} (minimum ${minWords} words)

=== BLOG STRUCTURE ===

1. HOOK INTRODUCTION (${sectionConfig.introWords} words):
   - Start with a surprising statistic or compelling question
   - Keep it SHORT and punchy - 2-3 short paragraphs max
   - End with a unique transition like "Here's the breakdown:" or "Let's get into it:"

2. MAIN SECTIONS (${sectionConfig.mainSections} sections):
   Each section MUST include:
   - ## Clear heading
   - 1-2 short intro paragraphs (2-3 sentences each)
   - A bullet list of key points (4-6 items)
   - Optional: A ### subsection with more details

3. COMPARISON/DATA SECTION (REQUIRED):
   Include ONE of these formats based on the topic:
   
   Option A - COMPARISON TABLE (use when comparing options, types, methods):
   | Factor | Option A | Option B | Option C |
   |--------|----------|----------|----------|
   | Cost | Low | Medium | High |
   | Time | 30 min | 1 hour | 2 hours |
   
   Option B - STATISTICS BOX (use for awareness topics):
   ### Key Statistics
   - **X%** of people experience...
   - **Y million** Americans are affected by...
   - **Z times** more likely to...
   
   Option C - QUICK TIPS BOX (use for how-to topics):
   ### Quick Tips
   - **Tip 1:** Brief actionable advice
   - **Tip 2:** Another practical tip
   - **Tip 3:** Easy win for readers

4. KEY TAKEAWAYS SECTION (REQUIRED):
   Before the FAQ, include a conclusion section with 4-6 bullet points summarizing the most important information.
   
   IMPORTANT: Use a topic-specific heading instead of generic "Bottom Line" or "Key Takeaways". Choose one based on the topic:
   - For healthcare topics: "Your Health Action Plan", "What This Means For Your Care", "Steps Toward Better Health"
   - For technology topics: "How To Get Started", "Your Next Steps", "Making It Work For You"
   - For business topics: "Putting It Into Practice", "Your Action Items", "Moving Forward"
   - For awareness topics: "What You Can Do Today", "Taking Control", "Your Path Forward"
   
   Make the heading feel like practical advice, NOT a summary. Examples:
   - ### Making Mobile Phlebotomy Work For You
   - ### Your Healthcare Technology Checklist
   - ### Taking The Next Step

5. FAQ SECTION (${faqConfig.count} questions) - MANDATORY:
   - ${faqConfig.minCount} to ${faqConfig.maxCount} unique, practical questions
   - Keep answers SHORT (2-3 sentences max)
   - Focus on questions readers actually ask

=== FORMATTING RULES ===

HEADINGS (CRITICAL - MUST BE COMPLETE):
- ## for main sections
- ### for subsections, tips boxes, key takeaways
- Each heading MUST be a COMPLETE phrase/sentence on its OWN LINE
- NEVER split a heading across multiple lines
- GOOD: "## Why Mobile Health Screening Matters"
- BAD: "## Why Mobile" (incomplete)
- BAD: "## The Game-Changing" followed by "Benefits..." on next line
- Headings should be 4-8 words, complete and descriptive
- Blank line BEFORE and AFTER each heading

BULLET LISTS (USE FREQUENTLY):
- Start with dash (-)
- Keep bullets concise (1-2 lines each)
- Use bullets for: key points, benefits, steps, tips, statistics
- Aim for 4-6 bullets per list

TABLES (USE FOR COMPARISONS):
| Header 1 | Header 2 | Header 3 |
|----------|----------|----------|
| Data | Data | Data |

EMPHASIS:
- **Bold** for key terms, statistics, important phrases
- Use bold sparingly but effectively (3-5 per section)

FAQ FORMAT:
## Frequently Asked Questions

Q: Specific practical question here?

A: Short, helpful answer in 2-3 sentences. Include actionable information.

Q: Another relevant question?

A: Concise answer with practical value.

(Include ${faqConfig.count} FAQs with SPECIFIC questions relevant to ${topic})

=== ABSOLUTELY FORBIDDEN ===
- NO hashtags (#Healthcare, etc.)
- NO emojis
- NO citation references [1][2][3]
- NO long paragraphs (max 3 sentences!)
- NO walls of text without visual breaks
- NO merging headings with content on same line
- NO boring, dry academic writing
- NO content under ${minWords} words
- NO em-dashes (—), en-dashes (–), or double hyphens (--) - write clean simple sentences instead
- Regular hyphens in compound words are OK (e.g., "well-being", "at-home", "on-site")
- NO generic conclusion headings like "Bottom Line", "Key Takeaways", or "In Conclusion"
- NO missing bullet lists - include at least ONE bullet list in the article for key benefits or features

=== WRITING STYLE ===

- Write like you're explaining to a smart friend
- Be conversational but professional
- Use "you" and "your" frequently
- Include practical, actionable advice
- Make statistics relatable (e.g., "That's 1 in 3 adults!")
- Use short sentences mixed with medium ones
- Avoid jargon - explain technical terms simply
- Mention ${company.name} naturally where relevant

`;


        if (keypoints && keypoints.length > 0) {
            prompt += `\n=== KEY POINTS TO COVER ===
Include these points throughout your content:
${keypoints.map((point, index) => `${index + 1}. ${point}`).join('\n')}

`;
        }

        if (keywords && keywords.length > 0) {
            prompt += `=== SEO KEYWORDS ===
Naturally incorporate: ${keywords.join(', ')}

`;
        }

        if (context) {
            prompt += `=== ADDITIONAL CONTEXT ===
${context}

`;
        }

        if (facts) {
            prompt += `
=== RESEARCH DATA TO INTEGRATE (CRITICAL - USE THIS!) ===

${facts}

RESEARCH INTEGRATION INSTRUCTIONS:
1. USE THE RESEARCH ABOVE - it contains current, verified information
2. Include specific statistics, percentages, and numbers from the research
3. Reference recent trends and developments mentioned in the research
4. Don't write generic content - make it specific and data-driven
5. Integrate research insights throughout ALL sections, not just introduction
6. Use research to support your claims with facts
7. If research mentions industry standards or best practices, include them
8. Make the content authoritative by citing the factual information provided

`;
        }

        prompt += `
=== EXAMPLE OF CORRECT OUTPUT FORMAT ===

## Understanding ${topic} Today

Did you know that **millions of people** are affected by this every year? If you've ever wondered about ${topic}, you're not alone.

Here's the quick breakdown:

- The basics of what this means for your health
- Practical steps you can take today
- How modern solutions make this easier than ever
- Why timing matters more than you think

## Why This Topic Matters for Your Health

Let's be honest - health topics can feel overwhelming. But understanding ${topic} doesn't have to be complicated.

**The short version:** This affects more people than you might think, and the solutions are more accessible than ever.

### Key Benefits

- **Convenience** - Get care on your terms, when and where you need it
- **Accuracy** - Professional-grade results you can trust
- **Speed** - Results faster than traditional methods
- **Comfort** - A better experience from start to finish

## How It Works: Step-by-Step

Getting started is simpler than you'd expect. Here's the process:

- **Step 1:** Schedule your appointment at a time that works for you
- **Step 2:** A certified professional comes to your location
- **Step 3:** The process takes just 15-20 minutes
- **Step 4:** Results are delivered securely to you and your doctor

### What to Expect

Most people are surprised by how easy it is. The entire experience is designed around your comfort and convenience.

## Comparison: Your Options

| Factor | Traditional Clinic | Mobile Service | At-Home Kit |
|--------|-------------------|----------------|-------------|
| Convenience | Low | High | Medium |
| Accuracy | High | High | Variable |
| Professional Support | Yes | Yes | Limited |
| Wait Time | 30-60 min | None | N/A |

## Your Path To Better Health

Here's what you can do right now:

- **Take action early:** Better outcomes start with proactive decisions
- **Choose professional services:** Reliability and expertise matter for your health
- **Prioritize convenience:** Modern healthcare should fit your life, not disrupt it
- **Invest in yourself:** Your health is your most valuable asset
- **Partner with ${company.name}:** We make quality healthcare accessible and convenient

## Frequently Asked Questions

Q: How long does the process take?

A: Most appointments take just 15-20 minutes. You can schedule at a time that fits your day.

Q: Is this covered by insurance?

A: Many services are covered by insurance or HSA/FSA. We recommend checking with your provider for specifics.

Q: What qualifications do the professionals have?

A: All our professionals are certified and trained to the highest standards. Your safety is our priority.

Q: How do I get started?

A: Simply contact ${company.name} to schedule your appointment. We'll handle the rest.

=== FINAL CHECKLIST ===
Before submitting, verify:
✓ Content is at least ${minWords} words
✓ Every section has bullet points or a table
✓ Paragraphs are SHORT (2-3 sentences max)
✓ Includes comparison table OR statistics box OR tips box
✓ Has action-oriented conclusion section with topic-specific heading (NOT "Bottom Line")
✓ FAQs have ${faqConfig.minCount}-${faqConfig.maxCount} questions with SHORT answers
✓ Uses **bold** for key terms and statistics
✓ Easy to scan and read quickly
✓ No walls of text - visual variety throughout
✓ NO em-dashes (—) or en-dashes (–) - write clean simple sentences`;

        return prompt;
    }
    
    // Generate blog content using Claude (Anthropic)
    async generateWithClaude(model, systemPrompt, userPrompt, humanize = true) {
        const anthropic = this.getAnthropicClient();
        if (!anthropic) {
            throw new Error('Claude API key not configured. Please set CLAUDE_API_KEY in your environment.');
        }
        
        console.log(`🤖 Generating with Claude model: ${model}`);
        
        try {
            // Standardized max tokens to prevent hallucination/rambling
            const maxTokens = 2800;
            
            const response = await anthropic.messages.create({
                model: model,
                max_tokens: maxTokens,
                temperature: 0.75,
                system: systemPrompt,
                messages: [
                    {
                        role: 'user',
                        content: userPrompt
                    }
                ]
            });
            
            if (!response.content || !response.content[0] || !response.content[0].text) {
                throw new Error('Invalid response from Claude API');
            }
            
            console.log('✅ Claude blog generation successful');
            // Return raw content - main generateBlog function handles validation
            return response.content[0].text;
            
        } catch (error) {
            console.error('Claude generation error:', error.message);
            throw new Error(`Claude API error: ${error.message}`);
        }
    }
    
    // Generate blog content using Perplexity
    async generateWithPerplexity(model, systemPrompt, userPrompt, humanize = true) {
        const perplexityApiKey = process.env.PERPLEXITY_API_KEY;
        if (!perplexityApiKey) {
            throw new Error('Perplexity API key not configured. Please set PERPLEXITY_API_KEY in your environment.');
        }
        
        console.log(`🔍 Generating with Perplexity model: ${model}`);
        
        try {
            const response = await axios.post('https://api.perplexity.ai/chat/completions', {
                model: model,
                messages: [
                    {
                        role: 'system',
                        content: systemPrompt
                    },
                    {
                        role: 'user',
                        content: userPrompt
                    }
                ],
                max_tokens: 2800,  // Reduced from 6000 to prevent hallucination/rambling
                temperature: humanize ? 0.8 : 0.7,
                top_p: humanize ? 0.92 : 0.9,
                frequency_penalty: 0.3
            }, {
                headers: {
                    'Authorization': `Bearer ${perplexityApiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: 180000 // 3 minute timeout for longer content generation
            });
            
            if (!response.data.choices || !response.data.choices[0] || !response.data.choices[0].message) {
                throw new Error('Invalid response from Perplexity API');
            }
            
            console.log('✅ Perplexity blog generation successful');
            // Return raw content - main generateBlog function handles validation
            return response.data.choices[0].message.content;
            
        } catch (error) {
            console.error('Perplexity generation error:', error.message);
            throw new Error(`Perplexity API error: ${error.message}`);
        }
    }

    // NEW: Two-step blog generation with research
    async generateBlogWithResearch(type, data) {
        try {
            console.log('Starting two-step blog generation:', { type, data });
            
            // Extract model and humanize settings from data
            const model = data.model || 'gpt-4-turbo';
            const humanize = data.humanize ?? true;
            
            console.log(`📝 Using AI model: ${model}, Humanize: ${humanize}`);
            
            let research;
            
            // Step 1: Research based on type
            if (type === 'custom') {
                const { topic, keypoints = [], keywords = [], blogLength = 'medium', additionalInfo = '' } = data;
                research = await researchService.researchCustomTopic(topic, keypoints, keywords, additionalInfo);
            } else if (type === 'trending') {
                const { topic, description = '', additionalInfo = '', blogLength = 'medium' } = data;
                research = await researchService.researchTrendingTopic(topic, description, additionalInfo);
            } else {
                throw new Error('Invalid blog generation type. Must be "custom" or "trending"');
            }

            console.log('Research completed, source:', research.source);
            console.log('Research topic focus:', research.content ? research.content.substring(0, 200) + '...' : 'No research content');

            // Step 2: Generate blog using research
            const formattedResearch = researchService.formatResearchForBlog(research);
            
            let blogContent;
            if (type === 'custom') {
                console.log('Generating blog for custom topic:', data.topic);
                blogContent = await this.generateBlog(
                    data.topic,
                    data.keypoints || [],
                    data.keywords || [],
                    data.blogLength || 'medium',
                    data.additionalInfo || '',
                    formattedResearch,
                    model,
                    humanize
                );
            } else if (type === 'trending') {
                console.log('Generating blog for trending topic:', data.topic, 'with description:', data.description);
                blogContent = await this.generateBlog(
                    data.topic,
                    [], // No keypoints for trending topics
                    [], // No keywords for trending topics  
                    data.blogLength || 'medium',
                    data.description + (data.additionalInfo ? ' ' + data.additionalInfo : ''),
                    formattedResearch,
                    model,
                    humanize
                );
            }

            // Log the beginning of the generated content to verify topic
            console.log('Generated blog preview (first 150 chars):', blogContent ? blogContent.substring(0, 150) + '...' : 'No content generated');

            return {
                blogContent,
                research: {
                    content: research.content,
                    citations: research.citations,
                    source: research.source
                }
            };

        } catch (error) {
            console.error('Error in generateBlogWithResearch:', error.message);
            throw error;
        }
    }

    async enhanceBlogWithSEO(blogContent, primaryKeyword, secondaryKeywords = []) {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                return blogContent;
            }

            const prompt = `Enhance the following blog post for SEO while maintaining its quality and readability:

Primary keyword: ${primaryKeyword}
Secondary keywords: ${secondaryKeywords.join(', ')}

Original blog post:
${blogContent}

Please:
1. Add meta description suggestion at the beginning
2. Optimize headings for SEO
3. Naturally incorporate keywords
4. Add internal linking suggestions
5. Ensure proper keyword density

Enhanced blog post:`;

            const response = await openai.chat.completions.create({
                model: 'gpt-4',
                messages: [
                    {
                        role: 'system',
                        content: 'You are Jessica, a healthcare professional who also knows SEO. Optimize this content while keeping it sounding human and conversational - never robotic.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                max_tokens: 3500,
                temperature: 0.8,
                top_p: 0.9,
                frequency_penalty: 0.2,
                presence_penalty: 0.3
            });

            // Apply AI artifact cleanup to SEO-enhanced content
            const enhancedContent = response.choices[0].message.content;
            return enhancedContent ? this.cleanupAIArtifacts(enhancedContent) : blogContent;

        } catch (error) {
            console.error('Error enhancing blog with SEO:', error.message);
            return blogContent;
        }
    }

    async generateBlogOutline(topic, keypoints = []) {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                throw new Error('OpenAI API key not configured');
            }

            const prompt = `Create a detailed blog post outline for "${topic}".

${keypoints.length > 0 ? `Key points to include:\n${keypoints.map(point => `- ${point}`).join('\n')}\n` : ''}

Please provide:
1. Compelling title
2. Introduction hook
3. Main sections with subsections
4. Key points for each section
5. Conclusion summary

Format as a structured outline:`;

            const response = await openai.chat.completions.create({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'You are a content strategist who creates detailed, engaging blog post outlines.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                max_tokens: 1000,
                temperature: 0.7
            });

            return response.choices[0].message.content;

        } catch (error) {
            console.error('Error generating blog outline:', error.message);
            throw error;
        }
    }
}

module.exports = new BlogService();