/**
 * Image Retry Manager
 * 
 * Handles retry logic for image generation when relevance validation fails.
 * Uses modified prompts on retry attempts to improve relevance.
 */

class ImageRetryManager {
    constructor() {
        this.maxRetries = 2;  // Maximum number of retry attempts
        this.relevanceThreshold = 70;  // Minimum acceptable relevance score
    }

    /**
     * Determine if a retry should be attempted
     * @param {number} relevanceScore - Current relevance score (0-100)
     * @param {number} attemptNumber - Current attempt number (0-indexed)
     * @returns {boolean} - Whether to retry
     */
    shouldRetry(relevanceScore, attemptNumber) {
        return relevanceScore < this.relevanceThreshold && attemptNumber < this.maxRetries;
    }

    /**
     * Modify prompt for retry attempt based on validation issues
     * @param {string} originalPrompt - The original image prompt
     * @param {Array} issues - Issues identified by validation
     * @param {string} topic - The intended topic
     * @param {number} attemptNumber - Current attempt number
     * @returns {string} - Modified prompt for retry
     */
    modifyPromptForRetry(originalPrompt, issues = [], topic, attemptNumber) {
        console.log(`🔄 Modifying prompt for retry attempt ${attemptNumber + 1}...`);
        
        let modifiedPrompt = originalPrompt;

        // Strategy 1: First retry - simplify and add explicit topic
        if (attemptNumber === 0) {
            // Simplify: Remove complex descriptors, keep core
            modifiedPrompt = this.simplifyPrompt(originalPrompt);
            // Add explicit topic reference at the start
            modifiedPrompt = `About ${topic}: ${modifiedPrompt}`;
            console.log('   Strategy: Simplified prompt + explicit topic reference');
        }
        
        // Strategy 2: Second retry - completely rebuild with focus on topic
        if (attemptNumber === 1) {
            modifiedPrompt = this.rebuildPromptFromTopic(topic, issues);
            console.log('   Strategy: Rebuilt prompt focused on topic keywords');
        }

        // Add explicit avoidance for identified issues
        if (issues.length > 0 && !modifiedPrompt.toLowerCase().includes('avoid')) {
            const issuesList = issues.slice(0, 2).join(', ');
            modifiedPrompt += `. Avoid: ${issuesList}`;
        }

        console.log(`   Modified prompt (first 150 chars): ${modifiedPrompt.substring(0, 150)}...`);
        
        return modifiedPrompt;
    }

    /**
     * Simplify a complex prompt by removing redundant descriptors
     * @param {string} prompt - Original prompt
     * @returns {string} - Simplified prompt
     */
    simplifyPrompt(prompt) {
        // Remove common redundant terms
        const redundantTerms = [
            /ultra-realistic,?\s*/gi,
            /award-winning,?\s*/gi,
            /photorealistic,?\s*/gi,
            /8k resolution,?\s*/gi,
            /cinematic lighting,?\s*/gi,
            /professional photography,?\s*/gi,
            /high-end commercial,?\s*/gi,
            /trending on artstation,?\s*/gi,
            /masterpiece,?\s*/gi,
            /best quality,?\s*/gi,
            /highly detailed,?\s*/gi,
        ];

        let simplified = prompt;
        for (const pattern of redundantTerms) {
            simplified = simplified.replace(pattern, '');
        }

        // Clean up double spaces and trailing commas
        simplified = simplified.replace(/,\s*,/g, ',')
                              .replace(/\s+/g, ' ')
                              .replace(/,\s*\./g, '.')
                              .trim();

        return simplified;
    }

    /**
     * Rebuild prompt from topic when simplification isn't enough.
     * Extracts meaningful words from the topic to build a descriptive, topic-aware prompt.
     * @param {string} topic - The topic to visualize
     * @param {Array} issues - Issues from previous validation
     * @returns {string} - New topic-focused prompt
     */
    rebuildPromptFromTopic(topic, issues = []) {
        // Extract meaningful words from topic (remove stop words)
        const stopWords = new Set([
            'the', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'and', 'or', 'is', 'are',
            'how', 'what', 'why', 'your', 'our', 'with', 'by', 'at', 'from', 'as', 'this', 'that',
            'best', 'top', 'tips', 'guide', 'ways', 'things', 'about'
        ]);
        const meaningful = topic.split(/\s+/)
            .filter(w => !stopWords.has(w.toLowerCase()) && w.length > 2)
            .slice(0, 6);
        const topicEssence = meaningful.join(' ');
        
        console.log(`🔄 Rebuilding prompt from topic essence: "${topicEssence}"`);

        // Build an avoidance clause from previous validation issues
        let avoidClause = '';
        if (issues.length > 0) {
            const issuesList = issues.slice(0, 2).join(', ');
            avoidClause = ` Do not show: ${issuesList}.`;
        }

        // Build a descriptive, topic-specific prompt
        const newPrompt = `Professional realistic photograph clearly depicting ${topic}. ` +
            `Show people or subjects directly related to ${topicEssence} in an appropriate real-world setting. ` +
            `The image must be immediately recognizable as being about ${topicEssence}. ` +
            `Include concrete visual elements specific to this topic. ` +
            `Natural lighting, clean composition, photorealistic.${avoidClause}`;

        console.log(`✅ Rebuilt prompt (${newPrompt.length} chars): ${newPrompt.substring(0, 120)}...`);
        return newPrompt;
    }

    /**
     * Build retry information for response
     * @param {number} totalAttempts - Total attempts made
     * @param {Array} promptHistory - Array of prompts used
     * @param {Array} scoreHistory - Array of relevance scores
     * @param {number} finalScore - Final relevance score
     * @returns {Object} - Retry information
     */
    buildRetryInfo(totalAttempts, promptHistory = [], scoreHistory = [], finalScore) {
        return {
            attempts: totalAttempts,
            maxAttempts: this.maxRetries + 1,  // +1 for initial attempt
            retriesUsed: totalAttempts - 1,
            promptModifications: promptHistory.length > 1 ? promptHistory.slice(1) : [],
            scoreProgression: scoreHistory,
            finalScore: finalScore,
            reachedThreshold: finalScore >= this.relevanceThreshold
        };
    }

    /**
     * Get retry configuration
     * @returns {Object} - Current retry settings
     */
    getConfig() {
        return {
            maxRetries: this.maxRetries,
            relevanceThreshold: this.relevanceThreshold
        };
    }

    /**
     * Update retry configuration
     * @param {Object} config - New configuration
     */
    setConfig(config) {
        if (config.maxRetries !== undefined) {
            this.maxRetries = Math.min(Math.max(config.maxRetries, 0), 5);  // Limit 0-5
        }
        if (config.relevanceThreshold !== undefined) {
            this.relevanceThreshold = Math.min(Math.max(config.relevanceThreshold, 0), 100);
        }
    }
}

module.exports = new ImageRetryManager();
