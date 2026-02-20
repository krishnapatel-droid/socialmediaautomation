const freepikService = require('./freepikService');
const geminiImageService = require('./geminiImageService');
const dalleService = require('./dalleService');

/**
 * Image Model Selector - Auto Mode Implementation
 * 
 * Intelligently selects the best image generation model based on:
 * - Topic category (healthcare, tech, business, creative, etc.)
 * - Content requirements (photorealism, creativity, complexity)
 * - Model availability (checks if services are initialized)
 * 
 * Returns recommendation with reasoning for transparency
 */
class ImageModelSelector {
    constructor() {
        // Topic category keywords - expanded for better detection
        this.topicCategories = {
            healthcare: [
                'health', 'medical', 'doctor', 'nurse', 'hospital', 'clinic', 
                'phlebotomy', 'patient', 'treatment', 'diagnosis', 'medicine', 
                'wellness', 'therapy', 'surgery', 'pharmacy', 'healthcare',
                'blood', 'vein', 'draw', 'injection', 'vaccine', 'lab', 'test',
                'specimen', 'needle', 'iv', 'infusion', 'checkup', 'screening',
                'symptom', 'pain', 'chronic', 'disease', 'disorder', 'care',
                'phelebotomy', 'phlembotomy', 'flebotomy' // Common misspellings
            ],
            technology: [
                'tech', 'software', 'ai', 'computer', 'digital', 'app', 'cloud', 
                'data', 'cyber', 'automation', 'robot', 'innovation', 'coding', 
                'programming', 'algorithm', 'machine learning', 'artificial intelligence'
            ],
            business: [
                'business', 'corporate', 'office', 'professional', 'meeting', 
                'executive', 'startup', 'entrepreneur', 'finance', 'strategy', 
                'management', 'consulting', 'investment', 'company', 'enterprise'
            ],
            creative: [
                'art', 'design', 'creative', 'brand', 'marketing', 'advertising', 
                'campaign', 'visual', 'graphic', 'aesthetic', 'artistic', 
                'illustration', 'concept', 'branding'
            ],
            lifestyle: [
                'lifestyle', 'people', 'community', 'social', 'family', 'home', 
                'living', 'daily', 'routine', 'activity', 'personal', 'human',
                'wellness', 'fitness'
            ],
            nature: [
                'nature', 'environment', 'outdoor', 'landscape', 'wildlife', 
                'eco', 'sustainability', 'green', 'planet', 'earth', 'forest', 
                'ocean', 'mountain', 'natural'
            ],
            event: [
                'event', 'festival', 'celebration', 'conference', 'workshop', 
                'seminar', 'gathering', 'ceremony', 'party', 'convention', 
                'meetup', 'expo', 'hackathon'
            ],
            finance: [
                'finance', 'banking', 'investment', 'stock', 'cryptocurrency',
                'portfolio', 'trading', 'mortgage', 'credit', 'loan', 'insurance',
                'budget', 'savings', 'wealth', 'retirement', 'revenue', 'profit'
            ],
            education: [
                'education', 'school', 'university', 'student', 'teacher', 'learning',
                'classroom', 'curriculum', 'scholarship', 'course', 'study', 'training',
                'knowledge', 'degree', 'pedagogy'
            ],
            food: [
                'food', 'cooking', 'recipe', 'cuisine', 'culinary', 'chef', 'baking',
                'restaurant', 'nutrition', 'diet', 'meal', 'ingredient', 'gastronomy'
            ],
            travel: [
                'travel', 'tourism', 'vacation', 'destination', 'adventure', 'explore',
                'flight', 'hotel', 'resort', 'backpacking', 'itinerary', 'tour'
            ],
            pets: [
                'pet', 'dog', 'cat', 'animal', 'puppy', 'kitten', 'veterinary',
                'grooming', 'shelter', 'adoption', 'breed'
            ]
        };

        // Model capabilities and scoring weights
        this.modelCapabilities = {
            freepik: {
                strengths: ['photorealistic', 'professional', 'stock-style', 'healthcare', 'business'],
                weaknesses: ['creative', 'artistic', 'unique-concepts'],
                speed: 'medium',
                cost: 'low',
                reliability: 'very-high'
            },
            gemini: {
                strengths: ['versatile', 'natural', 'diverse-styles', 'technology', 'lifestyle'],
                weaknesses: ['consistency', 'professional-photos'],
                speed: 'slow',
                cost: 'medium',
                reliability: 'medium'
            },
            dalle: {
                strengths: ['creative', 'artistic', 'complex-concepts', 'brand-specific', 'unique'],
                weaknesses: ['photorealism', 'cost'],
                speed: 'fast',
                cost: 'high',
                reliability: 'high'
            }
        };
    }

    /**
     * Analyze topic text to determine primary category
     */
    /**
     * Normalize common healthcare term misspellings
     */
    normalizeHealthcareTerms(text) {
        if (!text) return text;
        return text
            .replace(/phelebotomy/gi, 'phlebotomy')
            .replace(/phlembotomy/gi, 'phlebotomy')
            .replace(/phlebotmy/gi, 'phlebotomy')
            .replace(/phlebotomoy/gi, 'phlebotomy')
            .replace(/phlebotamy/gi, 'phlebotomy')
            .replace(/fleabotomy/gi, 'phlebotomy')
            .replace(/flebotomy/gi, 'phlebotomy');
    }

    analyzeTopicCategory(topic) {
        // Normalize misspellings before matching
        const lowerTopic = this.normalizeHealthcareTerms(topic.toLowerCase());
        const categoryScores = {};

        // Score each category based on keyword matches
        for (const [category, keywords] of Object.entries(this.topicCategories)) {
            categoryScores[category] = keywords.filter(keyword => 
                lowerTopic.includes(keyword)
            ).length;
        }

        // Get category with highest score
        const topCategory = Object.entries(categoryScores)
            .sort((a, b) => b[1] - a[1])[0];

        return topCategory[1] > 0 ? topCategory[0] : 'general';
    }

    /**
     * Analyze content requirements from keypoints and keywords
     * IMPROVED: Better detection for healthcare and people-focused topics
     */
    analyzeContentRequirements(topic, keypoints = [], keywords = []) {
        const allText = [topic, ...keypoints, ...keywords].join(' ').toLowerCase();
        const category = this.analyzeTopicCategory(topic);
        
        // Healthcare topics almost always need photorealism and people
        const isHealthcare = category === 'healthcare';
        
        // Detect topics that inherently involve people/actions
        const actionVerbs = ['how to', 'make', 'do', 'get', 'prepare', 'help', 'treat', 'give', 'perform'];
        const hasActionVerb = actionVerbs.some(verb => allText.includes(verb));
        
        // Detect body parts/medical procedures that imply people
        const bodyMedicalTerms = ['arm', 'vein', 'blood', 'hand', 'skin', 'body', 'patient', 'draw', 'injection'];
        const hasBodyTerm = bodyMedicalTerms.some(term => allText.includes(term));

        return {
            needsPhotorealism: 
                isHealthcare ||  // Healthcare always needs realism
                allText.includes('professional') || 
                allText.includes('real') || 
                allText.includes('authentic') ||
                allText.includes('photograph') ||
                hasBodyTerm,  // Body/medical terms need realistic depiction
            needsCreativity: 
                !isHealthcare && (  // Healthcare prefers realism over creativity
                    allText.includes('creative') || 
                    allText.includes('unique') || 
                    allText.includes('innovative') ||
                    allText.includes('abstract') ||
                    allText.includes('artistic')
                ),
            needsBrandSpecific: 
                allText.includes('brand') || 
                allText.includes('company') || 
                allText.includes('specific'),
            needsComplex: 
                keypoints.length > 3 || 
                allText.split(' ').length > 15,
            needsPeopleInAction: 
                isHealthcare ||  // Healthcare always involves people
                hasActionVerb ||  // "How to" topics involve people doing things
                hasBodyTerm ||  // Body terms mean people are involved
                allText.includes('people') || 
                allText.includes('person') || 
                allText.includes('team') ||
                allText.includes('employee') ||
                allText.includes('human')
        };
    }

    /**
     * Check which models are currently available
     */
    getAvailableModels() {
        return {
            freepik: {
                available: true,  // Freepik always available (has placeholder mode)
                name: 'Freepik Mystic',
                icon: '🎨'
            },
            gemini: {
                available: geminiImageService.isAvailable(),
                name: 'Google Gemini',
                icon: '✨'
            },
            dalle: {
                available: dalleService.isAvailable(),
                name: 'DALL-E 3',
                icon: '🤖'
            }
        };
    }

    /**
     * Main selection logic - intelligently choose best model
     * 
     * @param {string} topic - The topic/title of content
     * @param {Array<string>} keypoints - Key points from content
     * @param {Array<string>} keywords - Keywords from content
     * @returns {Object} - { recommended: 'freepik'|'gemini'|'dalle', score: number, reasoning: string }
     */
    selectBestModel(topic, keypoints = [], keywords = []) {
        console.log('🤖 Auto Mode: Analyzing topic for best image model...');
        console.log('📝 Topic:', topic.substring(0, 100));

        // Step 1: Analyze topic and requirements
        const category = this.analyzeTopicCategory(topic);
        const requirements = this.analyzeContentRequirements(topic, keypoints, keywords);
        const availableModels = this.getAvailableModels();

        console.log('📊 Category:', category);
        console.log('📋 Requirements:', requirements);

        // Step 2: Initialize scores for available models only
        let modelScores = {
            freepik: 0,
            gemini: 0,
            dalle: 0
        };

        // Remove unavailable models from scoring
        for (const [model, info] of Object.entries(availableModels)) {
            if (!info.available) {
                delete modelScores[model];
                console.log(`❌ ${info.name} not available`);
            }
        }

        // If no models available, throw error
        if (Object.keys(modelScores).length === 0) {
            throw new Error('No image generation models available. Check API keys in .env');
        }

        // Step 3: Score based on topic category
        // OPTIMIZED: Adjusted scores based on actual model strengths
        const categoryPreferences = {
            healthcare: { freepik: 10, gemini: 6, dalle: 8 },  // Freepik best for professional medical photos
            technology: { freepik: 7, gemini: 9, dalle: 8 },   // Gemini good for tech imagery
            business: { freepik: 10, gemini: 6, dalle: 7 },    // Freepik best for corporate
            creative: { freepik: 5, gemini: 7, dalle: 10 },    // DALL-E best for creative
            lifestyle: { freepik: 8, gemini: 9, dalle: 7 },    // Gemini good for lifestyle
            nature: { freepik: 7, gemini: 10, dalle: 9 },      // Gemini best for nature
            event: { freepik: 8, gemini: 9, dalle: 8 },        // Gemini good for events
            finance: { freepik: 9, gemini: 7, dalle: 8 },      // Freepik best for professional finance
            education: { freepik: 8, gemini: 9, dalle: 7 },    // Gemini good for education
            food: { freepik: 8, gemini: 9, dalle: 9 },         // Gemini and DALL-E great for food
            travel: { freepik: 7, gemini: 10, dalle: 9 },      // Gemini best for scenic travel
            pets: { freepik: 8, gemini: 9, dalle: 8 },         // Gemini good for natural pet photos
            general: { freepik: 8, gemini: 7, dalle: 7 }       // Freepik default for reliability
        };

        const categoryScores = categoryPreferences[category] || categoryPreferences.general;
        for (const [model, score] of Object.entries(categoryScores)) {
            if (modelScores[model] !== undefined) {
                modelScores[model] += score;
            }
        }

        // Step 4: Adjust scores based on content requirements
        if (requirements.needsPhotorealism) {
            modelScores.freepik && (modelScores.freepik += 8);
            modelScores.dalle && (modelScores.dalle += 5);
            modelScores.gemini && (modelScores.gemini += 3);
        }

        if (requirements.needsCreativity) {
            modelScores.dalle && (modelScores.dalle += 10);
            modelScores.gemini && (modelScores.gemini += 7);
            modelScores.freepik && (modelScores.freepik += 3);
        }

        if (requirements.needsBrandSpecific) {
            modelScores.dalle && (modelScores.dalle += 8);
            modelScores.freepik && (modelScores.freepik += 6);
            modelScores.gemini && (modelScores.gemini += 5);
        }

        if (requirements.needsComplex) {
            modelScores.dalle && (modelScores.dalle += 7);
            modelScores.gemini && (modelScores.gemini += 5);
            modelScores.freepik && (modelScores.freepik += 4);
        }

        if (requirements.needsPeopleInAction) {
            modelScores.gemini && (modelScores.gemini += 8);
            modelScores.freepik && (modelScores.freepik += 7);
            modelScores.dalle && (modelScores.dalle += 6);
        }

        // Step 5: Select model with highest score
        const selectedModel = Object.entries(modelScores)
            .sort((a, b) => b[1] - a[1])[0];

        const result = {
            recommended: selectedModel[0],
            score: selectedModel[1],
            reasoning: this.generateReasoning(selectedModel[0], category, requirements),
            alternatives: Object.entries(modelScores)
                .sort((a, b) => b[1] - a[1])
                .slice(1)
                .map(([model, score]) => ({ model, score }))
        };

        console.log('✅ Auto Mode Selected:', result.recommended.toUpperCase());
        console.log('💡 Reasoning:', result.reasoning);
        console.log('📊 All Scores:', modelScores);

        return result;
    }

    /**
     * Generate human-readable reasoning for model selection
     */
    generateReasoning(model, category, requirements) {
        const reasons = [];

        if (model === 'freepik') {
            reasons.push('Freepik Mystic excels at professional, photorealistic images');
            if (category === 'healthcare' || category === 'business') {
                reasons.push(`Perfect for ${category} topics with authentic photography`);
            }
            if (requirements.needsPhotorealism) {
                reasons.push('Best photorealistic quality for this content');
            }
        } else if (model === 'gemini') {
            reasons.push('Google Gemini offers versatile, natural-looking images');
            if (category === 'technology' || category === 'lifestyle') {
                reasons.push(`Ideal for ${category} content with diverse styles`);
            }
            if (requirements.needsPeopleInAction) {
                reasons.push('Great at depicting people in dynamic scenarios');
            }
        } else if (model === 'dalle') {
            reasons.push('DALL-E 3 provides creative, artistic image generation');
            if (requirements.needsCreativity || requirements.needsComplex) {
                reasons.push('Best for complex or creative concepts');
            }
            if (requirements.needsBrandSpecific) {
                reasons.push('Superior understanding of brand-specific requirements');
            }
        }

        return reasons.join('. ');
    }

    /**
     * Track generation result for analytics and future optimization
     * @param {string} model - Model used (freepik, gemini, dalle)
     * @param {string} category - Topic category
     * @param {number} relevanceScore - Relevance score from validation (0-100)
     * @param {boolean} wasRetried - Whether the generation was retried
     */
    trackGenerationResult(model, category, relevanceScore, wasRetried = false) {
        // Initialize tracking storage if not exists
        if (!this.generationStats) {
            this.generationStats = {
                byModel: {},
                byCategory: {},
                overall: { total: 0, successful: 0, retried: 0 }
            };
        }

        // Track by model
        if (!this.generationStats.byModel[model]) {
            this.generationStats.byModel[model] = { total: 0, successful: 0, avgScore: 0, scores: [] };
        }
        this.generationStats.byModel[model].total++;
        this.generationStats.byModel[model].scores.push(relevanceScore);
        if (relevanceScore >= 70) this.generationStats.byModel[model].successful++;
        
        // Calculate running average
        const modelScores = this.generationStats.byModel[model].scores;
        this.generationStats.byModel[model].avgScore = 
            modelScores.reduce((a, b) => a + b, 0) / modelScores.length;

        // Track by category
        if (!this.generationStats.byCategory[category]) {
            this.generationStats.byCategory[category] = { total: 0, successful: 0, bestModel: null };
        }
        this.generationStats.byCategory[category].total++;
        if (relevanceScore >= 70) this.generationStats.byCategory[category].successful++;

        // Track overall
        this.generationStats.overall.total++;
        if (relevanceScore >= 70) this.generationStats.overall.successful++;
        if (wasRetried) this.generationStats.overall.retried++;

        console.log(`📊 Tracked: ${model}/${category} - Score: ${relevanceScore}, Success: ${relevanceScore >= 70}`);
    }

    /**
     * Get generation statistics
     * @returns {Object} - Statistics object
     */
    getStats() {
        return this.generationStats || { message: 'No stats collected yet' };
    }
}

// Export singleton instance
module.exports = new ImageModelSelector();

