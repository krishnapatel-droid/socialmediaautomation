/**
 * Link Manager Utility
 * 
 * Smart link selection and placeholder management for blog content.
 * Uses topic analysis to select contextually relevant internal and external links.
 */

const company = require('../config/company');

/**
 * Keyword mappings for topic categorization
 * Each category maps to relevant keywords that help identify topic relevance
 */
const CATEGORY_KEYWORDS = {
    // Internal link category keywords
    services: ['mobile phlebotomy', 'home blood', 'at-home', 'blood draw', 'phlebotomy service', 'mobile service', 'legal blood draw', 'specimen delivery', 'boston heart'],
    clinicalResearch: ['clinical trial', 'research', 'study', 'dct', 'decentralized', 'specimen collection', 'research study', 'patient retention', 'patient recruitment', 'remote monitoring', 'data management', 'virtual monitoring'],
    phlebotomyTechniques: ['venipuncture', 'needle', 'blood draw technique', 'tourniquet', 'vein', 'tube', 'butterfly needle', 'straight needle', 'phlebotomy expertise', 'blood collection'],
    patientExperience: ['fasting', 'prepare', 'after blood draw', 'bruise', 'faint', 'nervous', 'anxiety', 'first time', 'preparation', 'what to expect', 'physician appointment', 'covid test', 'home test'],
    specialPopulations: ['senior', 'elderly', 'aging', 'special needs', 'autism', 'oncology', 'cancer', 'pediatric', 'child', 'older adult', 'mobility', 'mental health elderly'],
    healthConditions: ['thyroid', 'diabetes', 'heart', 'kidney', 'cholesterol', 'dehydration', 'blood type', 'anemia', 'blood sugar', 'a1c', 'anticoagulation', 'blood thinner', 'medicare'],
    mobilePhlebotomyBenefits: ['mobile', 'home', 'convenience', 'vs lab', 'insurance', 'cost', 'benefit', 'advantage', 'scheduling', 'doorstep', 'revolution', 'game changer'],
    careerProfessional: ['career', 'job', 'salary', 'training', 'become', 'phlebotomist career', 'certification', 'earnings', 'requirements', 'traveling phlebotomist', 'ilearn', 'house call'],
    corporate: ['workplace', 'employee', 'corporate', 'screening', 'wellness program', 'company', 'office', 'employer'],
    companyInfo: ['about', 'contact', 'faq', 'partner', 'team', 'portal', 'support', 'referral', 'shop', 'news', 'event', 'hours', 'investor', 'payment'],
    technology: ['telehealth', 'ai', 'technology', 'digital', 'emr', 'portal', 'online', 'mywork', 'remote technology', 'ai ethics', 'data privacy', 'hipaa'],
    safetyQuality: ['safety', 'infection', 'sterile', 'quality', 'standards', 'protocol', 'hygiene', 'specimen management', 'legal evidence', 'forensic'],
    wellness: ['preventive', 'routine', 'checkup', 'mental health', 'wellness', 'health screening', 'annual', 'cognitive', 'movember', 'men health'],
    homeHealthcare: ['home healthcare', 'in-home', 'home care', 'home health', 'doorstep healthcare', 'healthcare experience', 'patient outcomes', 'healthcare innovation']
};

/**
 * External link category keywords for topic matching
 */
const EXTERNAL_CATEGORY_KEYWORDS = {
    government: ['clinical trial', 'fda', 'cdc', 'regulation', 'guidelines', 'public health', 'medicare', 'medicaid', 'osha', 'safety standards'],
    internationalHealth: ['who', 'world health', 'global health', 'international', 'phlebotomy guidelines', 'blood draw safety'],
    medicalAssociations: ['standards', 'certification', 'professional', 'accreditation', 'phlebotomy', 'laboratory', 'family physician', 'primary care'],
    research: ['study', 'research', 'evidence', 'medical', 'health information', 'patient education', 'peer-reviewed'],
    patientEducation: ['patient guide', 'health tips', 'wellness', 'symptoms', 'conditions explained', 'health information'],
    conditionSpecific: {
        diabetes: ['diabetes', 'blood sugar', 'glucose', 'a1c', 'diabetic'],
        heart: ['heart', 'cardiovascular', 'cholesterol', 'lipid', 'cardiac', 'stroke'],
        cancer: ['cancer', 'oncology', 'tumor', 'chemotherapy'],
        kidney: ['kidney', 'renal', 'creatinine', 'dialysis'],
        thyroid: ['thyroid', 'tsh', 'hypothyroid', 'hyperthyroid'],
        hematology: ['blood disorder', 'anemia', 'hemoglobin', 'platelet', 'clotting'],
        lung: ['lung', 'respiratory', 'pulmonary', 'asthma', 'copd'],
        arthritis: ['arthritis', 'autoimmune', 'inflammation', 'rheumatoid', 'joint']
    },
    mentalHealth: ['mental health', 'depression', 'anxiety', 'stress', 'mental illness', 'mental wellness', 'cognitive'],
    labTesting: ['lab test', 'blood test', 'specimen', 'results', 'panel', 'diagnostic', 'cbc', 'blood count']
};

/**
 * Placeholder types for semantic link markers
 */
const PLACEHOLDER_TYPES = {
    INTERNAL_SERVICE: '{{link:internal:service}}',
    INTERNAL_BLOG: '{{link:internal:blog}}',
    INTERNAL_CONTACT: '{{link:internal:contact}}',
    EXTERNAL_AUTHORITY: '{{link:external:authority}}',
    EXTERNAL_CONDITION: '{{link:external:condition}}'
};

/**
 * Link Manager Class
 * Handles smart link selection and placeholder resolution
 */
class LinkManager {
    constructor() {
        this.company = company;
    }

    /**
     * Analyze topic to determine relevant categories
     * @param {string} topic - The blog topic
     * @returns {Object} - Object with matched internal and external categories
     */
    analyzeTopic(topic) {
        const topicLower = topic.toLowerCase();
        const matchedInternal = new Set();
        const matchedExternal = new Set();
        const matchedConditions = new Set();

        // Match internal categories
        for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
            for (const keyword of keywords) {
                if (topicLower.includes(keyword)) {
                    matchedInternal.add(category);
                    break;
                }
            }
        }

        // Always include services for core links
        matchedInternal.add('services');
        matchedInternal.add('companyInfo');

        // Match external categories
        for (const [category, keywords] of Object.entries(EXTERNAL_CATEGORY_KEYWORDS)) {
            if (category === 'conditionSpecific') {
                // Handle condition-specific matching
                for (const [condition, conditionKeywords] of Object.entries(keywords)) {
                    for (const keyword of conditionKeywords) {
                        if (topicLower.includes(keyword)) {
                            matchedConditions.add(condition);
                            matchedExternal.add('conditionSpecific');
                            break;
                        }
                    }
                }
            } else if (Array.isArray(keywords)) {
                for (const keyword of keywords) {
                    if (topicLower.includes(keyword)) {
                        matchedExternal.add(category);
                        break;
                    }
                }
            }
        }

        // Always include research for credibility
        matchedExternal.add('research');

        return {
            internal: Array.from(matchedInternal),
            external: Array.from(matchedExternal),
            conditions: Array.from(matchedConditions)
        };
    }

    /**
     * Get relevant internal links based on topic analysis
     * @param {string} topic - The blog topic
     * @param {number} count - Number of links to return (default 6)
     * @returns {Array} - Array of relevant internal link objects
     */
    getInternalLinks(topic, count = 6) {
        const analysis = this.analyzeTopic(topic);
        const relevantLinks = [];
        const seenUrls = new Set();

        // Collect links from matched categories (prioritized)
        for (const category of analysis.internal) {
            const categoryLinks = this.company.internalLinks[category] || [];
            for (const link of categoryLinks) {
                if (!seenUrls.has(link.url)) {
                    seenUrls.add(link.url);
                    relevantLinks.push({
                        ...link,
                        category,
                        priority: this.calculateLinkPriority(link, topic)
                    });
                }
            }
        }

        // Sort by priority and limit
        relevantLinks.sort((a, b) => b.priority - a.priority);
        return relevantLinks.slice(0, count);
    }

    /**
     * Get relevant external links based on topic analysis
     * @param {string} topic - The blog topic
     * @param {number} count - Number of links to return (default 3)
     * @returns {Array} - Array of relevant external link objects
     */
    getExternalLinks(topic, count = 3) {
        const analysis = this.analyzeTopic(topic);
        const relevantLinks = [];
        const seenUrls = new Set();

        // Always include Mayo Clinic or MedlinePlus for general credibility
        const defaultSources = [
            this.company.externalLinks.research.find(l => l.url.includes('mayoclinic')),
            this.company.externalLinks.research.find(l => l.url.includes('medlineplus'))
        ].filter(Boolean);

        for (const source of defaultSources) {
            if (!seenUrls.has(source.url)) {
                seenUrls.add(source.url);
                relevantLinks.push({
                    ...source,
                    category: 'research',
                    priority: 10
                });
            }
        }

        // Add condition-specific links if matched
        for (const condition of analysis.conditions) {
            const conditionLink = this.company.externalLinks.conditionSpecific.find(l =>
                l.context.toLowerCase().includes(condition)
            );
            if (conditionLink && !seenUrls.has(conditionLink.url)) {
                seenUrls.add(conditionLink.url);
                relevantLinks.push({
                    ...conditionLink,
                    category: 'conditionSpecific',
                    priority: 15
                });
            }
        }

        // Add category-specific external links - score ALL links and pick best ones
        for (const category of analysis.external) {
            if (category === 'conditionSpecific') continue; // Already handled
            const categoryLinks = this.company.externalLinks[category] || [];
            
            // Score all links in this category and pick the most relevant ones
            const scoredLinks = categoryLinks
                .filter(link => !seenUrls.has(link.url))
                .map(link => ({
                    ...link,
                    category,
                    priority: this.calculateLinkPriority(link, topic)
                }))
                .sort((a, b) => b.priority - a.priority);
            
            // Take top 2 most relevant from each matched category
            for (const link of scoredLinks.slice(0, 2)) {
                seenUrls.add(link.url);
                relevantLinks.push(link);
            }
        }

        // Sort by priority and limit
        relevantLinks.sort((a, b) => b.priority - a.priority);
        return relevantLinks.slice(0, count);
    }

    /**
     * Calculate link priority based on topic relevance
     * @param {Object} link - Link object
     * @param {string} topic - Blog topic
     * @returns {number} - Priority score
     */
    calculateLinkPriority(link, topic) {
        const topicLower = topic.toLowerCase();
        const anchorLower = link.anchor.toLowerCase();
        const contextLower = link.context.toLowerCase();
        let score = 0;

        // Exact anchor match in topic
        if (topicLower.includes(anchorLower)) {
            score += 20;
        }

        // Context keywords match topic
        const contextWords = contextLower.split(/[,\s]+/);
        for (const word of contextWords) {
            if (word.length > 3 && topicLower.includes(word)) {
                score += 5;
            }
        }

        // Anchor words match topic
        const anchorWords = anchorLower.split(/\s+/);
        for (const word of anchorWords) {
            if (word.length > 3 && topicLower.includes(word)) {
                score += 3;
            }
        }

        // Blog posts get slight boost for content depth
        if (link.url.includes('/blog/')) {
            score += 2;
        }

        return score;
    }

    /**
     * Generate anchor text variations for natural insertion
     * @param {Object} link - Link object
     * @returns {Array} - Array of anchor text variations
     */
    getAnchorVariations(link) {
        const variations = [link.anchor];
        const anchorLower = link.anchor.toLowerCase();

        // Add title case variation
        const titleCase = link.anchor.split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');
        if (titleCase !== link.anchor) {
            variations.push(titleCase);
        }

        // Add "our" prefix variation for service pages
        if (!link.url.includes('/blog/')) {
            variations.push(`our ${anchorLower}`);
        }

        // Add "learn about" variation for blog posts
        if (link.url.includes('/blog/')) {
            variations.push(`learn about ${anchorLower}`);
        }

        return variations;
    }

    /**
     * Format links for AI prompt injection
     * CONSERVATIVE APPROACH: Only suggest highly relevant links, quality over quantity
     * @param {string} topic - Blog topic
     * @returns {string} - Formatted prompt string with link options
     */
    formatLinksForPrompt(topic) {
        // Get topic-relevant links (fetch more than we need, then filter by priority)
        const allInternalLinks = this.getInternalLinks(topic, 10);
        const allExternalLinks = this.getExternalLinks(topic, 5);
        
        // Filter to include links with at least minimal topic relevance (priority >= 0)
        // Priority 0+ means the link matched a category keyword; already pre-filtered by topic analysis
        // Blog URLs get +2 baseline, so most relevant blog links score at least 2
        const internalLinks = allInternalLinks.filter(l => l.priority >= 0).slice(0, 4);
        const externalLinks = allExternalLinks.filter(l => l.priority >= 0).slice(0, 2);

        let prompt = `\n\n============================================================
REQUIRED LINKS - YOU MUST USE THESE IN YOUR BLOG
============================================================

MANDATORY LINK REQUIREMENTS:
- You MUST include at least 2 internal links from the list below
- You MUST include at least 1 external authority link from the list below
- Total links: 2-3 internal + 1 external = 3-4 total links
- Place links in PARAGRAPH text only (never in headings or FAQ)
- Links must be contextually relevant and read naturally in the sentence
`;

        if (internalLinks.length > 0) {
            prompt += `\nINTERNAL LINKS - USE AT LEAST 2 OF THESE (REQUIRED):`;
            internalLinks.forEach((link, i) => {
                prompt += `\n${i + 1}. ${link.url}
   Anchor text: "${link.anchor}" - ${link.context}`;
            });
            prompt += `\n\n⚠️ You MUST use at least 2 of the above internal links in paragraph text. If you skip this, the blog will fail validation.`;
        }

        if (externalLinks.length > 0) {
            prompt += `\n\nEXTERNAL AUTHORITY LINKS - USE AT LEAST 1 (REQUIRED):`;
            externalLinks.forEach((link, i) => {
                prompt += `\n${i + 1}. ${link.url} - ${link.anchor}`;
            });
            prompt += `\n\n⚠️ You MUST use at least 1 external authority link when citing facts or medical information.`;
        }

        prompt += `\n
LINK FORMAT (use exactly this HTML format):
- Internal: <a href="URL" target="_blank" rel="noopener noreferrer">Anchor Text</a>
- External: <a href="URL" target="_blank" rel="noopener noreferrer">Source Name</a>

STRICT RULES:
- NEVER place links in headings, FAQ questions, or FAQ answers
- Each URL used only ONCE
- Links must be inside <p> paragraph tags only
- If no link feels natural, it's OK to have fewer links
`;

        return prompt;
    }

    /**
     * Resolve placeholder markers in generated content
     * Converts semantic placeholders to actual links
     * @param {string} html - HTML content with placeholders
     * @param {string} topic - Blog topic for link selection
     * @returns {string} - HTML with resolved links
     */
    resolvePlaceholders(html, topic) {
        let resolved = html;
        const internalLinks = this.getInternalLinks(topic, 8);
        const externalLinks = this.getExternalLinks(topic, 4);

        // Track used URLs to avoid duplicates
        const usedUrls = new Set();

        // Resolve internal service placeholders
        resolved = resolved.replace(/\{\{link:internal:service\}\}/gi, () => {
            const available = internalLinks.filter(l => !l.url.includes('/blog/') && !usedUrls.has(l.url));
            if (available.length > 0) {
                const link = available[0];
                usedUrls.add(link.url);
                return `<a href="${link.url}" target="_blank" rel="noopener noreferrer">${this.toTitleCase(link.anchor)}</a>`;
            }
            return '';
        });

        // Resolve internal blog placeholders
        resolved = resolved.replace(/\{\{link:internal:blog\}\}/gi, () => {
            const available = internalLinks.filter(l => l.url.includes('/blog/') && !usedUrls.has(l.url));
            if (available.length > 0) {
                const link = available[0];
                usedUrls.add(link.url);
                return `<a href="${link.url}" target="_blank" rel="noopener noreferrer">${this.toTitleCase(link.anchor)}</a>`;
            }
            return '';
        });

        // Resolve internal contact placeholders
        resolved = resolved.replace(/\{\{link:internal:contact\}\}/gi, () => {
            const contactLink = internalLinks.find(l => l.url.includes('contact'));
            if (contactLink && !usedUrls.has(contactLink.url)) {
                usedUrls.add(contactLink.url);
                return `<a href="${contactLink.url}" target="_blank" rel="noopener noreferrer">contact us</a>`;
            }
            return `<a href="${company.website}/contact-us/" target="_blank" rel="noopener noreferrer">contact us</a>`;
        });

        // Resolve external authority placeholders
        resolved = resolved.replace(/\{\{link:external:authority\}\}/gi, () => {
            const available = externalLinks.filter(l => !usedUrls.has(l.url));
            if (available.length > 0) {
                const link = available[0];
                usedUrls.add(link.url);
                return `<a href="${link.url}" target="_blank" rel="noopener">${link.anchor}</a>`;
            }
            return '';
        });

        // Resolve external condition placeholders
        resolved = resolved.replace(/\{\{link:external:condition\}\}/gi, () => {
            const conditionLinks = externalLinks.filter(l => l.category === 'conditionSpecific' && !usedUrls.has(l.url));
            if (conditionLinks.length > 0) {
                const link = conditionLinks[0];
                usedUrls.add(link.url);
                return `<a href="${link.url}" target="_blank" rel="noopener">${link.anchor}</a>`;
            }
            return '';
        });

        // Clean up any remaining unresolved placeholders
        resolved = resolved.replace(/\{\{link:[^}]+\}\}/gi, '');

        return resolved;
    }

    /**
     * Convert string to Title Case
     * @param {string} str - Input string
     * @returns {string} - Title cased string
     */
    toTitleCase(str) {
        const minorWords = ['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'by', 'of', 'in'];
        return str.split(' ')
            .map((word, index) => {
                const lowerWord = word.toLowerCase();
                if (index === 0 || !minorWords.includes(lowerWord)) {
                    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
                }
                return lowerWord;
            })
            .join(' ');
    }

    /**
     * Get a comprehensive link injection map for post-processing
     * Maps common phrases to appropriate links
     * @param {string} topic - Blog topic
     * @returns {Array} - Array of phrase-to-link mappings
     */
    getInjectionMap(topic) {
        const internalLinks = this.getInternalLinks(topic, 10);
        const injectionMap = [];

        // Create phrase patterns for each link
        for (const link of internalLinks) {
            const patterns = [];
            
            // Add anchor as pattern
            patterns.push(new RegExp(`\\b${this.escapeRegex(link.anchor)}\\b(?![^<]*<\\/a>)`, 'i'));
            
            // Add context keywords as patterns
            const contextWords = link.context.split(/[,\s]+/).filter(w => w.length > 4);
            for (const word of contextWords.slice(0, 2)) {
                patterns.push(new RegExp(`\\b${this.escapeRegex(word)}\\b(?![^<]*<\\/a>)`, 'i'));
            }

            injectionMap.push({
                link,
                patterns,
                used: false
            });
        }

        return injectionMap;
    }

    /**
     * Escape special regex characters
     * @param {string} str - String to escape
     * @returns {string} - Escaped string
     */
    escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
}

// Export singleton instance
module.exports = new LinkManager();
module.exports.LinkManager = LinkManager;
module.exports.PLACEHOLDER_TYPES = PLACEHOLDER_TYPES;
module.exports.CATEGORY_KEYWORDS = CATEGORY_KEYWORDS;
