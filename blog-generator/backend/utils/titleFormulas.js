const company = require('../config/company');

/**
 * Title Formula Registry
 * 
 * Provides dynamic title and heading formulas with randomization
 * to reduce repetitive phrasing across blog posts.
 */

/**
 * CTA/Action Section Heading Formulas
 * These are used for the call-to-action section before FAQs
 */
const CTA_FORMULAS = [
    {
        id: 'problem-solved',
        template: 'No More {painPoint}',
        examples: [
            'No More 6 AM Lab Appointments',
            'No More Dragging Kids to the Clinic',
            'No More Long Waits for Blood Work',
            'No More Rearranging Your Schedule'
        ],
        description: 'Addresses a specific pain point the topic solves'
    },
    {
        id: 'outcome-question',
        template: 'What If {desirableOutcome}?',
        examples: [
            'What If Blood Work Fit Into Your Lunch Break?',
            'What If Lab Day Didn\'t Mean Missing Work?',
            'What If Getting Blood Drawn Was Actually Easy?',
            'What If You Never Had to Visit a Lab Again?'
        ],
        description: 'Poses a question about a desirable outcome'
    },
    {
        id: 'benefit-statement',
        template: '{benefit}: {howItHappens}',
        examples: [
            'Lab Results in 48 Hours: Without Leaving Your Desk',
            'Routine Blood Work: On Your Schedule, Not Theirs',
            'Professional Care: Right at Your Doorstep',
            'Stress-Free Testing: In Your Own Home'
        ],
        description: 'States benefit with how it\'s achieved'
    },
    {
        id: 'transformation',
        template: 'From {oldFrustration} to {newReality}',
        examples: [
            'From Waiting Rooms to Living Rooms',
            'From Traffic Jams to Morning Coffee',
            'From Clinic Hassles to Home Comfort',
            'From Scheduling Nightmares to Easy Booking'
        ],
        description: 'Shows the before/after transformation'
    },
    {
        id: 'audience-specific',
        template: 'For {audience}: {solution}',
        examples: [
            'For Busy Parents: Lab Work That Doesn\'t Disrupt the Day',
            'For Seniors: Blood Draws Without the Drive',
            'For Professionals: Healthcare That Works Around You',
            'For Caregivers: One Less Thing to Coordinate'
        ],
        description: 'Targets a specific audience with their solution'
    },
    {
        id: 'time-based',
        template: 'The {time}-Minute Solution to {problem}',
        examples: [
            'The 15-Minute Solution to Skipped Lab Work',
            'A 10-Minute Visit That Replaces a 2-Hour Trip',
            'The 20-Minute Answer to Blood Draw Anxiety',
            'One Quick Visit: All Your Lab Work Done'
        ],
        description: 'Emphasizes time savings'
    },
    {
        id: 'hidden-cost',
        template: 'The Hidden Cost of {oldWay}',
        examples: [
            'The Hidden Cost of Clinic Visits',
            'The Hidden Cost of Delaying Blood Work',
            'The Hidden Cost of Traditional Lab Appointments',
            'What Waiting Rooms Really Cost You'
        ],
        description: 'Reveals hidden costs of the old approach'
    },
    {
        id: 'quick-action',
        template: '{number} Minutes. {benefit}. Done.',
        examples: [
            '15 Minutes. Professional Blood Draw. Done.',
            '10 Minutes. Lab Work Complete. Done.',
            'One Appointment. All Tests. Done.',
            'Quick Visit. Expert Care. Done.'
        ],
        description: 'Short punchy action statement'
    },
    {
        id: 'skip-keep',
        template: 'Skip the {painPoint}, Keep the {benefit}',
        examples: [
            'Skip the Waiting Room, Keep the Quality Care',
            'Skip the Commute, Keep the Professional Service',
            'Skip the Hassle, Keep the Accuracy',
            'Skip the Crowds, Keep the Convenience'
        ],
        description: 'Trade-off statement'
    },
    {
        id: 'switching',
        template: 'Why {audience} Are Switching to {newWay}',
        examples: [
            'Why Busy Professionals Are Switching to Mobile Phlebotomy',
            'Why Families Are Choosing Home Blood Draws',
            'Why Seniors Prefer At-Home Lab Services',
            'Why More Patients Are Going Mobile'
        ],
        description: 'Social proof style heading'
    },
    {
        id: 'ready-check',
        template: 'Ready for {benefit}?',
        examples: [
            'Ready for Hassle-Free Blood Work?',
            'Ready for Lab Tests on Your Terms?',
            'Ready to Skip the Waiting Room?',
            'Ready for Healthcare That Comes to You?'
        ],
        description: 'Direct question to reader'
    },
    {
        id: 'simple-truth',
        template: '{topic} Doesn\'t Have to Be {negative}',
        examples: [
            'Blood Work Doesn\'t Have to Be a Hassle',
            'Lab Tests Don\'t Have to Disrupt Your Day',
            'Getting Blood Drawn Doesn\'t Have to Be Stressful',
            'Healthcare Doesn\'t Have to Be Inconvenient'
        ],
        description: 'Challenges negative assumption'
    }
];

/**
 * H2 Section Heading Patterns
 * These are used for main content sections
 */
const H2_PATTERNS = [
    {
        id: 'problem-question',
        template: 'Why {specificProblem} Makes {topic} Harder',
        examples: [
            'Why Waiting Rooms Make Blood Work Harder Than It Needs to Be',
            'Why Traditional Labs Aren\'t Working for Busy Families',
            'Why Scheduling Conflicts Keep You From Getting Tested'
        ]
    },
    {
        id: 'what-happens',
        template: 'What Happens When {scenario}?',
        examples: [
            'What Happens When You Can\'t Get to the Lab?',
            'What Happens During a Home Blood Draw?',
            'What Happens If You Skip Your Blood Work?'
        ]
    },
    {
        id: 'comparison',
        template: '{this} vs {that}: The Real Difference',
        examples: [
            'Clinic Parking vs. Your Couch: Where Blood Draws Actually Happen',
            'Lab Visits vs. Home Visits: A Side-by-Side Look',
            'Traditional Labs vs. Mobile Phlebotomy: What Changes'
        ]
    },
    {
        id: 'time-experience',
        template: 'The {time}-Minute {topic} Experience',
        examples: [
            'The 10-Minute Blood Draw That Happens in Your Kitchen',
            'The 15-Minute Appointment That Replaces a Half-Day Trip',
            'The Quick Visit That Gets Everything Done'
        ]
    },
    {
        id: 'audience-how',
        template: 'For {audience}: How {topic} Changes {outcome}',
        examples: [
            'For Busy Parents: Fitting Lab Work Into a Packed Schedule',
            'For Seniors: Getting Blood Work Without the Stress',
            'For Working Professionals: Testing That Fits Your Calendar'
        ]
    },
    {
        id: 'action-benefit',
        template: '{verb}ing Your Way to {benefit}',
        examples: [
            'Scheduling Your Way to Stress-Free Blood Work',
            'Simplifying Your Path to Regular Health Monitoring',
            'Streamlining How You Handle Lab Requirements'
        ]
    },
    {
        id: 'myth-buster',
        template: 'The Truth About {misconception}',
        examples: [
            'The Truth About Home Blood Draws',
            'The Truth About Mobile Phlebotomy Costs',
            'The Truth About At-Home Lab Services'
        ]
    },
    {
        id: 'what-sees',
        template: 'What {person} Sees When {event}',
        examples: [
            'What Your Doctor Sees When Results Come Back Faster',
            'What Patients Notice About Home Blood Draws',
            'What Makes Mobile Phlebotomy Different'
        ]
    },
    {
        id: 'real-reason',
        template: 'The Real Reason {problem} Happens',
        examples: [
            'The Real Reason People Skip Blood Tests',
            'The Real Reason Lab Visits Take So Long',
            'The Real Reason Scheduling Is So Frustrating'
        ]
    },
    {
        id: 'most-miss',
        template: 'What Most People Miss About {topic}',
        examples: [
            'What Most People Miss About Mobile Phlebotomy',
            'What Most Patients Don\'t Know About Home Blood Draws',
            'What Often Gets Overlooked About At-Home Testing'
        ]
    },
    {
        id: 'myth-reality',
        template: '{topic}: Myth vs Reality',
        examples: [
            'Home Blood Draws: Myth vs Reality',
            'Mobile Phlebotomy: Myth vs Reality',
            'At-Home Lab Services: Myth vs Reality'
        ]
    },
    {
        id: 'when-works',
        template: 'When {situation}, Here\'s What Works',
        examples: [
            'When You Can\'t Get to the Lab, Here\'s What Works',
            'When Scheduling Is Impossible, Here\'s What Works',
            'When Traditional Options Fail, Here\'s What Works'
        ]
    },
    {
        id: 'behind-scenes',
        template: 'Behind the Scenes: How {process} Works',
        examples: [
            'Behind the Scenes: How Mobile Blood Draws Work',
            'Behind the Scenes: What Happens After Your Sample',
            'Behind the Scenes: How We Get to You'
        ]
    },
    {
        id: 'numbers-tell',
        template: 'What the Numbers Tell Us About {topic}',
        examples: [
            'What the Numbers Tell Us About Lab Wait Times',
            'What the Numbers Tell Us About Patient Satisfaction',
            'What the Numbers Tell Us About Home Healthcare'
        ]
    },
    {
        id: 'step-by-step',
        template: 'Your {topic} Experience, Step by Step',
        examples: [
            'Your Home Blood Draw, Step by Step',
            'Your Mobile Phlebotomy Visit, Step by Step',
            'Booking to Results, Step by Step'
        ]
    }
];

/**
 * Banned CTA Headings - These should never be used
 */
const BANNED_CTA_HEADINGS = [
    'Your Path Forward',
    'Key Takeaways',
    'Bottom Line',
    'The Bottom Line',
    'In Conclusion',
    'Final Thoughts',
    'Wrapping Up',
    'Ready to Get Started',
    'Take the Next Step',
    'Healthcare That Comes to You',
    'The Path to Better Health',
    'Start Your Journey',
    'Making It Happen',
    'Moving Forward',
    'What\'s Next',
    'Taking Action',
    'Your Next Move',
    'Let\'s Get Started',
    'Time to Act',
    'The Choice Is Yours',
    `At ${company.name}, we...`
];

/**
 * Banned H2 Headings - These generic headings should never be used
 */
const BANNED_H2_HEADINGS = [
    'Benefits of',
    'How It Works',
    'Why Choose',
    'What to Expect',
    'Getting Started',
    'The Bottom Line',
    'Key Takeaways',
    'Final Thoughts',
    'In Conclusion',
    'Understanding',
    'The Importance of',
    'Why Matters',
    'Everything You Need to Know',
    'A Complete Guide',
    'What You Should Know',
    'Things to Consider',
    'Making the Right Choice'
];

/**
 * Section Format Types (Issue 2 - UAT-2)
 * Each section in a blog must follow a DIFFERENT format to break repetitive structure.
 * The AI is assigned a format per section and must follow its constraints.
 */
const SECTION_FORMAT_TYPES = [
    {
        id: 'narrative',
        label: 'Narrative',
        description: '2-3 flowing paragraphs with storytelling. NO bullets, NO lists. Use anecdotes, patient perspectives, or descriptive explanation.',
        allowed: ['<p>', '<strong>', '<em>', '<a>'],
        notAllowed: ['<ul>', '<li>', '<table>'],
        example: 'Write 2-3 paragraphs that tell a mini-story or paint a picture. Use conversational flow, varied sentence lengths, and specific details.'
    },
    {
        id: 'qa',
        label: 'Q&A Style',
        description: 'Open with a QUESTION as the H2 heading (e.g. "What Happens During a Home Blood Draw?"). First paragraph answers directly. Second paragraph elaborates with detail.',
        allowed: ['<p>', '<strong>', '<em>', '<a>'],
        notAllowed: ['<ul>', '<li>', '<table>'],
        example: 'H2 is a question. First sentence answers it directly. Then elaborate with 1-2 more paragraphs of supporting detail.'
    },
    {
        id: 'comparison',
        label: 'Comparison/Table',
        description: 'Use a comparison table to present side-by-side data. One short intro paragraph, then a <table>, then one short closing paragraph interpreting the data.',
        allowed: ['<p>', '<strong>', '<em>', '<a>', '<table>', '<tbody>', '<tr>', '<td>'],
        notAllowed: ['<ul>', '<li>'],
        example: 'Short intro paragraph, then a 3-5 row comparison table, then a brief paragraph explaining what the data means for the reader.'
    },
    {
        id: 'practical',
        label: 'Practical Guidance',
        description: 'Step-by-step or checklist format. One intro paragraph, then a SHORT bullet list (3-5 specific items), then a closing paragraph. This is the ONLY format where bullets are allowed.',
        allowed: ['<p>', '<strong>', '<em>', '<a>', '<ul>', '<li>'],
        notAllowed: ['<table>'],
        example: 'Brief intro, then 3-5 specific actionable bullet points (not generic benefits), then a brief closing paragraph.'
    },
    {
        id: 'scenario',
        label: 'Scenario-Based',
        description: 'Start with a specific patient scenario or real-world situation. First paragraph paints the picture ("Picture this:" or "Consider this:"). Second paragraph explains what this means. Third paragraph connects to the solution.',
        allowed: ['<p>', '<strong>', '<em>', '<a>'],
        notAllowed: ['<ul>', '<li>', '<table>'],
        example: 'Open with "Picture this:" or a specific patient story, then explain the significance, then connect to the topic solution.'
    }
];

/**
 * Transition Phrase Rotation Pools (Issue 7, 9 - UAT-2)
 * Grouped by intent. Each blog gets a unique random subset.
 * These replace the previously hardcoded transitions that were overused.
 */
const TRANSITION_PHRASES = {
    // For introducing a key point
    keyPoint: [
        'Here\'s the thing:',
        'What matters here:',
        'The key takeaway:',
        'What this comes down to:',
        'The important part:',
        'Here\'s what counts:',
        'What you should know:',
        'The main point:'
    ],
    // For adding surprising or overlooked info
    surprising: [
        'But here\'s what most people miss:',
        'What often goes unnoticed:',
        'The part nobody talks about:',
        'Here\'s the piece most patients overlook:',
        'What catches people off guard:',
        'The surprising detail:',
        'Few people realize this, but',
        'What the data actually shows:'
    ],
    // For pivoting or changing direction
    pivot: [
        'That said,',
        'On the flip side,',
        'Looking at it differently,',
        'At the same time,',
        'There\'s another angle here:',
        'Consider the other side:',
        'Then again,',
        'With that in mind,'
    ],
    // For positive shifts or encouraging info
    positive: [
        'The encouraging part:',
        'What\'s worth knowing:',
        'Where it gets interesting:',
        'The upside:',
        'Here\'s where things improve:',
        'On a practical note:',
        'The silver lining:',
        'What makes this manageable:'
    ],
    // For connecting to the reader
    connecting: [
        'If this sounds like your situation,',
        'For anyone dealing with this,',
        'You\'re not alone in this.',
        'This is a common frustration.',
        'Many patients share this experience.',
        'If you\'ve been there,',
        'This probably resonates if',
        'Chances are you\'ve felt this way.'
    ]
};

/**
 * Phrase Rotation Pools (Issue 9 - UAT-2)
 * Prevents the same CTA phrases, section openers, and transitions
 * from repeating across multiple blog posts.
 */
const PHRASE_ROTATION_POOLS = {
    // CTA action phrases - rotated per blog
    ctaPhrases: [
        'Check if we serve your area',
        'See if mobile phlebotomy is available near you',
        'Find out if your ZIP code is covered',
        'Explore your options for at-home blood draws',
        'Learn whether we can come to you',
        'Discover if home blood draws are available in your area',
        'See what scheduling options are open in your location',
        'Look into mobile blood draw services near you',
        'Check availability for your address',
        'Find your nearest mobile phlebotomy option'
    ],
    // Section opening phrases - rotated per blog
    sectionOpeners: [
        'Let\'s break this down.',
        'Here\'s how this plays out in practice.',
        'This is where it gets practical.',
        'So what does this actually look like?',
        'Let\'s get specific.',
        'Now for the part that matters most.',
        'Here\'s the practical side.',
        'This is the part most people want to know.',
        'Let\'s talk specifics.',
        'What does this mean day to day?',
        'Here\'s where things get real.',
        'Time to look at this from a patient\'s perspective.',
        'Let\'s put this in context.',
        'Here is what this looks like in practice.',
        'Now, the details that matter.'
    ],
    // Banned overused transitions - these must NEVER appear
    bannedTransitions: [
        'The reality',
        'The reality is',
        'The good news',
        'The good news is',
        'For best outcomes',
        'Sound familiar?',
        'Furthermore',
        'Moreover',
        'Additionally',
        'In conclusion',
        'It\'s worth noting',
        'Firstly',
        'Secondly',
        'Lastly',
        'To summarize',
        'At the end of the day',
        'When it comes to',
        'It should be mentioned',
        'One thing to consider',
        'It\'s important to note',
        'It goes without saying',
        'As we know',
        'In today\'s world',
        'In today\'s healthcare'
    ]
};

/**
 * Title Formula Registry
 * Main export with utility methods
 */
const TitleFormulaRegistry = {
    ctaFormulas: CTA_FORMULAS,
    h2Patterns: H2_PATTERNS,
    bannedCtaHeadings: BANNED_CTA_HEADINGS,
    bannedH2Headings: BANNED_H2_HEADINGS,
    sectionFormatTypes: SECTION_FORMAT_TYPES,
    transitionPhrases: TRANSITION_PHRASES,
    phraseRotationPools: PHRASE_ROTATION_POOLS,

    /**
     * Shuffle array using Fisher-Yates algorithm
     * @param {Array} array - Array to shuffle
     * @returns {Array} - Shuffled copy of array
     */
    shuffle(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    },

    /**
     * Get random CTA formulas
     * @param {number} count - Number of formulas to return
     * @returns {Array} - Random subset of CTA formulas
     */
    getRandomCtaFormulas(count = 3) {
        const shuffled = this.shuffle(this.ctaFormulas);
        return shuffled.slice(0, Math.min(count, shuffled.length));
    },

    /**
     * Get random H2 patterns
     * @param {number} count - Number of patterns to return
     * @returns {Array} - Random subset of H2 patterns
     */
    getRandomH2Patterns(count = 5) {
        const shuffled = this.shuffle(this.h2Patterns);
        return shuffled.slice(0, Math.min(count, shuffled.length));
    },

    /**
     * Format CTA formulas for prompt injection
     * @param {string} topic - Blog topic for context
     * @param {number} count - Number of formulas to include
     * @returns {string} - Formatted prompt string
     */
    formatCtaFormulasForPrompt(topic, count = 4) {
        const formulas = this.getRandomCtaFormulas(count);
        let prompt = `\n============================================================
CTA HEADING OPTIONS (Pick ONE - make it specific to "${topic}"):
============================================================\n`;

        formulas.forEach((formula, i) => {
            const letter = String.fromCharCode(65 + i); // A, B, C, D...
            prompt += `\nFormula ${letter} - ${formula.description}:
  Template: "${formula.template}"
  Examples: "${formula.examples[0]}" / "${formula.examples[1]}"`;
        });

        prompt += `\n
IMPORTANT: 
- Pick ONE formula and customize it specifically for "${topic}"
- NEVER use generic versions or banned headings
- Make the heading unique and topic-specific\n`;

        return prompt;
    },

    /**
     * Format H2 patterns for prompt injection
     * @param {string} topic - Blog topic for context
     * @param {number} count - Number of patterns to include
     * @returns {string} - Formatted prompt string
     */
    formatH2PatternsForPrompt(topic, count = 6) {
        const patterns = this.getRandomH2Patterns(count);
        let prompt = `\n============================================================
H2 HEADING PATTERNS (Use variety - don't repeat patterns):
============================================================\n`;

        patterns.forEach((pattern, i) => {
            const letter = String.fromCharCode(65 + i); // A, B, C, D...
            prompt += `\nPattern ${letter}: "${pattern.template}"
  Example: "${pattern.examples[0]}"`;
        });

        prompt += `\n
HEADING RULES:
- Each H2 must be SPECIFIC and UNIQUE to "${topic}"
- Maximum 8-10 words per heading
- NO two headings should follow the same pattern
- Create SPECIFIC headings that reflect actual content
- Each heading should make the reader curious\n`;

        return prompt;
    },

    /**
     * Format banned headings for prompt inclusion
     * @returns {string} - Formatted prompt string with banned headings
     */
    formatBannedHeadingsForPrompt() {
        let prompt = `\n============================================================
BANNED HEADINGS (NEVER USE - These are overused):
============================================================

BANNED CTA/ACTION HEADINGS:
${this.bannedCtaHeadings.map(h => `  ❌ "${h}"`).join('\n')}

BANNED GENERIC H2 HEADINGS (NEVER start with these):
${this.bannedH2Headings.map(h => `  ❌ "${h}..."`).join('\n')}\n`;

        return prompt;
    },

    /**
     * Get complete title/heading prompt section
     * Combines all formula, pattern, and banned heading information
     * @param {string} topic - Blog topic
     * @returns {string} - Complete formatted prompt section
     */
    getCompleteHeadingPrompt(topic) {
        return this.formatCtaFormulasForPrompt(topic, 4) +
               this.formatH2PatternsForPrompt(topic, 6) +
               this.formatBannedHeadingsForPrompt();
    },

    /**
     * Get rotated section formats for a blog post
     * Randomly assigns a format to each section, ensuring variety.
     * @param {number} sectionCount - Number of main sections
     * @returns {Array} - Array of format assignments for each section
     */
    getRotatedSectionFormats(sectionCount = 5) {
        const formats = this.shuffle([...this.sectionFormatTypes]);
        const assignments = [];
        
        for (let i = 0; i < sectionCount; i++) {
            // Cycle through shuffled formats, ensuring no two adjacent sections share a format
            assignments.push(formats[i % formats.length]);
        }
        
        // Ensure at least one 'comparison' format exists (table is required)
        const hasComparison = assignments.some(a => a.id === 'comparison');
        if (!hasComparison && sectionCount >= 3) {
            // Replace the middle section with comparison
            const midIndex = Math.floor(sectionCount / 2);
            assignments[midIndex] = this.sectionFormatTypes.find(f => f.id === 'comparison');
        }
        
        // Ensure at most ONE 'practical' format (the only one allowing bullets)
        let practicalCount = 0;
        for (let i = 0; i < assignments.length; i++) {
            if (assignments[i].id === 'practical') {
                practicalCount++;
                if (practicalCount > 1) {
                    // Replace excess practical with narrative or scenario
                    const replacements = this.sectionFormatTypes.filter(f => f.id === 'narrative' || f.id === 'scenario');
                    assignments[i] = replacements[Math.floor(Math.random() * replacements.length)];
                }
            }
        }
        
        return assignments;
    },

    /**
     * Format section format assignments for prompt injection
     * @param {number} sectionCount - Number of main sections
     * @returns {string} - Formatted prompt string with section format instructions
     */
    formatSectionFormatsForPrompt(sectionCount = 5) {
        const assignments = this.getRotatedSectionFormats(sectionCount);
        
        let prompt = `\n============================================================
SECTION FORMAT ROTATION (CRITICAL - Each section MUST use its assigned format):
============================================================
Each main section MUST follow the format assigned below. This prevents repetitive structure.

`;
        assignments.forEach((format, i) => {
            prompt += `SECTION ${i + 1} FORMAT: **${format.label}**
  ${format.description}
  Guide: ${format.example}
  Allowed tags: ${format.allowed.join(', ')}
  NOT allowed: ${format.notAllowed.join(', ') || 'none'}

`;
        });
        
        prompt += `CRITICAL RULES:
- Each section MUST follow its assigned format type - do NOT deviate
- Sections should feel DIFFERENT from each other in rhythm, pacing, and structure
- Only the "Practical Guidance" format allows bullet lists
- Only the "Comparison/Table" format uses a table element
- "Narrative" and "Scenario-Based" sections must be pure flowing paragraphs
- "Q&A" sections must have a question as the H2 heading\n`;
        
        return prompt;
    },

    /**
     * Get rotated transition phrases for a blog post
     * Returns a unique random subset of transitions per blog.
     * @param {number} count - Number of transitions to return
     * @returns {Object} - Object with selected transitions by category
     */
    getRotatedTransitions(count = 5) {
        const selected = {};
        const categories = Object.keys(this.transitionPhrases);
        
        // Pick one from each category, shuffled
        for (const category of categories) {
            const phrases = this.shuffle([...this.transitionPhrases[category]]);
            selected[category] = phrases[0];
        }
        
        return selected;
    },

    /**
     * Format rotated transitions for prompt injection
     * @returns {string} - Formatted prompt string with allowed transitions
     */
    formatTransitionsForPrompt() {
        const selected = this.getRotatedTransitions();
        
        let prompt = `\n============================================================
ALLOWED TRANSITION PHRASES FOR THIS BLOG (use ONLY these - do NOT reuse any):
============================================================
Use each transition AT MOST ONCE. If you need more transitions, write original ones.

`;
        const labels = {
            keyPoint: 'Introducing a key point',
            surprising: 'Adding surprising info',
            pivot: 'Pivoting direction',
            positive: 'Positive shift',
            connecting: 'Connecting with reader'
        };
        
        for (const [category, phrase] of Object.entries(selected)) {
            prompt += `- ${labels[category] || category}: "${phrase}"\n`;
        }
        
        prompt += `
BANNED TRANSITIONS (NEVER use these - they are overused across blogs):
${this.phraseRotationPools.bannedTransitions.map(t => `  X "${t}"`).join('\n')}

CRITICAL: Each transition phrase must appear AT MOST ONCE in the entire blog.
If a transition does not add new information, remove it entirely.\n`;
        
        return prompt;
    },

    /**
     * Get rotated CTA and section opener phrases for this blog
     * @returns {Object} - Object with ctaPhrase and sectionOpeners
     */
    getRotatedPhrases() {
        return {
            ctaPhrase: this.shuffle([...this.phraseRotationPools.ctaPhrases])[0],
            sectionOpeners: this.shuffle([...this.phraseRotationPools.sectionOpeners]).slice(0, 3)
        };
    },

    /**
     * Format rotated phrases for prompt injection
     * @returns {string} - Formatted prompt string
     */
    formatRotatedPhrasesForPrompt() {
        const phrases = this.getRotatedPhrases();
        
        let prompt = `\n============================================================
CTA & SECTION OPENER PHRASES FOR THIS BLOG:
============================================================
CTA phrase to use: "${phrases.ctaPhrase}"

Section opener options (use at most 1-2, vary with your own):
${phrases.sectionOpeners.map(o => `- "${o}"`).join('\n')}

RULE: Never repeat the same phrase twice in a single blog.\n`;
        
        return prompt;
    },

    /**
     * Validate a heading against banned lists
     * @param {string} heading - Heading to validate
     * @returns {Object} - Validation result with isValid and reason
     */
    validateHeading(heading) {
        const headingLower = heading.toLowerCase();

        // Check against banned CTA headings
        for (const banned of this.bannedCtaHeadings) {
            if (headingLower.includes(banned.toLowerCase())) {
                return {
                    isValid: false,
                    reason: `Contains banned phrase: "${banned}"`
                };
            }
        }

        // Check against banned H2 prefixes
        for (const banned of this.bannedH2Headings) {
            if (headingLower.startsWith(banned.toLowerCase())) {
                return {
                    isValid: false,
                    reason: `Starts with banned prefix: "${banned}"`
                };
            }
        }

        // Check for overly long headings
        const wordCount = heading.split(/\s+/).length;
        if (wordCount > 12) {
            return {
                isValid: false,
                reason: `Heading too long: ${wordCount} words (max 12)`
            };
        }

        return { isValid: true };
    }
};

module.exports = TitleFormulaRegistry;
module.exports.CTA_FORMULAS = CTA_FORMULAS;
module.exports.H2_PATTERNS = H2_PATTERNS;
module.exports.BANNED_CTA_HEADINGS = BANNED_CTA_HEADINGS;
module.exports.BANNED_H2_HEADINGS = BANNED_H2_HEADINGS;
module.exports.SECTION_FORMAT_TYPES = SECTION_FORMAT_TYPES;
module.exports.TRANSITION_PHRASES = TRANSITION_PHRASES;
module.exports.PHRASE_ROTATION_POOLS = PHRASE_ROTATION_POOLS;
