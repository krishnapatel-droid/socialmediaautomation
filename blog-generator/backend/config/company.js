/**
 * Company Configuration Module
 * 
 * Centralizes all company-specific information that was previously hardcoded.
 * Values are read from environment variables with sensible defaults.
 * 
 * Usage:
 *   const company = require('./config/company');
 *   console.log(company.name); // "myOnsite Healthcare" or custom value
 */

const company = {
    // Basic company information
    name: process.env.COMPANY_NAME || 'myOnsite Healthcare',
    website: process.env.COMPANY_WEBSITE || 'https://myonsitehealthcare.com',
    
    // Company history and stats
    foundedYear: process.env.COMPANY_FOUNDED_YEAR || '2004',
    patientsServed: process.env.COMPANY_PATIENTS_SERVED || '200000',
    satisfactionRate: process.env.COMPANY_SATISFACTION_RATE || '99',
    ontimeRate: process.env.COMPANY_ONTIME_RATE || '95',
    
    // Services
    primaryService: process.env.COMPANY_PRIMARY_SERVICE || 'mobile phlebotomy and at-home healthcare services',
    
    // ============================================================
    // CRITICAL SERVICE DEFINITIONS - Accuracy is mandatory
    // ============================================================
    
    // WHAT MYONSITE HEALTHCARE PROVIDES DIRECTLY (PHLEBOTOMY = BLOOD COLLECTION)
    servicesProvided: [
        'Mobile phlebotomy - blood draws at your home, office, or care facility',
        'Specimen collection - collecting blood and other samples',
        'Specimen processing and transport to partner laboratories',
        'Anticoagulation monitoring specimen collection (INR/PT testing samples)',
        'Clinical trial specimen collection and support services',
        'Corporate wellness event blood draws and specimen collection',
        'Home blood draws for patients with mobility limitations',
        'Flexible scheduling including evenings and weekends',
        'Certified, trained mobile phlebotomists who come to you'
    ],
    
    // KEY DISTINCTION: Phlebotomy vs Lab Testing vs Diagnosis
    serviceDistinctions: {
        phlebotomy: 'BLOOD COLLECTION - This is what myOnsite does. Our phlebotomists draw blood and collect specimens.',
        labTesting: 'LAB ANALYSIS - Partner laboratories analyze the specimens. myOnsite transports samples to labs.',
        diagnosis: 'MEDICAL DIAGNOSIS - Doctors interpret lab results and make diagnoses. myOnsite does not diagnose.'
    },
    
    // WHAT MYONSITE DOES NOT PROVIDE (CRITICAL - NEVER CLAIM THESE)
    servicesNOTProvided: [
        'Lab analysis or testing (partner labs do this)',
        'Medical diagnoses or interpretations',
        'Medical treatment or prescriptions',
        'Mammograms or any imaging services (X-rays, MRI, CT, ultrasound)',
        'Eye exams or vision testing',
        'Hearing tests',
        'Physical examinations',
        'Vaccinations or immunizations',
        'EKG/ECG testing',
        'Surgery or medical procedures',
        'Primary care or urgent care services',
        'Direct patient diagnosis from test results'
    ],
    
    // BANNED PHRASES - Never use these in blog content
    bannedServiceClaims: [
        'myOnsite performs mammograms',
        'myOnsite provides eye exams',
        'myOnsite offers imaging services',
        'myOnsite diagnoses',
        'myOnsite tests your blood', // Wrong - labs test, we collect
        'myOnsite analyzes', // Wrong - labs analyze
        'myOnsite provides full diagnostic services',
        'myOnsite offers physical exams',
        'myOnsite gives vaccinations',
        'myOnsite provides EKG',
        'our lab tests', // Wrong - partner labs test
        'we test your blood', // Wrong - we collect, labs test
        'we analyze your samples', // Wrong - labs analyze
        'our diagnostic services' // Wrong - we are phlebotomy, not diagnostics
    ],
    
    // CORRECT PHRASING TO USE
    correctServicePhrasing: [
        'myOnsite collects blood samples',
        'myOnsite draws blood',
        'our phlebotomists collect specimens',
        'samples are sent to partner labs for analysis',
        'blood is drawn and transported to accredited laboratories',
        'your doctor receives the results from the lab',
        'partner labs analyze the specimens we collect',
        'we provide specimen collection services'
    ],
    
    // ============================================================
    // SERVICE BOUNDARY TEMPLATE (UAT-2 Issue 5)
    // Three-part distinction that must appear in every blog
    // ============================================================
    serviceBoundaryTemplate: {
        collection: 'myOnsite Healthcare collects your blood samples at your location',
        labAnalysis: 'Partner laboratories analyze the specimens and run the tests',
        interpretation: 'Your healthcare provider interprets the results and makes medical decisions',
        htmlSnippet: '<p><strong>How it works:</strong> myOnsite Healthcare sends a certified phlebotomist to collect your blood samples. Those samples are transported to accredited partner laboratories for analysis. Your healthcare provider then receives and interprets the results.</p>',
        shortVersion: 'myOnsite collects samples, partner labs run tests, and your provider interprets results'
    },
    
    // Vague phrases that blur service boundaries - map to correct phrasing
    vagueServicePhrases: [
        { vague: 'blood tests conducted at home', correct: 'blood samples collected at home' },
        { vague: 'blood tests at home', correct: 'blood sample collection at home' },
        { vague: 'testing at home', correct: 'specimen collection at home' },
        { vague: 'home blood testing', correct: 'home blood sample collection' },
        { vague: 'at-home blood testing', correct: 'at-home blood sample collection' },
        { vague: 'confirming dehydration', correct: 'collecting samples that may indicate dehydration' },
        { vague: 'confirming diabetes', correct: 'collecting samples used to monitor diabetes' },
        { vague: 'confirming anemia', correct: 'collecting samples that help identify anemia' },
        { vague: 'diagnosing conditions', correct: 'collecting specimens used in diagnosis' },
        { vague: 'tests for dehydration', correct: 'collects samples that labs test for dehydration markers' },
        { vague: 'run your blood tests', correct: 'collect your blood samples for lab testing' },
        { vague: 'perform blood tests', correct: 'perform blood draws for lab analysis' },
        { vague: 'do your blood work', correct: 'draw your blood for lab processing' }
    ],
    
    // ============================================================
    // SERVICE COVERAGE - CRITICAL: Not available everywhere
    // ============================================================
    
    // Coverage disclaimer - MUST be included in blogs
    coverageInfo: {
        summary: 'myOnsite coordinates mobile phlebotomy services across select areas in the United States',
        availability: 'Services are available in select ZIP codes and locations - not everywhere',
        checkAvailability: 'Check availability in your area by visiting myonsitehealthcare.com or calling (941) 271-0701',
        disclaimer: 'Availability varies by ZIP code and request type. Contact us to confirm service in your area.'
    },
    
    // NEVER claim nationwide coverage without disclaimer
    bannedCoverageClaims: [
        'available everywhere',
        'nationwide availability',
        'we serve all states',
        'available in all areas',
        'no matter where you live',
        'anywhere in the country'
    ],
    
    // CORRECT coverage phrasing
    correctCoveragePhrasing: [
        'available in select areas',
        'services in many locations across the US',
        'check if we serve your area',
        'availability varies by ZIP code',
        'contact us to confirm service in your location',
        'serving patients in select ZIP codes'
    ],
    
    // Contact info for availability check
    contactForCoverage: {
        phone: '(941) 271-0701',
        altPhone: '(877) 686-4440',
        website: 'myonsitehealthcare.com/coverage-areas/',
        action: 'Check your ZIP code for availability'
    },
    
    // ============================================================
    // INTERNAL LINKS DATABASE - Organized by Category
    // Select 3-5 relevant links based on blog topic
    // ============================================================
    internalLinks: {
        // Core Service Pages (13 links)
        services: [
            { url: 'https://myonsitehealthcare.com/', anchor: 'myOnsite Healthcare', context: 'homepage, general company reference' },
            { url: 'https://myonsitehealthcare.com/mobile-phlebotomy-services/', anchor: 'mobile phlebotomy services', context: 'main service page, blood draw services' },
            { url: 'https://myonsitehealthcare.com/home-blood-draws/', anchor: 'home blood draw services', context: 'at-home blood collection' },
            { url: 'https://myonsitehealthcare.com/why-use-a-mobile-phlebotomist/', anchor: 'why choose mobile phlebotomy', context: 'benefits of mobile service' },
            { url: 'https://myonsitehealthcare.com/why-myonsite-healthcare/', anchor: 'why myOnsite Healthcare', context: 'company differentiators' },
            { url: 'https://myonsitehealthcare.com/phlebotomy-overview/', anchor: 'phlebotomy services overview', context: 'general phlebotomy info' },
            { url: 'https://myonsitehealthcare.com/myonsite-services-coverage/', anchor: 'service coverage areas', context: 'where we operate' },
            { url: 'https://myonsitehealthcare.com/event-services/', anchor: 'corporate event services', context: 'workplace health events' },
            { url: 'https://myonsitehealthcare.com/anti-coagulation/', anchor: 'anticoagulation testing', context: 'blood thinner monitoring' },
            { url: 'https://myonsitehealthcare.com/product/boston-heart-kit-draw/', anchor: 'Boston Heart kit draw', context: 'specialty testing, heart health kit' },
            { url: 'https://myonsitehealthcare.com/legal-professionals/', anchor: 'legal blood draw services', context: 'legal evidence collection, forensic phlebotomy' },
            { url: 'https://myonsitehealthcare.com/providers/', anchor: 'provider services', context: 'healthcare provider partnerships' },
            { url: 'https://myonsitehealthcare.com/deliver/', anchor: 'specimen delivery services', context: 'lab specimen transport' }
        ],
        
        // Clinical Trials & Research (16 links)
        clinicalResearch: [
            { url: 'https://myonsitehealthcare.com/clinical-trials-and-research-services/', anchor: 'clinical trial services', context: 'research support' },
            { url: 'https://myonsitehealthcare.com/clinical-trials/', anchor: 'clinical trials', context: 'trial participation' },
            { url: 'https://myonsitehealthcare.com/blog/the-impact-of-mobile-phlebotomy-in-clinical-trials/', anchor: 'mobile phlebotomy in clinical trials', context: 'research benefits' },
            { url: 'https://myonsitehealthcare.com/blog/why-are-clinical-trials-so-expensive/', anchor: 'clinical trial costs explained', context: 'trial economics' },
            { url: 'https://myonsitehealthcare.com/blog/7-common-concerns-about-clinical-trial-participation/', anchor: 'clinical trial FAQs', context: 'trial concerns addressed' },
            { url: 'https://myonsitehealthcare.com/blog/decentralized-clinical-trials/', anchor: 'decentralized clinical trials', context: 'DCT info' },
            { url: 'https://myonsitehealthcare.com/blog/6-reasons-you-should-participate-in-clinical-trials/', anchor: 'reasons to join clinical trials', context: 'trial benefits' },
            { url: 'https://myonsitehealthcare.com/blog/guide-to-implementing-mobile-specimen-collection-in-decentralized-trials-dct/', anchor: 'mobile specimen collection in DCTs', context: 'DCT implementation' },
            { url: 'https://myonsitehealthcare.com/blog/five-data-management-best-practices-in-decentralized-clinical-trials/', anchor: 'data management in decentralized trials', context: 'DCT data best practices' },
            { url: 'https://myonsitehealthcare.com/blog/5-best-practices-for-decentralized-remote-monitoring-implementation-with-mobile-phlebotomy/', anchor: 'remote monitoring best practices', context: 'DCT remote monitoring' },
            { url: 'https://myonsitehealthcare.com/blog/in-home-health-services-improve-clinical-research-patient-retention/', anchor: 'improving clinical trial patient retention', context: 'trial retention strategies' },
            { url: 'https://myonsitehealthcare.com/blog/making-dct-a-reality-myonsites-innovative-services-and-software-solutions/', anchor: 'making DCTs a reality', context: 'DCT services and software' },
            { url: 'https://myonsitehealthcare.com/blog/why-the-growth-of-mobile-phlebotomy-services-are-inevitable-in-clinical-trials/', anchor: 'growth of mobile phlebotomy in clinical trials', context: 'trial industry trends' },
            { url: 'https://myonsitehealthcare.com/blog/revolutionizing-clinical-trials-the-surprising-benefits-of-home-phlebotomy-services/', anchor: 'benefits of home phlebotomy for clinical trials', context: 'trial innovation' },
            { url: 'https://myonsitehealthcare.com/blog/clinical-research-virtual-monitoring-benefits-using-at-home-services/', anchor: 'virtual monitoring in clinical research', context: 'remote trial monitoring' },
            { url: 'https://myonsitehealthcare.com/blog/future-strategies-for-mobile-specimen-collection-in-clinical-trials/', anchor: 'future of specimen collection in trials', context: 'trial logistics strategy' },
            { url: 'https://myonsitehealthcare.com/blog/advancing-clinical-trials-myonsites-cutting-edge-technology-and-mobile-services-revolutionize-distributed-studies/', anchor: 'advancing clinical trials with technology', context: 'trial technology innovation' },
            { url: 'https://myonsitehealthcare.com/blog/mobile-phlebotomy-impact-on-patient-recruitment-in-clinical-trials/', anchor: 'mobile phlebotomy and patient recruitment', context: 'trial recruitment' },
            { url: 'https://myonsitehealthcare.com/blog/top-3-challenges-of-mobile-specimen-collection-in-decentralized-trials/', anchor: 'challenges of mobile specimen collection', context: 'DCT challenges' },
            { url: 'https://myonsitehealthcare.com/blog/increasing-access-to-clinical-trials-and-vaccines-innovate-adopt-and-engage/', anchor: 'increasing clinical trial access', context: 'trial access and vaccines' },
            { url: 'https://myonsitehealthcare.com/blog/elevating-clinical-research-the-benefits-of-myonsites-ilearn-system-for-cros-and-sites/', anchor: 'iLearn system for clinical research', context: 'CRO training platform' }
        ],
        
        // Blood Draw & Phlebotomy Techniques (11 links)
        phlebotomyTechniques: [
            { url: 'https://myonsitehealthcare.com/blog/venipuncture-techniques-mastering-the-art-of-blood-collection/', anchor: 'venipuncture techniques', context: 'blood draw methods' },
            { url: 'https://myonsitehealthcare.com/blog/the-importance-of-accurate-phlebotomy-in-disease-diagnosis/', anchor: 'accurate phlebotomy for diagnosis', context: 'diagnostic accuracy' },
            { url: 'https://myonsitehealthcare.com/blog/how-to-perform-venipuncture-steps-tips-and-safety-essentials/', anchor: 'venipuncture steps and safety', context: 'procedure guide' },
            { url: 'https://myonsitehealthcare.com/blog/butterfly-needle-vs-straight-needle-whats-the-real-difference/', anchor: 'butterfly vs straight needle', context: 'needle types' },
            { url: 'https://myonsitehealthcare.com/blog/how-to-make-veins-bigger-for-blood-draw/', anchor: 'tips to make veins easier to find', context: 'vein visibility' },
            { url: 'https://myonsitehealthcare.com/blog/how-to-apply-a-tourniquet-for-a-blood-draw/', anchor: 'proper tourniquet application', context: 'tourniquet technique' },
            { url: 'https://myonsitehealthcare.com/blog/which-color-tube-for-what-test/', anchor: 'blood tube colors explained', context: 'specimen tubes' },
            { url: 'https://myonsitehealthcare.com/blog/how-many-vials-of-blood-can-be-drawn-at-once/', anchor: 'how much blood can be drawn', context: 'blood volume safety' },
            { url: 'https://myonsitehealthcare.com/blog/excellence-in-venipuncture-for-optimal-patient-comfort-and-care/', anchor: 'venipuncture for patient comfort', context: 'comfortable blood draws' },
            { url: 'https://myonsitehealthcare.com/blog/enhancing-phlebotomy-expertise-a-commitment-to-continuous-professional-development/', anchor: 'phlebotomy professional development', context: 'phlebotomy training and expertise' },
            { url: 'https://myonsitehealthcare.com/blog/blood-draw-phlebotomy-services/', anchor: 'blood draw phlebotomy services', context: 'phlebotomy service overview' }
        ],
        
        // Patient Preparation & Experience (11 links)
        patientExperience: [
            { url: 'https://myonsitehealthcare.com/blog/tips-for-an-easier-blood-draw/', anchor: 'tips for easier blood draws', context: 'patient preparation' },
            { url: 'https://myonsitehealthcare.com/blog/faint-during-blood-draws-and-how-to-stop-it/', anchor: 'preventing fainting during blood draws', context: 'vasovagal response' },
            { url: 'https://myonsitehealthcare.com/blog/blood-draw-bruising-a-patients-guide-to-causes-and-care/', anchor: 'managing blood draw bruising', context: 'post-draw care' },
            { url: 'https://myonsitehealthcare.com/blog/symptoms-and-prevention-of-nerve-damage-blood-draw/', anchor: 'preventing nerve damage', context: 'safety concerns' },
            { url: 'https://myonsitehealthcare.com/blog/what-to-eat-after-a-blood-draw/', anchor: 'what to eat after blood work', context: 'post-draw nutrition' },
            { url: 'https://myonsitehealthcare.com/blog/can-you-work-out-after-a-blood-draw-heres-the-real-deal/', anchor: 'exercising after blood draws', context: 'post-draw activity' },
            { url: 'https://myonsitehealthcare.com/blog/fasting-vs-non-fasting-blood-tests-what-you-need-to-know/', anchor: 'fasting vs non-fasting tests', context: 'test preparation' },
            { url: 'https://myonsitehealthcare.com/blog/how-long-should-you-fast-before-a-blood-draw/', anchor: 'fasting requirements for blood tests', context: 'fasting guidelines' },
            { url: 'https://myonsitehealthcare.com/blog/mobile-phlebotomy-5-smart-check-before-book/', anchor: 'what to check before booking', context: 'booking preparation' },
            { url: 'https://myonsitehealthcare.com/blog/tips-for-physician-appointment/', anchor: 'tips for physician appointments', context: 'doctor visit preparation' },
            { url: 'https://myonsitehealthcare.com/blog/how-do-the-covid-19-home-tests-work/', anchor: 'how COVID-19 home tests work', context: 'home testing, covid testing' }
        ],
        
        // Special Populations (9 links)
        specialPopulations: [
            { url: 'https://myonsitehealthcare.com/blog/mobile-phlebotomy-for-special-needs-patients-care-that-comes-to-you/', anchor: 'mobile phlebotomy for special needs patients', context: 'special needs care' },
            { url: 'https://myonsitehealthcare.com/blog/the-benefits-of-mobile-phlebotomy-for-oncology-patients-a-convenience-approach-to-improving-patient-outcomes/', anchor: 'mobile phlebotomy for cancer patients', context: 'oncology support' },
            { url: 'https://myonsitehealthcare.com/blog/tips-for-aging-in-place/', anchor: 'healthcare tips for aging at home', context: 'senior care' },
            { url: 'https://myonsitehealthcare.com/blog/8-preventive-health-screenings-for-older-adults/', anchor: 'health screenings for seniors', context: 'preventive care' },
            { url: 'https://myonsitehealthcare.com/blog/tips-about-autism-parenting/', anchor: 'healthcare tips for autism families', context: 'autism support' },
            { url: 'https://myonsitehealthcare.com/blog/beyond-the-clinic-how-myonsite-supports-icu-at-home-care-with-excellence-and-innovation/', anchor: 'ICU at-home support', context: 'critical care' },
            { url: 'https://myonsitehealthcare.com/blog/empowering-cancer-care-stay-informed-with-the-latest-in-oncology-treatment-with-myonsite/', anchor: 'empowering cancer care with myOnsite', context: 'oncology treatment support' },
            { url: 'https://myonsitehealthcare.com/blog/oncology-myonsite-healthcare-revolutionizing-cancer-care/', anchor: 'revolutionizing cancer care', context: 'oncology mobile services' },
            { url: 'https://myonsitehealthcare.com/blog/revolutionizing-cancer-care-comfort-and-efficiency-in-your-healing-journey/', anchor: 'cancer care comfort and efficiency', context: 'oncology patient experience' },
            { url: 'https://myonsitehealthcare.com/blog/telltale-signs-of-mental-health-issues-among-the-elderly/', anchor: 'mental health signs in elderly', context: 'senior mental health' }
        ],
        
        // Health Conditions & Testing (10 links)
        healthConditions: [
            { url: 'https://myonsitehealthcare.com/blog/4-early-warning-signs-that-you-may-need-a-thyroid-test/', anchor: 'signs you need thyroid testing', context: 'thyroid health' },
            { url: 'https://myonsitehealthcare.com/blog/the-role-of-myonsite-healthcares-blood-draw-services-in-thyroid-protection/', anchor: 'thyroid monitoring services', context: 'thyroid care' },
            { url: 'https://myonsitehealthcare.com/blog/which-blood-tests-indicate-dehydration/', anchor: 'blood tests for dehydration', context: 'hydration testing' },
            { url: 'https://myonsitehealthcare.com/blog/what-your-blood-type-says-about-your-health/', anchor: 'blood type and health', context: 'blood type info' },
            { url: 'https://myonsitehealthcare.com/blog/healthy-eating-tips-to-keep-your-diabetes-in-control/', anchor: 'diabetes management tips', context: 'diabetes care' },
            { url: 'https://myonsitehealthcare.com/blog/4-tips-to-reduce-your-heart-disease-risk/', anchor: 'heart disease prevention', context: 'cardiac health' },
            { url: 'https://myonsitehealthcare.com/blog/9-tips-for-managing-your-kidney-health/', anchor: 'kidney health management', context: 'renal health' },
            { url: 'https://myonsitehealthcare.com/blog/anticoagulation-testing-with-myonsite-convenient-mobile-phlebotomy-services-for-effective-blood-thinning-therapy/', anchor: 'anticoagulation testing services', context: 'blood thinner monitoring' },
            { url: 'https://myonsitehealthcare.com/blog/its-time-to-take-care-of-your-heart/', anchor: 'heart health awareness', context: 'cardiac wellness' },
            { url: 'https://myonsitehealthcare.com/blog/tips-to-find-a-medicare-plan/', anchor: 'finding a Medicare plan', context: 'Medicare, insurance, senior healthcare' }
        ],
        
        // Mobile Phlebotomy Benefits & Comparisons (10 links)
        mobilePhlebotomyBenefits: [
            { url: 'https://myonsitehealthcare.com/blog/mobile-phlebotomy-vs-lab-visits/', anchor: 'mobile phlebotomy vs lab visits', context: 'service comparison' },
            { url: 'https://myonsitehealthcare.com/blog/does-insurance-cover-mobile-phlebotomy/', anchor: 'insurance coverage for mobile phlebotomy', context: 'insurance info' },
            { url: 'https://myonsitehealthcare.com/blog/why-mobile-phlebotomy-is-booming-and-whats-driving-the-demand/', anchor: 'growth of mobile phlebotomy', context: 'industry trends' },
            { url: 'https://myonsitehealthcare.com/blog/7-reasons-to-choose-home-lab-services/', anchor: 'reasons to choose home lab services', context: 'home service benefits' },
            { url: 'https://myonsitehealthcare.com/blog/the-future-of-healthcare-at-your-doorstep-why-mobile-phlebotomy-is-a-game-changer/', anchor: 'future of mobile healthcare', context: 'healthcare innovation' },
            { url: 'https://myonsitehealthcare.com/blog/blood-collections-get-convenient-its-the-mobile-phlebotomy-revolution/', anchor: 'the mobile phlebotomy revolution', context: 'convenience benefits' },
            { url: 'https://myonsitehealthcare.com/blog/experience-wellness-simplified-with-our-convenient-doorstep-blood-drawing-service/', anchor: 'doorstep blood draw convenience', context: 'home service experience' },
            { url: 'https://myonsitehealthcare.com/blog/revolutionizing-healthcare-with-mobile-phlebotomy-the-myonsite-way/', anchor: 'revolutionizing healthcare with mobile phlebotomy', context: 'mobile service innovation' },
            { url: 'https://myonsitehealthcare.com/blog/mobile-phlebotomy-scheduling-and-management/', anchor: 'mobile phlebotomy scheduling', context: 'scheduling, appointment management' },
            { url: 'https://myonsitehealthcare.com/blog/wellness-without-walls/', anchor: 'wellness without walls', context: 'barrier-free healthcare, accessibility' }
        ],
        
        // Career & Professional (11 links)
        careerProfessional: [
            { url: 'https://myonsitehealthcare.com/job-openings/', anchor: 'phlebotomy job opportunities', context: 'careers' },
            { url: 'https://myonsitehealthcare.com/blog/how-long-does-it-take-to-become-a-phlebotomist/', anchor: 'phlebotomy training timeline', context: 'career path' },
            { url: 'https://myonsitehealthcare.com/blog/is-phlebotomy-training-hard-heres-the-real-story/', anchor: 'phlebotomy training difficulty', context: 'training info' },
            { url: 'https://myonsitehealthcare.com/blog/phlebotomist-vs-cna-which-path-fits-you-best/', anchor: 'phlebotomist vs CNA career comparison', context: 'career comparison' },
            { url: 'https://myonsitehealthcare.com/blog/how-much-do-phlebotomists-make/', anchor: 'phlebotomist salary information', context: 'career earnings' },
            { url: 'https://myonsitehealthcare.com/blog/how-to-become-a-traveling-phlebotomist/', anchor: 'becoming a traveling phlebotomist', context: 'travel career' },
            { url: 'https://myonsitehealthcare.com/blog/mobile-phlebotomy-what-is-it-and-could-it-be-your-next-career/', anchor: 'mobile phlebotomy as a career', context: 'career opportunity' },
            { url: 'https://myonsitehealthcare.com/earnings/', anchor: 'phlebotomist earnings overview', context: 'salary, compensation' },
            { url: 'https://myonsitehealthcare.com/requirements/', anchor: 'phlebotomist requirements', context: 'certification, qualifications' },
            { url: 'https://myonsitehealthcare.com/blog/autonomy-in-action-innovative-journeys-and-impactful-encounters-the-story-of-a-myonsite-house-call-phlebotomist/', anchor: 'a day in the life of a house call phlebotomist', context: 'phlebotomist stories' },
            { url: 'https://myonsitehealthcare.com/blog/join-the-myonsite-mobile-phlebotomy-team/', anchor: 'join the myOnsite team', context: 'recruitment, hiring' },
            { url: 'https://myonsitehealthcare.com/blog/drive-healthcare-forward-as-a-myonsite-mobile-phlebotomist/', anchor: 'drive healthcare forward as a phlebotomist', context: 'career impact' },
            { url: 'https://myonsitehealthcare.com/blog/ilearn-your-gateway-to-phlebotomy-excellence/', anchor: 'iLearn phlebotomy training platform', context: 'training system, professional development' }
        ],
        
        // Corporate & Workplace (4 links)
        corporate: [
            { url: 'https://myonsitehealthcare.com/blog/the-rise-of-employee-health-screening-programs/', anchor: 'employee health screening programs', context: 'workplace wellness' },
            { url: 'https://myonsitehealthcare.com/blog/elevating-employee-wellness-with-myonsite-mobile-phlebotomy/', anchor: 'workplace wellness programs', context: 'corporate health' },
            { url: 'https://myonsitehealthcare.com/blog/enhancing-workplace-health-the-benefits-of-myonsites-mobile-phlebotomy-services/', anchor: 'workplace phlebotomy benefits', context: 'employee health' },
            { url: 'https://myonsitehealthcare.com/clients-we-service/', anchor: 'clients we serve', context: 'client types' }
        ],
        
        // Company Info & Contact (15 links)
        companyInfo: [
            { url: 'https://myonsitehealthcare.com/about-us/', anchor: 'about myOnsite Healthcare', context: 'company background' },
            { url: 'https://myonsitehealthcare.com/contact-us/', anchor: 'contact us', context: 'get in touch' },
            { url: 'https://myonsitehealthcare.com/faqs/', anchor: 'frequently asked questions', context: 'common questions' },
            { url: 'https://myonsitehealthcare.com/myonsite-team/', anchor: 'our team', context: 'staff info' },
            { url: 'https://myonsitehealthcare.com/our-partners/', anchor: 'our partners', context: 'partnerships' },
            { url: 'https://myonsitehealthcare.com/online-access/', anchor: 'online portal', context: 'patient access' },
            { url: 'https://myonsitehealthcare.com/online-portal-signup/', anchor: 'sign up for online access', context: 'portal registration' },
            { url: 'https://myonsitehealthcare.com/support/', anchor: 'customer support', context: 'help, support' },
            { url: 'https://myonsitehealthcare.com/referral-guide/', anchor: 'referral guide', context: 'patient referrals, provider referrals' },
            { url: 'https://myonsitehealthcare.com/our-partners-in-care/', anchor: 'our partners in care', context: 'care partnerships' },
            { url: 'https://myonsitehealthcare.com/partner/', anchor: 'partner with myOnsite', context: 'business partnerships' },
            { url: 'https://myonsitehealthcare.com/shop/', anchor: 'myOnsite shop', context: 'products, supplies' },
            { url: 'https://myonsitehealthcare.com/blog/', anchor: 'myOnsite blog', context: 'all blog posts, health articles' },
            { url: 'https://myonsitehealthcare.com/news/', anchor: 'myOnsite news', context: 'company news, press' },
            { url: 'https://myonsitehealthcare.com/events/', anchor: 'myOnsite events', context: 'healthcare events, conferences' },
            { url: 'https://myonsitehealthcare.com/basics/', anchor: 'phlebotomy basics', context: 'getting started, service basics' },
            { url: 'https://myonsitehealthcare.com/operation-hours/', anchor: 'operation hours', context: 'scheduling, availability' },
            { url: 'https://myonsitehealthcare.com/investor-relationship/', anchor: 'investor relations', context: 'investors, business growth' },
            { url: 'https://myonsitehealthcare.com/pay-online/', anchor: 'pay online', context: 'payment, billing' },
            { url: 'https://myonsitehealthcare.com/press-release/ispecimen-and-myonsite-heathcare-deploy-mobile-phlebotomy/', anchor: 'iSpecimen and myOnsite partnership', context: 'press release, partnership' },
            { url: 'https://myonsitehealthcare.com/research-and-publications/', anchor: 'research and publications', context: 'published research, studies' }
        ],
        
        // Technology & Innovation (9 links)
        technology: [
            { url: 'https://myonsitehealthcare.com/blog/redefining-telehealth-home-lab-work/', anchor: 'telehealth and home lab work', context: 'telehealth integration' },
            { url: 'https://myonsitehealthcare.com/blog/revolutionizing-patient-centric-care-the-rise-of-ai-enabled-mobile-emr-systems/', anchor: 'AI in mobile healthcare', context: 'healthcare technology' },
            { url: 'https://myonsitehealthcare.com/blog/digitally-bridging-healthcare-ecosystems-unveiling-myonsites-it-capabilities/', anchor: 'healthcare IT capabilities', context: 'digital health' },
            { url: 'https://myonsitehealthcare.com/blog/transforming-patient-centric-care-the-evolution-of-ai-driven-mobile-emr-systems/', anchor: 'AI-driven mobile EMR evolution', context: 'EMR technology, AI healthcare' },
            { url: 'https://myonsitehealthcare.com/blog/introducing-mywork-v2-0-a-new-era-of-precision-and-compassion-in-healthcare/', anchor: 'myWork v2.0 healthcare platform', context: 'healthcare software, workflow' },
            { url: 'https://myonsitehealthcare.com/blog/advancing-medicine-through-remote-technology/', anchor: 'advancing medicine through remote technology', context: 'remote healthcare, telemedicine' },
            { url: 'https://myonsitehealthcare.com/blog/tips-to-prepare-for-a-telehealth/', anchor: 'preparing for a telehealth visit', context: 'telehealth preparation' },
            { url: 'https://myonsitehealthcare.com/blog/navigating-the-ethical-implications-of-ai-in-home-healthcare-privacy-consent-and-bias/', anchor: 'AI ethics in home healthcare', context: 'AI privacy, healthcare ethics' },
            { url: 'https://myonsitehealthcare.com/blog/discover-the-next-level-of-at-home-healthcare-with-myonsite-and-ai/', anchor: 'AI-powered at-home healthcare', context: 'AI home health, innovation' },
            { url: 'https://myonsitehealthcare.com/blog/protecting-patient-health-information-in-the-digital-age/', anchor: 'protecting patient health information', context: 'HIPAA, data privacy, digital security' }
        ],
        
        // Safety & Quality (7 links)
        safetyQuality: [
            { url: 'https://myonsitehealthcare.com/blog/infection-control-in-phlebotomy-a-story-of-safety-and-success/', anchor: 'infection control in phlebotomy', context: 'safety protocols' },
            { url: 'https://myonsitehealthcare.com/blog/elevating-specimen-collection-standards-a-glimpse-into-myonsites-excellence/', anchor: 'specimen collection standards', context: 'quality standards' },
            { url: 'https://myonsitehealthcare.com/safety-page/', anchor: 'safety information', context: 'safety protocols' },
            { url: 'https://myonsitehealthcare.com/blog/the-two-burning-patient-questions-during-the-home-blood-draw-visit-patient-safety/', anchor: 'patient safety during home visits', context: 'safety assurance' },
            { url: 'https://myonsitehealthcare.com/blog/elevating-healthcare-standards-the-art-and-science-of-quality-specimen-collection/', anchor: 'the art and science of quality specimen collection', context: 'specimen quality, standards' },
            { url: 'https://myonsitehealthcare.com/blog/raising-the-bar-the-new-era-of-specimen-management/', anchor: 'the new era of specimen management', context: 'specimen handling, quality management' },
            { url: 'https://myonsitehealthcare.com/blog/elevating-legal-evidence-collection-the-strategic-advantage-of-mobile-phlebotomy-services/', anchor: 'legal evidence collection with mobile phlebotomy', context: 'forensic, legal blood draws' }
        ],
        
        // Wellness & Prevention (7 links)
        wellness: [
            { url: 'https://myonsitehealthcare.com/blog/10-tips-to-improve-your-mental-health/', anchor: 'mental health improvement tips', context: 'mental wellness' },
            { url: 'https://myonsitehealthcare.com/blog/8-reasons-not-to-miss-your-routine-blood-test-and-health-checkups/', anchor: 'importance of routine blood tests', context: 'preventive care' },
            { url: 'https://myonsitehealthcare.com/blog/movember-a-month-of-awareness-for-men-health/', anchor: "men's health awareness", context: "men's health" },
            { url: 'https://myonsitehealthcare.com/blog/movember-2025-shaping-a-healthier-future-for-men/', anchor: "Movember men's health", context: "men's wellness" },
            { url: 'https://myonsitehealthcare.com/blog/a-heartfelt-commitment-to-mental-health/', anchor: 'commitment to mental health', context: 'mental health awareness' },
            { url: 'https://myonsitehealthcare.com/blog/3-tips-for-improving-your-cognitive-performance/', anchor: 'improving cognitive performance', context: 'brain health, cognitive wellness' },
            { url: 'https://myonsitehealthcare.com/blog/simplifying-your-healthcare-experience-with-myonsite/', anchor: 'simplifying your healthcare experience', context: 'patient convenience, healthcare access' }
        ],
        
        // Home Healthcare & Innovation (6 links)
        homeHealthcare: [
            { url: 'https://myonsitehealthcare.com/blog/revolutionizing-home-based-healthcare-with-myonsite-2/', anchor: 'revolutionizing home-based healthcare', context: 'home healthcare innovation' },
            { url: 'https://myonsitehealthcare.com/blog/myonsite-transforming-the-future-of-in-home-healthcare-2/', anchor: 'transforming in-home healthcare', context: 'home health future' },
            { url: 'https://myonsitehealthcare.com/blog/myonsite-transforming-the-future-of-in-home-healthcare/', anchor: 'the future of in-home healthcare', context: 'home health services' },
            { url: 'https://myonsitehealthcare.com/blog/transforming-the-healthcare-experience-with-myonsite/', anchor: 'transforming the healthcare experience', context: 'patient experience innovation' },
            { url: 'https://myonsitehealthcare.com/blog/transforming-healthcare-experience-the-myonsite-advantage/', anchor: 'the myOnsite advantage in healthcare', context: 'competitive advantage, patient care' },
            { url: 'https://myonsitehealthcare.com/blog/transforming-legal-and-patient-outcomes-with-myonsites-mobile-phlebotomy-services/', anchor: 'transforming legal and patient outcomes', context: 'legal phlebotomy, patient outcomes' }
        ]
    },
    
    // ============================================================
    // EXTERNAL HIGH-AUTHORITY LINKS - For credibility and SEO
    // Add 2-3 relevant external links per blog
    // ============================================================
    externalLinks: {
        // Government & Official Health Organizations (8 links)
        government: [
            { url: 'https://www.cdc.gov/', anchor: 'Centers for Disease Control and Prevention', context: 'disease prevention, public health guidelines' },
            { url: 'https://www.nih.gov/', anchor: 'National Institutes of Health', context: 'medical research, health information' },
            { url: 'https://www.fda.gov/', anchor: 'U.S. Food and Drug Administration', context: 'drug safety, medical devices, approvals' },
            { url: 'https://www.cms.gov/', anchor: 'Centers for Medicare & Medicaid Services', context: 'healthcare coverage, insurance, medicare' },
            { url: 'https://www.hhs.gov/', anchor: 'U.S. Department of Health and Human Services', context: 'health policy, regulations' },
            { url: 'https://clinicaltrials.gov/', anchor: 'ClinicalTrials.gov', context: 'clinical trial database, research studies' },
            { url: 'https://www.osha.gov/bloodborne-pathogens', anchor: 'OSHA Bloodborne Pathogens Safety', context: 'workplace safety, bloodborne pathogens, needle safety, infection control' },
            { url: 'https://www.niddk.nih.gov/', anchor: 'National Institute of Diabetes and Digestive and Kidney Diseases', context: 'diabetes research, kidney disease, digestive health' }
        ],
        
        // International Health Organizations (2 links)
        internationalHealth: [
            { url: 'https://www.who.int/', anchor: 'World Health Organization', context: 'global health, international health guidelines' },
            { url: 'https://www.who.int/publications/i/item/9789241599221', anchor: 'WHO Guidelines on Drawing Blood', context: 'phlebotomy best practices, blood draw safety, WHO standards' }
        ],
        
        // Medical Associations & Professional Organizations (6 links)
        medicalAssociations: [
            { url: 'https://www.ama-assn.org/', anchor: 'American Medical Association', context: 'medical standards, physician resources' },
            { url: 'https://www.aabb.org/', anchor: 'AABB (Association for the Advancement of Blood & Biotherapies)', context: 'blood banking, transfusion medicine' },
            { url: 'https://www.ascp.org/', anchor: 'American Society for Clinical Pathology', context: 'laboratory standards, phlebotomy certification' },
            { url: 'https://www.cap.org/', anchor: 'College of American Pathologists', context: 'laboratory accreditation, quality standards' },
            { url: 'https://www.clsi.org/', anchor: 'Clinical & Laboratory Standards Institute', context: 'lab testing standards, best practices, venous blood collection' },
            { url: 'https://www.aafp.org/', anchor: 'American Academy of Family Physicians', context: 'family medicine, patient care, primary care guidelines' }
        ],
        
        // Research & Academic Sources (7 links)
        research: [
            { url: 'https://pubmed.ncbi.nlm.nih.gov/', anchor: 'PubMed', context: 'medical research database, peer-reviewed studies' },
            { url: 'https://www.ncbi.nlm.nih.gov/', anchor: 'National Center for Biotechnology Information', context: 'biomedical research, databases' },
            { url: 'https://www.mayoclinic.org/', anchor: 'Mayo Clinic', context: 'patient education, medical conditions, treatment guides' },
            { url: 'https://www.clevelandclinic.org/', anchor: 'Cleveland Clinic', context: 'health information, treatment guides, medical conditions' },
            { url: 'https://www.hopkinsmedicine.org/', anchor: 'Johns Hopkins Medicine', context: 'medical research, patient care, health library' },
            { url: 'https://medlineplus.gov/', anchor: 'MedlinePlus', context: 'NIH health information for patients, lab test info' },
            { url: 'https://www.nhlbi.nih.gov/health/blood-tests', anchor: 'NHLBI Blood Tests Guide', context: 'blood test types, CBC, complete blood count, what blood tests show' }
        ],
        
        // Patient Education & Health Information (3 links)
        patientEducation: [
            { url: 'https://www.healthline.com/', anchor: 'Healthline', context: 'patient health information, medical conditions, wellness' },
            { url: 'https://www.verywellhealth.com/', anchor: 'Verywell Health', context: 'health information, medical conditions, patient education' },
            { url: 'https://www.webmd.com/', anchor: 'WebMD', context: 'health information, symptom checker, medical reference' }
        ],
        
        // Condition-Specific Organizations (10 links)
        conditionSpecific: [
            { url: 'https://www.diabetes.org/', anchor: 'American Diabetes Association', context: 'diabetes management, blood sugar testing' },
            { url: 'https://www.heart.org/', anchor: 'American Heart Association', context: 'cardiovascular health, cholesterol, heart disease' },
            { url: 'https://www.cancer.org/', anchor: 'American Cancer Society', context: 'cancer screening, oncology, cancer prevention' },
            { url: 'https://www.kidney.org/', anchor: 'National Kidney Foundation', context: 'kidney health, renal function testing' },
            { url: 'https://www.thyroid.org/', anchor: 'American Thyroid Association', context: 'thyroid disorders, thyroid testing' },
            { url: 'https://www.hematology.org/', anchor: 'American Society of Hematology', context: 'blood disorders, hematology, anemia' },
            { url: 'https://www.lung.org/', anchor: 'American Lung Association', context: 'lung health, respiratory conditions, pulmonary testing' },
            { url: 'https://www.arthritis.org/', anchor: 'Arthritis Foundation', context: 'arthritis, autoimmune conditions, inflammation testing' },
            { url: 'https://www.stroke.org/', anchor: 'American Stroke Association', context: 'stroke prevention, cardiovascular risk, blood clotting' },
            { url: 'https://www.cdc.gov/diabetes/', anchor: 'CDC Diabetes Resources', context: 'diabetes prevention, blood glucose, A1C testing' }
        ],
        
        // Mental Health Organizations (3 links)
        mentalHealth: [
            { url: 'https://www.nimh.nih.gov/', anchor: 'National Institute of Mental Health', context: 'mental health research, depression, anxiety, mental illness' },
            { url: 'https://www.nami.org/', anchor: 'National Alliance on Mental Illness', context: 'mental health support, mental illness awareness, advocacy' },
            { url: 'https://www.mentalhealth.gov/', anchor: 'MentalHealth.gov', context: 'mental health resources, find help, mental wellness' }
        ],
        
        // Lab Testing & Diagnostics (2 links)
        labTesting: [
            { url: 'https://www.testing.com/', anchor: 'Testing.com (formerly Lab Tests Online)', context: 'lab test explanations, patient education, blood test guides' },
            { url: 'https://www.aacc.org/', anchor: 'Association for Diagnostics & Laboratory Medicine', context: 'clinical chemistry, lab medicine, diagnostics' }
        ]
    },
    
    /**
     * Get relevant internal links based on blog topic
     * Returns 3-5 most relevant links for the given topic
     */
    getRelevantInternalLinks(topic) {
        const topicLower = topic.toLowerCase();
        const relevantLinks = [];
        
        // Keywords mapping to categories
        const categoryKeywords = {
            clinicalResearch: ['clinical trial', 'research', 'study', 'dct', 'decentralized'],
            phlebotomyTechniques: ['venipuncture', 'needle', 'blood draw technique', 'tourniquet', 'vein', 'tube'],
            patientExperience: ['fasting', 'prepare', 'after blood draw', 'bruise', 'faint', 'nervous', 'anxiety', 'first time'],
            specialPopulations: ['senior', 'elderly', 'aging', 'special needs', 'autism', 'oncology', 'cancer', 'pediatric', 'child'],
            healthConditions: ['thyroid', 'diabetes', 'heart', 'kidney', 'cholesterol', 'dehydration', 'blood type'],
            mobilePhlebotomyBenefits: ['mobile', 'home', 'convenience', 'vs lab', 'insurance', 'cost'],
            careerProfessional: ['career', 'job', 'salary', 'training', 'become', 'phlebotomist'],
            corporate: ['workplace', 'employee', 'corporate', 'screening', 'wellness program'],
            technology: ['telehealth', 'ai', 'technology', 'digital', 'emr'],
            safetyQuality: ['safety', 'infection', 'sterile', 'quality', 'standards'],
            wellness: ['preventive', 'routine', 'checkup', 'mental health', 'wellness']
        };
        
        // Find matching categories
        const matchedCategories = new Set();
        for (const [category, keywords] of Object.entries(categoryKeywords)) {
            for (const keyword of keywords) {
                if (topicLower.includes(keyword)) {
                    matchedCategories.add(category);
                }
            }
        }
        
        // Always include services category for core links
        matchedCategories.add('services');
        
        // Collect links from matched categories
        for (const category of matchedCategories) {
            if (this.internalLinks[category]) {
                relevantLinks.push(...this.internalLinks[category]);
            }
        }
        
        // Add company info links as fallback
        if (relevantLinks.length < 5) {
            relevantLinks.push(...this.internalLinks.companyInfo.slice(0, 2));
        }
        
        // Remove duplicates and limit to 10 options
        const uniqueLinks = [];
        const seenUrls = new Set();
        for (const link of relevantLinks) {
            if (!seenUrls.has(link.url)) {
                seenUrls.add(link.url);
                uniqueLinks.push(link);
            }
        }
        
        return uniqueLinks.slice(0, 10);
    },
    
    /**
     * Get relevant external links based on blog topic
     * Returns 3-5 most relevant high-authority links
     */
    getRelevantExternalLinks(topic) {
        const topicLower = topic.toLowerCase();
        const relevantLinks = [];
        
        // Keywords mapping to external categories
        const categoryKeywords = {
            government: ['clinical trial', 'fda', 'cdc', 'regulation', 'guidelines', 'public health'],
            medicalAssociations: ['standards', 'certification', 'professional', 'accreditation', 'phlebotomy'],
            research: ['study', 'research', 'evidence', 'medical', 'health information'],
            conditionSpecific: {
                diabetes: ['diabetes', 'blood sugar', 'glucose', 'a1c'],
                heart: ['heart', 'cardiovascular', 'cholesterol', 'lipid'],
                cancer: ['cancer', 'oncology', 'tumor'],
                kidney: ['kidney', 'renal', 'creatinine'],
                thyroid: ['thyroid', 'tsh', 'hypothyroid', 'hyperthyroid'],
                hematology: ['blood disorder', 'anemia', 'hemoglobin', 'platelet']
            },
            labTesting: ['lab test', 'blood test', 'specimen', 'results', 'panel']
        };
        
        // Always include general research sources
        relevantLinks.push(
            this.externalLinks.research.find(l => l.url.includes('mayoclinic')),
            this.externalLinks.research.find(l => l.url.includes('medlineplus'))
        );
        
        // Add condition-specific links
        for (const [condition, keywords] of Object.entries(categoryKeywords.conditionSpecific)) {
            for (const keyword of keywords) {
                if (topicLower.includes(keyword)) {
                    const conditionLink = this.externalLinks.conditionSpecific.find(l => 
                        l.context.toLowerCase().includes(condition)
                    );
                    if (conditionLink) relevantLinks.push(conditionLink);
                    break;
                }
            }
        }
        
        // Add lab testing links for relevant topics
        if (categoryKeywords.labTesting.some(kw => topicLower.includes(kw))) {
            relevantLinks.push(...this.externalLinks.labTesting);
        }
        
        // Add clinical trials link if relevant
        if (topicLower.includes('clinical') || topicLower.includes('trial') || topicLower.includes('research')) {
            relevantLinks.push(this.externalLinks.government.find(l => l.url.includes('clinicaltrials.gov')));
        }
        
        // Add professional organization for phlebotomy topics
        if (topicLower.includes('phlebotom') || topicLower.includes('blood draw')) {
            relevantLinks.push(this.externalLinks.medicalAssociations.find(l => l.url.includes('ascp')));
        }
        
        // Filter out undefined and duplicates
        const uniqueLinks = [];
        const seenUrls = new Set();
        for (const link of relevantLinks) {
            if (link && !seenUrls.has(link.url)) {
                seenUrls.add(link.url);
                uniqueLinks.push(link);
            }
        }
        
        return uniqueLinks.slice(0, 5);
    },
    
    /**
     * Format links for prompt inclusion
     */
    formatLinksForPrompt(topic) {
        const internalLinks = this.getRelevantInternalLinks(topic);
        const externalLinks = this.getRelevantExternalLinks(topic);
        
        let prompt = `\n\nAVAILABLE INTERNAL LINKS (Select 3-5 relevant ones):\n`;
        internalLinks.forEach((link, i) => {
            prompt += `${i + 1}. URL: ${link.url}\n   Suggested anchor: "${link.anchor}"\n   Use when: ${link.context}\n`;
        });
        
        prompt += `\n\nAVAILABLE EXTERNAL LINKS (Select 2-3 high-authority ones):\n`;
        externalLinks.forEach((link, i) => {
            prompt += `${i + 1}. URL: ${link.url}\n   Source: "${link.anchor}"\n   Use when: ${link.context}\n`;
        });
        
        return prompt;
    },
    
    // Helper method to generate company context for prompts
    getContextForPrompt(topic = '') {
        return `COMPANY CONTEXT (${this.name} - INTEGRATE THROUGHOUT, NOT JUST AT END):

============================================================
BRAND INTEGRATION RULES (CRITICAL - BRAND MUST FEEL NATURAL)
============================================================

PROBLEM TO AVOID: Brand appearing only once at the end = feels "inserted," not integrated.

REQUIRED BRAND PLACEMENT (DISTRIBUTE ACROSS ENTIRE ARTICLE):
1. FIRST or SECOND paragraph: Introduce ${this.name} as the solution provider
2. MIDDLE sections (2-3 mentions): Reference how ${this.name}'s mobile service helps
3. ACTION section: Include ${this.name} in the call-to-action
4. FAQ answers: Mention ${this.name} in 2-3 answers naturally

TOTAL: 4-6 ${this.name} mentions distributed throughout - NOT clustered at start or end.

ABOUT ${this.name.toUpperCase()}:
- Founded in ${this.foundedYear}, serving ${this.patientsServed}+ patients
- ${this.satisfactionRate}% patient satisfaction rate, ${this.ontimeRate}% on-time appointment rate
- Specialists in ${this.primaryService}
- CORE VALUE: We bring the phlebotomist TO YOU (home, office, care facility)

SERVICE MODEL TO REINFORCE (mention this throughout):
- MOBILE phlebotomy = phlebotomist comes to YOUR location
- AT-HOME blood draws = no clinic visits, no waiting rooms
- CONVENIENCE = flexible scheduling, evenings & weekends available
- PATIENT-CENTERED = especially valuable for seniors, busy professionals, mobility-limited patients

============================================================
COVERAGE AREA LOGIC (CRITICAL - DON'T CLAIM NATIONWIDE)
============================================================

${this.name.toUpperCase()} IS NOT AVAILABLE EVERYWHERE.
- Services are available in SELECT ZIP codes and locations
- Availability varies by area - readers must check their location

BANNED COVERAGE CLAIMS (NEVER SAY):
❌ "available everywhere"
❌ "nationwide availability" 
❌ "we serve all states"
❌ "no matter where you live"
❌ "anywhere in the US"

CORRECT COVERAGE PHRASING (USE THESE):
✓ "available in select areas across the US"
✓ "check if ${this.name} serves your area"
✓ "availability varies by ZIP code"
✓ "contact us to confirm service in your location"
✓ "visit myonsitehealthcare.com to check coverage"

INCLUDE AVAILABILITY CHECK IN ACTION SECTION:
"To see if ${this.name} serves your area, visit myonsitehealthcare.com or call (941) 271-0701."

============================================================
SERVICE ACCURACY RULES (COMPLIANCE REQUIRED)
============================================================

UNDERSTAND THE DISTINCTION:
1. PHLEBOTOMY = BLOOD COLLECTION (what ${this.name} does)
2. LAB TESTING = ANALYSIS (partner labs do this, NOT us)
3. DIAGNOSIS = MEDICAL INTERPRETATION (doctors do this, NOT us)

WHAT ${this.name.toUpperCase()} PROVIDES DIRECTLY:
${this.servicesProvided.map(s => `✓ ${s}`).join('\n')}

WHAT ${this.name.toUpperCase()} DOES NOT PROVIDE (NEVER CLAIM):
${this.servicesNOTProvided.map(s => `✗ ${s}`).join('\n')}

BANNED SERVICE CLAIMS:
${this.bannedServiceClaims.map(s => `❌ "${s}"`).join('\n')}

============================================================

NATURAL BRAND INTEGRATION EXAMPLES:
- "At ${this.name}, we understand that getting to a lab isn't always easy..."
- "Our mobile phlebotomists at ${this.name} are trained to..."
- "This is exactly why ${this.name} brings the blood draw to you..."
- "Patients who use ${this.name} often tell us they wish they'd discovered mobile phlebotomy sooner."
- "The ${this.name} team schedules appointments at times that work for you..."

DO NOT:
- Mention ${this.name} only at the very end
- Write generic content without connecting to ${this.name}'s mobile service
- Claim nationwide coverage without disclaimer
- Make ${this.name} mentions feel forced or promotional`;
    },
    
    // Helper method to check if we should include company context
    shouldIncludeContext(topicCategory) {
        // Only include company context for healthcare-related topics
        return topicCategory === 'healthcare';
    },
    
    // Get formatted stats string
    getStatsString() {
        return `${this.patientsServed}+ patients served since ${this.foundedYear}, ${this.satisfactionRate}% patient satisfaction rate`;
    }
};

module.exports = company;

