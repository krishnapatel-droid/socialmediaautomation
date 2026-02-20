const company = require('../config/company');

/**
 * Scene Template Service
 * 
 * Provides dynamic scene templates, color palettes, and visual guidance
 * based on topic category, scenario type, and platform requirements.
 * 
 * This replaces hardcoded values with intelligent, context-aware configurations.
 */

class SceneTemplateService {
    constructor() {
        // Healthcare-specific scenarios with detailed visual mappings
        this.healthcareScenarios = {
            'blood draw': {
                keywords: ['blood draw', 'blood test', 'phlebotomy', 'venipuncture', 'blood collection', 'lab work', 'vein', 'veins'],
                scene: 'Bright clean medical office or comfortable home with natural window light',
                subjects: 'Friendly phlebotomist in professional blue scrubs smiling, relaxed patient seated comfortably',
                interaction: 'Phlebotomist warmly greeting patient before procedure, patient looking calm and at ease',
                props: ['small professional medical bag', 'clean medical supplies neatly arranged', 'glass of water for hydration'],
                setting: 'HOME_OR_CLINIC',
                mood: 'Welcoming, professional, reassuring',
                safety: 'NO needles, NO blood, NO wounds, NO marks on skin, NO puncture sites, clean healthy skin only, no medical procedures in progress'
            },
            'vaccination': {
                keywords: ['vaccine', 'vaccination', 'immunization', 'flu shot', 'shot', 'booster'],
                scene: 'Corporate wellness room or comfortable home setting',
                subjects: 'Nurse in professional attire, patient with sleeve rolled up',
                interaction: 'Nurse administering vaccine, patient looking relaxed',
                props: ['vaccine vial', 'syringe', 'band-aid', 'wellness materials'],
                setting: 'WORKPLACE_OR_HOME',
                mood: 'Reassuring, efficient, professional'
            },
            'mental health': {
                keywords: ['mental health', 'therapy', 'counseling', 'wellness', 'stress', 'anxiety', 'depression', 'mindfulness'],
                scene: 'Calming therapy office with soft lighting or peaceful outdoor garden',
                subjects: 'Supportive counselor and engaged patient in comfortable seating',
                interaction: 'Empathetic conversation with open, relaxed body language',
                props: ['comfortable armchairs', 'indoor plants', 'soft textures', 'warm lighting'],
                setting: 'THERAPY_OFFICE',
                mood: 'Peaceful, supportive, hopeful'
            },
            'diabetes care': {
                keywords: ['diabetes', 'glucose', 'blood sugar', 'a1c', 'insulin', 'diabetic'],
                scene: 'Home setting with natural light, comfortable environment',
                subjects: 'Healthcare provider and patient reviewing glucose readings',
                interaction: 'Provider explaining results, patient engaged and understanding',
                props: ['glucose meter', 'test strips', 'educational materials', 'tablet with results'],
                setting: 'HOME',
                mood: 'Educational, supportive, empowering'
            },
            'wellness check': {
                keywords: ['wellness', 'checkup', 'health screening', 'biometric', 'vital signs', 'blood pressure'],
                scene: 'Living room or corporate wellness area',
                subjects: 'Healthcare provider in professional attire with patient',
                interaction: 'Provider taking vitals, patient comfortable and engaged',
                props: ['blood pressure cuff', 'stethoscope', 'tablet for records', 'wellness materials'],
                setting: 'HOME_OR_OFFICE',
                mood: 'Professional, thorough, caring'
            },
            'drug testing': {
                keywords: ['drug test', 'drug screening', 'toxicology', 'substance testing', 'workplace testing'],
                scene: 'Professional corporate setting with privacy considerations',
                subjects: 'Professional collector and employee in business casual',
                interaction: 'Professional, discreet collection process',
                props: ['collection materials', 'privacy screen', 'professional paperwork'],
                setting: 'WORKPLACE',
                mood: 'Professional, discreet, efficient'
            },
            'telehealth': {
                keywords: ['telehealth', 'telemedicine', 'virtual visit', 'video consultation', 'remote care', 'online doctor'],
                scene: 'Home office or living room with laptop/tablet visible',
                subjects: 'Healthcare provider on screen, patient engaged in conversation',
                interaction: 'Active video consultation, note-taking, engaged expressions',
                props: ['laptop or tablet', 'comfortable seating', 'good lighting for video'],
                setting: 'HOME',
                mood: 'Connected, convenient, professional'
            },
            'corporate wellness': {
                keywords: ['corporate wellness', 'workplace health', 'employee health', 'health fair', 'onsite clinic'],
                scene: 'Modern corporate office or conference room set up for wellness event',
                subjects: 'Healthcare team serving multiple employees',
                interaction: 'Professional health screening activities, engaged participants',
                props: ['portable medical equipment', 'branded wellness materials', 'screening stations'],
                setting: 'WORKPLACE',
                mood: 'Productive, healthy, professional'
            }
        };

        // Awareness event patterns and their visual characteristics
        this.awarenessEvents = {
            'breast cancer': {
                keywords: ['breast cancer', 'pink ribbon', 'mammogram', 'breast health'],
                primaryColor: 'pink ribbons and accents',
                symbols: ['pink ribbons', 'awareness walk', 'survivor celebration'],
                tone: 'Hopeful, supportive, community-focused'
            },
            'heart health': {
                keywords: ['heart health', 'cardiovascular', 'heart disease', 'heart month'],
                primaryColor: 'red and white',
                symbols: ['red hearts', 'healthy lifestyle imagery', 'exercise'],
                tone: 'Active, health-conscious, preventive'
            },
            'mental health': {
                keywords: ['mental health awareness', 'mental wellness'],
                primaryColor: 'green ribbons and calming colors',
                symbols: ['green ribbons', 'supportive community', 'peaceful settings'],
                tone: 'Understanding, supportive, hopeful'
            },
            'autism': {
                keywords: ['autism', 'autism awareness', 'neurodiversity'],
                primaryColor: 'rainbow spectrum with gold accents',
                symbols: ['infinity symbol', 'puzzle pieces', 'inclusive community'],
                tone: 'Accepting, celebrating, inclusive'
            },
            'diabetes': {
                keywords: ['diabetes awareness', 'world diabetes day'],
                primaryColor: 'blue circles and accents',
                symbols: ['blue circle', 'healthy eating', 'active lifestyle'],
                tone: 'Educational, proactive, supportive'
            },
            'blood donor': {
                keywords: ['blood donor', 'blood donation', 'give blood', 'save lives'],
                primaryColor: 'red with white accents',
                symbols: ['blood drops', 'donation centers', 'grateful recipients'],
                tone: 'Heroic, life-saving, community'
            }
        };

        // General topic categories with visual guidance
        this.topicCategories = {
            healthcare: {
                keywords: ['health', 'medical', 'doctor', 'nurse', 'hospital', 'clinic', 'phlebotomy', 
                          'patient', 'treatment', 'diagnosis', 'medicine', 'therapy', 'pharmacy', 'healthcare'],
                defaultScene: 'Professional healthcare environment with warm, caring atmosphere',
                defaultSubjects: 'Healthcare professionals interacting with patients',
                defaultMood: 'Trustworthy, professional, compassionate'
            },
            technology: {
                keywords: ['tech', 'software', 'ai', 'computer', 'digital', 'app', 'cloud', 'data', 
                          'cyber', 'automation', 'robot', 'innovation', 'coding', 'machine learning'],
                defaultScene: 'Modern tech workspace or innovative environment',
                defaultSubjects: 'Professionals working with technology',
                defaultMood: 'Innovative, futuristic, efficient'
            },
            business: {
                keywords: ['business', 'corporate', 'office', 'professional', 'meeting', 'executive', 
                          'startup', 'entrepreneur', 'finance', 'strategy', 'management', 'consulting'],
                defaultScene: 'Modern corporate office or meeting space',
                defaultSubjects: 'Business professionals in collaborative settings',
                defaultMood: 'Professional, confident, productive'
            },
            lifestyle: {
                keywords: ['lifestyle', 'people', 'community', 'social', 'family', 'home', 'living', 
                          'daily', 'routine', 'activity', 'personal', 'fitness', 'wellness'],
                defaultScene: 'Relatable everyday environment',
                defaultSubjects: 'Real people in authentic daily situations',
                defaultMood: 'Authentic, relatable, aspirational'
            },
            nature: {
                keywords: ['nature', 'environment', 'outdoor', 'landscape', 'wildlife', 'eco', 
                          'sustainability', 'green', 'planet', 'earth', 'forest', 'ocean'],
                defaultScene: 'Beautiful natural environment',
                defaultSubjects: 'People connecting with nature',
                defaultMood: 'Peaceful, inspiring, natural'
            },
            event: {
                keywords: ['event', 'festival', 'celebration', 'conference', 'workshop', 'seminar', 
                          'gathering', 'ceremony', 'party', 'convention', 'expo', 'hackathon'],
                defaultScene: 'Event venue or gathering space',
                defaultSubjects: 'People participating in event activities',
                defaultMood: 'Energetic, celebratory, engaging'
            },
            finance: {
                keywords: ['finance', 'banking', 'investment', 'stock', 'cryptocurrency', 'portfolio',
                          'trading', 'mortgage', 'credit', 'loan', 'insurance', 'budget', 'savings',
                          'wealth', 'retirement', 'revenue', 'profit'],
                defaultScene: 'Modern financial office or personal finance setting',
                defaultSubjects: 'Financial professionals or individuals managing finances',
                defaultMood: 'Trustworthy, confident, knowledgeable'
            },
            education: {
                keywords: ['education', 'school', 'university', 'student', 'teacher', 'learning',
                          'classroom', 'curriculum', 'scholarship', 'enrollment', 'degree', 'course',
                          'study', 'training', 'knowledge', 'pedagogy'],
                defaultScene: 'Educational environment with engaged learners',
                defaultSubjects: 'Students and educators in learning settings',
                defaultMood: 'Inspiring, engaging, knowledgeable'
            },
            food: {
                keywords: ['food', 'cooking', 'recipe', 'cuisine', 'culinary', 'chef', 'baking',
                          'restaurant', 'nutrition', 'diet', 'meal', 'eating', 'ingredient',
                          'gastronomy', 'flavor', 'taste'],
                defaultScene: 'Kitchen or dining environment with fresh food',
                defaultSubjects: 'Chefs, cooks, or food enthusiasts with fresh ingredients',
                defaultMood: 'Appetizing, warm, inviting'
            },
            travel: {
                keywords: ['travel', 'tourism', 'vacation', 'destination', 'adventure', 'explore',
                          'flight', 'hotel', 'resort', 'backpacking', 'itinerary', 'trip',
                          'journey', 'tour', 'abroad'],
                defaultScene: 'Scenic travel destination or travel setting',
                defaultSubjects: 'Travelers exploring beautiful destinations',
                defaultMood: 'Adventurous, exciting, inspiring'
            },
            pets_animals: {
                keywords: ['pet', 'dog', 'cat', 'animal', 'puppy', 'kitten', 'veterinary',
                          'pet care', 'animal welfare', 'dog breed', 'cat breed', 'shelter',
                          'adoption', 'grooming'],
                defaultScene: 'Home environment or outdoor space with pets',
                defaultSubjects: 'People with their pets in natural settings',
                defaultMood: 'Loving, playful, heartwarming'
            }
        };
    }

    /**
     * Analyze topic to determine the best category and specific scenario
     * Now uses weighted scoring for better accuracy instead of first-match
     * @param {string} topic - The topic to analyze
     * @returns {Object} - Category analysis result
     */
    analyzeTopicCategory(topic) {
        // Normalize misspellings before matching
        const lowerTopic = this.normalizeHealthcareTerms(topic.toLowerCase());
        
        // First, check for specific healthcare scenarios (these need exact match)
        for (const [scenarioName, scenario] of Object.entries(this.healthcareScenarios)) {
            for (const keyword of scenario.keywords) {
                if (lowerTopic.includes(keyword)) {
                    return {
                        category: 'HEALTHCARE_SERVICE',
                        scenario: scenarioName,
                        details: scenario,
                        confidence: 'high'
                    };
                }
            }
        }
        
        // Check for awareness events (also need exact match)
        for (const [eventName, event] of Object.entries(this.awarenessEvents)) {
            for (const keyword of event.keywords) {
                if (lowerTopic.includes(keyword)) {
                    return {
                        category: 'AWARENESS_EVENT',
                        eventType: eventName,
                        details: event,
                        confidence: 'high'
                    };
                }
            }
        }
        
        // Check for awareness day patterns
        const awarenessPatterns = /world\s+\w+\s+day|national\s+\w+\s+day|international\s+\w+\s+day|\w+\s+awareness\s+(day|month|week)/i;
        if (awarenessPatterns.test(topic)) {
            return {
                category: 'AWARENESS_EVENT',
                eventType: 'general',
                details: {
                    primaryColor: 'event-appropriate vibrant colors',
                    tone: 'Celebratory, community-focused, hopeful'
                },
                confidence: 'medium'
            };
        }
        
        // Use weighted scoring for general categories (better accuracy)
        // This replaces the first-match logic with scoring-based selection
        const weightedResult = this.analyzeTopicCategoryWeighted(topic);
        
        // If weighted scoring found ANY specific category (not GENERAL), use it.
        // Even a low-confidence specific category (e.g., FINANCE for "credit score") 
        // is better than defaulting to GENERAL which produces generic imagery.
        if (weightedResult.category !== 'GENERAL' && weightedResult.score > 0) {
            // Enrich with category details if available
            const categoryDetails = this.topicCategories[weightedResult.category.toLowerCase()];
            return {
                category: weightedResult.category,
                details: categoryDetails || weightedResult.details,
                confidence: weightedResult.confidence,
                score: weightedResult.score,
                method: 'weighted'
            };
        }
        
        // Default to general
        return {
            category: 'GENERAL',
            details: {
                defaultScene: 'Professional, context-appropriate environment',
                defaultSubjects: 'Real people in authentic situations',
                defaultMood: 'Professional, authentic, engaging'
            },
            confidence: 'low'
        };
    }

    /**
     * Get scene template for a specific category/scenario
     * @param {Object} categoryAnalysis - Result from analyzeTopicCategory
     * @returns {Object} - Scene template with all visual guidance
     */
    getSceneTemplate(categoryAnalysis) {
        if (categoryAnalysis.category === 'HEALTHCARE_SERVICE' && categoryAnalysis.details) {
            const details = categoryAnalysis.details;
            return {
                scene: details.scene,
                subjects: details.subjects,
                interaction: details.interaction,
                props: details.props || [],
                setting: details.setting,
                mood: details.mood,
                cameraGuidance: this.getCameraGuidance('healthcare')
            };
        }
        
        if (categoryAnalysis.category === 'AWARENESS_EVENT') {
            return {
                scene: 'Community gathering, outdoor event, or symbolic backdrop',
                subjects: 'Diverse group of people participating together',
                interaction: 'Unified action (wearing ribbons, walking together, showing support)',
                props: categoryAnalysis.details?.symbols || ['awareness ribbons', 'event banners', 'community signs'],
                setting: 'OUTDOOR_OR_COMMUNITY',
                mood: categoryAnalysis.details?.tone || 'Hopeful, united, celebratory',
                primaryColor: categoryAnalysis.details?.primaryColor || 'event-appropriate colors',
                cameraGuidance: this.getCameraGuidance('event')
            };
        }
        
        // Default scene template
        const details = categoryAnalysis.details || {};
        return {
            scene: details.defaultScene || 'Professional environment appropriate to the topic',
            subjects: details.defaultSubjects || 'Real people in authentic situations',
            interaction: 'Natural, engaging interaction related to the topic',
            props: [],
            setting: 'CONTEXT_APPROPRIATE',
            mood: details.defaultMood || 'Professional, authentic, engaging',
            cameraGuidance: this.getCameraGuidance('general')
        };
    }

    /**
     * Get camera guidance based on category
     * Uses medium-wide shots by default to reduce anatomical issues while maintaining engagement
     */
    getCameraGuidance(categoryType) {
        const guidance = {
            healthcare: {
                distance: 'Medium-wide shot (waist-up) showing healthcare provider and patient interaction',
                angle: 'Slightly elevated, warm and inclusive framing',
                focus: 'Sharp focus on subjects with soft background blur',
                lighting: 'Soft natural light, warm indoor tones, no harsh shadows',
                poseGuidance: 'Natural relaxed poses, subjects seated or standing comfortably, hands resting naturally'
            },
            event: {
                distance: 'Medium-wide shot showing participants, or wide shot for crowds',
                angle: 'Eye-level for connection, or elevated for crowd shots',
                focus: 'Deep focus to show environment context',
                lighting: 'Bright outdoor natural light, optimistic feel',
                poseGuidance: 'Natural standing or seated poses, relaxed body language'
            },
            general: {
                distance: 'Medium-wide shot (waist-up framing) appropriate to subject matter',
                angle: 'Eye-level, engaging perspective',
                focus: 'Sharp focus on main subject',
                lighting: 'Natural, flattering light appropriate to setting',
                poseGuidance: 'Natural relaxed poses, correct body proportions, hands at sides or resting'
            }
        };
        
        return guidance[categoryType] || guidance.general;
    }

    /**
     * Get adaptive color palette based on topic category
     * @param {Object} categoryAnalysis - Result from analyzeTopicCategory
     * @param {string} topic - Original topic for context
     * @returns {Object} - Color palette configuration
     */
    getAdaptiveColorPalette(categoryAnalysis, topic = '') {
        const palettes = {
            HEALTHCARE_SERVICE: {
                primary: 'Calming healthcare blues (#3B82F6), clinical whites, trust-building teals',
                secondary: 'Warm skin tones, soft greens for comfort',
                accent: `${company.name} brand blue for subtle branding`,
                avoid: 'Harsh reds (unless blood donation context), stark clinical whites only',
                mood: 'Professional yet warm, sterile but comfortable',
                lighting: 'Soft diffused natural light, warm indoor tones'
            },
            AWARENESS_EVENT: {
                primary: categoryAnalysis.details?.primaryColor || 'Event-specific awareness colors',
                secondary: 'Celebratory, vibrant community colors',
                accent: 'White for contrast, gold for hope',
                avoid: 'Dark, gloomy colors; hospital/clinical settings',
                mood: 'Hopeful, united, celebratory',
                lighting: 'Bright outdoor natural light, optimistic'
            },
            TECHNOLOGY: {
                primary: 'Cool blues (#0EA5E9), modern teals, digital gradients',
                secondary: 'Clean whites, subtle grays',
                accent: 'Bright accent colors for innovation feel',
                avoid: 'Overly warm/organic colors, dated tech aesthetics',
                mood: 'Innovative, futuristic, clean',
                lighting: 'Modern LED lighting, screen reflections'
            },
            BUSINESS: {
                primary: 'Professional blues, confident grays, trustworthy navy',
                secondary: 'Clean whites, subtle earth tones',
                accent: 'Brand-appropriate accent colors',
                avoid: 'Casual colors, overly bright tones',
                mood: 'Professional, confident, productive',
                lighting: 'Professional office lighting with warmth'
            },
            LIFESTYLE: {
                primary: 'Natural, warm tones appropriate to activity',
                secondary: 'Earth tones, soft pastels',
                accent: 'Pop colors for energy',
                avoid: 'Overly clinical or corporate colors',
                mood: 'Authentic, relatable, aspirational',
                lighting: 'Natural daylight, warm golden hour'
            },
            NATURE: {
                primary: 'Natural greens, earth tones, sky blues',
                secondary: 'Organic browns, natural stone colors',
                accent: 'Vibrant natural flower colors',
                avoid: 'Artificial neon colors, harsh industrial tones',
                mood: 'Peaceful, inspiring, natural',
                lighting: 'Natural outdoor light, golden hour'
            },
            EVENT: {
                primary: 'Energetic, celebratory colors',
                secondary: 'Event-theme appropriate colors',
                accent: 'Bright, attention-grabbing accents',
                avoid: 'Dull, muted colors',
                mood: 'Energetic, celebratory, engaging',
                lighting: 'Event lighting, stage lights, natural daylight'
            },
            FINANCE: {
                primary: 'Trust-building dark blues (#1E3A5F), gold accents',
                secondary: 'Clean whites, professional grays',
                accent: 'Gold or green for growth/money associations',
                avoid: 'Bright flashy colors, red (signals loss)',
                mood: 'Trustworthy, stable, knowledgeable',
                lighting: 'Professional indoor lighting, clean and bright'
            },
            EDUCATION: {
                primary: 'Scholarly blues, warm wood tones, fresh greens',
                secondary: 'Clean whites, warm neutrals',
                accent: 'Bright colors for engagement and creativity',
                avoid: 'Dull, institutional colors',
                mood: 'Inspiring, engaging, intellectual',
                lighting: 'Bright classroom lighting, natural window light'
            },
            FOOD: {
                primary: 'Warm appetizing reds, oranges, golden yellows',
                secondary: 'Fresh greens, clean whites',
                accent: 'Rich browns, deep reds for warmth',
                avoid: 'Blue (suppresses appetite), dull grays',
                mood: 'Appetizing, warm, inviting',
                lighting: 'Warm natural light, golden tones, overhead for food'
            },
            TRAVEL: {
                primary: 'Sky blues, sunset oranges, ocean teals',
                secondary: 'Warm golden sand tones, lush greens',
                accent: 'Vibrant destination-specific colors',
                avoid: 'Dull, monochrome palettes',
                mood: 'Adventurous, exciting, wanderlust',
                lighting: 'Golden hour, bright natural daylight'
            },
            PETS_ANIMALS: {
                primary: 'Warm browns, natural greens, soft blues',
                secondary: 'Earthy tones, soft pastels',
                accent: 'Playful bright colors for energy',
                avoid: 'Clinical colors, harsh lighting',
                mood: 'Loving, playful, heartwarming',
                lighting: 'Warm natural light, outdoor daylight'
            },
            GENERAL: {
                primary: 'Context-appropriate professional colors',
                secondary: 'Natural, warm skin tones',
                accent: 'Brand-appropriate accents',
                avoid: 'Clashing colors, overly saturated tones',
                mood: 'Professional, authentic, engaging',
                lighting: 'Natural, flattering light'
            }
        };
        
        return palettes[categoryAnalysis.category] || palettes.GENERAL;
    }

    /**
     * Get platform-specific composition and emotional tone
     * @param {string} platform - Social media platform
     * @returns {Object} - Platform-specific guidance
     */
    getPlatformGuidance(platform) {
        const platformGuidance = {
            twitter: {
                composition: 'Tight close-up or punchy action shot',
                cameraDistance: 'Close-up to medium',
                peopleCount: '1-2 people maximum',
                perspective: 'Dynamic angle, tilted horizon for energy',
                emotion: 'Bold, attention-grabbing, newsy',
                engagement: 'Quick impact, retweet-worthy',
                aspectRatio: '16:9 or 1:1'
            },
            facebook: {
                composition: 'Wide inclusive shot or storytelling scene',
                cameraDistance: 'Medium to wide',
                peopleCount: '3-5 people interacting',
                perspective: 'Eye-level, warm and welcoming',
                emotion: 'Community warmth, family-friendly',
                engagement: 'Comment-worthy, shareable story',
                aspectRatio: '1:1 or 4:5'
            },
            instagram: {
                composition: 'Aesthetic rule-of-thirds, lifestyle angle',
                cameraDistance: 'Medium shot with context',
                peopleCount: '1-3 people in lifestyle context',
                perspective: 'Slightly elevated or artistic flat-lay',
                emotion: 'Aspirational, visually stunning',
                engagement: 'Scroll-stopping, save-worthy',
                aspectRatio: '1:1 or 4:5'
            },
            linkedin: {
                composition: 'Professional portrait or collaboration scene',
                cameraDistance: 'Medium shot with environmental context',
                peopleCount: '2-4 professionals',
                perspective: 'Straight-on confident framing',
                emotion: 'Professional confidence, thought leadership',
                engagement: 'Credibility-building, industry insight',
                aspectRatio: '1:1 or 16:9'
            }
        };
        
        return platformGuidance[platform?.toLowerCase()] || platformGuidance.instagram;
    }

    /**
     * Get diversity and inclusion guidance
     * @returns {Object} - Diversity guidance for prompts
     */
    getDiversityGuidance() {
        return {
            ethnicDiversity: 'Naturally diverse group representing different ethnic backgrounds',
            ageRange: 'Mix of ages appropriate to context (25-55 for corporate, broader for community)',
            genderBalance: 'Balanced gender representation',
            promptAddition: 'diverse group of real people from different backgrounds, natural mix of ages and genders, authentic representation'
        };
    }

    /**
     * Get category-specific negative prompts
     * @param {Object} categoryAnalysis - Category analysis result
     * @returns {Array} - Array of things to avoid
     */
    getCategoryNegatives(categoryAnalysis) {
        const baseNegatives = [
            // Universal safety - applies to ALL topics
            'handcuffs', 'restraints', 'bound', 'tied up', 'shackles', 'chains on person',
            'crying child', 'distressed child', 'scared child', 'frightened child',
            'contorted body', 'twisted body', 'bent backwards', 'unnatural body position',
            'head tilted wrong', 'neck twisted', 'broken pose', 'impossible body angle',
            'violence', 'weapon', 'gun', 'knife', 'fighting', 'aggressive', 'threatening',
            'horror', 'creepy', 'inappropriate', 'suggestive',
            // Quality and anatomy
            'text', 'words', 'letters', 'numbers', 'logos', 'watermarks', 'signatures',
            'extra fingers', 'deformed hands', 'missing fingers', 'bad anatomy',
            'distorted faces', 'disfigured', 'mutation', 'extra limbs',
            'blurry', 'low resolution', 'pixelated', 'grainy', 'low quality',
            'cartoon', 'anime', '3d render', 'illustration', 'drawing', 'painting',
            'stock photo poses', 'fake smiles', 'exaggerated expressions'
        ];
        
        const categorySpecificNegatives = {
            HEALTHCARE_SERVICE: [
                'scary medical equipment', 'blood visible', 'needles prominently shown',
                'hospital gown', 'IV drips visible', 'surgical masks unless appropriate',
                'cold clinical environment', 'patient discomfort', 'pain expressions',
                'medical emergencies', 'ambulance', 'emergency room'
            ],
            AWARENESS_EVENT: [
                'sad expressions', 'crying', 'hospital settings', 'medical equipment',
                'individual suffering', 'dark gloomy settings', 'empty spaces'
            ],
            BUSINESS: [
                'casual inappropriate dress', 'messy backgrounds', 'outdated technology',
                'empty offices', 'stressed expressions'
            ],
            TECHNOLOGY: [
                'outdated computers', 'messy cables', 'dark server rooms only',
                'confused expressions'
            ]
        };
        
        const categoryNegatives = categorySpecificNegatives[categoryAnalysis.category] || [];
        return [...baseNegatives, ...categoryNegatives];
    }

    /**
     * Build complete scene guidance for image generation
     * @param {string} topic - The topic
     * @param {string} platform - Target platform
     * @param {Array} keypoints - User keypoints
     * @param {Array} keywords - User keywords
     * @returns {Object} - Complete scene guidance
     */
    buildCompleteSceneGuidance(topic, platform = 'instagram', keypoints = [], keywords = []) {
        const categoryAnalysis = this.analyzeTopicCategory(topic);
        const sceneTemplate = this.getSceneTemplate(categoryAnalysis);
        const colorPalette = this.getAdaptiveColorPalette(categoryAnalysis, topic);
        const platformGuidance = this.getPlatformGuidance(platform);
        const diversityGuidance = this.getDiversityGuidance();
        const negatives = this.getCategoryNegatives(categoryAnalysis);
        
        return {
            category: categoryAnalysis,
            scene: sceneTemplate,
            colors: colorPalette,
            platform: platformGuidance,
            diversity: diversityGuidance,
            negatives: negatives,
            mandatoryElements: this.buildMandatoryElements(keypoints, keywords, sceneTemplate.props)
        };
    }

    /**
     * Build mandatory elements section for prompts
     */
    buildMandatoryElements(keypoints, keywords, sceneProps) {
        const elements = [];
        
        if (sceneProps && sceneProps.length > 0) {
            elements.push(`Scene props: ${sceneProps.join(', ')}`);
        }
        
        if (keypoints && keypoints.length > 0) {
            keypoints.forEach(kp => {
                elements.push(`MUST show: ${kp}`);
            });
        }
        
        if (keywords && keywords.length > 0) {
            elements.push(`Include elements related to: ${keywords.join(', ')}`);
        }
        
        return elements;
    }

    // ============================================================
    // DYNAMIC TOPIC ANALYSIS - Extract core terms from any topic
    // ============================================================
    
    /**
     * Extract core topic keywords that MUST appear in the image
     * @param {string} topic - The topic to analyze
     * @returns {Object} - Extracted subjects, actions, and must-include terms
     */
    extractTopicKeywords(topic) {
        const words = topic.toLowerCase().split(/\s+/);
        
        // Remove stop words
        const stopWords = ['the', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'and', 'or', 'is', 'are', 'how', 'what', 'why', 'your', 'our', 'their', 'with', 'by', 'at', 'from', 'as', 'its', 'this', 'that', 'these', 'those', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can'];
        const meaningful = words.filter(w => !stopWords.includes(w) && w.length > 2);
        
        // Subject patterns - people/entities that should appear in image
        const subjectPatterns = {
            'health': 'healthcare professional',
            'doctor': 'doctor',
            'nurse': 'nurse',
            'patient': 'patient',
            'employee': 'employees',
            'worker': 'workers',
            'senior': 'elderly person',
            'elder': 'elderly person',
            'child': 'child',
            'pediatric': 'child with parent',
            'team': 'team of professionals',
            'family': 'family members',
            'community': 'community members',
            'corporate': 'business professionals',
            'employer': 'employer and employees'
        };
        
        // Action patterns - what should be happening in the image
        const actionPatterns = {
            'screening': 'conducting health screening',
            'testing': 'performing testing',
            'vaccination': 'administering vaccination',
            'wellness': 'providing wellness care',
            'care': 'providing care',
            'support': 'offering support',
            'awareness': 'participating in awareness activity',
            'training': 'participating in training',
            'education': 'engaged in learning',
            'prevention': 'demonstrating prevention',
            'treatment': 'providing treatment',
            'mobile': 'providing mobile services',
            'onsite': 'providing onsite services',
            'home': 'at home setting'
        };
        
        // Find matching subjects
        const subjects = [];
        for (const word of meaningful) {
            for (const [pattern, subject] of Object.entries(subjectPatterns)) {
                if (word.includes(pattern)) {
                    subjects.push(subject);
                }
            }
        }
        
        // Find matching actions
        const actions = [];
        for (const word of meaningful) {
            for (const [pattern, action] of Object.entries(actionPatterns)) {
                if (word.includes(pattern)) {
                    actions.push(action);
                }
            }
        }
        
        // Extract topic essence (first 4-5 meaningful words)
        const essence = meaningful.slice(0, 5);
        
        // Build must-include list (unique, limited to 5)
        const mustInclude = [...new Set([...subjects, ...actions])].slice(0, 5);
        
        return {
            subjects: subjects.length > 0 ? subjects : ['professional'],
            actions: actions.length > 0 ? actions : ['engaged in activity'],
            essence: essence,
            mustInclude: mustInclude.length > 0 ? mustInclude : essence.slice(0, 3),
            originalTopic: topic
        };
    }

    // ============================================================
    // DYNAMIC SCENE BUILDING - Generate scene from topic context
    // ============================================================
    
    /**
     * Build scene dynamically from topic analysis (replaces hardcoded templates)
     * @param {string} topic - The topic
     * @param {Object} topicKeywords - Result from extractTopicKeywords
     * @returns {Object} - Dynamic scene configuration
     */
    buildDynamicScene(topic, topicKeywords = null) {
        const keywords = topicKeywords || this.extractTopicKeywords(topic);
        const lowerTopic = topic.toLowerCase();
        
        return {
            scene: this.inferSetting(lowerTopic),
            subjects: this.inferSubjects(lowerTopic, keywords),
            interaction: this.inferInteraction(lowerTopic, keywords),
            props: this.inferProps(keywords.actions, topic),
            mood: this.inferMood(lowerTopic),
            setting: this.inferSettingType(lowerTopic),
            cameraGuidance: this.getCameraGuidance(this.inferCameraType(lowerTopic))
        };
    }
    
    /**
     * Infer appropriate setting from topic context
     */
    inferSetting(topic) {
        // CONDITION-SPECIFIC settings take priority - these override generic "blood/test" matches
        // Hydration / Dehydration
        if (topic.match(/dehydrat|hydrat/))
            return 'bright kitchen or wellness space with water glasses and fresh fruits, clean and refreshing atmosphere';
        
        // Diabetes / Blood sugar
        if (topic.match(/diabetes|glucose|blood sugar|a1c|insulin/))
            return 'bright modern kitchen or living room with healthy food and wellness items';
        
        // Heart / Cardiovascular
        if (topic.match(/heart|cardio|cholesterol|lipid/))
            return 'bright outdoor park or home environment with active healthy lifestyle feel';
        
        // Nutrition / Vitamin / Deficiency
        if (topic.match(/vitamin|nutrient|deficien|nutrition|anemia|iron/))
            return 'bright kitchen with colorful fresh fruits, vegetables, and nutritious food';
        
        // Sleep / Fatigue
        if (topic.match(/sleep|insomnia|fatigue|tired/))
            return 'peaceful bedroom or calming home environment with restful atmosphere';
        
        // Stress / Mental health
        if (topic.match(/stress|cortisol|anxiety|mental health/))
            return 'calming natural environment or peaceful home setting with relaxing atmosphere';
        
        // Pregnancy / Prenatal
        if (topic.match(/pregnan|prenatal|fertility|maternal/))
            return 'comfortable bright nursery or cozy home setting with warm atmosphere';
        
        // Weight / Metabolism
        if (topic.match(/weight|metabol|obesity|bmi/))
            return 'bright gym or kitchen with healthy food and active lifestyle setting';
        
        // Home/comfort settings
        if (topic.match(/home|house|living|comfort|family|mobile|onsite|convenient/)) 
            return 'comfortable home environment with warm natural light streaming through windows';
        
        // Corporate/office settings
        if (topic.match(/office|corporate|business|workplace|employee|employer|company/)) 
            return 'modern corporate office space with professional atmosphere and natural lighting';
        
        // Outdoor/community settings
        if (topic.match(/outdoor|nature|park|community|walk|run|event|awareness|campaign/)) 
            return 'outdoor community setting with natural surroundings and open space';
        
        // Medical/clinical settings
        if (topic.match(/clinic|hospital|medical|facility|emergency/)) 
            return 'clean, modern medical facility with calming atmosphere';
        
        // Educational settings
        if (topic.match(/school|education|student|learn|classroom|training|workshop/)) 
            return 'educational environment with engaged learners and professional setting';
        
        // Wellness/spa settings
        if (topic.match(/wellness|spa|relaxation|therapy|mental health/)) 
            return 'calming wellness environment with soft lighting and peaceful atmosphere';
        
        // Finance/banking settings
        if (topic.match(/finance|banking|invest|stock|credit|loan|mortgage|budget/)) 
            return 'modern financial office or personal home office with financial documents and screens';
        
        // Food/cooking settings
        if (topic.match(/food|cooking|recipe|cuisine|chef|baking|restaurant|kitchen|meal/)) 
            return 'bright well-equipped kitchen with fresh ingredients and cooking surfaces';
        
        // Travel settings
        if (topic.match(/travel|tourism|vacation|destination|adventure|explore|hotel|resort/)) 
            return 'scenic travel destination with beautiful natural or cultural backdrop';
        
        // Pet/animal settings
        if (topic.match(/pet|dog|cat|animal|puppy|kitten|veterinary/)) 
            return 'comfortable home environment or outdoor park with pets and their owners';
        
        // Education settings (expanded)
        if (topic.match(/university|college|campus|lecture|professor|academic/)) 
            return 'modern university campus or lecture hall with students';
        
        // Default: professional context from topic
        const topicEssence = topic.split(' ').slice(0, 4).join(' ');
        return `professional setting appropriate for ${topicEssence}`;
    }
    
    /**
     * Infer appropriate subjects based on topic
     */
    inferSubjects(topic, keywords) {
        // IMPORTANT: Check for condition-specific topics FIRST before anything else.
        // If the topic mentions a specific condition/subject (dehydration, diabetes, heart health, etc.),
        // the condition should drive the imagery, not generic healthcare keywords.
        const conditionSubjects = this.inferConditionSubject(topic);
        if (conditionSubjects) {
            return conditionSubjects;
        }
        
        // Check for specific subject types in keywords (only if no condition detected)
        if (keywords.subjects.length > 0 && keywords.subjects[0] !== 'professional') {
            return keywords.subjects.slice(0, 2).join(' with ');
        }
        
        // Age-specific subjects
        if (topic.match(/elder|senior|aging|retire|geriatric/)) 
            return 'healthcare professional with elderly patient in comfortable setting';
        
        if (topic.match(/child|pediatric|kid|youth|teen|infant|baby/)) 
            return 'healthcare professional with child and attentive parent';
        
        // Group subjects
        if (topic.match(/team|group|community|together|collective|employees/)) 
            return 'diverse group of 3-4 people collaborating together';
        
        // Healthcare subjects - only match if no condition was already detected
        if (topic.match(/doctor|physician|medical/)) 
            return 'doctor in professional attire with engaged patient';
        
        if (topic.match(/nurse|nursing/)) 
            return 'nurse in scrubs providing attentive care to patient';
        
        if (topic.match(/phlebotom|blood draw|blood test/)) 
            return 'phlebotomist in blue scrubs with relaxed patient';
        
        // Business subjects
        if (topic.match(/business|executive|professional|corporate|employer/)) 
            return 'business professionals in smart attire having discussion';
        
        // Default
        return 'diverse professionals engaged in relevant activity';
    }
    
    /**
     * Detect if the topic is about a specific condition/subject that should drive imagery
     * instead of defaulting to generic healthcare visuals.
     * Returns a subject string if a condition is detected, null otherwise.
     */
    inferConditionSubject(topic) {
        // Map of condition keywords to topic-relevant subject descriptions
        // These take priority over generic "blood test" / "phlebotomist" imagery
        const conditionMap = [
            // Hydration / Dehydration
            { pattern: /dehydrat|hydrat/, subject: 'person drinking water with clear glass of water and fresh fruits, wellness and hydration theme' },
            // Diabetes
            { pattern: /diabetes|glucose|blood sugar|a1c|insulin/, subject: 'person with glucose monitor and healthy food, diabetes management theme' },
            // Heart / Cardiovascular
            { pattern: /heart|cardio|cholesterol|lipid/, subject: 'person with heart health imagery, healthy lifestyle with exercise or heart-healthy food' },
            // Thyroid
            { pattern: /thyroid|tsh|hypothyroid|hyperthyroid/, subject: 'person touching neck area gently, thyroid health awareness theme' },
            // Kidney
            { pattern: /kidney|renal|creatinine/, subject: 'person with healthy lifestyle imagery, kidney health awareness with water and healthy food' },
            // Liver
            { pattern: /liver|hepat/, subject: 'person with healthy lifestyle imagery, liver health and wellness theme' },
            // Anemia / Iron
            { pattern: /anemia|iron deficiency|hemoglobin|ferritin/, subject: 'person with iron-rich foods like spinach and red meat, energy and vitality theme' },
            // Cancer
            { pattern: /cancer|oncolog|tumor/, subject: 'hopeful person with awareness ribbon, support and strength theme' },
            // Allergy / Immune
            { pattern: /allerg|immune|autoimmune|inflammation/, subject: 'person in nature or clean environment, immune health and wellness theme' },
            // Vitamin / Nutrition / Deficiency
            { pattern: /vitamin|nutrient|deficien|nutrition/, subject: 'person with colorful fresh fruits and vegetables, nutrition and wellness theme' },
            // Pregnancy / Prenatal
            { pattern: /pregnan|prenatal|fertility|maternal/, subject: 'expectant parent in comfortable setting, prenatal health and care theme' },
            // Stress / Cortisol
            { pattern: /stress|cortisol|anxiety|mental/, subject: 'person in calm relaxed setting, mental wellness and stress management theme' },
            // Infection / STD / STI
            { pattern: /infect|std|sti|hiv|hepatitis/, subject: 'healthcare professional in conversation with patient, health awareness and testing theme' },
            // Weight / Metabolism
            { pattern: /weight|metabol|obesity|bmi/, subject: 'person with healthy food and active lifestyle, weight management and wellness theme' },
            // Sleep
            { pattern: /sleep|insomnia|fatigue|tired/, subject: 'person in peaceful bedroom or restful setting, sleep health and wellness theme' },
            // Bone / Osteoporosis
            { pattern: /bone|osteopor|calcium/, subject: 'active person with calcium-rich foods, bone health and strength theme' },
            // Prostate
            { pattern: /prostat|psa/, subject: 'middle-aged man in confident healthy setting, prostate health awareness theme' },
            // Credit / Finance (non-medical)
            { pattern: /credit|financ|invest|stock|loan|mortgage|budget|saving/, subject: 'person reviewing financial documents or using laptop with financial charts' },
            // Technology
            { pattern: /technolog|software|coding|programm|ai\b|machine learn|cyber/, subject: 'tech professional with modern devices and screens showing technology' },
            // Interior design / Home
            { pattern: /interior|design|decorat|renovati|furniture/, subject: 'beautifully designed modern interior space with stylish furniture' },
            // Fitness / Exercise
            { pattern: /fitness|exercise|workout|gym|yoga|running/, subject: 'person actively exercising in gym or outdoor setting, fitness and energy theme' },
            // Cooking / Recipe
            { pattern: /cook|recipe|cuisine|baking|chef/, subject: 'person cooking in well-equipped kitchen with fresh ingredients' },
            // Travel
            { pattern: /travel|tourism|vacation|destination/, subject: 'traveler at scenic destination with beautiful backdrop' },
            // Education
            { pattern: /educat|school|student|learn|study/, subject: 'student or learner engaged with educational materials in modern setting' },
            // Environment / Sustainability
            { pattern: /environment|sustainab|eco-friendly|climate|green energy|recycle/, subject: 'person in lush green natural setting, environmental awareness theme' },
        ];
        
        for (const { pattern, subject } of conditionMap) {
            if (topic.match(pattern)) {
                return subject;
            }
        }
        
        return null;
    }
    
    /**
     * Infer appropriate interaction/action based on topic
     */
    inferInteraction(topic, keywords) {
        // Use action keywords if available
        if (keywords.actions.length > 0 && keywords.actions[0] !== 'engaged in activity') {
            return keywords.actions[0];
        }
        
        // Condition-specific interactions take priority
        if (topic.match(/dehydrat|hydrat/))
            return 'drinking water or holding a glass of water, focusing on hydration and wellness';
        
        if (topic.match(/diabetes|glucose|blood sugar/))
            return 'checking glucose monitor or preparing healthy meal, managing diabetes actively';
        
        if (topic.match(/heart|cardio|cholesterol/))
            return 'engaging in heart-healthy activity like exercise or preparing healthy food';
        
        if (topic.match(/vitamin|nutrient|nutrition|anemia|iron/))
            return 'selecting or enjoying nutritious colorful foods rich in vitamins';
        
        if (topic.match(/sleep|insomnia|fatigue/))
            return 'in a restful setting, focusing on sleep health and relaxation';
        
        if (topic.match(/stress|cortisol|anxiety|mental/))
            return 'practicing mindfulness or relaxation in a calm peaceful setting';
        
        // Generic medical interactions
        if (topic.match(/screen|test|diagnos/)) 
            return 'conducting professional health screening with patient engaged';
        
        if (topic.match(/vaccin|immuniz|shot/)) 
            return 'administering vaccination with calm, reassuring interaction';
        
        if (topic.match(/aware|support|campaign|community/)) 
            return 'participating together in awareness activity with unified energy';
        
        if (topic.match(/wellness|care|health/)) 
            return 'providing attentive wellness care with warm interaction';
        
        if (topic.match(/consult|discuss|meeting|collaborat/)) 
            return 'engaged in professional discussion with active participation';
        
        if (topic.match(/train|educat|learn|workshop/)) 
            return 'actively learning and engaging with educational content';
        
        // Default
        return 'natural, authentic interaction related to the activity';
    }
    
    /**
     * Infer mood from topic context
     */
    inferMood(topic) {
        if (topic.match(/awareness|support|community|together|hope/)) 
            return 'hopeful, supportive, united';
        
        if (topic.match(/professional|corporate|business|executive/)) 
            return 'confident, productive, professional';
        
        if (topic.match(/care|wellness|comfort|home|family/)) 
            return 'warm, caring, reassuring';
        
        if (topic.match(/celebrat|event|festival|success/)) 
            return 'celebratory, energetic, joyful';
        
        if (topic.match(/calm|peace|relax|mental|therapy/)) 
            return 'peaceful, calming, supportive';
        
        if (topic.match(/urgent|emergency|critical|important/)) 
            return 'focused, attentive, professional';
        
        return 'professional and welcoming';
    }
    
    /**
     * Infer props from action keywords
     */
    inferProps(actions, topic = '') {
        const props = [];
        const actionString = actions.join(' ').toLowerCase();
        const topicLower = (topic || '').toLowerCase();
        
        // Check if topic has a specific condition - use condition-specific props instead of generic medical
        const conditionProps = this.inferConditionProps(topicLower);
        if (conditionProps) {
            return conditionProps;
        }
        
        if (actionString.match(/screen|test/)) 
            props.push('medical testing equipment', 'professional medical supplies');
        
        if (actionString.match(/vaccin|immuniz/)) 
            props.push('vaccination materials', 'medical supplies', 'band-aid');
        
        if (actionString.match(/awareness|campaign/)) 
            props.push('awareness materials', 'ribbons', 'community banners');
        
        if (actionString.match(/wellness|care/)) 
            props.push('wellness equipment', 'health monitoring devices');
        
        if (actionString.match(/blood|phlebotomy/)) 
            props.push('blood collection supplies', 'tourniquet', 'collection tubes');
        
        if (actionString.match(/mobile|onsite|home/)) 
            props.push('portable medical equipment', 'travel medical bag');
        
        return props.length > 0 ? props : ['professional equipment appropriate to the activity'];
    }
    
    /**
     * Get condition-specific props when the topic is about a health condition
     * Returns null if no condition match, allowing fallback to generic props
     */
    inferConditionProps(topic) {
        if (!topic) return null;
        
        if (topic.match(/dehydrat|hydrat/))
            return ['clear glass of water', 'fresh fruits', 'water bottle'];
        if (topic.match(/diabetes|glucose|blood sugar|a1c|insulin/))
            return ['glucose monitor', 'healthy food', 'fresh vegetables'];
        if (topic.match(/heart|cardio|cholesterol|lipid/))
            return ['heart-healthy food like nuts and fish', 'exercise equipment', 'fresh salad'];
        if (topic.match(/thyroid|tsh/))
            return ['wellness journal', 'calming environment items', 'healthy food'];
        if (topic.match(/anemia|iron|ferritin|hemoglobin/))
            return ['iron-rich foods like spinach and lean meat', 'colorful fresh food'];
        if (topic.match(/kidney|renal|creatinine/))
            return ['water glass', 'fresh fruits', 'healthy meal'];
        if (topic.match(/liver|hepat/))
            return ['fresh healthy food', 'water', 'clean wholesome ingredients'];
        if (topic.match(/vitamin|nutrient|deficien|nutrition/))
            return ['colorful fresh fruits and vegetables', 'supplement bottles', 'healthy meal'];
        if (topic.match(/pregnan|prenatal|maternal/))
            return ['prenatal wellness items', 'comfortable home items', 'healthy food'];
        if (topic.match(/stress|cortisol|anxiety|mental/))
            return ['calming tea or water', 'meditation cushion', 'peaceful greenery'];
        if (topic.match(/sleep|insomnia|fatigue/))
            return ['comfortable bedding', 'dim lighting', 'sleep mask'];
        if (topic.match(/weight|metabol|obesity|bmi/))
            return ['healthy food portions', 'exercise gear', 'measuring tape'];
        if (topic.match(/bone|osteopor|calcium/))
            return ['calcium-rich food like dairy', 'exercise equipment', 'fresh milk'];
        
        return null;
    }
    
    /**
     * Infer setting type for camera guidance
     */
    inferSettingType(topic) {
        if (topic.match(/home|living|comfort/)) return 'HOME';
        if (topic.match(/office|corporate|workplace/)) return 'WORKPLACE';
        if (topic.match(/outdoor|community|event/)) return 'OUTDOOR';
        if (topic.match(/clinic|hospital|medical/)) return 'MEDICAL';
        return 'PROFESSIONAL';
    }
    
    /**
     * Infer camera type for guidance
     */
    inferCameraType(topic) {
        if (topic.match(/event|community|awareness|group/)) return 'event';
        if (topic.match(/medical|health|care|clinic/)) return 'healthcare';
        return 'general';
    }

    // ============================================================
    // DYNAMIC COLOR GENERATION - Generate colors from topic context
    // ============================================================
    
    /**
     * Generate color palette dynamically from topic (replaces hardcoded palettes)
     * @param {string} topic - The topic
     * @returns {Object} - Dynamic color configuration with hex codes
     */
    generateDynamicColors(topic) {
        const lowerTopic = topic.toLowerCase();
        
        // First check for awareness event colors (highest priority)
        const awarenessColors = this.detectAwarenessColors(lowerTopic);
        if (awarenessColors) return awarenessColors;
        
        // Industry/context-based color associations
        if (lowerTopic.match(/health|medical|care|clinic|doctor|nurse|phlebotomy/)) 
            return { 
                primary: '#0EA5E9', 
                accent: '#10B981', 
                mood: 'trustworthy, calming', 
                lighting: 'soft natural 5000K',
                description: 'healthcare blues and calming teals'
            };
        
        if (lowerTopic.match(/corporate|business|employer|professional|executive/)) 
            return { 
                primary: '#1E40AF', 
                accent: '#64748B', 
                mood: 'professional, confident', 
                lighting: 'professional office 5200K',
                description: 'professional navy and corporate grays'
            };
        
        if (lowerTopic.match(/tech|digital|ai|software|innovation/)) 
            return { 
                primary: '#6366F1', 
                accent: '#22D3EE', 
                mood: 'innovative, modern', 
                lighting: 'modern cool 6000K',
                description: 'tech purples and digital cyans'
            };
        
        if (lowerTopic.match(/nature|eco|green|sustainable|environment/)) 
            return { 
                primary: '#22C55E', 
                accent: '#84CC16', 
                mood: 'fresh, natural', 
                lighting: 'natural outdoor 5500K',
                description: 'natural greens and earth tones'
            };
        
        if (lowerTopic.match(/wellness|spa|relax|calm|peace/)) 
            return { 
                primary: '#14B8A6', 
                accent: '#A7F3D0', 
                mood: 'calming, peaceful', 
                lighting: 'soft warm 4500K',
                description: 'calming teals and soft greens'
            };
        
        if (lowerTopic.match(/energy|active|fitness|exercise|sport/)) 
            return { 
                primary: '#F59E0B', 
                accent: '#EF4444', 
                mood: 'energetic, vibrant', 
                lighting: 'bright natural 5500K',
                description: 'energetic oranges and warm reds'
            };
        
        if (lowerTopic.match(/family|home|comfort|living/)) 
            return { 
                primary: '#F97316', 
                accent: '#FDE68A', 
                mood: 'warm, inviting', 
                lighting: 'warm indoor 4000K',
                description: 'warm oranges and soft yellows'
            };
        
        if (lowerTopic.match(/finance|banking|invest|stock|credit|loan|mortgage|budget|saving/)) 
            return { 
                primary: '#1E3A5F', 
                accent: '#D4AF37', 
                mood: 'trustworthy, stable', 
                lighting: 'professional indoor 5200K',
                description: 'trust-building navy blues with gold accents'
            };
        
        if (lowerTopic.match(/education|school|university|student|teacher|learn|classroom|study/)) 
            return { 
                primary: '#2563EB', 
                accent: '#F59E0B', 
                mood: 'inspiring, engaging', 
                lighting: 'bright classroom 5500K',
                description: 'scholarly blues with warm accent yellows'
            };
        
        if (lowerTopic.match(/food|cooking|recipe|cuisine|chef|baking|restaurant|nutrition|diet|meal/)) 
            return { 
                primary: '#DC2626', 
                accent: '#F59E0B', 
                mood: 'appetizing, warm', 
                lighting: 'warm natural 4500K',
                description: 'appetizing warm reds and golden yellows'
            };
        
        if (lowerTopic.match(/travel|tourism|vacation|destination|adventure|explore|flight|hotel/)) 
            return { 
                primary: '#0EA5E9', 
                accent: '#F97316', 
                mood: 'adventurous, exciting', 
                lighting: 'golden hour outdoor 5000K',
                description: 'sky blues with sunset orange accents'
            };
        
        if (lowerTopic.match(/pet|dog|cat|animal|puppy|kitten|veterinary|grooming/)) 
            return { 
                primary: '#92400E', 
                accent: '#22C55E', 
                mood: 'loving, playful', 
                lighting: 'warm natural outdoor 5200K',
                description: 'warm earth tones with fresh green accents'
            };
        
        // Default professional colors
        return { 
            primary: '#3B82F6', 
            accent: '#10B981', 
            mood: 'professional, approachable', 
            lighting: 'natural balanced 5200K',
            description: 'professional blues with accent greens'
        };
    }
    
    /**
     * Detect awareness event colors dynamically
     * @param {string} topic - Lowercase topic string
     * @returns {Object|null} - Color configuration or null if not awareness topic
     */
    detectAwarenessColors(topic) {
        // Pattern: "[color] ribbon" detection
        const ribbonMatch = topic.match(/(pink|red|blue|green|purple|orange|yellow|gold|teal|lavender)\s*ribbon/);
        if (ribbonMatch) {
            const colorHex = {
                pink: '#EC4899',
                red: '#EF4444',
                blue: '#3B82F6',
                green: '#22C55E',
                purple: '#8B5CF6',
                orange: '#F97316',
                yellow: '#FBBF24',
                gold: '#F59E0B',
                teal: '#14B8A6',
                lavender: '#A78BFA'
            };
            return { 
                primary: colorHex[ribbonMatch[1]], 
                accent: '#FFFFFF', 
                mood: 'hopeful, supportive',
                lighting: 'bright optimistic 5500K',
                isAwareness: true,
                description: `${ribbonMatch[1]} awareness ribbon colors`
            };
        }
        
        // Known awareness topics with standard colors
        if (topic.includes('breast cancer')) 
            return { primary: '#EC4899', accent: '#FDF2F8', mood: 'supportive, hopeful', lighting: 'warm supportive 5500K', isAwareness: true, description: 'pink breast cancer awareness' };
        
        if (topic.includes('diabetes') || topic.includes('world diabetes day')) 
            return { primary: '#3B82F6', accent: '#DBEAFE', mood: 'educational, proactive', lighting: 'clear natural 5200K', isAwareness: true, description: 'blue diabetes awareness circle' };
        
        if (topic.includes('heart') || topic.includes('cardiovascular')) 
            return { primary: '#EF4444', accent: '#FEE2E2', mood: 'vital, active', lighting: 'energetic 5500K', isAwareness: true, description: 'red heart health awareness' };
        
        if (topic.includes('autism') || topic.includes('neurodiversity')) 
            return { primary: '#8B5CF6', accent: '#EDE9FE', mood: 'accepting, inclusive', lighting: 'soft welcoming 5000K', isAwareness: true, description: 'purple autism acceptance' };
        
        if (topic.includes('mental health') || topic.includes('mental wellness')) 
            return { primary: '#22C55E', accent: '#DCFCE7', mood: 'calming, supportive', lighting: 'soft natural 5000K', isAwareness: true, description: 'green mental health awareness' };
        
        if (topic.includes('alzheimer') || topic.includes('dementia')) 
            return { primary: '#8B5CF6', accent: '#E9D5FF', mood: 'supportive, caring', lighting: 'warm gentle 4500K', isAwareness: true, description: 'purple Alzheimer awareness' };
        
        if (topic.includes('blood donor') || topic.includes('blood donation')) 
            return { primary: '#EF4444', accent: '#FFFFFF', mood: 'heroic, life-saving', lighting: 'bright energetic 5500K', isAwareness: true, description: 'red blood donation awareness' };
        
        if (topic.includes('cancer')) 
            return { primary: '#6366F1', accent: '#E0E7FF', mood: 'hopeful, fighting', lighting: 'strong optimistic 5500K', isAwareness: true, description: 'cancer awareness lavender' };
        
        // General awareness day pattern
        if (topic.match(/awareness\s*(day|month|week)|world\s+\w+\s+day|national\s+\w+\s+day/)) 
            return { primary: '#8B5CF6', accent: '#FDE68A', mood: 'celebratory, hopeful', lighting: 'bright outdoor 5500K', isAwareness: true, description: 'awareness event vibrant colors' };
        
        return null; // Not an awareness topic
    }

    // ============================================================
    // WEIGHTED CATEGORY SCORING - Replace first-match with scoring
    // ============================================================
    
    /**
     * Analyze topic with weighted scoring (improved version)
     * @param {string} topic - The topic to analyze
     * @returns {Object} - Category analysis with confidence score
     */
    /**
     * Normalize common healthcare misspellings for keyword matching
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

    analyzeTopicCategoryWeighted(topic) {
        // Normalize misspellings before keyword matching
        const lowerTopic = this.normalizeHealthcareTerms(topic.toLowerCase());
        const scores = {};
        
        // Define keyword weights (more specific = higher weight)
        const weightedKeywords = {
            HEALTHCARE_SERVICE: {
                high: ['phlebotomy', 'blood draw', 'blood test', 'vaccination', 'immunization', 'therapy', 'diagnosis', 'screening', 'biometric'],
                medium: ['health', 'medical', 'doctor', 'nurse', 'patient', 'clinic', 'healthcare', 'wellness check'],
                low: ['care', 'wellness', 'treatment', 'provider']
            },
            AWARENESS_EVENT: {
                high: ['awareness day', 'awareness month', 'awareness week', 'ribbon', 'world day', 'national day'],
                medium: ['campaign', 'awareness', 'support', 'advocate', 'cause', 'survivor'],
                low: ['movement', 'together', 'community event']
            },
            TECHNOLOGY: {
                high: ['ai', 'machine learning', 'software', 'algorithm', 'artificial intelligence', 'automation'],
                medium: ['tech', 'digital', 'computer', 'data', 'cloud', 'cyber', 'innovation'],
                low: ['online', 'app', 'system', 'platform']
            },
            BUSINESS: {
                high: ['corporate', 'executive', 'enterprise', 'roi', 'revenue', 'profit'],
                medium: ['business', 'company', 'professional', 'strategy', 'employer', 'workplace'],
                low: ['office', 'meeting', 'team', 'work']
            },
            LIFESTYLE: {
                high: ['daily routine', 'personal growth', 'self-care', 'life balance'],
                medium: ['lifestyle', 'family', 'home', 'living', 'personal'],
                low: ['life', 'people', 'activity', 'routine']
            },
            EVENT: {
                high: ['conference', 'expo', 'summit', 'workshop', 'seminar'],
                medium: ['event', 'gathering', 'festival', 'celebration'],
                low: ['meetup', 'party', 'ceremony']
            },
            FINANCE: {
                high: ['investment', 'stock market', 'cryptocurrency', 'portfolio', 'trading'],
                medium: ['finance', 'banking', 'insurance', 'mortgage', 'credit', 'loan'],
                low: ['money', 'savings', 'budget', 'wealth', 'retirement']
            },
            EDUCATION: {
                high: ['university', 'curriculum', 'pedagogy', 'enrollment', 'scholarship'],
                medium: ['education', 'school', 'student', 'teacher', 'learning', 'classroom'],
                low: ['course', 'study', 'training', 'knowledge', 'degree']
            },
            FOOD: {
                high: ['recipe', 'cuisine', 'culinary', 'gastronomy', 'chef'],
                medium: ['food', 'cooking', 'restaurant', 'baking', 'nutrition', 'diet'],
                low: ['meal', 'eating', 'ingredient', 'flavor', 'taste']
            },
            TRAVEL: {
                high: ['destination', 'itinerary', 'tourism', 'backpacking', 'resort'],
                medium: ['travel', 'vacation', 'flight', 'hotel', 'adventure', 'explore'],
                low: ['trip', 'journey', 'visit', 'tour', 'abroad']
            },
            PETS_ANIMALS: {
                high: ['veterinary', 'pet care', 'animal welfare', 'dog breed', 'cat breed'],
                medium: ['pet', 'dog', 'cat', 'animal', 'puppy', 'kitten'],
                low: ['shelter', 'adoption', 'grooming']
            }
        };
        
        // Score each category
        for (const [category, weights] of Object.entries(weightedKeywords)) {
            let score = 0;
            for (const keyword of weights.high) {
                if (lowerTopic.includes(keyword)) score += 3;
            }
            for (const keyword of weights.medium) {
                if (lowerTopic.includes(keyword)) score += 2;
            }
            for (const keyword of weights.low) {
                if (lowerTopic.includes(keyword)) score += 1;
            }
            if (score > 0) scores[category] = score;
        }
        
        // Sort by score and get top category
        const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
        
        if (sorted.length === 0) {
            return { 
                category: 'GENERAL', 
                score: 0, 
                confidence: 'low',
                details: {
                    defaultScene: 'Professional, context-appropriate environment',
                    defaultSubjects: 'Real people in authentic situations',
                    defaultMood: 'Professional, authentic, engaging'
                }
            };
        }
        
        const topCategory = sorted[0][0];
        const topScore = sorted[0][1];
        
        // Determine confidence level
        let confidence = 'low';
        if (topScore >= 6) confidence = 'high';
        else if (topScore >= 3) confidence = 'medium';
        
        // Get details from existing data structures
        let details = this.topicCategories[topCategory.toLowerCase()] || {};
        
        // For healthcare, try to find specific scenario
        if (topCategory === 'HEALTHCARE_SERVICE') {
            for (const [scenarioName, scenario] of Object.entries(this.healthcareScenarios)) {
                for (const keyword of scenario.keywords) {
                    if (lowerTopic.includes(keyword)) {
                        return {
                            category: topCategory,
                            scenario: scenarioName,
                            score: topScore,
                            confidence: confidence,
                            details: scenario,
                            alternatives: sorted.slice(1).map(([cat, score]) => ({ category: cat, score }))
                        };
                    }
                }
            }
        }
        
        // For awareness, try to find specific event
        if (topCategory === 'AWARENESS_EVENT') {
            for (const [eventName, event] of Object.entries(this.awarenessEvents)) {
                for (const keyword of event.keywords) {
                    if (lowerTopic.includes(keyword)) {
                        return {
                            category: topCategory,
                            eventType: eventName,
                            score: topScore,
                            confidence: confidence,
                            details: event,
                            alternatives: sorted.slice(1).map(([cat, score]) => ({ category: cat, score }))
                        };
                    }
                }
            }
        }
        
        return {
            category: topCategory,
            score: topScore,
            confidence: confidence,
            details: details,
            alternatives: sorted.slice(1).map(([cat, score]) => ({ category: cat, score }))
        };
    }

    // ============================================================
    // ENHANCED BUILD COMPLETE SCENE GUIDANCE - Uses dynamic methods
    // ============================================================
    
    /**
     * Build complete scene guidance using dynamic methods
     * @param {string} topic - The topic
     * @param {string} platform - Target platform
     * @param {Array} keypoints - User keypoints
     * @param {Array} keywords - User keywords
     * @returns {Object} - Complete dynamic scene guidance
     */
    buildDynamicSceneGuidance(topic, platform = 'instagram', keypoints = [], keywords = []) {
        // Extract topic keywords first
        const topicKeywords = this.extractTopicKeywords(topic);
        
        // Use weighted category analysis
        const categoryAnalysis = this.analyzeTopicCategoryWeighted(topic);
        
        // Build dynamic scene (not from templates)
        const dynamicScene = this.buildDynamicScene(topic, topicKeywords);
        
        // Generate dynamic colors
        const dynamicColors = this.generateDynamicColors(topic);
        
        // Get platform guidance
        const platformGuidance = this.getPlatformGuidance(platform);
        
        // Get diversity guidance
        const diversityGuidance = this.getDiversityGuidance();
        
        // Get negatives based on category
        const negatives = this.getCategoryNegatives(categoryAnalysis);
        
        // Build mandatory elements including extracted keywords
        const mandatoryElements = this.buildMandatoryElements(keypoints, keywords, dynamicScene.props);
        
        return {
            category: categoryAnalysis,
            scene: dynamicScene,
            colors: dynamicColors,
            platform: platformGuidance,
            diversity: diversityGuidance,
            negatives: negatives,
            mandatoryElements: mandatoryElements,
            topicKeywords: topicKeywords,
            isDynamic: true
        };
    }
}

module.exports = new SceneTemplateService();

