/**
 * Prompt Optimizer Service
 * 
 * Optimizes image prompts for specific AI models (Freepik, DALL-E, Gemini)
 * Each model responds differently to prompts, so we tailor the prompt structure
 * to get the best results from each model.
 */

class PromptOptimizerService {
    constructor() {
        // Model-specific optimization configurations
        // OPTIMIZED: Reduced suffixes to essential terms only (~50 chars)
        // Model-specific configs: shorter suffixes to maximize topic content budget
        this.modelConfigs = {
            freepik: {
                name: 'Freepik Mystic',
                strengths: ['photorealistic', 'stock-style', 'professional'],
                prefix: '',
                suffix: ', realistic, photorealistic, natural lighting. Real photograph, natural skin texture, even lighting.',
                emphasisTerms: ['realistic'],
                promptStyle: 'detailed-descriptive',
                maxLength: 500  // Increased to accommodate longer realism suffix
            },
            gemini: {
                name: 'Google Gemini',
                strengths: ['versatile', 'natural', 'action-oriented'],
                prefix: '',
                suffix: ', realistic photograph',
                emphasisTerms: ['natural', 'authentic'],
                promptStyle: 'conversational',
                maxLength: 400  // Increased from 350
            },
            dalle: {
                name: 'DALL-E 3',
                strengths: ['photorealistic', 'detailed', 'professional'],
                prefix: 'Real photograph: ',
                suffix: ', realistic, not illustration',
                emphasisTerms: ['real photograph', 'authentic'],
                promptStyle: 'photorealistic-descriptive',
                maxLength: 450  // Increased from 400
            }
        };
    }

    /**
     * Optimize prompt for a specific model
     * @param {string} basePrompt - The base prompt to optimize
     * @param {string} model - The target model (freepik, gemini, dalle)
     * @param {Object} sceneGuidance - Scene guidance from sceneTemplateService
     * @returns {string} - Optimized prompt for the model
     */
    optimizeForModel(basePrompt, model, sceneGuidance = null) {
        const config = this.modelConfigs[model] || this.modelConfigs.freepik;
        
        let optimizedPrompt = basePrompt;
        
        // Add model-specific prefix
        if (config.prefix) {
            optimizedPrompt = `${config.prefix}${optimizedPrompt}`;
        }
        
        // Inject emphasis terms naturally if not already present
        const lowerPrompt = optimizedPrompt.toLowerCase();
        const missingTerms = config.emphasisTerms.filter(term => 
            !lowerPrompt.includes(term.toLowerCase())
        );
        
        if (missingTerms.length > 0) {
            // Add only 1 emphasis term to preserve topic content budget
            const termsToAdd = missingTerms.slice(0, 1).join(', ');
            optimizedPrompt += `, ${termsToAdd}`;
        }
        
        // Add model-specific suffix
        if (config.suffix) {
            optimizedPrompt += config.suffix;
        }
        
        // Ensure prompt doesn't exceed max length
        if (optimizedPrompt.length > config.maxLength) {
            optimizedPrompt = this.trimPromptIntelligently(optimizedPrompt, config.maxLength);
        }
        
        console.log(`🎯 Prompt optimized for ${config.name} (${optimizedPrompt.length} chars)`);
        
        return optimizedPrompt;
    }

    /**
     * Build a complete prompt from scene guidance
     * @param {Object} sceneGuidance - Complete scene guidance from sceneTemplateService
     * @param {string} topic - The topic
     * @param {string} model - Target model
     * @returns {string} - Complete optimized prompt
     */
    buildPromptFromGuidance(sceneGuidance, topic, model = 'freepik') {
        const { scene, colors, platform, diversity, category } = sceneGuidance;
        
        // Build the core prompt
        let corePrompt = '';
        
        // Start with scene description
        corePrompt += scene.scene || `Professional scene related to ${topic}`;
        
        // Add subjects
        if (scene.subjects) {
            corePrompt += `. ${scene.subjects}`;
        }
        
        // Add interaction
        if (scene.interaction) {
            corePrompt += `. ${scene.interaction}`;
        }
        
        // Add diversity
        corePrompt += `. ${diversity.promptAddition}`;
        
        // Add camera guidance
        if (scene.cameraGuidance) {
            corePrompt += `. ${scene.cameraGuidance.distance}`;
        }
        
        // Add lighting from color palette
        if (colors.lighting) {
            corePrompt += `. ${colors.lighting}`;
        }
        
        // Add mood
        if (scene.mood) {
            corePrompt += `. Mood: ${scene.mood}`;
        }
        
        // Add platform-specific composition if available
        if (platform) {
            corePrompt += `. Composition: ${platform.composition}`;
        }
        
        // Optimize for the target model
        return this.optimizeForModel(corePrompt, model, sceneGuidance);
    }

    /**
     * Get the negative prompt for a model
     * @param {string} model - Target model
     * @param {Array} categoryNegatives - Category-specific negatives
     * @returns {string} - Negative prompt string
     */
    getNegativePrompt(model, categoryNegatives = []) {
        // DALL-E doesn't support negative prompts in the same way
        if (model === 'dalle') {
            return ''; // DALL-E uses the main prompt to specify what to avoid
        }
        
        // For Freepik and Gemini, build negative prompt
        return categoryNegatives.join(', ');
    }

    /**
     * Build a minimal, focused prompt for better image relevance
     * Strips away redundant terms and focuses on topic essentials
     * @param {string} topic - The topic to visualize
     * @param {string} coreVisual - Core visual concept object
     * @param {string} model - Target model (freepik, gemini, dalle)
     * @returns {string} - Minimal, focused prompt (max 200 chars for core)
     */
    buildMinimalPrompt(topic, coreVisual, model = 'freepik') {
        const config = this.modelConfigs[model] || this.modelConfigs.freepik;
        
        // Build minimal core (max 200 chars)
        let core = '';
        
        if (typeof coreVisual === 'string') {
            core = coreVisual;
        } else if (coreVisual && typeof coreVisual === 'object') {
            // Build from visual concept object
            const subject = coreVisual.subject || 'professionals';
            const action = coreVisual.action || 'in professional setting';
            core = `${subject} ${action}`;
            
            if (coreVisual.focus && core.length < 150) {
                core += `. ${coreVisual.focus}`;
            }
        } else {
            core = `Professional photograph about ${topic}`;
        }
        
        // Trim core to max 200 chars
        if (core.length > 200) {
            core = core.substring(0, 197) + '...';
        }
        
        // Add minimal model-specific quality suffix
        const minimalSuffixes = {
            freepik: ', photorealistic, natural lighting',
            gemini: ', realistic photograph',
            dalle: ', real photograph not illustration'
        };
        
        const suffix = minimalSuffixes[model] || minimalSuffixes.freepik;
        
        const minimalPrompt = core + suffix;
        console.log(`🎯 Minimal prompt built for ${model} (${minimalPrompt.length} chars)`);
        
        return minimalPrompt;
    }

    /**
     * Trim prompt intelligently to max length
     * @param {string} prompt - Prompt to trim
     * @param {number} maxLength - Maximum length
     * @returns {string} - Trimmed prompt
     */
    trimPromptIntelligently(prompt, maxLength) {
        if (prompt.length <= maxLength) return prompt;
        
        // Try to cut at a sentence boundary
        const sentences = prompt.split(/(?<=[.!?])\s+/);
        let result = '';
        
        for (const sentence of sentences) {
            if ((result + sentence).length <= maxLength - 3) {
                result += (result ? ' ' : '') + sentence;
            } else {
                break;
            }
        }
        
        // If we have meaningful content, return it
        if (result.length > maxLength * 0.5) {
            return result;
        }
        
        // Otherwise just truncate with ellipsis
        return prompt.substring(0, maxLength - 3) + '...';
    }

    /**
     * Enhance a custom description with model-specific optimizations
     * @param {string} customDescription - User's custom description
     * @param {string} model - Target model
     * @param {string} topic - Topic for context
     * @returns {string} - Enhanced prompt
     */
    enhanceCustomDescription(customDescription, model, topic) {
        const config = this.modelConfigs[model] || this.modelConfigs.freepik;
        
        // Add topic context if not present
        let enhanced = customDescription;
        if (topic && !customDescription.toLowerCase().includes(topic.toLowerCase().split(' ')[0])) {
            enhanced = `${customDescription} related to ${topic}`;
        }
        
        // Add model-specific enhancements
        return this.optimizeForModel(enhanced, model);
    }

    /**
     * Get recommended model for a topic category
     * @param {Object} categoryAnalysis - Category analysis from sceneTemplateService
     * @returns {Object} - Recommendation with reasoning
     */
    getRecommendedModel(categoryAnalysis) {
        const recommendations = {
            HEALTHCARE_SERVICE: {
                model: 'freepik',
                reason: 'Freepik Mystic excels at professional, photorealistic healthcare imagery'
            },
            AWARENESS_EVENT: {
                model: 'gemini',
                reason: 'Gemini handles community events and symbolic imagery well'
            },
            TECHNOLOGY: {
                model: 'gemini',
                reason: 'Gemini produces versatile, modern tech visuals'
            },
            BUSINESS: {
                model: 'freepik',
                reason: 'Freepik delivers professional corporate photography'
            },
            LIFESTYLE: {
                model: 'gemini',
                reason: 'Gemini creates authentic lifestyle moments'
            },
            GENERAL: {
                model: 'freepik',
                reason: 'Freepik provides reliable, professional quality for general topics'
            }
        };
        
        return recommendations[categoryAnalysis.category] || recommendations.GENERAL;
    }

    // ============================================================
    // DYNAMIC PROMPT ENHANCEMENT - Context-aware improvements
    // ============================================================

    /**
     * Enhance prompt dynamically based on topic analysis
     * Adds missing elements that make images more topic-relevant
     * @param {string} prompt - The base prompt
     * @param {Object} topicAnalysis - Analysis containing category, scene, colors, topicKeywords
     * @returns {string} - Enhanced prompt
     */
    enhancePromptDynamically(prompt, topicAnalysis) {
        const enhancements = [];
        const promptLower = prompt.toLowerCase();
        
        console.log('🔧 Dynamically enhancing prompt...');
        
        // Enhancement 1: Add subject count if missing
        if (!promptLower.match(/\d+\s*(person|people|professional|doctor|nurse)/i)) {
            const isGroup = topicAnalysis.category?.category?.match(/EVENT|AWARENESS/);
            const subjectCount = isGroup ? '3-4 people' : '2 people';
            enhancements.push(subjectCount);
            console.log(`   Added subject count: ${subjectCount}`);
        }
        
        // Enhancement 2: Add action verb if scene seems static
        if (!promptLower.match(/(engaging|discussing|examining|working|helping|caring|providing|conducting|interacting|participating|administering)/i)) {
            const action = this.inferActionFromCategory(topicAnalysis.category?.category);
            enhancements.push(action);
            console.log(`   Added action: ${action}`);
        }
        
        // Enhancement 3: Add lighting based on detected mood/colors
        if (!promptLower.includes('lighting') && !promptLower.includes('light')) {
            const lighting = topicAnalysis.colors?.lighting || 'soft natural lighting';
            enhancements.push(lighting);
            console.log(`   Added lighting: ${lighting}`);
        }
        
        // Enhancement 4: Add environment context if vague
        if (!promptLower.match(/(in a|at a|inside|outside|at the|home|office|clinic|outdoor)/i)) {
            const setting = topicAnalysis.scene?.scene || 'professional environment';
            // Extract just the core setting description (first part)
            const coreSetting = setting.split(',')[0].trim();
            enhancements.push(`in a ${coreSetting}`);
            console.log(`   Added setting: in a ${coreSetting}`);
        }
        
        // Enhancement 5: Add topic keywords if missing from prompt
        if (topicAnalysis.topicKeywords?.mustInclude) {
            const missingKeywords = topicAnalysis.topicKeywords.mustInclude.filter(
                kw => !promptLower.includes(kw.toLowerCase())
            );
            if (missingKeywords.length > 0) {
                const toAdd = missingKeywords.slice(0, 2).join(' and ');
                enhancements.push(`showing ${toAdd}`);
                console.log(`   Added topic keywords: showing ${toAdd}`);
            }
        }
        
        // Enhancement 6: Add mood if not present
        if (!promptLower.match(/(mood|atmosphere|feeling|tone)/i) && topicAnalysis.scene?.mood) {
            enhancements.push(`${topicAnalysis.scene.mood} atmosphere`);
            console.log(`   Added mood: ${topicAnalysis.scene.mood} atmosphere`);
        }
        
        // Apply enhancements
        if (enhancements.length > 0) {
            const enhancementString = enhancements.join(', ');
            console.log(`✅ Applied ${enhancements.length} enhancements`);
            return `${prompt}, ${enhancementString}`;
        }
        
        console.log('✅ Prompt already well-formed, no enhancements needed');
        return prompt;
    }

    /**
     * Infer appropriate action based on category
     * @param {string} category - The topic category
     * @returns {string} - Appropriate action phrase
     */
    inferActionFromCategory(category) {
        const actions = {
            HEALTHCARE_SERVICE: 'providing attentive healthcare',
            AWARENESS_EVENT: 'participating together in activity',
            TECHNOLOGY: 'collaborating on innovation',
            BUSINESS: 'engaged in professional discussion',
            LIFESTYLE: 'enjoying authentic moment',
            EVENT: 'actively participating',
            NATURE: 'connecting with nature',
            GENERAL: 'actively engaged in relevant activity'
        };
        return actions[category] || actions.GENERAL;
    }

    /**
     * Preserve topic keywords during optimization
     * Ensures critical topic terms aren't lost during model optimization
     * @param {string} prompt - The prompt being optimized
     * @param {Object} topicKeywords - Extracted topic keywords
     * @returns {string} - Prompt with preserved keywords
     */
    preserveTopicKeywords(prompt, topicKeywords) {
        if (!topicKeywords?.mustInclude || topicKeywords.mustInclude.length === 0) {
            return prompt;
        }
        
        const promptLower = prompt.toLowerCase();
        const missingCritical = topicKeywords.mustInclude.filter(
            kw => !promptLower.includes(kw.toLowerCase())
        );
        
        if (missingCritical.length > 0) {
            const toInject = missingCritical.slice(0, 3).join(', ');
            console.log(`🔒 Preserving critical topic keywords: ${toInject}`);
            return `${prompt}, specifically about ${toInject}`;
        }
        
        return prompt;
    }

    /**
     * Build enhanced prompt from dynamic scene guidance
     * Uses the new dynamic methods from sceneTemplateService
     * @param {Object} dynamicGuidance - Result from buildDynamicSceneGuidance
     * @param {string} topic - The original topic
     * @param {string} model - Target model
     * @returns {string} - Complete optimized prompt
     */
    buildFromDynamicGuidance(dynamicGuidance, topic, model = 'freepik') {
        const { scene, colors, platform, diversity, topicKeywords } = dynamicGuidance;
        
        // Build core prompt from dynamic scene
        let corePrompt = '';
        
        // Start with subjects and setting
        corePrompt += `${scene.subjects} in ${scene.scene}`;
        
        // Add interaction/action
        if (scene.interaction) {
            corePrompt += `, ${scene.interaction}`;
        }
        
        // Add diversity
        corePrompt += `. ${diversity.promptAddition}`;
        
        // Add props if available
        if (scene.props && scene.props.length > 0) {
            corePrompt += `. Props: ${scene.props.slice(0, 3).join(', ')}`;
        }
        
        // Add mood
        if (scene.mood) {
            corePrompt += `. ${scene.mood} mood`;
        }
        
        // Add lighting from dynamic colors
        if (colors.lighting) {
            corePrompt += `. ${colors.lighting} lighting`;
        }
        
        // Add color guidance if hex codes available
        if (colors.primary && colors.primary.startsWith('#')) {
            corePrompt += `. Color palette featuring ${colors.description || 'professional tones'}`;
        }
        
        // Add platform composition if available
        if (platform?.composition) {
            corePrompt += `. ${platform.composition}`;
        }
        
        // Enhance dynamically based on analysis
        corePrompt = this.enhancePromptDynamically(corePrompt, dynamicGuidance);
        
        // Preserve topic keywords
        corePrompt = this.preserveTopicKeywords(corePrompt, topicKeywords);
        
        // Optimize for target model
        return this.optimizeForModel(corePrompt, model, dynamicGuidance);
    }
}

module.exports = new PromptOptimizerService();

