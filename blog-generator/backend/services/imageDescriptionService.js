const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const axios = require('axios');
const sceneTemplateService = require('./sceneTemplateService');
const promptOptimizerService = require('./promptOptimizerService');
const company = require('../config/company');
const imageValidationService = require('./imageValidationService');

/**
 * Image Description Service - AI Creative Director
 * 
 * Generates intelligent, context-aware image prompts dynamically based on topic.
 * Automatically detects topic category (healthcare, technology, nature, events, etc.)
 * and generates relevant imagery - NOT hardcoded to any specific industry.
 * 
 * Fallback chain: GPT-4 → Claude Sonnet → GPT-3.5 → Template
 */
class ImageDescriptionService {
    constructor() {
        this.openai = null;
        this.anthropic = null;
        this.perplexityApiKey = process.env.PERPLEXITY_API_KEY;
        this.baseUrl = 'https://api.perplexity.ai/chat/completions';
        this.currentTopic = null;
        this.currentKeypoints = [];
        this.currentKeywords = [];
        this.currentStyleSeed = null;
        this.currentSceneGuidance = null; // NEW: Cache scene guidance for batch consistency
    }

    setCurrentTopic(topic) {
        this.currentTopic = topic;
        this.currentStyleSeed = null;
        this.currentSceneGuidance = null; // Reset guidance for new topic
    }

    setKeypoints(keypoints) {
        this.currentKeypoints = Array.isArray(keypoints) ? keypoints : [];
        console.log('📌 Keypoints set for image generation:', this.currentKeypoints);
    }

    setKeywords(keywords) {
        this.currentKeywords = Array.isArray(keywords) ? keywords : [];
        console.log('🏷️ Keywords set for image generation:', this.currentKeywords);
    }

    getOpenAIClient() {
        if (!this.openai && process.env.OPENAI_API_KEY) {
            this.openai = new OpenAI({
                apiKey: process.env.OPENAI_API_KEY
            });
        }
        return this.openai;
    }

    // NEW: Get Anthropic/Claude client
    getAnthropicClient() {
        if (!this.anthropic && process.env.CLAUDE_API_KEY) {
            this.anthropic = new Anthropic({
                apiKey: process.env.CLAUDE_API_KEY
            });
        }
        return this.anthropic;
    }

    // ============================================================
    // DYNAMIC: Check if topic is healthcare-related
    // This determines whether to inject healthcare context into images
    // ============================================================
    isHealthcareRelatedTopic(topic) {
        if (!topic) return false;
        
        // Normalize topic: fix common misspellings before checking keywords
        const lowerTopic = this.normalizeHealthcareTerms(topic.toLowerCase());
        
        // Healthcare-specific keywords that indicate healthcare imagery is appropriate
        const healthcareKeywords = [
            'health', 'medical', 'doctor', 'nurse', 'hospital', 'clinic', 'patient',
            'phlebotomy', 'blood draw', 'blood test', 'vaccine', 'vaccination', 
            'checkup', 'screening', 'diagnosis', 'treatment', 'medicine', 'therapy',
            'pharmacy', 'healthcare', 'wellness check', 'vital signs', 'blood pressure',
            'diabetes', 'insulin', 'glucose', 'telehealth', 'telemedicine',
            'mental health', 'counseling', 'nursing', 'medical care', 'clinical',
            company.name.toLowerCase(), 'mobile phlebotomy', 'lab work', 'drug test', 'biometric'
        ];
        
        // Check if any healthcare keyword is present
        const isHealthcare = healthcareKeywords.some(keyword => lowerTopic.includes(keyword));
        
        console.log(`🏥 Topic healthcare check: "${topic}" -> ${isHealthcare ? 'YES healthcare' : 'NOT healthcare'}`);
        
        return isHealthcare;
    }

    /**
     * Normalize common healthcare term misspellings so keyword matching works
     * @param {string} text - lowercased text to normalize
     * @returns {string} - text with corrected healthcare terms
     */
    normalizeHealthcareTerms(text) {
        if (!text) return text;
        const corrections = {
            'phelebotomy': 'phlebotomy',
            'phlebotomy': 'phlebotomy', // already correct, no-op
            'phlembotomy': 'phlebotomy',
            'phlebotmy': 'phlebotomy',
            'phlebotomoy': 'phlebotomy',
            'phlebotamy': 'phlebotomy',
            'phlebotomey': 'phlebotomy',
            'fleabotomy': 'phlebotomy',
            'flebotomy': 'phlebotomy'
        };
        let normalized = text;
        for (const [misspelling, correct] of Object.entries(corrections)) {
            if (normalized.includes(misspelling)) {
                normalized = normalized.replace(new RegExp(misspelling, 'g'), correct);
            }
        }
        return normalized;
    }

    // ============================================================
    // DYNAMIC: Get Scene Guidance from sceneTemplateService
    // Now uses fully dynamic scene building instead of hardcoded templates
    // ============================================================
    getSceneGuidance(topic, platform = 'instagram') {
        if (this.currentSceneGuidance && this.currentTopic === topic) {
            return this.currentSceneGuidance;
        }
        
        // Use the new dynamic scene guidance method
        this.currentSceneGuidance = sceneTemplateService.buildDynamicSceneGuidance(
            topic,
            platform,
            this.currentKeypoints,
            this.currentKeywords
        );
        
        console.log('🎬 Dynamic scene guidance generated:', {
            category: this.currentSceneGuidance.category.category,
            confidence: this.currentSceneGuidance.category.confidence,
            scene: this.currentSceneGuidance.scene.scene?.substring(0, 50) + '...',
            isDynamic: this.currentSceneGuidance.isDynamic
        });
        
        return this.currentSceneGuidance;
    }

    // ============================================================
    // DYNAMIC: Smart Topic Parser with Scene Template Integration
    // ============================================================
    async parseTopicIntent(topic) {
        try {
            // First, use sceneTemplateService for fast category detection
            const categoryAnalysis = sceneTemplateService.analyzeTopicCategory(topic);
            
            const openai = this.getOpenAIClient();
            if (!openai) {
                return this.getDefaultTopicIntent(topic, categoryAnalysis);
            }

            console.log('🔍 Parsing topic intent for:', topic);
            console.log('📊 Pre-analyzed category:', categoryAnalysis.category);

            const response = await openai.chat.completions.create({
                model: process.env.AI_MODEL_NAME || 'gpt-4',
                messages: [
                    {
                        role: 'system',
                        content: `You are a topic analyzer for social media content images.
Extract visual intent from topics. The category has been pre-determined as: ${categoryAnalysis.category}

CRITICAL: Analyze the FULL topic "${topic}" and determine what kind of imagery is ACTUALLY relevant to the CORE SUBJECT.
- Focus on the PRIMARY SUBJECT of the topic, not just secondary keywords.
- Example: "Which Blood Tests Indicate Dehydration" -> core subject is DEHYDRATION (show water, hydration, dry/thirsty person), NOT blood testing or phlebotomy.
- Example: "Blood Tests for Diabetes Management" -> core subject is DIABETES (show glucose monitor, healthy food), NOT generic blood draw.
- Example: "How Exercise Improves Heart Health" -> core subject is HEART HEALTH + EXERCISE, NOT generic healthcare.
- Only show healthcare professionals/medical settings when the topic is specifically about a medical service or procedure.
- For condition-specific topics: show the CONDITION's visual representation, not generic medical imagery.
- For environment topics: include nature, eco-friendly imagery.
- For technology topics: include tech devices, innovation.
- For general topics: include people and settings relevant to the specific topic.

HEALTHCARE/MEDICAL SERVICE TOPIC RULES (apply if topic involves mobile phlebotomy, blood draw, home healthcare, lab tests, mobile medical service, etc.):
- Setting MUST be a comfortable HOME environment (living room, front door, kitchen table) - NEVER a mobile clinic van, ambulance, medical vehicle, or hospital room
- Show the healthcare professional arriving at or sitting in the patient's HOME - NOT inside any vehicle
- NEVER depict needles, blood, vials, syringes, or actual blood draw procedures
- Show the PRE-visit moment: greeting at the door, setting up at a kitchen table, having a friendly conversation
- Focus on warmth, trust, and comfort - NOT clinical or medical equipment
- The patient should look relaxed and smiling, in their OWN home environment
- Props should be minimal: a small professional medical bag, clipboard, a glass of water
- AVOID: mobile medical vans, ambulance interiors, clinic interiors, hospital settings, medical vehicles, needles, blood collection tubes, masks

Return ONLY valid JSON with these fields:
- subject: Main subject of the topic (relevant to the actual topic, not generic healthcare)
- action: What activity/verb is implied (prepare, celebrate, donate, learn, support, etc.)
- visual_elements: Array of 3-5 specific things that MUST be visible in an image (relevant to the topic)
- emotion: The emotional tone to convey (hopeful, professional, caring, celebratory, etc.)
- scene_description: One sentence describing what the image should show (specific to this topic)`
                    },
                    {
                        role: 'user',
                        content: `Analyze this topic: "${topic}"`
                    }
                ],
                max_tokens: parseInt(process.env.AI_MAX_TOKENS) || 300,
                temperature: parseFloat(process.env.AI_TEMPERATURE) || 0.3
            });

            const content = response.choices[0].message.content.trim();
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                // Merge with pre-analyzed category
                parsed.category = categoryAnalysis.category;
                parsed.categoryDetails = categoryAnalysis;
                console.log('✅ Topic intent parsed:', parsed);
                return parsed;
            }
            return this.getDefaultTopicIntent(topic, categoryAnalysis);

        } catch (error) {
            console.error('Error parsing topic intent:', error.message);
            return this.getDefaultTopicIntent(topic, sceneTemplateService.analyzeTopicCategory(topic));
        }
    }

    getDefaultTopicIntent(topic, categoryAnalysis = null) {
        const analysis = categoryAnalysis || sceneTemplateService.analyzeTopicCategory(topic);
        
        // For healthcare/medical service topics, return home-setting defaults
        if (this.isHealthcareRelatedTopic(topic)) {
            return {
                subject: 'friendly healthcare professional visiting a patient at home',
                action: 'greeting warmly at the front door',
                visual_elements: ['healthcare professional in scrubs', 'patient smiling at front door', 'comfortable home interior', 'small medical bag', 'warm natural lighting'],
                category: analysis.category,
                categoryDetails: analysis,
                emotion: 'warm and professional',
                scene_description: `A certified healthcare professional arriving at a patient's home for a ${topic}, greeted warmly at the front door with a comfortable living room visible`
            };
        }
        
        return {
            subject: topic,
            action: 'engaging with',
            visual_elements: ['people', 'relevant activity', 'appropriate setting'],
            category: analysis.category,
            categoryDetails: analysis,
            emotion: 'professional and warm',
            scene_description: `People actively engaged in ${topic}`
        };
    }

    // ============================================================
    // AWARENESS DAY & DISEASE-SPECIFIC VISUAL MAPPINGS
    // Maps awareness events and health conditions to concrete visual elements
    // ============================================================
    getAwarenessDayVisuals() {
        return {
            // Diabetes-related
            'diabetes': {
                symbols: ['blue circle awareness symbol', 'blood glucose monitor', 'healthy food choices'],
                subjects: ['person checking blood sugar with glucose meter', 'healthcare educator with diabetes awareness materials'],
                props: ['glucose testing kit', 'healthy fruits and vegetables', 'blue diabetes ribbon'],
                setting: 'bright modern clinic or wellness center',
                colors: 'blue (diabetes awareness color)',
                avoidance: 'no needles visible, no insulin injections shown'
            },
            // Heart health
            'heart': {
                symbols: ['red heart shape', 'heart health awareness ribbon', 'blood pressure monitor'],
                subjects: ['person getting blood pressure checked', 'family exercising together for heart health'],
                props: ['blood pressure cuff', 'stethoscope', 'healthy heart foods like nuts and fish'],
                setting: 'gym, outdoor park, or wellness clinic',
                colors: 'red and pink (heart health colors)',
                avoidance: 'no heart surgery, no chest pain imagery'
            },
            // Cancer awareness
            'cancer': {
                symbols: ['awareness ribbon in appropriate color', 'hope and survival symbols'],
                subjects: ['survivors celebrating together', 'support group with caring expressions'],
                props: ['awareness ribbons', 'supportive community gathering'],
                setting: 'community center, outdoor walk event, or support group room',
                colors: 'varies by cancer type - pink for breast, purple for general',
                avoidance: 'no hospital beds, no chemotherapy, no sick patients'
            },
            'breast cancer': {
                symbols: ['pink ribbon', 'breast cancer awareness materials'],
                subjects: ['women in pink at awareness walk', 'survivors celebrating together'],
                props: ['pink ribbons', 'awareness t-shirts', 'mammogram awareness posters'],
                setting: 'outdoor charity walk, community event',
                colors: 'pink (breast cancer awareness color)',
                avoidance: 'no medical examinations, no hospital settings'
            },
            // Mental health
            'mental health': {
                symbols: ['green ribbon', 'brain health imagery', 'peaceful nature'],
                subjects: ['person in peaceful meditation', 'therapist having supportive conversation with client'],
                props: ['calming plants', 'comfortable seating', 'journal for reflection'],
                setting: 'serene therapy office, peaceful garden, meditation space',
                colors: 'green and calming blues',
                avoidance: 'no distressed faces, no dark imagery, no isolation'
            },
            // Alzheimer's/Dementia
            'alzheimer': {
                symbols: ['purple ribbon', 'brain awareness imagery', 'family connection'],
                subjects: ['elderly person warmly interacting with family', 'caregiver showing compassion to senior'],
                props: ['family photo albums', 'memory games', 'purple awareness items'],
                setting: 'comfortable home living room, senior care facility common area',
                colors: 'purple (Alzheimer\'s awareness color)',
                avoidance: 'no confusion or distress shown, no institutional settings'
            },
            // HIV/AIDS
            'hiv': {
                symbols: ['red ribbon', 'awareness and support symbols'],
                subjects: ['community support group', 'healthcare worker providing education'],
                props: ['red ribbons', 'educational materials', 'testing awareness posters'],
                setting: 'community health center, awareness event',
                colors: 'red (HIV/AIDS awareness color)',
                avoidance: 'no stigmatizing imagery, no medical procedures'
            },
            'aids': {
                symbols: ['red ribbon', 'world AIDS day materials'],
                subjects: ['diverse community showing support and unity'],
                props: ['red ribbons', 'candles for remembrance', 'unity banners'],
                setting: 'community gathering, memorial or awareness event',
                colors: 'red (AIDS awareness color)',
                avoidance: 'no sick patients, no hospital imagery'
            },
            // Autism
            'autism': {
                symbols: ['puzzle pieces in multiple colors', 'infinity rainbow symbol', 'neurodiversity celebration'],
                subjects: ['neurodiverse individuals engaged in activities they enjoy', 'inclusive classroom or workplace'],
                props: ['colorful puzzle pieces', 'sensory-friendly items', 'art supplies'],
                setting: 'inclusive school, therapy room with activities, community center',
                colors: 'rainbow spectrum, blue is common',
                avoidance: 'no isolation, no distressed children'
            },
            // Blood donation
            'blood donation': {
                symbols: ['blood drop icon', 'donation heart', 'life-saving message'],
                subjects: ['happy donor giving thumbs up after donation', 'healthcare worker thanking donor'],
                props: ['donation sticker on donor', 'juice and snacks for donors', 'thank you signs'],
                setting: 'blood donation center with comfortable chairs, mobile blood drive',
                colors: 'red and white',
                avoidance: 'no needles in arms, no blood bags visible, no actual blood shown'
            },
            // Stroke awareness
            'stroke': {
                symbols: ['brain and heart connection', 'FAST acronym visual', 'red and blue colors'],
                subjects: ['person learning warning signs', 'family learning FAST response'],
                props: ['educational materials showing warning signs', 'brain health imagery'],
                setting: 'healthcare education setting, community workshop',
                colors: 'red and purple',
                avoidance: 'no stroke victims, no emergency situations'
            },
            // Rare diseases
            'rare disease': {
                symbols: ['zebra stripes (rare disease symbol)', 'diverse awareness ribbons'],
                subjects: ['patients and families united in hope', 'researchers working on solutions'],
                props: ['zebra pattern items', 'hope banners', 'research imagery'],
                setting: 'research facility, support group meeting, awareness event',
                colors: 'zebra black and white, various ribbon colors',
                avoidance: 'no suffering imagery, focus on hope and community'
            },
            // Organ donation
            'organ donation': {
                symbols: ['green ribbon', 'gift of life imagery', 'donor heart symbol'],
                subjects: ['families sharing stories of hope', 'donor registration drive'],
                props: ['donor registration forms', 'green ribbons', 'life-saving stories display'],
                setting: 'hospital lobby awareness booth, community event',
                colors: 'green (organ donation awareness color)',
                avoidance: 'no surgery imagery, no organs visible'
            },
            // Obesity/weight awareness
            'obesity': {
                symbols: ['healthy lifestyle imagery', 'body positivity', 'wellness journey'],
                subjects: ['people of all sizes exercising happily', 'nutritionist consulting with client'],
                props: ['healthy food options', 'exercise equipment', 'wellness planning materials'],
                setting: 'gym, nutritionist office, outdoor walking trail',
                colors: 'vibrant, energetic colors',
                avoidance: 'no shame or stigma, no before/after comparisons'
            },
            // Lung health
            'lung': {
                symbols: ['lungs illustration', 'clean air imagery', 'breathing exercises'],
                subjects: ['person breathing deeply in fresh air', 'respiratory therapist with patient'],
                props: ['peak flow meter', 'fresh air and nature', 'breathing exercise visual'],
                setting: 'outdoor nature scene, respiratory clinic',
                colors: 'light blue, white, clean colors',
                avoidance: 'no smoking imagery, no struggling to breathe'
            },
            // Kidney health
            'kidney': {
                symbols: ['kidney shape', 'orange ribbon', 'hydration imagery'],
                subjects: ['person drinking water for kidney health', 'dialysis awareness education'],
                props: ['water bottles', 'kidney health educational materials'],
                setting: 'wellness clinic, education seminar',
                colors: 'orange (kidney awareness color)',
                avoidance: 'no dialysis machines, no medical procedures'
            },
            // Liver health
            'liver': {
                symbols: ['liver shape', 'green and yellow ribbons', 'healthy lifestyle'],
                subjects: ['person making healthy diet choices', 'doctor discussing liver health'],
                props: ['healthy foods good for liver', 'educational materials'],
                setting: 'nutritionist office, wellness center',
                colors: 'green and yellow',
                avoidance: 'no jaundice imagery, no alcohol'
            }
        };
    }

    /**
     * Detect if topic is an awareness day/event and get visual guidance
     * @param {string} topic - The topic to analyze
     * @returns {Object|null} - Visual guidance for the awareness event, or null if not an awareness topic
     */
    detectAwarenessEvent(topic) {
        if (!topic) return null;
        
        const lowerTopic = topic.toLowerCase();
        const awarenessVisuals = this.getAwarenessDayVisuals();
        
        // Check for awareness day patterns
        const isAwarenessDay = lowerTopic.includes('day') || lowerTopic.includes('week') || 
                              lowerTopic.includes('month') || lowerTopic.includes('awareness') ||
                              lowerTopic.includes('prevention') || lowerTopic.includes('world');
        
        if (!isAwarenessDay) return null;
        
        // Find matching disease/condition
        for (const [condition, visuals] of Object.entries(awarenessVisuals)) {
            if (lowerTopic.includes(condition)) {
                console.log(`🎗️ Detected awareness event for: ${condition}`);
                return {
                    condition: condition,
                    ...visuals,
                    isAwarenessEvent: true
                };
            }
        }
        
        return null;
    }

    /**
     * Get visual elements for a specific health condition (not awareness day)
     * @param {string} topic - The topic to analyze
     * @returns {Object|null} - Visual elements for the condition
     */
    getConditionVisuals(topic) {
        if (!topic) return null;
        
        const lowerTopic = topic.toLowerCase();
        const awarenessVisuals = this.getAwarenessDayVisuals();
        
        // Find matching condition even if not an awareness day
        for (const [condition, visuals] of Object.entries(awarenessVisuals)) {
            if (lowerTopic.includes(condition)) {
                return {
                    condition: condition,
                    ...visuals,
                    isAwarenessEvent: false
                };
            }
        }
        
        return null;
    }

    // ============================================================
    // FOCUSED PROMPT: Extract core visual concept (max 2-3 elements)
    // DYNAMIC: Analyzes any topic to find the best visual representation
    // ============================================================
    extractCoreVisual(topic) {
        const lowerTopic = topic.toLowerCase();
        
        // ============================================================
        // PRIORITY 1: Check for awareness events/health conditions FIRST
        // This ensures diabetes day, cancer awareness, etc. get specific visuals
        // ============================================================
        const awarenessEvent = this.detectAwarenessEvent(topic);
        if (awarenessEvent) {
            console.log(`🎗️ extractCoreVisual: Detected awareness event for ${awarenessEvent.condition}`);
            // Safely access properties - note: setting/avoidance are strings, not arrays in getAwarenessDayVisuals
            const subjects = awarenessEvent.subjects || [];
            const setting = awarenessEvent.setting || 'warm supportive community setting'; // string, not array
            const symbols = awarenessEvent.symbols || [];
            const props = awarenessEvent.props || [];
            const colors = awarenessEvent.colors || 'warm colors'; // string, not array
            const avoidance = awarenessEvent.avoidance || 'no inappropriate imagery'; // string, not array
            
            return {
                subject: subjects[0] || 'diverse group of people',
                action: `in ${setting}`,
                focus: `${symbols[0] || 'awareness symbols'}, ${props[0] || 'educational materials'}, ${colors}`,
                safety: avoidance,
                awarenessContext: awarenessEvent // Include full context for downstream use
            };
        }
        
        // Check for health condition topics (even without "awareness day" in title)
        const conditionVisuals = this.getConditionVisuals(topic);
        if (conditionVisuals) {
            console.log(`🏥 extractCoreVisual: Detected health condition topic`);
            // Safely access properties - note: setting/avoidance are strings, not arrays
            const subjects = conditionVisuals.subjects || [];
            const setting = conditionVisuals.setting || 'bright modern healthcare setting'; // string, not array
            const props = conditionVisuals.props || [];
            const colors = conditionVisuals.colors || 'professional colors'; // string, not array
            const avoidance = conditionVisuals.avoidance || 'no inappropriate imagery'; // string, not array
            
            return {
                subject: subjects[0] || 'healthcare professional with patient',
                action: `in ${setting}`,
                focus: `${props[0] || 'medical equipment'}, ${colors}`,
                safety: avoidance,
                conditionContext: conditionVisuals // Include full context for downstream use
            };
        }
        
        // === FASTING/DIETARY TOPICS - Show food and nutrition imagery ===
        if (lowerTopic.includes('fasting') || lowerTopic.includes('diet') || lowerTopic.includes('eating') ||
            lowerTopic.includes('food') || lowerTopic.includes('nutrition') || lowerTopic.includes('meal')) {
            return {
                subject: 'healthy person',
                action: 'preparing or enjoying nutritious food in a bright kitchen',
                focus: 'fresh healthy food, colorful fruits and vegetables, clean kitchen setting',
                safety: 'no medical imagery, no clinical settings'
            };
        }
        
        // === SPECIAL NEEDS / ACCESSIBILITY TOPICS ===
        if (lowerTopic.includes('special needs') || lowerTopic.includes('disability') || lowerTopic.includes('accessible') ||
            lowerTopic.includes('adaptive') || lowerTopic.includes('inclusive')) {
            return {
                subject: 'caring healthcare professional in blue scrubs',
                action: 'gently assisting a comfortable patient in a warm home setting',
                focus: 'compassionate care, comfortable environment, patient looking relaxed and happy',
                safety: 'no restraints, no distressed expressions, no clinical equipment, happy comfortable expressions only'
            };
        }
        
        // === SENIORS / ELDERLY TOPICS ===
        if (lowerTopic.includes('senior') || lowerTopic.includes('elderly') || lowerTopic.includes('older adult') ||
            lowerTopic.includes('aging') || lowerTopic.includes('retirement')) {
            return {
                subject: 'friendly healthcare professional visiting a happy senior',
                action: 'in a cozy comfortable home living room setting',
                focus: 'warm caring interaction, comfortable home environment, senior looking content and relaxed',
                safety: 'no hospital settings, no medical equipment visible, happy expressions only'
            };
        }
        
        // === CORPORATE / WORKPLACE WELLNESS ===
        if (lowerTopic.includes('corporate') || lowerTopic.includes('workplace') || lowerTopic.includes('employee') ||
            lowerTopic.includes('office') || lowerTopic.includes('business wellness')) {
            return {
                subject: 'healthcare professional team',
                action: 'setting up a wellness screening station in a bright modern office',
                focus: 'professional setup, modern corporate environment, welcoming atmosphere',
                safety: 'no individual medical procedures shown'
            };
        }
        
        // === BLOOD/VEIN/PHLEBOTOMY TOPICS - Avoid showing the procedure ===
        // IMPORTANT: Check for specific conditions FIRST before defaulting to generic phlebotomist imagery.
        // If the topic is about a specific condition (dehydration, diabetes, etc.) that happens to involve blood tests,
        // the condition should drive the imagery, not the generic "blood test" keyword.
        if (lowerTopic.includes('blood') || lowerTopic.includes('vein') || lowerTopic.includes('draw') ||
            lowerTopic.includes('phlebotomy') || lowerTopic.includes('lab test') || lowerTopic.includes('lab work')) {
            // Check for specific conditions - these should get condition-specific imagery, not phlebotomist imagery
            if (lowerTopic.includes('dehydrat') || lowerTopic.includes('hydrat') || lowerTopic.includes('bigger') || lowerTopic.includes('prepar')) {
                return {
                    subject: 'person drinking water and staying hydrated',
                    action: 'holding a water bottle in a bright comfortable setting with fresh fruits',
                    focus: 'healthy hydration, clear water glass, fresh fruits, comfortable relaxed person',
                    safety: 'no medical equipment, no needles, no veins showing, no medical procedures'
                };
            }
            if (lowerTopic.includes('diabetes') || lowerTopic.includes('glucose') || lowerTopic.includes('sugar') || lowerTopic.includes('a1c')) {
                return {
                    subject: 'person with glucose monitor and healthy food choices',
                    action: 'managing diabetes with healthy lifestyle in bright modern kitchen',
                    focus: 'glucose monitor, healthy food, wellness and self-care theme',
                    safety: 'no needles, no injections visible, no wounds'
                };
            }
            if (lowerTopic.includes('cholesterol') || lowerTopic.includes('lipid') || lowerTopic.includes('heart')) {
                return {
                    subject: 'person with heart-healthy food and active lifestyle',
                    action: 'preparing or enjoying heart-healthy meal in bright kitchen',
                    focus: 'heart health, healthy food like nuts and fish, active wellness',
                    safety: 'no medical procedures, no clinical settings'
                };
            }
            if (lowerTopic.includes('thyroid') || lowerTopic.includes('tsh')) {
                return {
                    subject: 'person in wellness setting, thyroid health awareness',
                    action: 'in calm wellness environment discussing health',
                    focus: 'thyroid awareness, wellness consultation, calm environment',
                    safety: 'no medical procedures, no clinical imagery'
                };
            }
            if (lowerTopic.includes('anemia') || lowerTopic.includes('iron') || lowerTopic.includes('ferritin') || lowerTopic.includes('hemoglobin')) {
                return {
                    subject: 'person with iron-rich foods like spinach and lean meat',
                    action: 'preparing nutritious meal rich in iron in bright kitchen',
                    focus: 'iron-rich food, energy and vitality, colorful nutrition',
                    safety: 'no medical imagery, no clinical settings'
                };
            }
            if (lowerTopic.includes('kidney') || lowerTopic.includes('renal') || lowerTopic.includes('creatinine')) {
                return {
                    subject: 'person with healthy lifestyle, kidney health awareness',
                    action: 'in wellness setting with water and healthy food',
                    focus: 'kidney health, hydration, healthy lifestyle imagery',
                    safety: 'no medical procedures, no clinical imagery'
                };
            }
            if (lowerTopic.includes('liver') || lowerTopic.includes('hepat')) {
                return {
                    subject: 'person with healthy lifestyle, liver health awareness',
                    action: 'in wellness setting with healthy food and water',
                    focus: 'liver health, clean eating, wellness and vitality',
                    safety: 'no medical procedures, no clinical imagery'
                };
            }
            if (lowerTopic.includes('vitamin') || lowerTopic.includes('nutrient') || lowerTopic.includes('deficien')) {
                return {
                    subject: 'person with colorful fresh fruits and vegetables',
                    action: 'selecting or enjoying nutritious food in bright kitchen',
                    focus: 'nutrition, colorful food, vitamins and wellness',
                    safety: 'no medical imagery, no clinical settings'
                };
            }
            if (lowerTopic.includes('pregnan') || lowerTopic.includes('prenatal') || lowerTopic.includes('maternal')) {
                return {
                    subject: 'expectant parent in comfortable home setting',
                    action: 'in cozy bright home environment focused on prenatal health',
                    focus: 'prenatal care, comfortable setting, health and wellness',
                    safety: 'no clinical procedures, no distressed expressions'
                };
            }
            // Default phlebotomist imagery only when no specific condition is detected
            return {
                subject: 'friendly phlebotomist in blue scrubs',
                action: 'warmly greeting a relaxed patient in a clean bright home setting',
                focus: 'professional caring interaction, clean healthy skin, comfortable environment',
                safety: 'absolutely no wounds, cuts, bruises, needle marks, blood, or skin damage visible, no needles'
            };
        }
        
        // === VACCINE/INJECTION TOPICS ===
        if (lowerTopic.includes('vaccine') || lowerTopic.includes('injection') || lowerTopic.includes('shot') ||
            lowerTopic.includes('immuniz')) {
            return {
                subject: 'healthcare professional and patient',
                action: 'in a bright clean medical room having a friendly conversation before vaccination',
                focus: 'calm patient and caring professional, reassuring environment',
                safety: 'no needles visible, no wounds, no blood, no injection in progress'
            };
        }
        
        // === CHECKUP/SCREENING TOPICS ===
        if (lowerTopic.includes('checkup') || lowerTopic.includes('screening') || lowerTopic.includes('exam') ||
            lowerTopic.includes('test result') || lowerTopic.includes('diagnosis')) {
            return {
                subject: 'doctor and patient in friendly consultation',
                action: 'discussing health results in a modern comfortable office',
                focus: 'attentive doctor, engaged patient, professional but warm setting',
                safety: 'no medical procedures visible, no clinical equipment'
            };
        }
        
        // === MOBILE HEALTHCARE / HOME VISIT TOPICS ===
        if (lowerTopic.includes('mobile') || lowerTopic.includes('home visit') || lowerTopic.includes('comes to you') ||
            lowerTopic.includes('at-home') || lowerTopic.includes('in-home')) {
            return {
                subject: 'friendly healthcare professional arriving at a home',
                action: 'being welcomed by a happy patient at their front door',
                focus: 'welcoming home entrance, professional carrying medical bag, warm greeting',
                safety: 'no medical procedures shown, friendly interaction only'
            };
        }
        
        // === FASHION/CLOTHING TOPICS (Check before environment to catch "sustainable fashion") ===
        if (lowerTopic.includes('fashion') || lowerTopic.includes('clothing') || lowerTopic.includes('apparel') ||
            lowerTopic.includes('outfit') || lowerTopic.includes('wardrobe') || lowerTopic.includes('style')) {
            // Check if it's sustainable/eco fashion
            const isSustainable = lowerTopic.includes('sustainable') || lowerTopic.includes('eco') || 
                                  lowerTopic.includes('ethical') || lowerTopic.includes('organic');
            if (isSustainable) {
                return {
                    subject: 'fashion-conscious person wearing eco-friendly clothing',
                    action: 'showcasing sustainable outfit in a natural setting with plants',
                    focus: 'organic fabrics, recycled materials clothing tags, eco-friendly fashion accessories, natural textures',
                    safety: ''
                };
            }
            return {
                subject: 'stylish person modeling fashionable clothing',
                action: 'posing confidently in a modern fashion studio or urban setting',
                focus: 'trendy outfit, fashion accessories, contemporary style',
                safety: ''
            };
        }
        
        // === ENVIRONMENT/NATURE TOPICS ===
        if (lowerTopic.includes('environment') || lowerTopic.includes('nature') || lowerTopic.includes('earth') || 
            lowerTopic.includes('climate') || lowerTopic.includes('sustainability') || lowerTopic.includes('eco') ||
            lowerTopic.includes('green') || lowerTopic.includes('planet') || lowerTopic.includes('forest')) {
            return {
                subject: 'diverse group of people',
                action: 'participating in environmental activity outdoors',
                focus: 'people planting trees, cleaning nature, or celebrating environment with greenery',
                safety: ''
            };
        }
        
        // === HACKATHON/CODING EVENTS (More specific than general tech) ===
        if (lowerTopic.includes('hackathon') || lowerTopic.includes('coding competition') || 
            lowerTopic.includes('code sprint') || lowerTopic.includes('programming contest')) {
            return {
                subject: 'diverse developers intensely coding at laptops',
                action: 'participating in hackathon with multiple screens showing code in collaborative workspace',
                focus: 'laptops with code on screens, energy drinks, sticky notes, teamwork, focused concentration',
                safety: ''
            };
        }
        
        // === EVENT/CONFERENCE TOPICS ===
        if (lowerTopic.includes('conference') || lowerTopic.includes('summit') || lowerTopic.includes('seminar') ||
            lowerTopic.includes('workshop') || lowerTopic.includes('webinar') || lowerTopic.includes('meetup')) {
            return {
                subject: 'engaged audience and speaker',
                action: 'at professional conference or workshop event',
                focus: 'presentation stage, attentive audience, professional networking, event banners',
                safety: ''
            };
        }
        
        // === FOOD/COOKING TOPICS ===
        if (lowerTopic.includes('recipe') || lowerTopic.includes('cooking') || lowerTopic.includes('cuisine') ||
            lowerTopic.includes('chef') || lowerTopic.includes('baking') || lowerTopic.includes('restaurant')) {
            return {
                subject: 'chef or home cook preparing delicious food',
                action: 'cooking in a well-equipped kitchen with fresh ingredients',
                focus: 'colorful fresh ingredients, cooking utensils, steam rising from food, appetizing presentation',
                safety: ''
            };
        }
        
        // === TRAVEL/TOURISM TOPICS ===
        if (lowerTopic.includes('travel') || lowerTopic.includes('tourism') || lowerTopic.includes('vacation') ||
            lowerTopic.includes('destination') || lowerTopic.includes('adventure') || lowerTopic.includes('explore')) {
            return {
                subject: 'happy travelers exploring scenic location',
                action: 'enjoying travel experience at beautiful destination',
                focus: 'stunning scenery, travel gear, adventure spirit, cultural landmarks',
                safety: ''
            };
        }
        
        // === EDUCATION/LEARNING TOPICS ===
        if (lowerTopic.includes('education') || lowerTopic.includes('learning') || lowerTopic.includes('course') ||
            lowerTopic.includes('training') || lowerTopic.includes('student') || lowerTopic.includes('teacher') ||
            lowerTopic.includes('classroom') || lowerTopic.includes('school')) {
            return {
                subject: 'engaged students and instructor',
                action: 'in interactive learning environment with educational materials',
                focus: 'books, tablets, whiteboard, collaborative learning, engaged expressions',
                safety: ''
            };
        }
        
        // === TECHNOLOGY TOPICS ===
        if (lowerTopic.includes('tech') || lowerTopic.includes('digital') || lowerTopic.includes('ai') || 
            lowerTopic.includes('software') || lowerTopic.includes('innovation') || lowerTopic.includes('computer')) {
            return {
                subject: 'tech professionals',
                action: 'working collaboratively with technology in modern office',
                focus: 'innovation, modern devices, bright workspace',
                safety: ''
            };
        }
        
        // === FITNESS/EXERCISE TOPICS ===
        if (lowerTopic.includes('fitness') || lowerTopic.includes('exercise') || lowerTopic.includes('workout') ||
            lowerTopic.includes('gym') || lowerTopic.includes('active') || lowerTopic.includes('sport')) {
            return {
                subject: 'fit healthy people',
                action: 'exercising together in a bright gym or outdoor setting',
                focus: 'active lifestyle, healthy movement, positive energy',
                safety: ''
            };
        }
        
        // === FAMILY/CHILDREN TOPICS ===
        if (lowerTopic.includes('family') || lowerTopic.includes('child') || lowerTopic.includes('parent') ||
            lowerTopic.includes('kid') || lowerTopic.includes('pediatric')) {
            return {
                subject: 'happy family with children',
                action: 'spending quality time together in a comfortable home',
                focus: 'warm family interaction, happy children, comfortable home setting',
                safety: 'happy expressions only, no crying, no distress, no medical procedures'
            };
        }
        
        // === MENTAL HEALTH / WELLNESS TOPICS ===
        if (lowerTopic.includes('mental health') || lowerTopic.includes('stress') || lowerTopic.includes('anxiety') ||
            lowerTopic.includes('wellness') || lowerTopic.includes('mindful') || lowerTopic.includes('relax')) {
            return {
                subject: 'calm relaxed person',
                action: 'in a peaceful serene environment practicing wellness',
                focus: 'peaceful atmosphere, natural light, relaxation, greenery',
                safety: 'no distressed expressions, peaceful expressions only'
            };
        }
        
        // === DEFAULT: Intelligent generic based on topic keywords ===
        // First try simple keyword extraction, mark for potential AI enhancement
        const visualConcept = this.extractVisualConceptFromTopic(topic);
        return {
            subject: visualConcept.subject || 'diverse group of professionals',
            action: visualConcept.action || 'engaged in professional activity',
            focus: visualConcept.focus || 'natural professional interaction',
            safety: 'no inappropriate imagery, natural poses only',
            _needsAIEnhancement: true  // Flag for AI enhancement if needed
        };
    }

    /**
     * Enhanced extractCoreVisual that uses AI as PRIMARY path for any topic.
     * AI extraction produces the most accurate, topic-relevant visual concepts.
     * Hardcoded patterns are used only as a fast fallback if AI fails.
     */
    async extractCoreVisualEnhanced(topic) {
        // Check cache first - avoid redundant API calls for same topic
        if (this._visualCache && this._visualCache.topic === topic) {
            console.log('📋 Using cached visual concept for:', topic.substring(0, 50));
            return this._visualCache.result;
        }
        
        // PRIMARY: Use AI extraction for ALL topics (most accurate for any domain)
        try {
            console.log('🤖 AI visual extraction (primary path) for:', topic.substring(0, 60));
            const aiVisual = await this.extractCoreVisualWithAI(topic);
            this._visualCache = { topic, result: aiVisual };
            return aiVisual;
        } catch (error) {
            console.warn('⚠️ AI visual extraction failed, using pattern fallback:', error.message);
        }
        
        // FALLBACK: Use hardcoded patterns (fast, no API call needed)
        const visual = this.extractCoreVisual(topic);
        this._visualCache = { topic, result: visual };
        return visual;
    }
    
    /**
     * Extract visual concept from any topic dynamically
     * Used as fallback when no specific category matches
     */
    extractVisualConceptFromTopic(topic) {
        const lowerTopic = topic.toLowerCase();
        const words = lowerTopic.split(/\s+/);
        
        // Try to identify the main subject and action from the topic
        let subject = 'professionals';
        let action = 'collaborating';
        let focus = 'professional interaction';
        
        // Look for people-related words
        if (words.some(w => ['patient', 'customer', 'client', 'user'].includes(w))) {
            subject = 'professional helping a customer';
        } else if (words.some(w => ['team', 'group', 'people'].includes(w))) {
            subject = 'diverse team of professionals';
        } else if (words.some(w => ['doctor', 'nurse', 'healthcare', 'medical'].includes(w))) {
            subject = 'healthcare professional';
        }
        
        // Look for action words
        if (words.some(w => ['service', 'help', 'assist', 'support'].includes(w))) {
            action = 'providing helpful service';
        } else if (words.some(w => ['learn', 'education', 'training', 'guide'].includes(w))) {
            action = 'in an educational setting';
        } else if (words.some(w => ['benefit', 'advantage', 'improve'].includes(w))) {
            action = 'demonstrating positive outcomes';
        }
        
        return { subject, action, focus };
    }

    // ============================================================
    // AI-POWERED VISUAL CONCEPT EXTRACTOR (Fallback for unknown topics)
    // Uses GPT to analyze any topic and return visual concept
    // ============================================================
    async extractCoreVisualWithAI(topic) {
        console.log('🤖 Extracting visual concept with AI for:', topic);
        
        const openai = this.getOpenAIClient();
        if (!openai) {
            console.warn('⚠️ OpenAI not available for AI visual extraction, using template');
            return this.extractVisualConceptFromTopic(topic);
        }

        try {
            const response = await openai.chat.completions.create({
                model: process.env.AI_MODEL_NAME || 'gpt-4',
                messages: [
                    {
                        role: 'system',
                        content: `You are a visual concept expert who extracts the BEST visual representation for ANY topic across ALL domains (healthcare, technology, finance, travel, food, pets, sports, education, environment, fashion, and more).

Your goal: Create visual concepts that would make a photograph INSTANTLY recognizable as being about the given topic. A person who knows NOTHING about the context should be able to guess the topic just from the image.

Respond ONLY with valid JSON in this exact format:
{
    "subject": "The main person/people or object (be specific, 3-8 words)",
    "action": "What they are doing or the scene setting (5-12 words)",
    "focus": "Concrete visual elements that represent this topic (list 2-3 specific visible items)",
    "safety": "What to avoid showing (if applicable, otherwise empty string)"
}

CRITICAL GUIDELINES:
- Subject: Be SPECIFIC about who/what. Use domain-appropriate subjects, NOT generic "professionals". Examples:
  * "Best Dog Breeds" → "happy family playing with golden retriever"
  * "Credit Score Tips" → "young adult reviewing financial documents on laptop"
  * "Interior Design Trends" → "modern minimalist living room with designer"
  * "Supply Chain AI" → "logistics manager monitoring warehouse dashboard"
  * "Yoga for Mental Health" → "person in tree pose in peaceful studio"
- Action: Describe a SPECIFIC moment or activity directly related to the topic
- Focus: List CONCRETE, VISIBLE objects/elements that someone could actually SEE in a photo that symbolize this topic (e.g., for cooking: "chef's knife, fresh vegetables, steaming pan")
- DO NOT default to healthcare imagery unless the topic is specifically about healthcare
- DO NOT use generic terms like "professionals in office" unless the topic is about office work

HEALTHCARE/MEDICAL TOPIC RULES (apply if topic involves blood draw, phlebotomy, mobile healthcare, lab tests, etc.):
- Setting MUST be a comfortable HOME environment (living room, front door, kitchen table) - NEVER a mobile clinic van, medical vehicle, or hospital room
- Show the healthcare professional arriving at or sitting in the patient's home - NOT inside a vehicle
- NEVER depict needles, blood, vials, syringes, or the actual blood draw procedure
- Show the PRE-visit moment: greeting at the door, setting up at a table, having a conversation, preparing a small medical bag
- Focus on warmth, trust, and comfort - NOT clinical/medical equipment
- The patient should look relaxed and smiling, in their own home environment
- Props should be minimal: a small professional medical bag, clipboard, a glass of water
- AVOID: mobile medical vans, clinic interiors, hospital settings, medical vehicles, needles, blood collection tubes`
                    },
                    {
                        role: 'user',
                        content: `Extract the best visual concept for this topic:

Topic: "${topic}"

Think about:
1. What specific people/objects should be shown that are UNIQUE to this topic?
2. What activity or scene best represents this topic (not a generic professional scene)?
3. What 2-3 concrete, VISIBLE items would make this image OBVIOUSLY about "${topic}"?

Provide the visual concept as JSON.`
                    }
                ],
                max_tokens: 250,
                temperature: 0.4
            });

            const content = response.choices[0]?.message?.content;
            if (!content) {
                throw new Error('Empty response from GPT');
            }

            // Parse JSON response
            let visualConcept;
            try {
                const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || 
                                 content.match(/```\s*([\s\S]*?)\s*```/) ||
                                 [null, content];
                visualConcept = JSON.parse(jsonMatch[1] || content);
            } catch (parseError) {
                console.warn('Failed to parse AI visual concept, using fallback');
                return this.extractVisualConceptFromTopic(topic);
            }

            console.log('✅ AI visual concept extracted:', visualConcept);

            return {
                subject: visualConcept.subject || 'diverse professionals',
                action: visualConcept.action || 'engaging in relevant activity',
                focus: visualConcept.focus || 'professional and engaging scene',
                safety: visualConcept.safety || 'no inappropriate imagery'
            };

        } catch (error) {
            console.error('❌ AI visual extraction failed:', error.message);
            // Fallback to existing method
            return this.extractVisualConceptFromTopic(topic);
        }
    }

    // ============================================================
    // BUILD FOCUSED PROMPT: Strict max 3 elements rule
    // ============================================================
    buildFocusedPrompt(topic, coreVisual, sceneGuidance) {
        const category = sceneGuidance.category.category;
        const diversity = sceneGuidance.diversity;
        
        // SIMPLE STRUCTURE: Subject + Action + Setting (MAX 3 elements)
        let prompt = '';
        
        // Get safety instructions if available
        const safetyInstructions = coreVisual.safety ? ` IMPORTANT: ${coreVisual.safety}.` : '';
        
        // Anatomical safety: Add natural pose guidance
        const anatomyGuidance = 'natural relaxed pose, anatomically correct, hands naturally at sides';
        
        if (category === 'HEALTHCARE_SERVICE') {
            // Use medium-wide shot instead of close-up to reduce anatomical issues
            prompt = `Photorealistic medium-wide photograph of ${coreVisual.subject}, ${coreVisual.action}, ${anatomyGuidance}. Focus on ${coreVisual.focus}. ${diversity.promptAddition}. Warm natural lighting, documentary photography style.${safetyInstructions} No text, no logos, no cluttered background, no wounds, no injuries, no blood visible, clean healthy skin only.`;
        } else {
            // Non-healthcare: Include topic-specific focus elements for relevancy
            prompt = `Photorealistic photograph of ${coreVisual.subject} ${coreVisual.action}, ${anatomyGuidance}. Focus on ${coreVisual.focus}. ${diversity.promptAddition}. Natural lighting, professional photography.${safetyInstructions} No text, no logos.`;
        }
        
        return prompt;
    }

    // ============================================================
    // ENSURE TOPIC RELEVANCE: Add VISUAL elements, not abstract words
    // This is the key fix - we add concrete visual elements that can be rendered
    // ============================================================
    ensureTopicKeywordsPresent(prompt, topic) {
        if (!topic) return prompt;
        
        const promptLower = prompt.toLowerCase();
        const topicLower = topic.toLowerCase();
        
        // CRITICAL FIX: Filter out abstract words that don't translate to visuals
        // These words cannot be "seen" in an image and should NOT be added to prompts
        const abstractWords = new Set([
            'world', 'day', 'week', 'month', 'year', 'awareness', 'prevention', 
            'international', 'national', 'global', 'annual', 'celebration',
            'importance', 'benefits', 'advantages', 'tips', 'guide', 'how',
            'what', 'why', 'best', 'top', 'essential', 'ultimate', 'complete'
        ]);
        
        const stopWords = new Set([
            'the', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'and', 'or', 
            'is', 'are', 'how', 'what', 'why', 'your', 'our', 'their', 
            'with', 'by', 'at', 'from', 'as', 'this', 'that', 'these'
        ]);
        
        // Extract ONLY visual/concrete topic words (filter out abstract words)
        const topicWords = topicLower.split(/[\s\-]+/)
            .filter(w => !stopWords.has(w) && !abstractWords.has(w) && w.length > 2);
        
        // Check if awareness event - if so, get visual elements
        const awarenessEvent = this.detectAwarenessEvent(topic);
        if (awarenessEvent) {
            console.log(`🎗️ Adding visual elements for ${awarenessEvent.condition} awareness`);
            
            // Add specific visual props instead of abstract words (with defensive checks)
            const props = awarenessEvent.props || [];
            const symbols = awarenessEvent.symbols || [];
            const visualAddition = props[0] || symbols[0];
            
            if (visualAddition && !promptLower.includes(visualAddition.toLowerCase())) {
                const insertion = `, featuring ${visualAddition}`;
                if (prompt.endsWith('.')) {
                    return `${prompt.slice(0, -1)}${insertion}.`;
                }
                return `${prompt}${insertion}.`;
            }
            return prompt;
        }
        
        // Check which VISUAL topic words are missing
        const missingWords = topicWords.filter(word => !promptLower.includes(word));
        
        // If most topic words are present, no change needed
        if (missingWords.length <= 1 || missingWords.length / Math.max(topicWords.length, 1) < 0.3) {
            return prompt;
        }
        
        // Convert abstract concepts to visual elements
        const visualElements = this.convertToVisualElements(missingWords, topic);
        
        if (visualElements.length === 0) {
            return prompt;
        }
        
        const visualAddition = visualElements.slice(0, 2).join(' and ');
        console.log(`📌 Adding visual elements to prompt: ${visualAddition}`);
        
        // Add visual context instead of abstract words
        if (prompt.endsWith('.')) {
            return `${prompt.slice(0, -1)}, with ${visualAddition}.`;
        } else {
            return `${prompt}, with ${visualAddition}.`;
        }
    }

    /**
     * Convert abstract topic words to concrete visual elements
     * @param {Array} words - Topic words that need visual representation
     * @param {string} topic - Full topic for context
     * @returns {Array} - Concrete visual elements that can be rendered
     */
    convertToVisualElements(words, topic) {
        const visualElements = [];
        const lowerTopic = topic.toLowerCase();
        
        // Mapping of abstract concepts to concrete visual elements
        const conceptToVisual = {
            // Health conditions to visual representations
            'diabetes': 'blood glucose monitoring device',
            'heart': 'heart health monitoring equipment',
            'cancer': 'supportive community gathering',
            'mental': 'peaceful meditation setting',
            'stroke': 'brain health educational materials',
            'kidney': 'hydration and healthy lifestyle imagery',
            'liver': 'healthy food choices',
            'lung': 'person breathing fresh air outdoors',
            'obesity': 'active fitness activities',
            'blood': 'donation center with happy donors',
            'alzheimer': 'warm family interaction with elderly',
            'autism': 'colorful inclusive activities',
            'hiv': 'community support and awareness materials',
            'aids': 'red ribbon awareness symbols',
            
            // Activities to visual representations
            'prevention': 'educational health screening',
            'treatment': 'caring healthcare consultation',
            'screening': 'wellness checkup setting',
            'vaccine': 'friendly healthcare consultation',
            'donation': 'grateful community members',
            'exercise': 'people actively exercising',
            'nutrition': 'colorful healthy food spread',
            'wellness': 'relaxed healthy lifestyle scene',
            'fitness': 'active gym or outdoor exercise',
            'meditation': 'peaceful person in calm setting',
            'therapy': 'supportive counseling environment',
            
            // General concepts to visuals
            'health': 'wellness and vitality imagery',
            'support': 'caring community interaction',
            'care': 'compassionate assistance',
            'education': 'informative learning setting',
            'research': 'scientific laboratory environment'
        };
        
        for (const word of words) {
            // Check if we have a direct mapping
            if (conceptToVisual[word]) {
                visualElements.push(conceptToVisual[word]);
                continue;
            }
            
            // Check partial matches
            for (const [concept, visual] of Object.entries(conceptToVisual)) {
                if (word.includes(concept) || concept.includes(word)) {
                    visualElements.push(visual);
                    break;
                }
            }
        }
        
        // If no mappings found, try to extract from condition visuals
        if (visualElements.length === 0) {
            const conditionVisuals = this.getConditionVisuals(topic);
            if (conditionVisuals && conditionVisuals.props) {
                visualElements.push(conditionVisuals.props[0]);
            }
        }
        
        return [...new Set(visualElements)]; // Remove duplicates
    }

    // ============================================================
    // REALISTIC PHOTOGRAPHY ENHANCEMENT: Make images look like real photos
    // Critical for avoiding AI-generated looking images
    // ============================================================
    enhanceForRealisticPhotography(prompt, topic = '') {
        const lowerPrompt = prompt.toLowerCase();
        
        // Check if already has strong realistic photography markers
        const hasRealisticMarkers = 
            (lowerPrompt.includes('photograph') || lowerPrompt.includes('photo')) &&
            (lowerPrompt.includes('dslr') || lowerPrompt.includes('lens') || lowerPrompt.includes('camera'));
        
        if (hasRealisticMarkers) {
            console.log('📷 Prompt already has realistic photography markers');
            return prompt;
        }
        
        // Photography style based on topic type
        let photographyStyle = '';
        const lowerTopic = topic.toLowerCase();
        
        if (lowerTopic.includes('awareness') || lowerTopic.includes('day') || lowerTopic.includes('health')) {
            // Community/awareness events - documentary style
            photographyStyle = 'candid documentary photograph, editorial photography style, shot on Canon EOS R5 with 50mm f/1.4 lens, shallow depth of field, natural ambient lighting';
        } else if (lowerTopic.includes('medical') || lowerTopic.includes('healthcare') || lowerTopic.includes('hospital')) {
            // Medical settings - professional clean style
            photographyStyle = 'professional commercial photograph, clean clinical lighting, shot on Sony A7R IV, sharp focus, high detail';
        } else if (lowerTopic.includes('fitness') || lowerTopic.includes('exercise') || lowerTopic.includes('wellness')) {
            // Fitness/wellness - dynamic action style
            photographyStyle = 'action photograph, sports photography style, fast shutter speed, dynamic composition, Nikon Z9 with 24-70mm lens';
        } else if (lowerTopic.includes('food') || lowerTopic.includes('nutrition') || lowerTopic.includes('diet')) {
            // Food topics - food photography style
            photographyStyle = 'appetizing food photograph, professional food styling, overhead angle, natural window light, macro detail';
        } else {
            // Default - professional documentary style
            photographyStyle = 'professional photograph, candid documentary style, DSLR quality, 85mm portrait lens f/1.8, natural soft lighting';
        }
        
        // Core realistic photography requirements
        const realisticRequirements = [
            'real photograph not illustration',
            'authentic human subjects',
            'natural skin texture and imperfections',
            'realistic environmental details',
            'no artificial plastic look'
        ];
        
        // Build enhanced prompt
        let enhancedPrompt = prompt.trim();
        
        // Add photography style if not too long
        if (enhancedPrompt.length < 300) {
            // Insert photography style at appropriate position
            if (enhancedPrompt.endsWith('.')) {
                enhancedPrompt = enhancedPrompt.slice(0, -1) + `. ${photographyStyle}.`;
            } else {
                enhancedPrompt = `${enhancedPrompt}. ${photographyStyle}.`;
            }
        }
        
        // Add key realistic requirement at the end
        const keyRequirement = realisticRequirements[0];
        if (!lowerPrompt.includes(keyRequirement)) {
            enhancedPrompt += ` ${keyRequirement.charAt(0).toUpperCase() + keyRequirement.slice(1)}.`;
        }
        
        console.log('📷 Enhanced prompt for realistic photography');
        return enhancedPrompt;
    }

    // ============================================================
    // SIMPLIFY COMPLEX PROMPTS: Post-process overly detailed prompts
    // ============================================================
    simplifyPrompt(prompt, maxElements = 3) {
        // Count comma-separated elements in the prompt
        const elements = prompt.split(',').length;
        
        if (elements <= maxElements + 2) {
            return prompt; // Already simple enough
        }
        
        console.log(`⚠️ Prompt has ${elements} elements, simplifying to ~${maxElements}...`);
        
        // Split by sentences and keep only first 2-3
        const sentences = prompt.split(/[.!]/).filter(s => s.trim().length > 10);
        const simplified = sentences.slice(0, 2).join('. ') + '.';
        
        // Ensure photography terms are at the end
        if (!simplified.toLowerCase().includes('8k') && !simplified.toLowerCase().includes('lens')) {
            return simplified + ' Professional photography, 85mm lens, 8K resolution. No text or logos.';
        }
        
        return simplified;
    }

    // ============================================================
    // DYNAMIC: Generate Style Seed from Scene Guidance
    // ============================================================
    async generateStyleSeed(topic, platform = 'instagram') {
        if (this.currentStyleSeed) {
            return this.currentStyleSeed;
        }

        // Get dynamic color palette from sceneTemplateService
        const sceneGuidance = this.getSceneGuidance(topic, platform);
        const colorPalette = sceneGuidance.colors;
        
        this.currentStyleSeed = {
            lighting: colorPalette.lighting || 'Soft diffused natural lighting',
            colorPalette: colorPalette.primary || 'Natural, vibrant colors with warm skin tones',
            mood: colorPalette.mood || 'Professional, trustworthy, approachable',
            photographyStyle: 'Documentary editorial, authentic moments, candid feel',
            avoidColors: colorPalette.avoid || ''
        };

        console.log('🎨 Dynamic style seed generated:', this.currentStyleSeed);
        return this.currentStyleSeed;
    }

    // ============================================================
    // Photography Specs with Camera Distance Guidance
    // ============================================================
    getPhotographySpecs(platform = null) {
        const platformGuidance = platform ? sceneTemplateService.getPlatformGuidance(platform) : null;
        // Default to medium-wide shot to reduce anatomical issues while maintaining engagement
        const cameraDistance = platformGuidance?.cameraDistance || 'Medium-wide shot (waist-up framing)';
        
        return `
CRITICAL REALISM REQUIREMENTS:
- Skin: Natural texture with pores, subtle imperfections, realistic skin tones
- Hands: EXACTLY 5 fingers per hand, natural relaxed positions resting at sides or on a surface
- Eyes: Realistic with natural catchlights, proper iris detail
- Faces: Natural expressions, no plastic or waxy appearance, no exaggerated emotions
- Lighting: Soft diffused natural light, no harsh shadows on faces

ANATOMICAL CORRECTNESS (CRITICAL):
- Body: Natural upright posture, correct proportions, relaxed shoulders
- Poses: Comfortable seated or standing, no complex action poses with extended arms
- Limbs: Correct number of arms and legs, natural joint positions
- Hands: If visible, show relaxed and naturally positioned (not gripping, pointing, or extended)

CAMERA FRAMING:
- Distance: ${cameraDistance}
- Shot on Sony A7R IV, 85mm prime lens, f/1.8 aperture
- Shallow depth of field with bokeh background
- 8K resolution, highly detailed textures
- Documentary photography style, NOT studio portrait`;
    }

    // ============================================================
    // Build Mandatory Elements Section
    // ============================================================
    buildMandatoryElementsSection(keypoints, keywords, visualElements, sceneProps = []) {
        let section = '';

        // Add scene-specific props from template
        if (sceneProps && sceneProps.length > 0) {
            section += `\nSCENE PROPS (include naturally):\n`;
            sceneProps.forEach(prop => {
                section += `- ${prop}\n`;
            });
        }

        if (keypoints && keypoints.length > 0) {
            section += `\nMANDATORY VISUAL ELEMENTS (MUST appear in the image):\n`;
            keypoints.forEach((kp, i) => {
                section += `${i + 1}. "${kp}" - This element MUST be clearly visible\n`;
            });
        }

        if (keywords && keywords.length > 0) {
            section += `\nREQUIRED PROPS/DETAILS from keywords:\n`;
            keywords.forEach(kw => {
                section += `- INCLUDE: ${kw}\n`;
            });
        }

        if (visualElements && visualElements.length > 0) {
            section += `\nSCENE MUST INCLUDE:\n`;
            visualElements.forEach(ve => {
                section += `- ${ve}\n`;
            });
        }

        return section || '\nInfer appropriate visual elements from the topic.\n';
    }

    // ============================================================
    // Content Type Optimization (Blog vs Social)
    // ============================================================
    getContentTypeInstructions(contentType) {
        const instructions = {
            blog: `
BLOG IMAGE COMPOSITION (Square 1:1 for BannerBear Templates):
- Square format with balanced composition
- Leave negative space on one side for text overlay
- Editorial storytelling feel with focused subject
- Clean, professional healthcare imagery
- Subject should occupy 50-60% of frame for impact`,
            social: `
SOCIAL IMAGE COMPOSITION (Square 1:1):
- Centered subject filling 60-70% of frame
- Punchy, scroll-stopping, immediate visual impact
- Minimal background, strong focus on subject
- Bold colors and high contrast
- Action frozen at peak moment`
        };

        return instructions[contentType] || instructions.social;
    }

    // ============================================================
    // MAIN: AI Creative Director with Dynamic Templates
    // ============================================================
    async generateCreativePrompt(topic, keypoints = [], keywords = [], contentType = 'social', platform = null, targetModel = 'freepik') {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                console.warn('OpenAI not available, trying Claude fallback');
                try {
                    const claudeResult = await this.generateWithClaude(topic, keypoints, keywords, contentType, platform, targetModel);
                    return claudeResult;
                } catch (claudeError) {
                    console.warn('Claude also not available, using template fallback');
                    return this.generateFromTemplate(topic, keypoints, keywords, targetModel);
                }
            }

            // Get dynamic scene guidance
            const sceneGuidance = this.getSceneGuidance(topic, platform || 'instagram');
            const sceneTemplate = sceneGuidance.scene;
            const colorPalette = sceneGuidance.colors;
            const platformGuide = sceneGuidance.platform;
            const diversity = sceneGuidance.diversity;
            
            // Parse topic intent with category awareness
            const topicIntent = await this.parseTopicIntent(topic);
            
            // Get style seed based on category
            const styleSeed = await this.generateStyleSeed(topic, platform);
            
            // Build mandatory elements with scene props
            const mandatoryElements = this.buildMandatoryElementsSection(
                keypoints, 
                keywords, 
                topicIntent.visual_elements,
                sceneTemplate.props || []
            );
            
            // Get content type instructions
            const contentTypeInstructions = this.getContentTypeInstructions(contentType);
            
            // Get photography specs with platform awareness
            const photographySpecs = this.getPhotographySpecs(platform);

            console.log('🎨 AI Creative Director generating prompt for:', topic);
            console.log('📊 Category:', sceneGuidance.category.category);
            console.log('🎬 Scene template:', sceneTemplate.scene?.substring(0, 50) + '...');

            // Build dynamic system prompt based on category
            const categoryInstructions = this.buildCategoryInstructions(sceneGuidance, topicIntent);

            // Extract topic keywords for enforcement
            const topicKeywords = sceneGuidance.topicKeywords || sceneTemplateService.extractTopicKeywords(topic);
            
            // ENHANCED: Use AI-powered visual extraction for better topic understanding
            // This uses hardcoded patterns for known topics (fast) and AI for unknown topics (accurate)
            const coreVisual = await this.extractCoreVisualEnhanced(topic);
            console.log('🎯 Core visual extracted:', coreVisual.subject, '-', coreVisual.action);
            
            // ENHANCED SYSTEM PROMPT - Better topic relevance and realistic photography
            const systemPrompt = `You are a professional image prompt writer specializing in creating prompts that generate HIGHLY RELEVANT, REALISTIC photographs.

=== TOPIC (MOST IMPORTANT) ===
"${topic}"
Category: ${sceneGuidance.category.category}

Your prompt MUST clearly represent this topic. Anyone viewing the generated image should immediately understand it relates to "${topic}".

=== VISUAL CONCEPT FOR THIS TOPIC ===
- Main subject: ${coreVisual.subject}
- Scene/Action: ${coreVisual.action}
- Key focus: ${coreVisual.focus}

=== CRITICAL RULES ===
1. The image MUST be obviously about "${topic}" - include visual elements that directly represent the topic
2. MAX 3 visual elements (subject + action + setting)
3. MUST look like a REAL PHOTOGRAPH taken by a professional photographer, NOT AI-generated art
4. Include specific, concrete visual elements that represent the topic (not abstract concepts)

=== PHOTOGRAPHY STYLE ===
- Must look like a REAL photograph, not AI art or illustration
- Even, natural ambient lighting -- NOT dramatic, cinematic, or golden-hour lighting
- Documentary/editorial photography style
- Real human subjects with natural skin texture and subtle imperfections
- Avoid: overexposed windows, lens flares, glowing backlighting, god rays
- Describe lighting as "soft diffused daylight" or "even indoor lighting", never "flooded with sunlight"

=== DIVERSITY ===
${diversity.promptAddition}

=== NEVER INCLUDE ===
- Text, logos, watermarks, signs with writing
- Cluttered props or equipment lists
- Cartoon, illustration, or obviously AI-generated style
- Plastic or artificial-looking skin
- Extra fingers, bad anatomy, deformed hands
- Any medical trauma, wounds, blood, needles, or distressing imagery
- Pain expressions, distressed faces, uncomfortable scenes
- Violence, weapons, or inappropriate content

=== OUTPUT FORMAT ===
Write ONE focused prompt (1-2 sentences) that:
1. Clearly represents "${topic}"
2. Describes a realistic photograph
3. Uses the visual concept provided above

Return ONLY the prompt text. No explanations or commentary.`;

            // ENHANCED: Include keypoints and keywords for better relevance
            const keypointsText = keypoints.length > 0 ? `\nMUST INCLUDE these elements: ${keypoints.slice(0, 3).join(', ')}` : '';
            const keywordsText = keywords.length > 0 ? `\nKey themes: ${keywords.slice(0, 3).join(', ')}` : '';
            
            const userPrompt = `Create a simple, focused image prompt for: "${topic}"

VISUAL CONCEPT:
- Subject: ${coreVisual.subject}
- Scene: ${coreVisual.action}
- Focus: ${coreVisual.focus}
${keypointsText}${keywordsText}

The image MUST clearly represent "${topic}" - make sure anyone looking at the image would understand it relates to this topic.
Keep the prompt to 1-2 sentences MAX.`;

            const response = await openai.chat.completions.create({
                model: process.env.AI_MODEL_NAME || 'gpt-4',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                max_tokens: 200,  // Reduced to enforce shorter outputs
                temperature: 0.4  // Lower for more consistent, focused outputs
            });

            if (!response.choices || !response.choices[0] || !response.choices[0].message) {
                throw new Error('Invalid response from OpenAI');
            }

            let creativePrompt = response.choices[0].message.content.trim();
            
            // SIMPLIFY: Ensure prompt isn't overly complex
            creativePrompt = this.simplifyPrompt(creativePrompt, 3);
            
            // VALIDATION: Verify prompt is relevant to topic before proceeding
            console.log('🔍 Validating prompt relevance to topic...');
            const validation = imageValidationService.verifyTopicRelevance(
                creativePrompt, 
                topic, 
                keypoints
            );
            
            if (!validation.isRelevant) {
                console.warn('⚠️ Prompt relevance low, using focused prompt instead...');
                // Use the focused prompt builder as fallback
                creativePrompt = this.buildFocusedPrompt(topic, coreVisual, sceneGuidance);
                console.log('✅ Using focused prompt:', creativePrompt.substring(0, 80) + '...');
            }
            
            // Light model-specific optimization only (minimal suffix, no bloat)
            creativePrompt = promptOptimizerService.optimizeForModel(creativePrompt, targetModel, sceneGuidance);
            
            // NOTE: Removed ensureTopicKeywordsPresent() - it patches abstract words that dilute the prompt
            // NOTE: Removed enhanceForRealisticPhotography() - camera specs waste character budget;
            //        realistic photography instruction is now baked into the system prompt above
            
            console.log('✨ Creative Prompt Generated:', creativePrompt.substring(0, 100) + '...');
            return creativePrompt;

        } catch (error) {
            console.error('Error in AI Creative Director:', error.message);
            return this.generateWithFallback(topic, keypoints, keywords, contentType, platform, error, targetModel);
        }
    }

    // ============================================================
    // Build Category-Specific Instructions Dynamically
    // ============================================================
    buildCategoryInstructions(sceneGuidance, topicIntent) {
        const category = sceneGuidance.category.category;
        const details = sceneGuidance.category.details || {};
        
        if (category === 'HEALTHCARE_SERVICE') {
            const scenario = sceneGuidance.category.scenario || 'general healthcare';
            return `
HEALTHCARE SERVICE IMAGE (${scenario}):
- Setting: Patient's HOME - living room, front door, or kitchen. NEVER a mobile clinic van, medical vehicle, hospital, or clinic interior.
- Show a friendly healthcare professional in professional attire (blue scrubs or business casual) at the patient's home
- Patient should look relaxed, smiling, in their own comfortable home environment
- Interaction: ${details.interaction || 'Warm greeting, conversation, or preparing for visit - NOT the medical procedure itself'}
- Mood: ${details.mood || 'Warm, professional, comfortable, trustworthy'}
- Props: Small professional medical bag, clipboard. NO needles, NO blood vials, NO syringes, NO medical tubes
- CRITICAL: Do NOT show the actual medical procedure (blood draw, injection, etc.) - show the PRE-visit moment instead
- AVOID: Mobile medical vehicles, ambulances, clinic rooms, hospital corridors, medical equipment close-ups`;
        }
        
        if (category === 'AWARENESS_EVENT') {
            // Check if this is an environment-related awareness event
            const topic = this.currentTopic || '';
            const lowerTopic = topic.toLowerCase();
            const isEnvironmentEvent = lowerTopic.includes('environment') || lowerTopic.includes('earth') || 
                                        lowerTopic.includes('climate') || lowerTopic.includes('nature') ||
                                        lowerTopic.includes('green') || lowerTopic.includes('planet');
            
            if (isEnvironmentEvent) {
                return `
ENVIRONMENT AWARENESS EVENT IMAGE:
- Show diverse people participating in environmental activities (planting trees, recycling, nature cleanup)
- Setting: Outdoor natural environment with trees, greenery, and nature
- DO NOT show healthcare workers, nurses, doctors, or medical settings
- Include symbolic elements: trees, plants, recycling symbols, green imagery, earth/globe
- Tone: Hopeful, eco-friendly, community action
- Focus on nature preservation and environmental action`;
            }
            
            return `
AWARENESS EVENT IMAGE:
- Show community participation and unity
- Use event-appropriate colors: ${details.primaryColor || 'celebratory colors'}
- Include symbolic elements: ${(details.symbols || []).join(', ') || 'awareness ribbons, community gathering'}
- Tone: ${details.tone || 'Hopeful, supportive, community-focused'}
- DO NOT show medical equipment or clinical settings unless topic is health-related
- Focus on hope, community, and action`;
        }
        
        if (category === 'TECHNOLOGY') {
            return `
TECHNOLOGY IMAGE:
- Show modern, innovative environment
- People engaged with technology naturally
- Clean, futuristic aesthetic
- NO outdated equipment or cluttered setups`;
        }
        
        if (category === 'BUSINESS') {
            return `
PROFESSIONAL BUSINESS IMAGE:
- Corporate or professional setting
- Business professionals in appropriate attire
- Confident, productive atmosphere
- Clean, modern office environment`;
        }
        
        if (category === 'NATURE') {
            return `
NATURE/ENVIRONMENT IMAGE:
- Show people connecting with nature outdoors
- Natural setting: forests, parks, gardens, beaches, or landscapes
- Activities: hiking, planting, exploring, conserving nature
- DO NOT show healthcare workers, medical settings, or clinical environments
- Tone: Peaceful, inspiring, eco-friendly`;
        }
        
        if (category === 'LIFESTYLE') {
            return `
LIFESTYLE IMAGE:
- Show real people in authentic daily situations
- Relatable everyday environment
- Natural, candid moment
- Aspirational but achievable lifestyle`;
        }
        
        // General/default - NOT healthcare-focused
        const topic = this.currentTopic || '';
        const isHealthcare = this.isHealthcareRelatedTopic(topic);
        
        return `
GENERAL TOPIC IMAGE for "${topic}":
- Show PEOPLE ACTIVELY DOING the specific activity: ${topicIntent.action}
- Dynamic, engaging, action-oriented scene
- Real-world, authentic setting relevant to the topic
- Natural, relatable moment
${isHealthcare ? '- Healthcare context is appropriate' : '- DO NOT include healthcare workers, nurses, doctors, or medical settings unless the topic specifically requires it'}`;
    }

    // ============================================================
    // FALLBACK CHAIN: GPT-4 → Claude → GPT-3.5 → Template
    // ============================================================
    async generateWithFallback(topic, keypoints, keywords, contentType, platform, originalError, targetModel = 'freepik') {
        console.warn('⚠️ GPT-4 failed, trying Claude Sonnet fallback...');
        
        // FALLBACK 1: Try Claude
        try {
            const claudePrompt = await this.generateWithClaude(topic, keypoints, keywords, contentType, platform, targetModel);
            if (claudePrompt) {
                console.log('✅ Claude fallback succeeded');
                return claudePrompt;
            }
        } catch (claudeError) {
            console.warn('⚠️ Claude also failed:', claudeError.message);
        }

        // FALLBACK 2: Try GPT-3.5-turbo
        console.warn('⚠️ Claude failed, trying GPT-3.5-turbo fallback...');
        try {
            const openai = this.getOpenAIClient();
            if (openai) {
                const sceneGuidance = this.getSceneGuidance(topic, platform || 'instagram');
                
                const response = await openai.chat.completions.create({
                    model: 'gpt-3.5-turbo',
                    messages: [
                        {
                            role: 'system',
                            content: `Create a photorealistic image description that clearly represents the CORE SUBJECT of the topic.
Category: ${sceneGuidance.category.category}
Scene: ${sceneGuidance.scene.scene || 'appropriate setting for the topic'}
Subjects: ${sceneGuidance.scene.subjects || 'people in relevant activity'}
CRITICAL: The image must be instantly recognizable as being about the topic. Focus on the main subject, not generic professional imagery.
Style: editorial, 85mm lens, natural even lighting. 
No text or logos.`
                        },
                        {
                            role: 'user',
                            content: `Topic: "${topic}". Keypoints: ${keypoints.join(', ') || 'None'}. Create a 2-3 sentence image prompt that clearly represents this specific topic.`
                        }
                    ],
                    max_tokens: parseInt(process.env.AI_MAX_TOKENS) || 200,
                    temperature: parseFloat(process.env.AI_TEMPERATURE) || 0.7
                });

                let prompt = response.choices[0].message.content.trim();
                prompt = promptOptimizerService.optimizeForModel(prompt, targetModel);
                prompt = this.enhanceForRealisticPhotography(prompt, topic);
                console.log('✅ GPT-3.5 fallback succeeded');
                return prompt;
            }
        } catch (gpt35Error) {
            console.warn('⚠️ GPT-3.5 also failed:', gpt35Error.message);
        }

        // FALLBACK 3: Static template (always works)
        console.warn('⚠️ All AI models failed, using template fallback...');
        return this.generateFromTemplate(topic, keypoints, keywords, targetModel);
    }

    // ============================================================
    // Claude Fallback Implementation
    // ============================================================
    async generateWithClaude(topic, keypoints, keywords, contentType, platform, targetModel = 'freepik') {
        const anthropic = this.getAnthropicClient();
        if (!anthropic) {
            console.warn('Claude API not available');
            throw new Error('Claude API not available');
        }

        try {
            const sceneGuidance = this.getSceneGuidance(topic, platform || 'instagram');
            const sceneTemplate = sceneGuidance.scene;
            const colorPalette = sceneGuidance.colors;
            const platformGuide = sceneGuidance.platform;
            const diversity = sceneGuidance.diversity;

            const prompt = `You are the AI Creative Director for professional content marketing. You generate image prompts that are HIGHLY RELEVANT to the specific topic provided, regardless of the domain.

TOPIC: "${topic}"
CATEGORY: ${sceneGuidance.category.category}
${sceneGuidance.category.scenario ? `SCENARIO: ${sceneGuidance.category.scenario}` : ''}

CRITICAL RULE: The image MUST be immediately recognizable as being about "${topic}".
- Focus on the CORE SUBJECT of the topic, not just secondary keywords.
- A viewer should instantly understand what the topic is about by looking at the image.
- Example: "Blood Tests for Dehydration" -> show dehydration/hydration imagery, NOT generic nurse with patient.
- Example: "Blood Tests for Diabetes" -> show diabetes management imagery, NOT generic blood draw.

SCENE GUIDANCE (use as secondary reference, not primary):
- Setting: ${sceneTemplate.scene || 'Professional environment appropriate to the topic'}
- Subjects: ${sceneTemplate.subjects || 'Real people in authentic situations relevant to the topic'}
- Interaction: ${sceneTemplate.interaction || 'Natural, engaging interaction related to the topic'}
- Mood: ${sceneTemplate.mood || 'Professional and warm'}

${keypoints.length > 0 ? `MUST SHOW: ${keypoints.join(', ')}` : ''}

COLOR & LIGHTING:
- Colors: ${colorPalette.primary || 'Natural, context-appropriate'}
- Lighting: ${colorPalette.lighting || 'Soft natural light'}

${platform ? `PLATFORM: ${platform.toUpperCase()}
- Composition: ${platformGuide.composition}
- People: ${platformGuide.peopleCount}` : ''}

DIVERSITY: ${diversity.promptAddition}

PHOTOGRAPHY:
- Style: Photorealistic, documentary, authentic, natural lighting

NEVER INCLUDE: text, logos, signs, bad anatomy, empty scenes, exaggerated expressions, cartoon style, wounds, injuries, blood visible, needle marks, scars, bruises, cuts, medical trauma, disturbing imagery, pain expressions, violence, weapons

Create a detailed 2-3 sentence image prompt for: "${topic}"
The image must clearly represent the CORE SUBJECT of the topic - not generic professional/healthcare imagery. Include concrete, visible elements specific to this exact topic.
Focus on positive, professional, welcoming scenes.
Return ONLY the prompt text. No explanations. No bullet points.`;

            const response = await anthropic.messages.create({
                model: 'claude-sonnet-4-20250514',
                max_tokens: 300,
                messages: [
                    {
                        role: 'user',
                        content: prompt
                    }
                ]
            });

            if (!response.content || response.content.length === 0) {
                throw new Error('Claude returned empty response');
            }

            let claudePrompt = response.content[0].text.trim();
            
            // VALIDATION: Verify prompt is relevant to topic
            const topicKeywords = sceneTemplateService.extractTopicKeywords(topic);
            const validation = imageValidationService.verifyTopicRelevance(claudePrompt, topic, keypoints);
            
            if (!validation.isRelevant) {
                console.warn('⚠️ Claude prompt relevance low, applying fixes...');
                claudePrompt = imageValidationService.fixPromptRelevance(claudePrompt, validation, topicKeywords);
            }
            
            // Enhance and optimize
            claudePrompt = promptOptimizerService.enhancePromptDynamically(claudePrompt, sceneGuidance);
            claudePrompt = promptOptimizerService.optimizeForModel(claudePrompt, targetModel);
            claudePrompt = this.enhanceForRealisticPhotography(claudePrompt, topic);
            
            console.log('✨ Claude prompt generated:', claudePrompt.substring(0, 80) + '...');
            return claudePrompt;

        } catch (error) {
            console.error('Error generating with Claude:', error.message);
            throw error;
        }
    }

    // ============================================================
    // Template Fallback (Always Works) - Enhanced with dynamic scene building
    // Now uses topic-specific visuals instead of generic subjects
    // ============================================================
    generateFromTemplate(topic, keypoints = [], keywords = [], targetModel = 'freepik') {
        console.log('📝 Using enhanced dynamic template fallback for:', topic);
        
        // Use fully dynamic scene guidance
        const sceneGuidance = this.getSceneGuidance(topic, 'instagram');
        const dynamicScene = sceneGuidance.scene;
        const diversity = sceneGuidance.diversity;
        const topicKeywords = sceneGuidance.topicKeywords || sceneTemplateService.extractTopicKeywords(topic);
        const dynamicColors = sceneGuidance.colors;
        
        // Get topic-specific visual concept (not generic)
        const coreVisual = this.extractCoreVisual(topic);
        
        // Build template from TOPIC-SPECIFIC elements (not generic "diverse professionals")
        const subjects = coreVisual.subject || dynamicScene.subjects || topicKeywords.subjects[0] || 'professionals';
        const action = coreVisual.action || dynamicScene.interaction || topicKeywords.actions[0] || 'engaged in activity';
        const setting = dynamicScene.scene || 'professional environment';
        const mood = dynamicScene.mood || 'professional and warm';
        const lighting = dynamicColors.lighting || 'soft natural lighting';
        const focusElement = coreVisual.focus || '';
        const safetyNote = coreVisual.safety || '';
        
        // Include keypoints if provided
        const keypointContext = keypoints.length > 0 
            ? ` specifically showing ${keypoints.slice(0, 2).join(' and ')}`
            : '';
        
        // Build prompt with topic-specific elements
        let templatePrompt = `Photorealistic photograph of ${subjects} ${action}`;
        
        // Add setting if not already included
        if (!action.toLowerCase().includes('in a') && !action.toLowerCase().includes('at a')) {
            templatePrompt += ` in ${setting}`;
        }
        
        templatePrompt += keypointContext;
        
        // Add focus element if available
        if (focusElement) {
            templatePrompt += `. Focus on ${focusElement}`;
        }
        
        // Add diversity and mood
        templatePrompt += `. ${diversity.promptAddition}. ${mood} atmosphere`;
        
        // Add technical specs (minimal)
        templatePrompt += `. ${lighting}, natural documentary style`;
        
        // Add explicit topic reference
        templatePrompt += `. About ${topic}`;
        
        // Add safety notes if present
        if (safetyNote) {
            templatePrompt += `. ${safetyNote}`;
        }
        
        templatePrompt += `. No text or logos.`;
        
        // Validate and fix if needed
        const validation = imageValidationService.verifyTopicRelevance(templatePrompt, topic, keypoints);
        if (!validation.isRelevant) {
            templatePrompt = imageValidationService.fixPromptRelevance(templatePrompt, validation, topicKeywords);
        }
        
        // Ensure topic keywords are present
        templatePrompt = this.ensureTopicKeywordsPresent(templatePrompt, topic);
        
        // Add realistic photography enhancement
        templatePrompt = this.enhanceForRealisticPhotography(templatePrompt, topic);
        
        console.log('📝 Enhanced template prompt:', templatePrompt.substring(0, 150) + '...');
        
        return promptOptimizerService.optimizeForModel(templatePrompt, targetModel);
    }

    // ============================================================
    // Generate with Platform-Specific Variation
    // ============================================================
    async generateCreativePromptWithVariation(topic, keypoints = [], keywords = [], platform = 'instagram', targetModel = 'freepik') {
        try {
            const openai = this.getOpenAIClient();
            if (!openai) {
                return this.generateWithClaude(topic, keypoints, keywords, 'social', platform, targetModel);
            }

            // Get dynamic scene guidance for platform
            const sceneGuidance = this.getSceneGuidance(topic, platform);
            const sceneTemplate = sceneGuidance.scene;
            const colorPalette = sceneGuidance.colors;
            const platformGuide = sceneGuidance.platform;
            const diversity = sceneGuidance.diversity;
            
            // Parse topic intent
            const topicIntent = await this.parseTopicIntent(topic);
            
            // Get style seed
            const styleSeed = await this.generateStyleSeed(topic, platform);
            
            // Build mandatory elements
            const mandatoryElements = this.buildMandatoryElementsSection(
                keypoints, 
                keywords, 
                topicIntent.visual_elements,
                sceneTemplate.props || []
            );

            console.log(`🎨 Generating ${platform} variation for: ${topic}`);

            // Check if topic is healthcare-related for special image rules
            const isHealthcareTopic = this.isHealthcareRelatedTopic(topic);

            // Build topic-intent section: AI-parsed intent takes priority over pattern-matched scene
            const hasAIIntent = topicIntent && topicIntent.visual_elements && 
                                topicIntent.visual_elements.length > 0 && 
                                topicIntent.visual_elements[0] !== 'people';
            
            const topicIntentSection = hasAIIntent ? `
PRIMARY VISUAL DIRECTION (from topic analysis - follow this closely):
- Main Subject: ${topicIntent.subject || topic}
- Activity: ${topicIntent.action || 'relevant to the topic'}
- Scene: ${topicIntent.scene_description || `Scene clearly about "${topic}"`}
- MUST INCLUDE these visual elements: ${topicIntent.visual_elements.join(', ')}
- Emotional tone: ${topicIntent.emotion || 'professional and warm'}` : '';

            // Healthcare-specific constraints for social media images
            const healthcareImageRules = isHealthcareTopic ? `
MANDATORY HEALTHCARE IMAGE RULES (this is a healthcare/medical service topic - these rules OVERRIDE all other scene guidance):
- Setting MUST be a comfortable HOME environment (living room, front door greeting, kitchen table) - NEVER a mobile clinic van, ambulance, or medical vehicle interior
- Show the healthcare professional arriving at or sitting in the patient's HOME - NOT inside any vehicle or ambulance
- NEVER depict needles, blood, vials, syringes, or actual blood draw procedures
- Show the PRE-visit moment: greeting at the front door, setting up at a kitchen table, having a friendly conversation in a living room
- Focus on warmth, trust, and comfort - NOT clinical or medical equipment
- The patient should look relaxed and smiling, in their OWN home environment with home furnishings visible
- Props: small professional medical bag, clipboard, glass of water - NO medical devices, IV stands, or clinical equipment
- ABSOLUTELY BANNED: mobile medical vans, ambulance interiors, clinic interiors, hospital rooms, medical vehicles, vehicle seats, masks, needles, blood tubes, clinical equipment` : '';

            const systemPrompt = `You are the AI Creative Director for professional content marketing. You create image prompts that are HIGHLY RELEVANT to the specific topic, regardless of domain.

TOPIC: "${topic}"
CATEGORY: ${sceneGuidance.category.category}

CRITICAL RULE: The image MUST be immediately recognizable as being about "${topic}".
- A viewer should look at the image and instantly understand the topic.
- Focus on the CORE SUBJECT of the topic, not generic professional imagery.
- Example: "Which Blood Tests Indicate Dehydration" should show dehydration-related imagery (water, dry conditions, lab test tubes) NOT just a nurse with a patient.
- Example: "Tips to Improve Your Credit Score" should show finance-related imagery, NOT generic office workers.
${healthcareImageRules}
${topicIntentSection}

FALLBACK SCENE GUIDANCE (use ONLY if the above doesn't provide enough detail):
- Setting: ${sceneTemplate.scene || 'Professional environment appropriate to the topic'}
- Subjects: ${sceneTemplate.subjects || 'Real people in authentic situations relevant to the topic'}
- Mood: ${sceneTemplate.mood || 'Professional and warm'}

PLATFORM: ${platform.toUpperCase()}
- Composition: ${platformGuide.composition}
- Camera: ${platformGuide.cameraDistance || 'Medium shot'}
- People: ${platformGuide.peopleCount}
- Emotion: ${platformGuide.emotion}

${mandatoryElements}

STYLE:
- Lighting: Even natural daylight, NOT dramatic or cinematic. No golden hour, no god rays, no lens flare
- Colors: ${colorPalette.primary || styleSeed.colorPalette}
- Technical: Photorealistic, natural skin texture, real photograph not AI art
- AVOID in prompt language: "flooded with light", "bathed in sunlight", "dramatic lighting", "cinematic"

DIVERSITY: ${diversity.promptAddition}

NEVER INCLUDE: ${sceneGuidance.negatives.slice(0, 10).join(', ')}, wounds, injuries, blood visible, needle marks, medical trauma, disturbing imagery, pain expressions, violence, weapons, horror, cartoon style, text, logos, overexposed lighting, cinematic effects, lens flare${isHealthcareTopic ? ', mobile clinic van, ambulance interior, medical vehicle, vehicle seats, hospital room, clinic interior, masks, surgical gloves' : ''}

Return ONLY a 2-3 sentence image prompt. The image must clearly represent the CORE SUBJECT of "${topic}" - not just generic professional/healthcare imagery. Focus on positive, welcoming scenes. Use EVEN, NATURAL lighting descriptions only. No explanations.`;

            const response = await openai.chat.completions.create({
                model: process.env.AI_MODEL_NAME || 'gpt-4',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: `Create ${platform} image prompt for: "${topic}"` }
                ],
                max_tokens: 250,
                temperature: 0.9
            });

            let prompt = response.choices[0].message.content.trim();
            prompt = promptOptimizerService.optimizeForModel(prompt, targetModel);
            
            // Append short realism clause to combat AI-looking output
            if (!prompt.toLowerCase().includes('real photograph')) {
                prompt += '. Real photograph, natural skin texture, even lighting.';
            }
            
            console.log(`✨ ${platform} prompt generated:`, prompt.substring(0, 80) + '...');
            return prompt;

        } catch (error) {
            console.error(`Error generating ${platform} prompt:`, error.message);
            return this.generateWithFallback(topic, keypoints, keywords, 'social', platform, error, targetModel);
        }
    }

    // ============================================================
    // Main Entry Point
    // ============================================================
    async generateImageDescription(content, contentType, platform = null, customDescription = '', targetModel = 'freepik') {
        try {
            console.log('Generating image description for:', { contentType, platform, hasCustomDescription: !!customDescription, targetModel });

            if (customDescription && customDescription.trim()) {
                console.log('Using custom description');
                const enhancedDescription = await this.enhanceCustomDescription(customDescription, contentType, platform, targetModel);
                return {
                    description: enhancedDescription,
                    custom_input: customDescription,
                    content_type: contentType,
                    platform: platform,
                    success: true,
                    custom_used: true
                };
            }

            const topic = this.currentTopic || 'Professional topic';
            const keypoints = this.currentKeypoints || [];
            const keywords = this.currentKeywords || [];

            const creativePrompt = await this.generateCreativePrompt(topic, keypoints, keywords, contentType, platform, targetModel);

            return {
                description: creativePrompt,
                openai_input: creativePrompt,
                content_type: contentType,
                platform: platform,
                success: true,
                fallback_used: false
            };

        } catch (error) {
            console.error('Error generating image description:', error.message);
            const fallbackDescription = this.getFallbackDescription(contentType, platform);
            return {
                description: fallbackDescription,
                fallback_used: true,
                content_type: contentType,
                platform: platform,
                success: true,
                error: error.message
            };
        }
    }

    async enhanceCustomDescription(customDescription, contentType, platform, targetModel = 'freepik') {
        try {
            console.log('🎨 Enhancing custom description:', customDescription.substring(0, 50) + '...');
            
            // Input validation
            if (!customDescription || customDescription.trim().length < 5) {
                console.warn('⚠️ Custom description too short, returning as-is');
                return customDescription || 'Professional scene with people';
            }
            
            const openai = this.getOpenAIClient();
            if (!openai) {
                console.warn('⚠️ OpenAI not available, using basic enhancement');
                return this.basicEnhanceCustomDescription(customDescription, targetModel);
            }

            const topic = this.currentTopic || 'Professional topic';
            const sceneGuidance = this.getSceneGuidance(topic, platform || 'instagram');
            const colorPalette = sceneGuidance.colors;
            const diversity = sceneGuidance.diversity;
            
            // Determine if this is a healthcare topic or general topic
            const isHealthcareTopic = this.isHealthcareRelatedTopic(topic);
            const categoryContext = isHealthcareTopic 
                ? 'healthcare and medical professional photography' 
                : 'professional photography relevant to the specific topic';

            // Model-specific style guidance
            const modelStyles = {
                freepik: 'ultra-photorealistic stock photography style, shot on Sony A7R IV with 85mm f/1.4 lens, shallow depth of field with bokeh',
                dalle: 'real photograph NOT illustration NOT AI art NOT digital render, authentic documentary photography with natural imperfections, shot on professional DSLR camera, realistic skin texture, candid moment captured',
                gemini: 'natural documentary photography, authentic candid moment captured, professional DSLR quality'
            };
            const targetStyle = modelStyles[targetModel] || modelStyles.freepik;

            // System prompt for role definition - DYNAMIC based on topic
            const systemPrompt = `You are a professional image prompt engineer specializing in ${categoryContext}.
Your role is to transform user ideas into detailed, photorealistic image prompts that produce stunning, authentic images.

CRITICAL: Generate images SPECIFICALLY relevant to the topic "${topic}". 
${isHealthcareTopic ? 'This IS a healthcare topic - include healthcare professionals.' : 'This is NOT a healthcare topic - DO NOT include nurses, doctors, medical scrubs, or healthcare settings unless explicitly requested.'}

CRITICAL CONSTRAINTS:
- Output ONLY the enhanced prompt text (2-3 sentences, 80-150 words)
- NO explanations, labels, or bullet points
- NO markdown formatting
- Focus on ONE clear moment/scene
- Keep it simple but vivid
- Images MUST be directly relevant to: ${topic}`;

            // Detailed user prompt
            const userPrompt = `CONTEXT:
- Topic: "${topic}"
- Category: ${sceneGuidance.category.category}
- Platform: ${platform || 'general social media'}

USER'S IDEA:
"${customDescription}"

ENHANCE THIS INTO A PROFESSIONAL IMAGE PROMPT:

SCENE REQUIREMENTS:
1. SUBJECTS: ${diversity.promptAddition} naturally interacting
2. SETTING: ${sceneGuidance.scene.scene || 'Professional environment appropriate to the topic'}
3. ACTION: What specific action/moment are they doing? (based on user's idea)
4. MOOD: ${sceneGuidance.scene.mood || 'Professional, warm, and authentic'}

VISUAL STYLE:
- Lighting: ${colorPalette.lighting || 'Soft natural lighting with gentle shadows'}
- Colors: ${colorPalette.primary || 'Natural, warm tones'}
- Style: ${targetStyle}

MUST AVOID (include "no X" for these):
- Text, words, letters, numbers, logos, watermarks
- Distorted faces, extra limbs, bad anatomy
- Cartoon, illustration, 3D render styles
- Empty scenes without people
- Overly staged or stock photo poses
- Wounds, injuries, blood visible, needle marks, scars, bruises
- Medical trauma, injection sites, puncture marks, cuts
- Pain expressions, distressed faces, disturbing imagery

OUTPUT:
Write the enhanced image prompt as 2-3 flowing sentences describing what the image shows.
Focus on positive, welcoming scenes with clean healthy skin. Return ONLY the prompt text.`;

            const response = await openai.chat.completions.create({
                model: process.env.AI_MODEL_NAME || 'gpt-4',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                max_tokens: 350,
                temperature: 0.5  // Lower for consistency
            });

            if (!response.choices || !response.choices[0] || !response.choices[0].message) {
                throw new Error('Invalid response from OpenAI');
            }

            let enhanced = response.choices[0].message.content.trim();
            
            // Clean up AI response - remove any markdown formatting or labels
            enhanced = enhanced.replace(/^(Enhanced Prompt:|Image Prompt:|Prompt:)/i, '').trim();
            enhanced = enhanced.replace(/^["']|["']$/g, '').trim();
            enhanced = enhanced.replace(/^-\s*/gm, '');
            
            // Simplify if too complex
            enhanced = this.simplifyPrompt(enhanced, 4);
            
            // Validate topic relevance
            console.log('🔍 Validating enhanced prompt relevance...');
            const validation = imageValidationService.verifyTopicRelevance(
                enhanced, 
                topic, 
                this.currentKeypoints || []
            );
            
            if (!validation.isRelevant) {
                console.warn('⚠️ Enhanced prompt relevance low, fixing...');
                const topicKeywords = sceneTemplateService.extractTopicKeywords(topic);
                enhanced = imageValidationService.fixPromptRelevance(enhanced, validation, topicKeywords);
            }
            
            // Preserve user's key words
            const customWords = customDescription.toLowerCase().split(/\s+/).filter(w => w.length > 4);
            const enhancedLower = enhanced.toLowerCase();
            const missingKeyWords = customWords.filter(w => !enhancedLower.includes(w)).slice(0, 2);
            
            if (missingKeyWords.length > 0) {
                console.log(`📌 Preserving user's key concepts: ${missingKeyWords.join(', ')}`);
                enhanced = enhanced.replace(/\.$/, `, specifically showing ${missingKeyWords.join(' and ')}.`);
            }
            
            // Model-specific optimization
            enhanced = promptOptimizerService.optimizeForModel(enhanced, targetModel, sceneGuidance);
            
            console.log('✨ Custom description enhanced:', enhanced.substring(0, 100) + '...');
            return enhanced;

        } catch (error) {
            console.error('Error enhancing custom description:', error.message);
            return this.basicEnhanceCustomDescription(customDescription, targetModel);
        }
    }

    // Basic enhancement fallback when AI is unavailable
    basicEnhanceCustomDescription(customDescription, targetModel = 'freepik') {
        const topic = this.currentTopic || 'Professional topic';
        const sceneGuidance = this.getSceneGuidance(topic, 'instagram');
        const diversity = sceneGuidance.diversity;
        const isHealthcare = this.isHealthcareRelatedTopic(topic);
        
        // Only add healthcare-specific constraints for healthcare topics
        const safetyConstraints = isHealthcare 
            ? 'No text, logos, distortions, wounds, injuries, or blood visible. Clean healthy skin only.'
            : 'No text, logos, or distortions.';
        
        let basicEnhanced = `Photorealistic photograph showing ${customDescription}. ${diversity.promptAddition}. ${sceneGuidance.scene.mood || 'Professional and engaging'} atmosphere. Natural lighting, 85mm lens, f/1.8, documentary style, 8K resolution. Specifically about ${topic}. ${safetyConstraints}`;
        
        return promptOptimizerService.optimizeForModel(basicEnhanced, targetModel);
    }

    // Generate for multiple platforms
    async generateMultipleSocialDescriptions(content, platforms, customDescription = '', targetModel = 'freepik') {
        try {
            const topic = this.currentTopic || 'Professional topic';
            const keypoints = this.currentKeypoints || [];
            const keywords = this.currentKeywords || [];

            // Reset caches for new batch
            this.currentStyleSeed = null;
            this.currentSceneGuidance = null;
            
            // Pre-generate style seed for consistency
            await this.generateStyleSeed(topic, platforms[0] || 'instagram');

            const descriptions = [];
            
            for (const platform of platforms) {
                try {
                    let prompt = '';
                    
                    if (customDescription) {
                        prompt = await this.enhanceCustomDescription(customDescription, 'social', platform, targetModel);
                    } else {
                        prompt = await this.generateCreativePromptWithVariation(topic, keypoints, keywords, platform, targetModel);
                    }
                    
                    descriptions.push({
                        platform,
                        description: prompt,
                        success: true,
                        provider: 'openai'
                    });
                } catch (error) {
                    console.error(`Error generating description for ${platform}:`, error.message);
                    descriptions.push({
                        platform, 
                        description: this.getFallbackDescription('social', platform),
                        success: true,
                        provider: 'fallback'
                    });
                }
            }

            return {
                descriptions,
                totalGenerated: descriptions.filter(d => d.success).length,
                totalFailed: descriptions.filter(d => !d.success).length
            };

        } catch (error) {
            console.error('Error generating multiple social descriptions:', error.message);
            throw error;
        }
    }

    // Legacy method support
    analyzeTopicContext(topic) {
        const sceneGuidance = this.getSceneGuidance(topic, 'instagram');
        return {
            setting: sceneGuidance.scene.scene || 'professional setting',
            colors: sceneGuidance.colors.primary || 'neutral tones',
            mood: sceneGuidance.scene.mood || 'professional',
            isHealthcare: sceneGuidance.category.category === 'HEALTHCARE_SERVICE'
        };
    }

    // Legacy platform variation support
    getPlatformVariation(platform) {
        return sceneTemplateService.getPlatformGuidance(platform);
    }

    getFallbackDescription(contentType, platform) {
        const topic = this.currentTopic || 'Professional topic';
        const sceneGuidance = this.getSceneGuidance(topic, platform || 'instagram');
        const diversity = sceneGuidance.diversity;
        const subjects = sceneGuidance.scene.subjects || `${diversity.promptAddition} in relevant activity`;
        const setting = sceneGuidance.scene.scene || 'professional setting';
        
        return `Photorealistic photograph of ${subjects} in ${setting}, clearly representing ${topic}. ${sceneGuidance.scene.mood || 'Professional atmosphere'}. Natural even lighting, 85mm lens, f/1.8, documentary style. No text or logos.`;
    }
}

module.exports = new ImageDescriptionService();
