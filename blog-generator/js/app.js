import { ApiClient } from './modules/apiClient.js';
import { Utils } from './modules/utils.js';
import { TrendingTopics } from './modules/trendingTopics.js';
import { NewsApi } from './modules/newsApi.js';
import { FactChecker } from './modules/factChecker.js';
import { BlogGenerator } from './modules/blogGenerator.js';
import { BlogEditor } from './modules/blogEditor.js';
import { VerificationManager } from './modules/verificationManager.js';
import { RegenerationManager } from './modules/regenerationManager.js';
import { progressManager } from './modules/progressManager.js';
import { duplicatePreventionManager } from './modules/duplicatePreventionManager.js';
import { TemplateSelector } from './modules/templateSelector.js';

class BlogGeneratorApp {
    constructor() {
        console.log('BlogGeneratorApp constructor called');
        
        this.apiClient = new ApiClient();
        this.trendingTopics = new TrendingTopics(this.apiClient);
        this.newsApi = new NewsApi(this.apiClient);
        this.factChecker = new FactChecker(this.apiClient);
        this.blogGenerator = new BlogGenerator(this.apiClient);
        this.blogEditor = new BlogEditor();
        this.verificationManager = new VerificationManager(this.apiClient);
        this.regenerationManager = new RegenerationManager(this.apiClient, this);
        this.templateSelector = new TemplateSelector(this.apiClient);
        
        this.currentBlogContent = '';
        this.currentResearch = null;
        this.currentSocialMediaContent = null;
        this.currentTopic = null;
        this.currentKeypoints = null;
        this.currentKeywords = null;
        this.currentContentType = null;
        this.currentImageData = null;
        
        this.initializeEventListeners();
        this.checkServerHealth();
        this.initializeToastSystem();
        
        // Make verification manager available for debugging
        window.verificationManager = this.verificationManager;
        window.regenerationManager = this.regenerationManager;
        
        // Make toast and retry available globally
        window.showToast = this.showToast.bind(this);
        window.retryImageGeneration = this.retryImageGeneration.bind(this);
        
        // Restore persisted state if user navigated away and came back
        this.restorePersistedState();
    }
    
    // ============================================
    // STATE PERSISTENCE (prevents content loss on navigation/refresh)
    // ============================================
    
    /**
     * Save current generated content to sessionStorage
     * Called after blog content is successfully generated and displayed
     */
    persistState() {
        try {
            const stateToSave = {
                currentBlogContent: this.currentBlogContent || '',
                currentTopic: this.currentTopic || '',
                currentKeypoints: this.currentKeypoints || [],
                currentKeywords: this.currentKeywords || [],
                currentResearch: this.currentResearch || null,
                currentContentType: this.currentContentType || null,
                // Save the rendered HTML from the DOM as well (includes post-processing)
                renderedBlogHTML: document.getElementById('blogContent')?.innerHTML || '',
                timestamp: Date.now()
            };
            sessionStorage.setItem('blogGeneratorState', JSON.stringify(stateToSave));
            console.log('💾 State persisted to sessionStorage');
        } catch (e) {
            console.warn('⚠️ Failed to persist state:', e.message);
        }
    }
    
    /**
     * Restore persisted state after page reload / back navigation
     * Shows the previously generated blog content if available
     */
    restorePersistedState() {
        try {
            const savedState = sessionStorage.getItem('blogGeneratorState');
            if (!savedState) return;
            
            const state = JSON.parse(savedState);
            
            // Only restore if state is less than 30 minutes old
            const thirtyMinutes = 30 * 60 * 1000;
            if (Date.now() - state.timestamp > thirtyMinutes) {
                console.log('⏰ Persisted state is too old, clearing');
                sessionStorage.removeItem('blogGeneratorState');
                return;
            }
            
            // Only restore if there's actual blog content
            if (!state.currentBlogContent && !state.renderedBlogHTML) return;
            
            console.log('🔄 Restoring persisted state...');
            
            // Restore state variables
            this.currentBlogContent = state.currentBlogContent;
            this.currentTopic = state.currentTopic;
            this.currentKeypoints = state.currentKeypoints;
            this.currentKeywords = state.currentKeywords;
            this.currentResearch = state.currentResearch;
            this.currentContentType = state.currentContentType;
            
            // Restore the rendered blog content in the DOM
            const blogOutput = document.getElementById('blogOutput');
            const blogContent = document.getElementById('blogContent');
            
            if (blogOutput && blogContent && state.renderedBlogHTML) {
                blogContent.innerHTML = state.renderedBlogHTML;
                blogOutput.style.display = 'block';
                
                // Re-initialize any interactive features
                this.initializeFaqAccordion();
                
                // Add regeneration controls
                setTimeout(() => {
                    this.regenerationManager.addRegenerationControls('blogOutput', 'blog', {
                        content: this.currentBlogContent,
                        topic: this.currentTopic,
                        keypoints: this.currentKeypoints,
                        keywords: this.currentKeywords
                    });
                }, 500);
                
                // Update step indicators to show we're at the output stage
                this.updateStepIndicators(5, true);
                
                // Scroll to the blog output after a brief delay
                setTimeout(() => {
                    blogOutput.scrollIntoView({ behavior: 'smooth' });
                }, 300);
                
                console.log('✅ Blog content restored from session');
                this.showToast('Your previously generated content has been restored.', 'info', 'Content Restored');
            }
        } catch (e) {
            console.warn('⚠️ Failed to restore persisted state:', e.message);
            sessionStorage.removeItem('blogGeneratorState');
        }
    }
    
    /**
     * Clear persisted state (called on "Start New" workflow)
     */
    clearPersistedState() {
        sessionStorage.removeItem('blogGeneratorState');
        console.log('🗑️ Persisted state cleared');
    }
    
    // ============================================
    // TOAST NOTIFICATION SYSTEM
    // ============================================
    initializeToastSystem() {
        this.toastContainer = document.getElementById('toastContainer');
    }
    
    showToast(message, type = 'info', title = '', duration = 4000) {
        if (!this.toastContainer) {
            this.toastContainer = document.getElementById('toastContainer');
        }
        if (!this.toastContainer) return;
        
        const icons = {
            success: 'fa-check-circle',
            error: 'fa-times-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };
        
        const titles = {
            success: title || 'Success',
            error: title || 'Error',
            warning: title || 'Warning',
            info: title || 'Info'
        };
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <i class="fas ${icons[type]} toast-icon"></i>
            <div class="toast-content">
                <div class="toast-title">${titles[type]}</div>
                <div class="toast-message">${message}</div>
            </div>
            <button class="toast-close" onclick="this.parentElement.remove()">
                <i class="fas fa-times"></i>
            </button>
        `;
        
        this.toastContainer.appendChild(toast);
        
        // Auto remove after duration
        setTimeout(() => {
            toast.classList.add('hide');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }
    
    // ============================================
    // READABILITY SCORE CALCULATION
    // ============================================
    calculateReadabilityScore(text) {
        if (!text) return { score: 0, level: 'N/A' };
        
        // Flesch-Kincaid Reading Ease calculation
        const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
        const words = text.split(/\s+/).filter(w => w.length > 0);
        const syllables = words.reduce((count, word) => count + this.countSyllables(word), 0);
        
        if (sentences.length === 0 || words.length === 0) return { score: 0, level: 'N/A' };
        
        const avgWordsPerSentence = words.length / sentences.length;
        const avgSyllablesPerWord = syllables / words.length;
        
        // Flesch Reading Ease formula
        const score = Math.round(206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord));
        
        let level = 'standard';
        if (score >= 60) level = 'easy';
        else if (score < 40) level = 'difficult';
        
        return { score: Math.max(0, Math.min(100, score)), level };
    }
    
    countSyllables(word) {
        word = word.toLowerCase().replace(/[^a-z]/g, '');
        if (word.length <= 3) return 1;
        
        word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
        word = word.replace(/^y/, '');
        const matches = word.match(/[aeiouy]{1,2}/g);
        return matches ? matches.length : 1;
    }

    initializeEventListeners() {
        console.log('Initializing event listeners...');
        
        // Step 1: Content type selection
        const contentTypeCheckboxes = document.querySelectorAll('input[name="contentTypes"]');
        console.log('Found content type checkboxes:', contentTypeCheckboxes.length);
        contentTypeCheckboxes.forEach(checkbox => {
            console.log('Adding event listener to checkbox:', checkbox.id);
            checkbox.addEventListener('change', this.handleStep1ContentTypeChange.bind(this));
        });
        
        // Force initial check of content type selection state  
        setTimeout(() => {
            console.log('🔄 Initial content type check...');
            this.handleStep1ContentTypeChange();
            
            // Additional check to ensure button shows if checkboxes are already checked
            const selectedContentTypes = Array.from(document.querySelectorAll('input[name="contentTypes"]:checked')).map(cb => cb.value);
            const continueBtn = document.getElementById('continueToPlatforms');
            if (selectedContentTypes.length > 0 && continueBtn) {
                console.log('✅ Content types already selected, showing button:', selectedContentTypes);
                continueBtn.style.display = 'block';
                this.selectedContentTypes = selectedContentTypes;
            }
            
            // Debug function for manual testing - you can run this in browser console
            window.forceShowButton = () => {
                const btn = document.getElementById('continueToPlatforms');
                if (btn) {
                    btn.style.cssText = 'display: block !important; visibility: visible !important; opacity: 1 !important; margin: 2rem auto; padding: 1rem 2rem; background: #007bff; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 1rem; font-weight: 600;';
                    btn.classList.add('show-button');
                    console.log('✅ Button forced to show with emergency styling');
                } else {
                    console.log('❌ Button not found - creating one now');
                    const section = document.querySelector('.content-type-selection');
                    if (section) {
                        const newBtn = document.createElement('button');
                        newBtn.id = 'continueToPlatforms';
                        newBtn.textContent = 'Continue to Next Step';
                        newBtn.style.cssText = 'display: block !important; margin: 2rem auto; padding: 1rem 2rem; background: #007bff; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 1rem; font-weight: 600;';
                        section.appendChild(newBtn);
                        console.log('✅ Emergency button created manually');
                    }
                }
            };
            
            // Debug: Show button state
            window.checkButtonState = () => {
                const btn = document.getElementById('continueToPlatforms');
                if (btn) {
                    console.log('Button state:', {
                        exists: true,
                        display: btn.style.display,
                        visibility: btn.style.visibility,
                        opacity: btn.style.opacity,
                        computedDisplay: window.getComputedStyle(btn).display,
                        classList: Array.from(btn.classList)
                    });
                } else {
                    console.log('Button does not exist');
                }
            };
        }, 100);
        
        // Note: Removed beforeunload handler that was clearing sessionStorage
        // State persistence is now managed explicitly:
        // - persistState() saves after blog generation
        // - clearPersistedState() clears on "Start New" workflow

        // Step 1: Continue to platforms button
        const continueToPlatforms = document.getElementById('continueToPlatforms');
        if (continueToPlatforms) {
            continueToPlatforms.addEventListener('click', this.handleStep1Continue.bind(this));
        }
        

        // Step 2: Platform selection
        const platformCheckboxes = document.querySelectorAll('input[name="platforms"]');
        platformCheckboxes.forEach(checkbox => {
            checkbox.addEventListener('change', this.handleStep2PlatformChange.bind(this));
        });

        // Step 2: Continue to topics button
        const continueToTopics = document.getElementById('continueToTopics');
        continueToTopics.addEventListener('click', this.handleStep2Continue.bind(this));

        // Step 3: Topic selection
        const topicRadios = document.querySelectorAll('input[name="topicChoice"]');
        topicRadios.forEach(radio => {
            radio.addEventListener('change', this.handleStep3TopicChoiceChange.bind(this));
        });

        // Step 4: Content generation forms
        const customForm = document.getElementById('customTopicForm');
        customForm.addEventListener('submit', this.handleStep4CustomFormSubmit.bind(this));

        const trendingForm = document.getElementById('trendingTopicForm');
        trendingForm.addEventListener('submit', this.handleStep4TrendingFormSubmit.bind(this));

        const fetchTrendingBtn = document.getElementById('fetchTrendingBtn');
        fetchTrendingBtn.addEventListener('click', this.handleFetchTrending.bind(this));

        // Regeneration button
        const regenerateBlogBtn = document.getElementById('regenerateBlogBtn');
        if (regenerateBlogBtn) {
            regenerateBlogBtn.addEventListener('click', this.handleBlogRegeneration.bind(this));
        }

        // Start New button in header
        const startNewBtn = document.getElementById('startNewBtn');
        if (startNewBtn) {
            startNewBtn.addEventListener('click', this.startNewWorkflow.bind(this));
            console.log('✅ Start New button event listener added');
        }

        // Initialize workflow
        this.initializeWorkflow();
    }

    initializeWorkflow() {
        // Reset everything to initial state
        this.selectedContentTypes = [];
        this.selectedPlatforms = [];
        
        // Reset all checkboxes
        document.querySelectorAll('input[name="contentTypes"]').forEach(cb => cb.checked = false);
        document.querySelectorAll('input[name="platforms"]').forEach(cb => cb.checked = false);
        
        // Hide all steps except step 1
        document.getElementById('platformSelectionSection').style.display = 'none';
        document.getElementById('topicSelectionSection').style.display = 'none';
        document.getElementById('customForm').style.display = 'none';
        document.getElementById('trendingForm').style.display = 'none';
        
        // Hide continue buttons
        const continueToPlatforms = document.getElementById('continueToPlatforms');
        const continueToTopics = document.getElementById('continueToTopics');
        
        if (continueToPlatforms) {
            continueToPlatforms.style.display = 'none';
        }
        
        if (continueToTopics) {
            continueToTopics.style.display = 'none';
        }
        
        // Reset step indicators to ONLY show step 1 active
        this.resetAllStepIndicators();
        
        // Clear any previous output
        Utils.hideError();
        Utils.showBlogOutput('', false);
        Utils.showLoading(false);
    }

    /**
     * Start New Workflow - Complete reset to start fresh
     * Called when user clicks "Start New" button in header
     */
    startNewWorkflow() {
        console.log('🆕 Starting new workflow - resetting everything...');
        
        // Clear persisted state so it doesn't restore on next page load
        this.clearPersistedState();
        
        const startNewBtn = document.getElementById('startNewBtn');
        if (startNewBtn) {
            startNewBtn.classList.add('loading');
            startNewBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>Resetting...</span>';
        }

        // Reset all state variables
        this.selectedContentTypes = [];
        this.selectedPlatforms = [];
        this.currentTopic = '';
        this.currentKeypoints = [];
        this.currentKeywords = [];
        this.currentBlogContent = '';
        this.currentResearch = null;
        this.selectedTrendingTopic = null;
        this.uploadedImageFiles = [];
        this.generatedImageData = null;

        // Reset all checkboxes
        document.querySelectorAll('input[name="contentTypes"]').forEach(cb => cb.checked = false);
        document.querySelectorAll('input[name="platforms"]').forEach(cb => cb.checked = false);
        document.querySelectorAll('input[name="addSocialPlatform"]').forEach(cb => cb.checked = false);

        // Clear all input fields
        const topicInput = document.getElementById('customTopic');
        const keypointsInput = document.getElementById('keypoints');
        const keywordsInput = document.getElementById('keywords');
        const customDescInput = document.getElementById('customImageDescription');
        
        if (topicInput) topicInput.value = '';
        if (keypointsInput) keypointsInput.value = '';
        if (keywordsInput) keywordsInput.value = '';
        if (customDescInput) customDescInput.value = '';

        // Reset select elements to default
        const blogLengthSelect = document.getElementById('blogLength');
        const aiModelSelect = document.getElementById('aiModel');
        const imageModelSelect = document.getElementById('imageModelSelect');
        
        if (blogLengthSelect) blogLengthSelect.selectedIndex = 0;
        if (aiModelSelect) aiModelSelect.selectedIndex = 0;
        if (imageModelSelect) imageModelSelect.selectedIndex = 0;

        // Hide all dynamically generated sections
        const sectionsToRemove = [
            'generatedImages',
            'researchSection', 
            'socialMediaOutput',
            'templateGenerationSection',
            'templateSelectionSection',
            'imageGenerationSection',
            'verificationPanel'
        ];

        sectionsToRemove.forEach(id => {
            const section = document.getElementById(id);
            if (section) {
                section.remove();
            }
        });

        // Clear blog output
        const blogOutput = document.getElementById('blogOutput');
        if (blogOutput) {
            blogOutput.innerHTML = '';
            blogOutput.style.display = 'none';
        }

        // Hide all step sections except step 1
        document.getElementById('platformSelectionSection').style.display = 'none';
        document.getElementById('topicSelectionSection').style.display = 'none';
        document.getElementById('customForm').style.display = 'none';
        document.getElementById('trendingForm').style.display = 'none';

        // Hide continue buttons
        const continueToPlatforms = document.getElementById('continueToPlatforms');
        const continueToTopics = document.getElementById('continueToTopics');
        
        if (continueToPlatforms) {
            continueToPlatforms.style.display = 'none';
            continueToPlatforms.style.visibility = 'hidden';
            continueToPlatforms.style.opacity = '0';
        }
        
        if (continueToTopics) {
            continueToTopics.style.display = 'none';
            continueToTopics.style.visibility = 'hidden';
            continueToTopics.style.opacity = '0';
        }

        // Reset step indicators
        this.resetAllStepIndicators();

        // Clear any error messages
        Utils.hideError();
        Utils.showLoading(false);

        // Reset button state after a short delay
        setTimeout(() => {
            if (startNewBtn) {
                startNewBtn.classList.remove('loading');
                startNewBtn.innerHTML = '<i class="fas fa-plus-circle"></i> <span>Start New</span>';
            }
            
            // Scroll to top
            window.scrollTo({ top: 0, behavior: 'smooth' });
            
            // Show success toast
            this.showToast('Ready to create new content!', 'success', 'Fresh Start');
            
            console.log('✅ Workflow reset complete - ready for new content');
        }, 500);
    }


    // STEP 1: Content Type Selection
    handleStep1ContentTypeChange(e) {
        const selectedContentTypes = Array.from(document.querySelectorAll('input[name="contentTypes"]:checked')).map(cb => cb.value);
        const continueBtn = document.getElementById('continueToPlatforms');
        
        console.log('🔍 Content type change detected:', selectedContentTypes);
        console.log('🔍 Continue button found:', !!continueBtn);
        
        if (!continueBtn) {
            console.error('❌ Continue button not found!');
            return;
        }
        
        // Store selected content types
        this.selectedContentTypes = selectedContentTypes;
        
        // Reset subsequent steps
        this.resetSubsequentStepsOnly();
        
        // Update step indicators based on selection
        if (selectedContentTypes.length > 0) {
            this.updateStepIndicators(1);
        } else {
            this.resetAllStepIndicators();
        }
        
        // Show/hide button based on selection
        if (selectedContentTypes.length > 0) {
            console.log('✅ Showing continue button for selected content types:', selectedContentTypes);
            continueBtn.style.display = 'block';
            
            const includesSocial = selectedContentTypes.includes('social');
            const includesBlog = selectedContentTypes.includes('blog');
            
            if (includesSocial && !includesBlog) {
                continueBtn.textContent = 'Continue to Platform Selection';
            } else if (includesBlog && !includesSocial) {
                continueBtn.textContent = 'Continue to Topic Selection';
            } else {
                continueBtn.textContent = 'Continue to Platform Selection';
            }
        } else {
            console.log('❌ Hiding continue button - no content types selected');
            continueBtn.style.display = 'none';
        }
    }

    resetSubsequentSteps() {
        // Hide all subsequent steps
        document.getElementById('platformSelectionSection').style.display = 'none';
        document.getElementById('topicSelectionSection').style.display = 'none';
        document.getElementById('customForm').style.display = 'none';
        document.getElementById('trendingForm').style.display = 'none';
        
        // Reset continue buttons for subsequent steps
        const continueToTopics = document.getElementById('continueToTopics');
        if (continueToTopics) {
            continueToTopics.style.display = 'none';
            continueToTopics.style.visibility = 'hidden';
            continueToTopics.style.opacity = '0';
        }
        
        // Reset selections
        this.selectedPlatforms = [];
        
        // Clear platform selections
        const platformCheckboxes = document.querySelectorAll('input[name="platforms"]');
        platformCheckboxes.forEach(checkbox => {
            checkbox.checked = false;
        });
    }

    resetSubsequentStepsOnly() {
        // Only reset subsequent steps, not the main continue button
        document.getElementById('platformSelectionSection').style.display = 'none';
        document.getElementById('topicSelectionSection').style.display = 'none';
        document.getElementById('customForm').style.display = 'none';
        document.getElementById('trendingForm').style.display = 'none';
        
        // Reset continue buttons for subsequent steps only
        const continueToTopics = document.getElementById('continueToTopics');
        if (continueToTopics) {
            continueToTopics.style.display = 'none';
        }
        
        // Reset selections
        this.selectedPlatforms = [];
        
        // Clear platform selections
        const platformCheckboxes = document.querySelectorAll('input[name="platforms"]');
        platformCheckboxes.forEach(checkbox => {
            checkbox.checked = false;
        });
    }

    resetAllStepIndicators() {
        // Reset ALL step indicators to initial state
        for (let i = 1; i <= 6; i++) {
            const indicator = document.getElementById(`step${i}Indicator`);
            const connector = indicator?.nextElementSibling;
            
            if (!indicator) continue;
            
            indicator.classList.remove('active', 'completed');
            indicator.style.opacity = '1';
            indicator.style.pointerEvents = 'auto';
            
            if (connector && connector.classList.contains('step-connector')) {
                connector.style.opacity = '1';
            }
            
            // Only step 1 active, platform step (2) dimmed
            if (i === 1) {
                indicator.classList.add('active');
            } else if (i === 2) {
                indicator.style.opacity = '0.3';
                indicator.style.pointerEvents = 'none';
            }
        }
    }

    handleStep1Continue() {
        const selectedContentTypes = this.selectedContentTypes || [];
        
        if (selectedContentTypes.length === 0) {
            Utils.showError('Please select at least one content type');
            return;
        }
        
        // Check if social media is selected
        const includesSocial = selectedContentTypes.includes('social');
        
        if (includesSocial) {
            // Show Step 2: Platform Selection (only for social media)
            this.updateStepIndicators(2);
            document.getElementById('platformSelectionSection').style.display = 'block';
            document.getElementById('platformSelectionSection').scrollIntoView({ behavior: 'smooth' });
            console.log('Proceeding to Step 2 - Platform Selection');
        } else {
            // Skip platform selection for blog-only, go directly to Step 3
            this.selectedPlatforms = []; // No platforms needed for blog-only
            this.updateStepIndicators(3);
            document.getElementById('topicSelectionSection').style.display = 'block';
            document.getElementById('topicSelectionSection').scrollIntoView({ behavior: 'smooth' });
            this.updateFormVisibility();
            this.handleStep3TopicChoiceChange();
            console.log('Skipping platform selection - Proceeding to Step 3 - Topic Selection');
        }
    }

    // STEP 2: Platform Selection
    handleStep2PlatformChange() {
        const selectedPlatforms = Array.from(document.querySelectorAll('input[name="platforms"]:checked')).map(cb => cb.value);
        const continueBtn = document.getElementById('continueToTopics');
        
        // Show/hide continue button based on selection
        if (selectedPlatforms.length > 0) {
            continueBtn.style.display = 'block';
        } else {
            continueBtn.style.display = 'none';
        }
        
        // Store selected platforms
        this.selectedPlatforms = selectedPlatforms;
        
        // Hide subsequent steps when platform changes
        document.getElementById('topicSelectionSection').style.display = 'none';
        document.getElementById('customForm').style.display = 'none';
        document.getElementById('trendingForm').style.display = 'none';
        
        console.log('Step 2 - Platforms selected:', selectedPlatforms);
    }

    handleStep2Continue() {
        const selectedPlatforms = this.selectedPlatforms || [];
        
        if (selectedPlatforms.length === 0) {
            Utils.showError('Please select at least one platform');
            return;
        }
        
        // Update progress indicator to Step 3
        this.updateStepIndicators(3);
        
        // Show Step 3: Topic Selection
        document.getElementById('topicSelectionSection').style.display = 'block';
        document.getElementById('topicSelectionSection').scrollIntoView({ behavior: 'smooth' });
        
        // Update form visibility based on selected content types
        this.updateFormVisibility();
        
        // Automatically show the default form (custom topic)
        this.handleStep3TopicChoiceChange();
        
        console.log('Proceeding to Step 3 - Topic Selection');
    }

    // STEP 3: Topic Selection
    handleStep3TopicChoiceChange() {
        const selectedTopic = document.querySelector('input[name="topicChoice"]:checked')?.value;
        const customForm = document.getElementById('customForm');
        const trendingForm = document.getElementById('trendingForm');

        // Update progress indicator to Step 4 when form is shown
        this.updateStepIndicators(4);

        if (selectedTopic === 'custom') {
            customForm.style.display = 'block';
            trendingForm.style.display = 'none';
        } else if (selectedTopic === 'trending') {
            customForm.style.display = 'none';
            trendingForm.style.display = 'block';
        }

        Utils.hideError();
        Utils.showBlogOutput('', false);
        Utils.showLoading(false);
        
        console.log('Step 3 - Topic choice:', selectedTopic);
    }

    updateFormVisibility() {
        const selectedContentTypes = this.selectedContentTypes || [];
        const blogSections = document.querySelectorAll('.blog-only');
        const socialSections = document.querySelectorAll('.social-only');
        
        const showBlog = selectedContentTypes.includes('blog');
        const showSocial = selectedContentTypes.includes('social');
        
        // Show/hide form sections based on selected content types
        blogSections.forEach(section => {
            section.style.display = showBlog ? 'block' : 'none';
        });
        
        socialSections.forEach(section => {
            section.style.display = showSocial ? 'block' : 'none';
        });
        
        // Update form labels based on selection
        this.updateFormLabels(selectedContentTypes);
    }

    updateFormLabels(selectedContentTypes) {
        const customTopicLabel = document.getElementById('customTopicLabel');
        const customFormTitle = document.getElementById('customFormTitle');
        
        if (selectedContentTypes.length === 1 && selectedContentTypes[0] === 'social') {
            if (customTopicLabel) customTopicLabel.textContent = 'Social Media Topic *';
            if (customFormTitle) customFormTitle.innerHTML = '<i class="fas fa-share-alt"></i> Social Media Topic Details';
        } else if (selectedContentTypes.length === 1 && selectedContentTypes[0] === 'blog') {
            if (customTopicLabel) customTopicLabel.textContent = 'Blog Topic *';
            if (customFormTitle) customFormTitle.innerHTML = '<i class="fas fa-pencil-alt"></i> Custom Topic Details';
        } else {
            // Both selected
            if (customTopicLabel) customTopicLabel.textContent = 'Content Topic *';
            if (customFormTitle) customFormTitle.innerHTML = '<i class="fas fa-magic"></i> Content Topic Details';
        }
    }

    // STEP 4: Content Generation
    handleStep4CustomFormSubmit(e) {
        e.preventDefault();
        
        const selectedContentTypes = this.selectedContentTypes || [];
        const selectedPlatforms = this.selectedPlatforms || [];
        const topic = document.getElementById('customTopic').value.trim();
        const keyPointsText = document.getElementById('keyPoints').value.trim();
        const keywordsText = document.getElementById('keywords').value.trim();
        
        // Get AI Model - Humanization is always enabled for professional content
        const aiModel = document.getElementById('customAiModel')?.value || 'gpt-4-turbo';
        const humanize = true; // Always humanize for professional, error-free content

        if (!topic) {
            Utils.showError('Please fill in all required fields marked with *');
            return;
        }

        if (selectedContentTypes.length === 0) {
            Utils.showError('Please select at least one content type');
            return;
        }

        // Only require platforms if social media is selected
        const includesSocial = selectedContentTypes.includes('social');
        if (includesSocial && selectedPlatforms.length === 0) {
            Utils.showError('Please select at least one platform for social media content');
            return;
        }

        const keypoints = Utils.parseKeyPoints(keyPointsText);
        const keywords = Utils.parseKeywords(keywordsText);
        
        // Store AI settings for use in generation
        this.currentAiModel = aiModel;
        this.currentHumanize = humanize;

        console.log('Step 4 - Starting content generation:', {
            contentTypes: selectedContentTypes,
            platforms: selectedPlatforms,
            topic,
            keypoints,
            keywords,
            aiModel,
            humanize
        });

        // Generate content based on selected types
        this.generateContentStep4(topic, keypoints, keywords, false);
    }

    handleStep4TrendingFormSubmit(e) {
        e.preventDefault();
        
        if (!this.selectedTrendingTopic) {
            Utils.showError('Please select a trending topic first.');
            return;
        }

        const selectedContentTypes = this.selectedContentTypes || [];
        const selectedPlatforms = this.selectedPlatforms || [];
        const keyPointsText = document.getElementById('additionalKeyPoints').value.trim();
        const keywordsText = document.getElementById('additionalKeywords').value.trim();
        
        // Get AI Model - Humanization is always enabled for professional content
        const aiModel = document.getElementById('trendingAiModel')?.value || 'gpt-4-turbo';
        const humanize = true; // Always humanize for professional, error-free content

        if (selectedContentTypes.length === 0) {
            Utils.showError('Please select at least one content type');
            return;
        }

        // Only require platforms if social media is selected
        const includesSocial = selectedContentTypes.includes('social');
        if (includesSocial && selectedPlatforms.length === 0) {
            Utils.showError('Please select at least one platform for social media content');
            return;
        }

        const keypoints = Utils.parseKeyPoints(keyPointsText);
        const keywords = Utils.parseKeywords(keywordsText);
        
        // Store AI settings for use in generation
        this.currentAiModel = aiModel;
        this.currentHumanize = humanize;

        console.log('Step 4 - Starting trending content generation:', {
            contentTypes: selectedContentTypes,
            platforms: selectedPlatforms,
            topic: this.selectedTrendingTopic.title,
            keypoints,
            keywords,
            aiModel,
            humanize
        });

        // Generate content based on selected types
        this.generateContentStep4(this.selectedTrendingTopic.title, keypoints, keywords, true);
    }

    async generateContentStep4(topic, keypoints, keywords, isTrending) {
        const selectedContentTypes = this.selectedContentTypes || [];
        const selectedPlatforms = this.selectedPlatforms || [];

        // Store current state for verification
        this.currentTopic = topic;
        this.currentKeypoints = keypoints;
        this.currentKeywords = keywords;
        this.currentContentType = isTrending ? 'trending' : 'custom';

        try {
            // NEW WORKFLOW LOGIC:
            const includesBlog = selectedContentTypes.includes('blog');
            const includesSocial = selectedContentTypes.includes('social');
            
            console.log('🔄 Workflow Decision:', {
                includesBlog,
                includesSocial,
                decision: includesBlog ? 'Generate Blog (acts as research)' : 'Market Research Only'
            });
            
            if (includesBlog) {
                // Blog selected (alone or with social) → Generate blog (blog acts as market research)
                const blogLength = isTrending ? 
                    document.getElementById('trendingBlogLength').value :
                    document.getElementById('customBlogLength').value;
                    
                if (!blogLength) {
                    Utils.showError('Please select blog length');
                    return;
                }
                
                console.log('📝 Generating blog content (blog acts as market research)');
                await this.generateBlog(topic, keypoints, keywords, blogLength, isTrending);
                
                // If social is also selected, generate social media from the blog content
                if (includesSocial && selectedPlatforms.length > 0 && this.currentBlogContent) {
                    console.log('📱 Generating social media posts from blog content');
                    await this.generateSocialMediaFromBlog(topic, this.currentBlogContent, selectedPlatforms);
                }
                
            } else if (includesSocial) {
                // Only social selected → Do market research only (no blog generation)
                if (selectedPlatforms.length > 0) {
                    console.log('🔍 Doing market research to understand the topic better');
                    Utils.updateProgress(30, 'Doing market research to understand the topic better...');
                    await this.generateMarketResearch(topic, keypoints, keywords, selectedPlatforms, isTrending);
                } else {
                    Utils.showError('Please select at least one platform for social media content');
                    return;
                }
            }
            
            console.log('Step 4 - Content generation completed successfully');
            
            // Show Step 5: Image Generation
            this.showStep5ImageGeneration(topic, keypoints, keywords, isTrending);
            
        } catch (error) {
            console.error('Step 4 - Content generation error:', error);
            Utils.showError('Failed to generate some content. Please try again.');
        }
    }

    showStep5ImageGeneration(topic, keypoints, keywords, isTrending) {
        console.log('Showing Step 5 - Image Generation');
        
        // Update step indicators to show step 5
        this.updateStepIndicators(5);
        
        // Create or show Step 5 section
        let step5Section = document.getElementById('imageGenerationSection');
        if (!step5Section) {
            step5Section = document.createElement('div');
            step5Section.id = 'imageGenerationSection';
            step5Section.className = 'workflow-section';
            
            // Insert after the blog output
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode) {
                blogOutput.parentNode.insertBefore(step5Section, blogOutput.nextSibling);
            } else {
                document.body.appendChild(step5Section);
            }
        }

        const selectedContentTypes = this.selectedContentTypes || [];
        const selectedPlatforms = this.selectedPlatforms || [];
        const includesBlog = selectedContentTypes.includes('blog');
        const includesSocial = selectedContentTypes.includes('social');

        let imageCount = 0;
        if (includesBlog) imageCount += 1;
        if (includesSocial) imageCount += selectedPlatforms.length;

        step5Section.innerHTML = `
            <div class="section-header">
                <div class="step-number">5</div>
                <div class="step-info">
                    <h2><i class="fas fa-images"></i> Generate Images</h2>
                    <p>Create professional images for your content</p>
                </div>
            </div>
            
            <div class="image-generation-options">
                <div class="generation-summary">
                    <h3>Ready to Generate:</h3>
                    <div class="image-preview-cards">
                        ${includesBlog ? `
                            <div class="preview-card blog-preview">
                                <div class="card-icon">
                                    <i class="fas fa-blog"></i>
                                </div>
                                <div class="card-info">
                                    <h4>Blog Image</h4>
                                </div>
                            </div>
                        ` : ''}
                        
                        ${includesSocial ? selectedPlatforms.map(platform => `
                            <div class="preview-card social-preview" data-platform="${platform}">
                                <div class="card-icon">
                                    <i class="fab fa-${platform}"></i>
                                </div>
                                <div class="card-info">
                                    <h4>${platform.charAt(0).toUpperCase() + platform.slice(1)} Image</h4>
                                </div>
                            </div>
                        `).join('') : ''}
                    </div>
                </div>
                
                <div class="generation-controls">
                    <div class="generation-info">
                        <div class="info-item">
                            <i class="fas fa-count"></i>
                            <span>Total Images: ${imageCount}</span>
                        </div>
                        <div class="info-item">
                            <i class="fas fa-clock"></i>
                            <span>Est. Time: ${Math.ceil(imageCount * 45)} seconds</span>
                        </div>
                        <div class="info-item">
                            <i class="fas fa-magic"></i>
                            <span>AI-Enhanced Descriptions</span>
                        </div>
                    </div>
                    
                    <div class="image-model-selection">
                        <div class="form-group">
                            <label for="imageModelSelect">
                                <i class="fas fa-robot"></i>
                                Image Generation Model
                            </label>
                            <select id="imageModelSelect">
                                <option value="auto" selected>Auto Mode (Recommended)</option>
                                <option value="freepik">Freepik Mystic (Photorealistic)</option>
                                <option value="gemini">Google Gemini (Versatile)</option>
                                <option value="dalle">DALL-E 3 by ChatGPT (Creative)</option>
                            </select>
                        </div>
                    </div>
                    
                    <div class="custom-description-section">
                        <div class="form-group">
                            <label for="customImageDescription">
                                <i class="fas fa-edit"></i>
                                Custom Image Description (Optional)
                            </label>
                            <div id="autoPromptIndicator" style="display: none;" class="auto-prompt-badge">
                                <i class="fas fa-magic"></i> Auto-generated from trending topic
                            </div>
                            <textarea 
                                id="customImageDescription" 
                                placeholder="Describe the kind of image you want to generate. For example: 'A modern medical office with healthcare professionals using digital devices' or 'A close-up of medical equipment with clean, professional lighting'"
                                rows="3"
                                maxlength="500"
                            ></textarea>
                            <small class="form-help">
                                <i class="fas fa-lightbulb"></i>
                                Leave blank to use AI-generated descriptions based on your content, or provide your own description for more control.
                            </small>
                            
                            <!-- Inline Regenerate Section (shown after images generated) -->
                            <div id="customDescriptionRegenerateSection" style="display: none;" class="regenerate-inline-section">
                                <div class="regenerate-inline-hint">
                                    <i class="fas fa-info-circle"></i>
                                    <span>Not happy with the results? Edit your description above and click regenerate</span>
                                </div>
                                <button type="button" class="btn btn-regenerate-inline" id="regenerateWithCustomDescBtn">
                                    <i class="fas fa-redo"></i>
                                    Regenerate Images with New Description
                                </button>
                            </div>
                        </div>
                    </div>
                    
                    <div class="generation-actions">
                        <button class="btn btn-primary btn-large" id="generateImagesBtn">
                            <i class="fas fa-images"></i>
                            Generate All Images
                        </button>
                        <button class="btn btn-secondary" id="skipImagesBtn">
                            <i class="fas fa-forward"></i>
                            Skip Image Generation
                        </button>
                    </div>
                    
                    <!-- Manual Image Upload Section -->
                    <div class="upload-section-divider">
                        <span>OR</span>
                    </div>
                    
                    <div class="manual-upload-section">
                        <h4><i class="fas fa-cloud-upload-alt"></i> Upload Your Own Images</h4>
                        <p class="upload-description">Upload images from your local system instead of generating them</p>
                        
                        <div class="upload-dropzone" id="imageUploadDropzone">
                            <input type="file" id="imageUploadInput" multiple accept="image/*" style="display: none;">
                            <div class="dropzone-content">
                                <i class="fas fa-cloud-upload-alt"></i>
                                <p class="dropzone-text">Drag & drop images here</p>
                                <p class="dropzone-subtext">or click to browse</p>
                                <span class="dropzone-info">Supports: JPG, PNG, GIF, WebP • Multiple files allowed</span>
                            </div>
                        </div>
                        
                        <button class="btn btn-outline btn-large" id="uploadImagesBtn">
                            <i class="fas fa-folder-open"></i>
                            Browse Files
                        </button>
                        
                        <!-- Preview of uploaded images -->
                        <div class="uploaded-images-preview" id="uploadedImagesPreview" style="display: none;">
                            <h5><i class="fas fa-check-circle"></i> Selected Images</h5>
                            <div class="uploaded-images-grid" id="uploadedImagesGrid"></div>
                            <div class="upload-actions">
                                <button class="btn btn-primary" id="confirmUploadedImages">
                                    <i class="fas fa-check"></i>
                                    Use These Images
                                </button>
                                <button class="btn btn-secondary" id="clearUploadedImages">
                                    <i class="fas fa-times"></i>
                                    Clear All
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                
                ${!includesSocial && includesBlog && this.currentBlogContent ? `
                <!-- Add Social Media Section - shown when user selected only blog -->
                <div class="add-social-media-section" id="addSocialMediaSection">
                    <div class="add-social-divider">
                        <span>WANT TO ADD SOCIAL MEDIA?</span>
                    </div>
                    <div class="add-social-content">
                        <h4><i class="fas fa-share-alt"></i> Generate Social Media Posts</h4>
                        <p class="add-social-description">Create platform-specific posts from your blog content</p>
                        
                        <div class="social-platform-checkboxes">
                            <label class="platform-checkbox">
                                <input type="checkbox" name="addSocialPlatform" value="twitter" checked>
                                <i class="fab fa-twitter"></i> Twitter
                            </label>
                            <label class="platform-checkbox">
                                <input type="checkbox" name="addSocialPlatform" value="facebook" checked>
                                <i class="fab fa-facebook"></i> Facebook
                            </label>
                            <label class="platform-checkbox">
                                <input type="checkbox" name="addSocialPlatform" value="instagram" checked>
                                <i class="fab fa-instagram"></i> Instagram
                            </label>
                            <label class="platform-checkbox">
                                <input type="checkbox" name="addSocialPlatform" value="linkedin" checked>
                                <i class="fab fa-linkedin"></i> LinkedIn
                            </label>
                        </div>
                        
                        <button class="btn btn-secondary btn-large" id="generateSocialMediaLaterBtn">
                            <i class="fas fa-plus"></i>
                            Generate Social Media Posts
                        </button>
                    </div>
                </div>
                ` : ''}
            </div>
        `;

        // Add event listeners
        const generateBtn = document.getElementById('generateImagesBtn');
        const skipBtn = document.getElementById('skipImagesBtn');

        generateBtn.addEventListener('click', () => {
            this.handleStep5Generate(topic, keypoints, keywords, isTrending);
        });

        skipBtn.addEventListener('click', () => {
            this.handleStep5Skip();
        });

        // Add event listener for "Generate Social Media Later" button
        const generateSocialLaterBtn = document.getElementById('generateSocialMediaLaterBtn');
        if (generateSocialLaterBtn) {
            generateSocialLaterBtn.addEventListener('click', () => {
                this.handleGenerateSocialMediaLater();
            });
        }

        // Add image upload event listeners
        this.setupImageUploadListeners(topic, keypoints, keywords, isTrending);

        // Auto-fill image description for trending topics
        if (isTrending && this.selectedTrendingTopic) {
            const autoPrompt = this.generateImagePromptFromTrending(
                topic, 
                this.selectedTrendingTopic.description
            );
            const customDescField = document.getElementById('customImageDescription');
            const autoPromptIndicator = document.getElementById('autoPromptIndicator');
            
            if (customDescField) {
                customDescField.value = autoPrompt;
                console.log('✨ Auto-generated image prompt for trending topic:', autoPrompt.substring(0, 100) + '...');
            }
            if (autoPromptIndicator) {
                autoPromptIndicator.style.display = 'inline-flex';
            }
        }

        // Scroll to the new section
        step5Section.scrollIntoView({ behavior: 'smooth' });
    }

    /**
     * Generate image prompt from trending topic with myOnsite Healthcare context
     * @param {string} topic - The trending topic title
     * @param {string} description - The trending topic description
     * @returns {string} - A detailed image prompt for healthcare context
     */
    generateImagePromptFromTrending(topic, description) {
        // Map trending topic to myOnsite healthcare context
        const healthcareContexts = {
            'mental health': 'mental wellness counseling session, supportive healthcare environment with therapist and patient',
            'telemedicine': 'virtual healthcare consultation, doctor using digital devices for remote patient care',
            'healthcare technology': 'modern medical technology, digital health solutions with healthcare professionals using tablets',
            'wellness': 'employee wellness programs, corporate health initiatives with biometric screening',
            'preventive care': 'health screenings, preventive medical services with nurse taking vital signs',
            'phlebotomy': 'professional phlebotomist drawing blood, mobile blood collection services',
            'blood draw': 'certified phlebotomist performing venipuncture, comfortable patient experience',
            'mobile healthcare': 'mobile medical team providing onsite healthcare services at workplace',
            'vaccination': 'nurse administering vaccine, flu shot clinic at corporate location',
            'health screening': 'biometric health screening event, blood pressure and glucose testing',
            'drug testing': 'professional drug screening services, workplace compliance testing',
            'corporate health': 'onsite health fair, corporate wellness event with medical professionals',
            'default': 'professional healthcare services, mobile medical team providing patient care'
        };
        
        // Find matching context or use default
        const topicLower = topic.toLowerCase();
        const context = Object.entries(healthcareContexts).find(
            ([key]) => topicLower.includes(key)
        )?.[1] || healthcareContexts.default;
        
        // Build comprehensive prompt with myOnsite context
        return `Professional photograph showing ${context} related to ${topic}. Healthcare setting with diverse medical professionals wearing scrubs or lab coats, warm natural lighting, authentic patient care moments. Include modern medical equipment. Style: documentary editorial, photorealistic, 85mm lens, natural colors, professional corporate healthcare environment.`;
    }

    setupImageUploadListeners(topic, keypoints, keywords, isTrending) {
        const fileInput = document.getElementById('imageUploadInput');
        const uploadBtn = document.getElementById('uploadImagesBtn');
        const dropzone = document.getElementById('imageUploadDropzone');
        const confirmBtn = document.getElementById('confirmUploadedImages');
        const clearBtn = document.getElementById('clearUploadedImages');

        if (!fileInput || !uploadBtn || !dropzone) return;

        // Store uploaded files
        this.uploadedImageFiles = [];

        // Browse button click
        uploadBtn.addEventListener('click', () => {
            fileInput.click();
        });

        // Dropzone click
        dropzone.addEventListener('click', () => {
            fileInput.click();
        });

        // File input change
        fileInput.addEventListener('change', (e) => {
            this.handleImageFilesSelected(e.target.files);
        });

        // Drag and drop events
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.add('dragover');
        });

        dropzone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('dragover');
        });

        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('dragover');
            
            const files = e.dataTransfer.files;
            this.handleImageFilesSelected(files);
        });

        // Confirm uploaded images button
        if (confirmBtn) {
            confirmBtn.addEventListener('click', () => {
                this.confirmUploadedImages(topic, keypoints, keywords, isTrending);
            });
        }

        // Clear uploaded images button
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                this.clearUploadedImages();
            });
        }
    }

    handleImageFilesSelected(files) {
        if (!files || files.length === 0) return;

        const validImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/jpg'];
        const previewContainer = document.getElementById('uploadedImagesPreview');
        const gridContainer = document.getElementById('uploadedImagesGrid');

        if (!previewContainer || !gridContainer) return;

        // Process each file
        Array.from(files).forEach(file => {
            if (!validImageTypes.includes(file.type)) {
                console.warn(`Skipping non-image file: ${file.name}`);
                return;
            }

            // Check for duplicates
            const isDuplicate = this.uploadedImageFiles.some(
                existingFile => existingFile.name === file.name && existingFile.size === file.size
            );

            if (!isDuplicate) {
                this.uploadedImageFiles.push(file);
            }
        });

        // Update preview display
        this.updateUploadedImagesPreview();
    }

    updateUploadedImagesPreview() {
        const previewContainer = document.getElementById('uploadedImagesPreview');
        const gridContainer = document.getElementById('uploadedImagesGrid');

        if (!previewContainer || !gridContainer) return;

        if (this.uploadedImageFiles.length === 0) {
            previewContainer.style.display = 'none';
            return;
        }

        // Show preview container
        previewContainer.style.display = 'block';

        // Clear existing previews
        gridContainer.innerHTML = '';

        // Add preview for each file
        this.uploadedImageFiles.forEach((file, index) => {
            const reader = new FileReader();
            
            reader.onload = (e) => {
                const previewItem = document.createElement('div');
                previewItem.className = 'uploaded-image-item';
                previewItem.dataset.index = index;
                
                previewItem.innerHTML = `
                    <div class="uploaded-image-wrapper">
                        <img src="${e.target.result}" alt="${file.name}" />
                        <button class="remove-image-btn" data-index="${index}" title="Remove image">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <div class="uploaded-image-info">
                        <span class="image-name" title="${file.name}">${this.truncateFileName(file.name, 20)}</span>
                        <span class="image-size">${this.formatFileSize(file.size)}</span>
                    </div>
                `;
                
                gridContainer.appendChild(previewItem);

                // Add remove button listener
                const removeBtn = previewItem.querySelector('.remove-image-btn');
                removeBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.removeUploadedImage(index);
                });
            };

            reader.readAsDataURL(file);
        });
    }

    truncateFileName(name, maxLength) {
        if (name.length <= maxLength) return name;
        const ext = name.split('.').pop();
        const nameWithoutExt = name.substring(0, name.lastIndexOf('.'));
        const truncatedName = nameWithoutExt.substring(0, maxLength - ext.length - 4) + '...';
        return truncatedName + '.' + ext;
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    removeUploadedImage(index) {
        this.uploadedImageFiles.splice(index, 1);
        this.updateUploadedImagesPreview();
    }

    clearUploadedImages() {
        this.uploadedImageFiles = [];
        this.updateUploadedImagesPreview();
        
        // Reset file input
        const fileInput = document.getElementById('imageUploadInput');
        if (fileInput) {
            fileInput.value = '';
        }
    }

    // Compress and resize image for BannerBear compatibility
    // BannerBear may have issues with very large base64 images
    // This resizes to max 1200px and compresses to ~80% quality
    async compressImageForBannerBear(dataUrl, maxWidth = 1200, maxHeight = 1200, quality = 0.8) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                try {
                    // Calculate new dimensions maintaining aspect ratio
                    let { width, height } = img;
                    
                    if (width > maxWidth || height > maxHeight) {
                        const ratio = Math.min(maxWidth / width, maxHeight / height);
                        width = Math.round(width * ratio);
                        height = Math.round(height * ratio);
                    }
                    
                    // Create canvas and draw resized image
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    
                    // Convert to compressed JPEG
                    const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
                    
                    // Calculate size reduction
                    const originalSize = dataUrl.length;
                    const compressedSize = compressedDataUrl.length;
                    const reduction = Math.round((1 - compressedSize / originalSize) * 100);
                    
                    console.log(`📦 Image compressed: ${Math.round(originalSize/1024)}KB → ${Math.round(compressedSize/1024)}KB (${reduction}% reduction)`);
                    console.log(`📐 Dimensions: ${img.width}x${img.height} → ${width}x${height}`);
                    
                    resolve(compressedDataUrl);
                } catch (error) {
                    console.error('Error compressing image:', error);
                    // Return original if compression fails
                    resolve(dataUrl);
                }
            };
            img.onerror = () => {
                console.error('Error loading image for compression');
                resolve(dataUrl); // Return original if loading fails
            };
            img.src = dataUrl;
        });
    }

    confirmUploadedImages(topic, keypoints, keywords, isTrending) {
        if (!this.uploadedImageFiles || this.uploadedImageFiles.length === 0) {
            Utils.showError('Please select at least one image to upload.');
            return;
        }

        console.log('Step 5 - Using uploaded images:', this.uploadedImageFiles.length, 'images');

        // Show loading state
        const confirmBtn = document.getElementById('confirmUploadedImages');
        if (confirmBtn) {
            confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading Images...';
            confirmBtn.disabled = true;
        }

        // Convert files to data URLs first
        const imagePromises = this.uploadedImageFiles.map(file => {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    resolve({
                        dataUrl: e.target.result,
                        name: file.name,
                        size: file.size,
                        type: file.type
                    });
                };
                reader.readAsDataURL(file);
            });
        });

        Promise.all(imagePromises).then(async (localImages) => {
            try {
                console.log('☁️ Uploading images to S3 for BannerBear...');
                
                // Update button state
                if (confirmBtn) {
                    confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading to S3...';
                }
                
                // Upload each image to S3 to get HTTP URLs
                const s3UploadPromises = localImages.map(async (img) => {
                    try {
                        const response = await fetch('/api/images/upload-s3', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                imageData: img.dataUrl,
                                filename: img.name
                            })
                        });

                        const result = await response.json();
                        
                        if (!result.success) {
                            throw new Error(result.error || 'Upload failed');
                        }

                        console.log(`✅ ${img.name} → S3:`, result.data.url);

                        return {
                            url: result.data.url,      // HTTP URL for BannerBear
                            localUrl: img.dataUrl,      // Base64 for local preview
                            name: img.name,
                            size: img.size,
                            type: img.type,
                            s3Key: result.data.key
                        };
                    } catch (error) {
                        console.error(`❌ S3 upload failed for ${img.name}:`, error);
                        Utils.showWarning(`Failed to upload ${img.name}. Template may not work.`);
                        return {
                            url: img.dataUrl,           // Fallback to base64
                            localUrl: img.dataUrl,
                            name: img.name,
                            size: img.size,
                            type: img.type,
                            error: error.message
                        };
                    }
                });

                const images = await Promise.all(s3UploadPromises);
                
                // Check failures
                const failedCount = images.filter(img => img.error).length;
                if (failedCount > 0) {
                    Utils.showWarning(`${failedCount} image(s) failed S3 upload. BannerBear may not work for those.`);
                } else {
                    console.log('✅ All images uploaded to S3 successfully');
                }
                
                // ============================================================
                // HYBRID AI: Analyze image and generate captions
                // Uses GPT-4o Vision for analysis, Claude Sonnet 4 for captions
                // Only runs if social platforms were selected
                // ============================================================
                const selectedPlatformsForCaptions = this.selectedPlatforms || [];
                const hasValidImage = images[0]?.url && !images[0]?.error;
                
                if (selectedPlatformsForCaptions.length > 0 && hasValidImage) {
                    try {
                        // Update button to show analysis in progress
                        if (confirmBtn) {
                            confirmBtn.innerHTML = '<i class="fas fa-robot fa-spin"></i> Analyzing Image...';
                        }
                        
                        console.log('🤖 Starting hybrid AI image analysis...');
                        console.log('   Image URL:', images[0].url.substring(0, 80) + '...');
                        console.log('   Platforms:', selectedPlatformsForCaptions);
                        console.log('   Existing Topic:', this.currentTopic || 'None');
                        
                        // Call the hybrid AI endpoint
                        const analysisResult = await this.apiClient.analyzeAndGenerateCaptions(
                            images[0].url,
                            selectedPlatformsForCaptions,
                            this.currentTopic // Pass existing topic for context
                        );
                        
                        // Update button to show caption generation
                        if (confirmBtn) {
                            confirmBtn.innerHTML = '<i class="fas fa-magic fa-spin"></i> Updating Captions...';
                        }
                        
                        // Update social media content with new image-based captions
                        if (analysisResult.success && analysisResult.captions) {
                            this.updateSocialMediaCaptions(analysisResult.captions);
                            console.log('✅ Image analysis complete:', analysisResult.analysis);
                            console.log('✅ Captions updated for:', Object.keys(analysisResult.captions));
                            Utils.showSuccess('Image analyzed and captions generated!');
                        }
                        
                    } catch (analysisError) {
                        // Non-blocking: continue with existing captions if analysis fails
                        console.warn('⚠️ Image analysis failed, using existing captions:', analysisError.message);
                        Utils.showWarning('Caption generation skipped. Using existing captions.');
                    }
                } else {
                    console.log('ℹ️ Skipping image analysis:', {
                        reason: !hasValidImage ? 'No valid image URL' : 'No social platforms selected',
                        platformCount: selectedPlatformsForCaptions.length,
                        hasValidImage
                    });
                }
                
                // Reset button state
                if (confirmBtn) {
                    confirmBtn.innerHTML = '<i class="fas fa-check"></i> Images Ready';
                    confirmBtn.disabled = false;
                }
                
                // Display uploaded images for preview
                this.displayUploadedImages(images);
                
                // Update button state
                this.updateGenerateButtonState('completed');
                
                // Mark step 5 as completed
                this.updateStepIndicators(5, true);
                
                // Get selected content types and platforms for proper image assignment
                const selectedContentTypes = this.selectedContentTypes || [];
                const selectedPlatforms = this.selectedPlatforms || [];
                const includesBlog = selectedContentTypes.includes('blog');
                const includesSocial = selectedContentTypes.includes('social');
                
                console.log('Creating uploaded image data structure:', {
                    includesBlog,
                    includesSocial,
                    selectedPlatforms,
                    imageCount: images.length
                });
                
                // Create image data structure compatible with generated images format
                // This structure must match exactly what Freepik API returns:
                // - Blog: { image: { success: true, generated: [url], originalUrls: [url], description: {...} } }
                // - Social: { images: [{ platform: 'facebook', success: true, image: { generated: [url], originalUrls: [url] } }] }
                // 
                // IMPORTANT: Now using S3 HTTP URLs for BannerBear:
                // - BannerBear is an EXTERNAL service that requires publicly accessible HTTP URLs
                // - S3 provides permanent HTTP URLs that BannerBear can access
                // - originalUrls field is checked first by BannerBear service
                const uploadedImageData = {
                    uploaded: true
                };
                
                // For blog content, use first uploaded image as blog header
                if (includesBlog && images.length > 0) {
                    uploadedImageData.image = {
                        success: true,
                        generated: [images[0].url],              // HTTP URL from S3
                        originalUrls: [images[0].url],          // BannerBear checks this first
                        description: {
                            description: 'User uploaded image'
                        }
                    };
                }
                
                // For social content, map images to platforms in the correct format
                if (includesSocial && selectedPlatforms.length > 0) {
                    uploadedImageData.images = selectedPlatforms.map((platform, index) => {
                        // Use images cyclically if fewer images than platforms
                        const imageIndex = index % images.length;
                        return {
                            platform: platform,
                            success: true,
                            image: {
                                generated: [images[imageIndex].url],           // HTTP URL from S3
                                originalUrls: [images[imageIndex].url]        // BannerBear checks this
                            }
                        };
                    });
                } else if (images.length > 0) {
                    // If no social platforms selected but we have images, still create the structure
                    // This handles cases where user only selected blog but uploaded multiple images
                    uploadedImageData.images = images.map((img, index) => ({
                        platform: 'uploaded',
                        success: true,
                        image: {
                            generated: [img.url],           // HTTP URL from S3
                            originalUrls: [img.url]        // BannerBear checks this
                        }
                    }));
                }
                
                console.log('Uploaded image data structure created:', {
                    hasImage: !!uploadedImageData.image,
                    imagesCount: uploadedImageData.images ? uploadedImageData.images.length : 0,
                    structure: JSON.stringify(uploadedImageData, null, 2).substring(0, 500)
                });
                
                // Store images for later use
                this.currentImageData = uploadedImageData;
                
                // Hide the upload section after confirmation
                const imageGenerationSection = document.getElementById('imageGenerationSection');
                if (imageGenerationSection) {
                    setTimeout(() => {
                        imageGenerationSection.style.display = 'none';
                    }, 2000);
                }
                
                // Show Step 6: Template Selection (same flow as generated images)
                setTimeout(async () => {
                    try {
                        // Get selected content types
                        const contentTypes = this.getSelectedContentTypes();
                        
                        console.log('Proceeding to template selection with uploaded images:', {
                            contentTypes,
                            imageCount: images.length
                        });
                        
                        // Show template selection BEFORE template generation form
                        await this.showTemplateSelectionStep(contentTypes, uploadedImageData);
                        
                        // After template selection, show template generation step
                        this.showStep6TemplateGeneration(uploadedImageData);
                    } catch (error) {
                        console.error('Error proceeding to template selection:', error);
                        // Even if template selection fails, try to proceed to template generation
                        Utils.showWarning('Template selection had an issue. Proceeding with defaults...');
                        try {
                            this.showStep6TemplateGeneration(uploadedImageData);
                        } catch (genError) {
                            console.error('Error showing template generation:', genError);
                            Utils.showError('Failed to proceed to template generation.');
                        }
                    }
                }, 2000);
                
            } catch (error) {
                console.error('❌ Error processing uploaded images:', error);
                Utils.showError('Failed to process uploaded images. Please try again.');
                
                // Reset button state
                if (confirmBtn) {
                    confirmBtn.innerHTML = '<i class="fas fa-check"></i> Use These Images';
                    confirmBtn.disabled = false;
                }
            }
        });
    }

    displayUploadedImages(images) {
        console.log('=== DISPLAY UPLOADED IMAGES ===');
        console.log('Images count:', images.length);
        
        // Create or update images display section
        let imagesSection = document.getElementById('generatedImages');
        
        if (!imagesSection) {
            imagesSection = document.createElement('div');
            imagesSection.id = 'generatedImages';
            imagesSection.className = 'generated-images-section';
            
            // Insert after blog output
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode) {
                blogOutput.parentNode.insertBefore(imagesSection, blogOutput.nextSibling);
            } else {
                document.body.appendChild(imagesSection);
            }
        }

        let content = `
            <div class="images-header">
                <h2><i class="fas fa-images"></i> Your Images</h2>
                <p class="uploaded-badge"><i class="fas fa-upload"></i> Uploaded from your device</p>
            </div>
            <div class="uploaded-images-display">
        `;

        images.forEach((image, index) => {
            content += `
                <div class="uploaded-image-display-item">
                    <div class="image-preview">
                        <img src="${image.url}" alt="${image.name}" loading="lazy" />
                        <div class="image-actions">
                            <a href="${image.url}" download="${image.name}" class="btn btn-primary">
                                <i class="fas fa-download"></i> Download
                            </a>
                            <button class="btn btn-secondary copy-image-btn" data-index="${index}">
                                <i class="fas fa-copy"></i> Copy
                            </button>
                        </div>
                    </div>
                    <div class="image-info-bar">
                        <span class="image-name"><i class="fas fa-file-image"></i> ${image.name}</span>
                        <span class="image-size">${this.formatFileSize(image.size)}</span>
                    </div>
                </div>
            `;
        });

        content += `</div>`;

        imagesSection.innerHTML = content;
        imagesSection.style.display = 'block';
        imagesSection.scrollIntoView({ behavior: 'smooth' });

        // Add copy functionality
        imagesSection.querySelectorAll('.copy-image-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const index = parseInt(e.target.closest('.copy-image-btn').dataset.index);
                const image = images[index];
                
                try {
                    // Try to copy image to clipboard
                    const response = await fetch(image.url);
                    const blob = await response.blob();
                    await navigator.clipboard.write([
                        new ClipboardItem({ [blob.type]: blob })
                    ]);
                    
                    const originalText = e.target.innerHTML;
                    e.target.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    setTimeout(() => {
                        e.target.innerHTML = originalText;
                    }, 2000);
                } catch (err) {
                    console.error('Failed to copy image:', err);
                    // Fallback: copy data URL
                    navigator.clipboard.writeText(image.url).then(() => {
                        const originalText = e.target.innerHTML;
                        e.target.innerHTML = '<i class="fas fa-check"></i> URL Copied!';
                        setTimeout(() => {
                            e.target.innerHTML = originalText;
                        }, 2000);
                    });
                }
            });
        });
    }

    getPlatformFormat(platform) {
        // All social media images are now 1200x1200 (square) for consistency
        const formats = {
            instagram: 'Square 1200x1200',
            facebook: 'Square 1200x1200',
            twitter: 'Square 1200x1200',
            linkedin: 'Square 1200x1200'
        };
        return formats[platform] || '1200x1200';
    }

    async handleStep5Generate(topic, keypoints, keywords, isTrending) {
        const selectedContentTypes = this.selectedContentTypes || [];
        const selectedPlatforms = this.selectedPlatforms || [];
        
        console.log('Step 5 - Starting image generation');

        // Determine image generation type and content
        let imageType, contentForImages;
        
        console.log('🔍 Image generation debug:', {
            selectedContentTypes,
            currentBlogContent: this.currentBlogContent ? 'EXISTS' : 'MISSING',
            currentBlogContentLength: this.currentBlogContent ? this.currentBlogContent.length : 0,
            topic
        });
        
        if (selectedContentTypes.includes('blog') && selectedContentTypes.includes('social')) {
            imageType = 'both';
            contentForImages = this.currentBlogContent || topic;
        } else if (selectedContentTypes.includes('blog')) {
            imageType = 'blog';
            contentForImages = this.currentBlogContent || topic;
        } else if (selectedContentTypes.includes('social')) {
            imageType = 'social';
            // For social-only workflow, use research content, social media content, or topic
            contentForImages = this.currentSocialMediaContent?.research?.content || 
                              this.currentResearch?.content || 
                              this.currentBlogContent || 
                              topic;
        }
        
        console.log('🔍 Final image generation params:', {
            imageType,
            contentForImages: contentForImages ? 'EXISTS' : 'MISSING',
            contentForImagesLength: contentForImages ? contentForImages.length : 0,
            selectedContentTypes
        });

        // Ensure we have content for image generation
        const isSocialOnly = selectedContentTypes.includes('social') && !selectedContentTypes.includes('blog');
        const hasBlogContent = this.currentBlogContent && this.currentBlogContent.trim();
        const hasResearchContent = this.currentSocialMediaContent?.research?.content || this.currentResearch?.content;
        
        console.log('📊 Content availability check:', {
            isSocialOnly,
            hasBlogContent: !!hasBlogContent,
            hasResearchContent: !!hasResearchContent,
            contentForImages: contentForImages?.substring(0, 50) + '...'
        });
        
        if (!contentForImages) {
            console.error('❌ No content available for image generation');
            Utils.showError('Content is required for image generation. Please generate content first.');
            return;
        }
        
        // For blog workflow, require blog content. For social-only, allow research or topic
        if (!isSocialOnly && !hasBlogContent && contentForImages === topic) {
            console.error('❌ No blog content available for blog workflow image generation');
            Utils.showError('Blog content is required for image generation. Please generate blog content first.');
            return;
        }
        
        // For social-only workflow, research + topic is sufficient
        console.log(`✅ Content available for image generation (${isSocialOnly ? 'social-only with research' : 'blog-based'} workflow)`);
        
        try {
            // Update button to show generating state
            this.updateGenerateButtonState('generating');
            
            // Pass keypoints and keywords for more relevant image generation
            await this.generateImages(topic, contentForImages, selectedPlatforms, imageType, keypoints, keywords);
            
            // Mark step 5 as completed
            this.updateStepIndicators(5, true);
            
        } catch (error) {
            console.error('Step 5 - Image generation error:', error);
        }
    }

    handleStep5Skip() {
        console.log('Step 5 - Skipping image generation');
        
        // Hide the image generation section
        const step5Section = document.getElementById('imageGenerationSection');
        if (step5Section) {
            step5Section.style.display = 'none';
        }
        
        // Mark step 5 as completed (skipped)
        this.updateStepIndicators(5, true);
        
        // Show completion message
        Utils.showError('Image generation skipped. Content generation is complete!', 'info');
    }

    /**
     * Handle generating social media content after blog generation
     * This is for users who initially selected only blog but want to add social media later
     */
    async handleGenerateSocialMediaLater() {
        console.log('📱 Generating social media content from existing blog');
        
        // Get selected platforms from checkboxes
        const selectedPlatforms = [];
        document.querySelectorAll('input[name="addSocialPlatform"]:checked').forEach(checkbox => {
            selectedPlatforms.push(checkbox.value);
        });
        
        if (selectedPlatforms.length === 0) {
            Utils.showError('Please select at least one social media platform');
            return;
        }
        
        if (!this.currentBlogContent) {
            Utils.showError('No blog content available. Please generate a blog first.');
            return;
        }
        
        try {
            // Update button state
            const btn = document.getElementById('generateSocialMediaLaterBtn');
            if (btn) {
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
                btn.disabled = true;
            }
            
            // Update selected platforms for the session
            this.selectedPlatforms = [...new Set([...(this.selectedPlatforms || []), ...selectedPlatforms])];
            this.selectedContentTypes = [...new Set([...(this.selectedContentTypes || []), 'social'])];
            
            // Generate social media from blog content
            await this.generateSocialMediaFromBlog(
                this.currentTopic,
                this.currentBlogContent,
                selectedPlatforms
            );
            
            // Hide the add social media section after successful generation
            const addSocialSection = document.getElementById('addSocialMediaSection');
            if (addSocialSection) {
                addSocialSection.innerHTML = `
                    <div class="add-social-success">
                        <i class="fas fa-check-circle"></i>
                        <span>Social media posts generated! Scroll down to see them.</span>
                    </div>
                `;
            }
            
            // Show success toast
            this.showToast('Social media posts generated successfully!', 'success', 'Posts Ready');
            
        } catch (error) {
            console.error('Error generating social media:', error);
            Utils.showError(`Failed to generate social media: ${error.message}`);
            
            // Reset button state
            const btn = document.getElementById('generateSocialMediaLaterBtn');
            if (btn) {
                btn.innerHTML = '<i class="fas fa-plus"></i> Generate Social Media Posts';
                btn.disabled = false;
            }
        }
    }

    /**
     * Show inline regenerate option after images are generated
     * Allows users to edit description and regenerate without opening modal
     */
    showCustomDescriptionRegenerateOption() {
        const regenSection = document.getElementById('customDescriptionRegenerateSection');
        if (regenSection) {
            regenSection.style.display = 'block';
            console.log('✅ Showing inline regenerate option');
        }
        
        // Bind the regenerate button (only once)
        const regenBtn = document.getElementById('regenerateWithCustomDescBtn');
        if (regenBtn && !regenBtn.hasAttribute('data-bound')) {
            regenBtn.setAttribute('data-bound', 'true');
            regenBtn.addEventListener('click', () => this.regenerateWithCustomDescription());
        }
    }

    /**
     * Regenerate images using the edited custom description
     */
    async regenerateWithCustomDescription() {
        const customDesc = document.getElementById('customImageDescription')?.value?.trim();
        const btn = document.getElementById('regenerateWithCustomDescBtn');
        
        if (!customDesc) {
            this.showToast('Please enter a description for the images you want to generate.', 'warning', 'Description Required');
            document.getElementById('customImageDescription')?.focus();
            return;
        }
        
        const originalText = btn.innerHTML;
        
        try {
            // Show loading state
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Regenerating...';
            btn.disabled = true;
            
            // Get current settings
            const imageModel = document.getElementById('imageModelSelect')?.value || 'freepik';
            const platforms = this.selectedPlatforms || ['instagram', 'facebook', 'linkedin', 'twitter'];
            const generateBlog = this.selectedContentTypes?.includes('blog');
            
            console.log('🔄 Regenerating images with new custom description:', customDesc.substring(0, 50) + '...');
            console.log('📊 Settings:', { imageModel, platforms, generateBlog });
            
            // Regenerate all images with new custom description
            await this.generateImages(
                this.currentTopic,
                customDesc,  // Use the new custom description as content
                platforms,
                generateBlog ? 'both' : 'social',
                this.currentKeypoints || [],
                this.currentKeywords || [],
                imageModel
            );
            
            // Show success feedback
            btn.innerHTML = '<i class="fas fa-check"></i> Done!';
            this.showToast('Images regenerated with your new description!', 'success', 'Regeneration Complete');
            
            setTimeout(() => {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }, 2000);
            
        } catch (error) {
            console.error('Regeneration failed:', error);
            this.showToast('Regeneration failed: ' + error.message, 'error', 'Error');
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    }

    updateStepIndicators(activeStep, isCompleted = false) {
        const selectedContentTypes = this.selectedContentTypes || [];
        const includesSocial = selectedContentTypes.includes('social');
        
        // Reset all indicators first
        for (let i = 1; i <= 6; i++) {
            const indicator = document.getElementById(`step${i}Indicator`);
            if (!indicator) continue;
            
            indicator.classList.remove('active', 'completed');
            indicator.style.opacity = '1';
            indicator.style.pointerEvents = 'auto';
        }
        
        // Reset all connectors
        for (let i = 1; i <= 5; i++) {
            const connector = document.getElementById(`connector${i}`);
            if (connector) {
                connector.classList.remove('completed');
            }
        }
        
        // Handle platform step (2) - only enabled when social media is selected
        const platformStep = document.getElementById('step2Indicator');
        if (platformStep) {
            if (includesSocial) {
                platformStep.style.opacity = '1';
                platformStep.style.pointerEvents = 'auto';
            } else {
                platformStep.style.opacity = '0.3';
                platformStep.style.pointerEvents = 'none';
            }
        }
        
        // Set the active step
        const activeIndicator = document.getElementById(`step${activeStep}Indicator`);
        if (activeIndicator) {
            activeIndicator.classList.add('active');
        }
        
        // Mark completed steps and connectors
        for (let i = 1; i < activeStep; i++) {
            const indicator = document.getElementById(`step${i}Indicator`);
            const connector = document.getElementById(`connector${i}`);
            
            if (indicator && (i !== 2 || includesSocial)) {
                indicator.classList.add('completed');
            }
            
            // Mark connector as completed (connector i connects step i to step i+1)
            if (connector && (i !== 2 || includesSocial)) {
                connector.classList.add('completed');
            }
        }
    }

    async handleFetchTrending(e) {
        e.preventDefault();
        
        try {
            Utils.showLoading(true);
            
            // Get filter values
            const sourceFilter = document.getElementById('sourceFilter').value;
            const categoryFilter = document.getElementById('categoryFilter').value;
            
            console.log('Frontend filters:', { sourceFilter, categoryFilter });
            
            const filters = {
                category: categoryFilter
            };
            
            // Set sources based on selection
            if (sourceFilter === 'all') {
                filters.sources = ['all'];
            } else {
                filters.sources = [sourceFilter];
            }
            
            console.log('Sending filters to backend:', filters);
            
            const topics = await this.trendingTopics.fetchTrendingTopics(filters);
            
            console.log('Received topics:', topics);
            
            if (topics.length > 0) {
                this.populateTrendingGrid(topics);
                this.trendingTopicsData = topics; // Store for later use
                const container = document.getElementById('trendingTopicsContainer');
                container.style.display = 'block';
                Utils.showLoading(false);
            } else {
                throw new Error('No trending topics found');
            }
        } catch (error) {
            Utils.showLoading(false);
            Utils.showError(`Failed to fetch trending topics: ${error.message}`);
            console.error('Frontend error:', error);
        }
    }

    populateTrendingGrid(topics) {
        const grid = document.getElementById('trendingTopicsGrid');
        grid.innerHTML = '';

        if (!topics || topics.length === 0) {
            grid.innerHTML = `
                <div class="no-topics-message">
                    <i class="fas fa-exclamation-circle"></i>
                    <p>No trending topics found. Please try again later.</p>
                </div>
            `;
            return;
        }

        topics.forEach((topic, index) => {
            const card = this.createTrendingTopicCard(topic, index);
            grid.appendChild(card);
        });
    }

    createTrendingTopicCard(topic, index) {
        const card = document.createElement('div');
        card.className = 'trending-topic-card';
        card.dataset.topicIndex = index;
        card.dataset.topicTitle = topic.title;
        
        const sourceClass = this.getSourceClass(topic.source);
        const formattedTime = this.formatTimestamp(topic.timestamp);
        
        card.innerHTML = `
            <div class="topic-header">
                <div class="topic-source ${sourceClass}">
                    <i class="${topic.sourceIcon}"></i>
                    <span>${topic.source}</span>
                </div>
            </div>
            <div class="topic-traffic">${topic.traffic}</div>
            <div class="topic-title">${topic.title}</div>
            <div class="topic-description">${topic.description}</div>
            <div class="topic-timestamp">${formattedTime}</div>
        `;

        card.addEventListener('click', () => this.selectTrendingTopic(topic, card));
        
        return card;
    }

    getSourceClass(source) {
        const sourceMap = {
            'Google Trends': 'source-google-trends',
            'Google News': 'source-google-news',
            'NewsAPI': 'source-newsapi',
            'Fallback': 'source-fallback'
        };
        return sourceMap[source] || 'source-fallback';
    }

    formatTimestamp(timestamp) {
        try {
            const date = new Date(timestamp);
            const now = new Date();
            const diffMs = now - date;
            const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
            const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (diffHours < 1) {
                return 'Just now';
            } else if (diffHours < 24) {
                return `${diffHours}h ago`;
            } else if (diffDays < 7) {
                return `${diffDays}d ago`;
            } else {
                return date.toLocaleDateString();
            }
        } catch (error) {
            return 'Recently';
        }
    }

    selectTrendingTopic(topic, cardElement) {
        // Remove selection from all cards
        document.querySelectorAll('.trending-topic-card').forEach(card => {
            card.classList.remove('selected');
        });

        // Select current card
        cardElement.classList.add('selected');

        // Store selected topic
        this.selectedTrendingTopic = topic;

        // Update selected topic info
        this.updateSelectedTopicInfo(topic);

        // Show the form
        document.getElementById('trendingTopicForm').style.display = 'block';
    }

    updateSelectedTopicInfo(topic) {
        const infoSection = document.getElementById('selectedTopicInfo');
        const titleSpan = document.getElementById('selectedTopicTitle');
        const sourceSpan = document.getElementById('selectedTopicSource');
        const descriptionSpan = document.getElementById('selectedTopicDescription');

        titleSpan.textContent = topic.title;
        sourceSpan.innerHTML = `<i class="${topic.sourceIcon}"></i> ${topic.source}`;
        descriptionSpan.textContent = topic.description;

        infoSection.style.display = 'block';
    }

    async generateBlog(topic, keypoints, keywords, blogLength, isTrending = false) {
        // Generate unique operation ID for duplicate prevention
        const operationId = duplicatePreventionManager.generateOperationId('blog_generation', {
            topic: topic.substring(0, 20),
            type: isTrending ? 'trending' : 'custom'
        });

        // Prevent duplicate requests using the new manager
        if (!duplicatePreventionManager.canStartOperation(operationId, 'Blog Generation')) {
            return;
        }
        
        try {
            this.isGeneratingBlog = true;
            Utils.hideError();
            Utils.showLoading(true, 'Generating Blog Content...');
            Utils.showBlogOutput('', false);

            // Start progress tracking
            const progressSteps = [
                { name: 'research', weight: 30 },
                { name: 'generation', weight: 50 },
                { name: 'formatting', weight: 20 }
            ];
            progressManager.startOperation(operationId, 'Blog Generation', progressSteps);

            // NEW: Two-step process with research
            let type, data;
            
            if (isTrending) {
                type = 'trending';
                data = {
                    topic: topic,
                    description: this.selectedTrendingTopic ? this.selectedTrendingTopic.description : '',
                    additionalInfo: this.buildAdditionalInfoForTrending(keypoints, keywords),
                    blogLength: blogLength,
                    model: this.currentAiModel || 'gpt-3.5-turbo',
                    humanize: this.currentHumanize ?? true
                };
            } else {
                type = 'custom';
                data = {
                    topic: topic,
                    keypoints: keypoints,
                    keywords: keywords,
                    blogLength: blogLength,
                    additionalInfo: '',
                    model: this.currentAiModel || 'gpt-3.5-turbo',
                    humanize: this.currentHumanize ?? true
                };
            }

            console.log('Starting blog generation with research:', { type, data });

            // Complete research step
            progressManager.completeStep('research', 'Research completed, generating blog content...');

            // Use the new research-based generation
            const result = await this.blogGenerator.generateBlogWithResearch(type, data);

            console.log('🔍 Raw result from backend:', { 
                hasResult: !!result,
                resultType: typeof result,
                resultKeys: result ? Object.keys(result) : 'none',
                hasData: !!result?.data, 
                hasBlog: !!result?.blog, 
                hasResearch: !!result?.research,
                directBlogContent: result?.blog ? result.blog.substring(0, 100) + '...' : 'none'
            });

            // The apiClient already extracts the 'data' property, so result directly contains { blog: ..., research: ... }
            this.currentBlogContent = result?.blog;
            this.currentResearch = result?.research;
            
            // Complete generation step
            progressManager.completeStep('generation', 'Blog content generated, formatting...');
            
            Utils.showLoading(false);
            
            // Display blog content immediately - don't wait for images/verification
            console.log('📝 About to display blog content:', {
                currentBlogContent: this.currentBlogContent ? 'EXISTS' : 'MISSING',
                length: this.currentBlogContent ? this.currentBlogContent.length : 0,
                preview: this.currentBlogContent ? this.currentBlogContent.substring(0, 100) + '...' : 'none'
            });
            
            if (this.currentBlogContent) {
                this.displayBlogContent(this.currentBlogContent);
                console.log('✅ Blog content displayed successfully');
            } else {
                console.error('❌ No blog content found in currentBlogContent');
                console.error('Available result properties:', result ? Object.keys(result) : 'none');
                Utils.showError('Blog content was not returned from the server');
            }
            
            // Show research info EARLY - right after content generation, before other content
            console.log('🔍 Blog generation - checking research:', this.currentResearch);
            if (this.currentResearch && this.currentResearch.source !== 'fallback') {
                console.log('🔍 Showing research info for blog');
                this.showResearchInfo(this.currentResearch);
            } else {
                console.log('🔍 Not showing research - either no research or fallback source');
            }

            // Complete formatting step
            progressManager.completeStep('formatting', 'Blog formatting completed');
            progressManager.completeOperation('Blog generated successfully!');

            // Complete operation in duplicate prevention manager
            duplicatePreventionManager.completeOperation(operationId, 'Blog Generation');
            
            // Show success toast
            this.showToast('Your blog has been generated successfully!', 'success', 'Blog Ready');

            // Trigger blog content verification after a delay
            setTimeout(() => {
                console.log('🔄 About to trigger blog verification...');
                this.triggerBlogVerification();
            }, 1000);

        } catch (error) {
            Utils.showLoading(false);
            Utils.showError(`Failed to generate blog: ${error.message}`);
            console.error('Blog generation error:', error);
            
            // Handle error in managers
            progressManager.handleError(error.message, 0);
            duplicatePreventionManager.handleOperationError(operationId, 'Blog Generation', error.message);
        } finally {
            this.isGeneratingBlog = false;
        }
    }

    displayBlogContent(content) {
        console.log('📝 displayBlogContent called with content length:', content ? content.length : 0);
        
        if (!content) {
            console.error('❌ No blog content provided to display');
            Utils.showError('Blog content is empty or missing');
            return;
        }
        
        // Prevent duplicate display - check if we're already displaying this content
        const blogOutput = document.getElementById('blogOutput');
        if (blogOutput && blogOutput.style.display !== 'none') {
            // Check if content is already displayed (avoid duplicate displays)
            const blogContent = document.getElementById('blogContent');
            if (blogContent && blogContent.innerHTML.trim().length > 0) {
                console.log('⚠️ Blog content already displayed, updating instead of duplicating');
            }
        }
        
        // Ensure only one blog output section exists
        const allBlogOutputs = document.querySelectorAll('#blogOutput');
        if (allBlogOutputs.length > 1) {
            console.warn('⚠️ Multiple blog output sections found, removing duplicates');
            // Keep only the first one, remove the rest
            for (let i = 1; i < allBlogOutputs.length; i++) {
                allBlogOutputs[i].remove();
            }
        }
        
        Utils.showBlogOutput(content);
        console.log('✅ Blog content sent to Utils.showBlogOutput');
        
        // Initialize FAQ accordion functionality
        this.initializeFaqAccordion();
        
        // Add readability score display
        this.displayReadabilityScore(content);
        
        // Add regeneration controls after content is displayed
        setTimeout(() => {
            this.regenerationManager.addRegenerationControls('blogOutput', 'blog', {
                content: content,
                topic: this.currentTopic,
                keypoints: this.currentKeypoints,
                keywords: this.currentKeywords
            });
        }, 500);
        
        // Persist state to sessionStorage so content survives navigation/refresh
        setTimeout(() => {
            this.persistState();
        }, 600);
    }
    
    /**
     * Initialize FAQ accordion functionality
     * Adds click handlers for collapsible FAQ items (myonsitehealthcare.com style)
     */
    initializeFaqAccordion() {
        const accordionContainer = document.querySelector('.faq-accordion');
        if (!accordionContainer) {
            console.log('📋 No FAQ accordion found in blog content');
            return;
        }
        
        console.log('📋 Initializing FAQ accordion...');
        
        const faqButtons = accordionContainer.querySelectorAll('.faq-question-btn');
        
        faqButtons.forEach((button, index) => {
            // Remove any existing event listeners by cloning
            const newButton = button.cloneNode(true);
            button.parentNode.replaceChild(newButton, button);
            
            newButton.addEventListener('click', (e) => {
                e.preventDefault();
                
                const faqItem = newButton.closest('.faq-item');
                const answerContent = faqItem.querySelector('.faq-answer-content');
                const toggleIcon = newButton.querySelector('.faq-toggle-icon');
                const isExpanded = newButton.getAttribute('aria-expanded') === 'true';
                
                // Toggle the clicked item
                if (isExpanded) {
                    // Collapse
                    newButton.setAttribute('aria-expanded', 'false');
                    answerContent.setAttribute('hidden', '');
                    if (toggleIcon) toggleIcon.textContent = '+';
                } else {
                    // Expand
                    newButton.setAttribute('aria-expanded', 'true');
                    answerContent.removeAttribute('hidden');
                    if (toggleIcon) toggleIcon.textContent = '+'; // Icon rotates via CSS
                }
                
                console.log(`📋 FAQ ${index + 1} toggled:`, isExpanded ? 'collapsed' : 'expanded');
            });
        });
        
        console.log(`✅ FAQ accordion initialized with ${faqButtons.length} items`);
    }

    displayReadabilityScore(content) {
        const { score, level } = this.calculateReadabilityScore(content);
        
        // Find or create readability score display
        const blogOutput = document.getElementById('blogOutput');
        if (!blogOutput) return;
        
        let scoreDisplay = document.getElementById('readabilityScoreDisplay');
        if (!scoreDisplay) {
            scoreDisplay = document.createElement('div');
            scoreDisplay.id = 'readabilityScoreDisplay';
            scoreDisplay.className = 'readability-score';
            
            // Insert at the top of blog output
            const firstChild = blogOutput.firstChild;
            if (firstChild) {
                blogOutput.insertBefore(scoreDisplay, firstChild);
            } else {
                blogOutput.appendChild(scoreDisplay);
            }
        }
        
        const levelLabels = {
            easy: 'Easy to Read',
            standard: 'Standard',
            difficult: 'Advanced'
        };
        
        scoreDisplay.innerHTML = `
            <i class="fas fa-book-reader"></i>
            <span>Readability:</span>
            <span class="score-value ${level}">${score}</span>
            <span>${levelLabels[level] || 'Unknown'}</span>
        `;
    }
    
    // Handle blog regeneration with different model
    async handleBlogRegeneration() {
        const regenerateBtn = document.getElementById('regenerateBlogBtn');
        const modelSelect = document.getElementById('regenModelSelect');
        
        if (!this.currentTopic) {
            Utils.showError('No blog to regenerate. Please generate a blog first.');
            return;
        }
        
        const selectedModel = modelSelect?.value || 'gpt-4-turbo';
        const humanize = true; // Always humanize for professional, error-free content
        
        console.log(`🔄 Regenerating blog with model: ${selectedModel}, humanize: ${humanize}`);
        
        // Show loading state
        regenerateBtn.disabled = true;
        regenerateBtn.classList.add('loading');
        regenerateBtn.innerHTML = '<i class="fas fa-sync-alt"></i> Regenerating...';
        
        try {
            // Get current blog length from the form
            const blogLength = document.getElementById('customBlogLength')?.value || 
                              document.getElementById('trendingBlogLength')?.value || 
                              'medium';
            
            const result = await this.apiClient.regenerateBlog({
                topic: this.currentTopic,
                keypoints: this.currentKeypoints || [],
                keywords: this.currentKeywords || [],
                blogLength: blogLength,
                model: selectedModel,
                humanize: humanize,
                context: '',
                facts: ''
            });
            
            if (result && result.blog) {
                this.currentBlogContent = result.blog;
                this.displayBlogContent(result.blog);
                
                // Show success message
                console.log(`✅ Blog regenerated successfully with ${selectedModel}`);
                Utils.showSuccess(`Blog regenerated with ${this.getModelDisplayName(selectedModel)}`);
            } else {
                throw new Error('No blog content returned from regeneration');
            }
            
        } catch (error) {
            console.error('Blog regeneration error:', error);
            Utils.showError(`Failed to regenerate blog: ${error.message}`);
        } finally {
            // Reset button state
            regenerateBtn.disabled = false;
            regenerateBtn.classList.remove('loading');
            regenerateBtn.innerHTML = '<i class="fas fa-sync-alt"></i> Regenerate';
        }
    }
    
    // Get display name for model
    getModelDisplayName(model) {
        const modelNames = {
            // OpenAI Models
            'gpt-4o': 'GPT-4o',
            'gpt-4o-mini': 'GPT-4o Mini',
            'gpt-4-turbo': 'GPT-4 Turbo',
            'gpt-4': 'GPT-4',
            'gpt-3.5-turbo': 'GPT-3.5 Turbo',
            // Claude Models (Verified Working)
            'claude-opus-4-20250514': 'Claude 4 Opus',
            'claude-sonnet-4-20250514': 'Claude 4 Sonnet',
            'claude-3-5-haiku-20241022': 'Claude 3.5 Haiku',
            'claude-3-haiku-20240307': 'Claude 3 Haiku',
            // Perplexity Models
            'sonar-pro': 'Perplexity Sonar Pro',
            'sonar': 'Perplexity Sonar'
        };
        return modelNames[model] || model;
    }

    buildAdditionalInfoForTrending(keypoints, keywords) {
        let additionalInfo = '';
        
        if (keypoints && keypoints.length > 0) {
            additionalInfo += `Additional key points: ${keypoints.join(', ')}. `;
        }
        
        if (keywords && keywords.length > 0) {
            additionalInfo += `Focus keywords: ${keywords.join(', ')}.`;
        }
        
        return additionalInfo.trim();
    }

    async generateMarketResearch(topic, keypoints, keywords, platforms, isTrending = false) {
        try {
            console.log('🔍 Starting market research for social media content');
            Utils.updateProgress(50, 'Researching topic to understand market trends...');

            // Prepare research data
            let type, data;
            
            if (isTrending) {
                type = 'trending';
                data = {
                    topic: topic,
                    description: this.selectedTrendingTopic ? this.selectedTrendingTopic.description : '',
                    additionalInfo: this.buildAdditionalInfoForTrending(keypoints, keywords)
                };
            } else {
                type = 'custom';
                data = {
                    topic: topic,
                    keypoints: keypoints,
                    keywords: keywords,
                    additionalInfo: ''
                };
            }

            // Generate market research and social media posts
            Utils.updateProgress(30, 'Analyzing market research data...');
            await this.generateSocialMedia(topic, keypoints, keywords, platforms, isTrending);
            
            Utils.updateProgress(100, 'Market research analysis and social media posts complete!');
            
        } catch (error) {
            console.error('Error in market research generation:', error);
            throw error;
        }
    }

    showResearchInfo(research) {
        console.log('🔍 showResearchInfo called with:', research);
        
        // Create or update research info section
        let researchSection = document.getElementById('researchInfo');
        
        if (!researchSection) {
            researchSection = document.createElement('div');
            researchSection.id = 'researchInfo';
            researchSection.className = 'research-info';
            
            // Insert research section right after the forms and before any generated content
            const mainContent = document.querySelector('.main-content');
            const loadingSection = document.getElementById('loadingSection');
            
            if (loadingSection && loadingSection.parentNode) {
                // Insert before loading section
                loadingSection.parentNode.insertBefore(researchSection, loadingSection);
            } else if (mainContent) {
                // Find a good spot in main content - after forms but before image generation
                const blogOutput = document.getElementById('blogOutput');
                const socialMediaOutput = document.getElementById('socialMediaOutput');
                const imageGenerationSection = document.getElementById('imageGenerationSection');
                const imagesSection = document.getElementById('generatedImages');
                
                // Prioritize inserting before image generation section, then generated images
                let insertBefore = imageGenerationSection || imagesSection || blogOutput || socialMediaOutput;
                
                if (insertBefore) {
                    mainContent.insertBefore(researchSection, insertBefore);
                } else {
                    // Fallback - append to main content
                    mainContent.appendChild(researchSection);
                }
            }
        }
        
        // Style the research section to appear prominently
        researchSection.style.order = '-1'; // CSS order to appear first
        researchSection.style.marginBottom = '2rem';
        
        // Force positioning after DOM update
        setTimeout(() => {
            this.ensureResearchSectionPosition();
        }, 100);
        
        const citationsHtml = research.citations && research.citations.length > 0 
            ? `<div class="research-citations">
                <h4>Sources:</h4>
                <ul>
                    ${research.citations.map(citation => `<li>${citation}</li>`).join('')}
                </ul>
               </div>`
            : '';
        
        // Format research content with better structure
        const researchContent = this.formatResearchContent(research.content || 'Research completed successfully.');
        
        researchSection.innerHTML = `
            <div class="research-header">
                <i class="fas fa-search"></i>
                <h3>Market Research Analysis</h3>
                <span class="research-source">Powered by ${research.source === 'perplexity' ? 'Perplexity AI' : 'AI Research'}</span>
            </div>
            <div class="research-content">
                ${researchContent}
            </div>
            ${citationsHtml}
        `;
        
        researchSection.style.display = 'block';
    }

    ensureResearchSectionPosition() {
        const researchSection = document.getElementById('researchInfo');
        if (!researchSection) return;
        
        const mainContent = document.querySelector('.main-content');
        if (!mainContent) return;
        
        // Find all possible target sections to position before
        const imageGenerationSection = document.getElementById('imageGenerationSection');
        const imagesSection = document.getElementById('generatedImages');
        const socialMediaOutput = document.getElementById('socialMediaOutput');
        
        // Prioritize positioning before image generation section
        const targetSection = imageGenerationSection || imagesSection || socialMediaOutput;
        
        if (targetSection && targetSection.parentNode === mainContent) {
            const researchIndex = Array.from(mainContent.children).indexOf(researchSection);
            const targetIndex = Array.from(mainContent.children).indexOf(targetSection);
            
            // If research section comes after target section, move it before
            if (researchIndex > targetIndex || researchIndex === -1) {
                mainContent.insertBefore(researchSection, targetSection);
                console.log('🔄 Moved research section before', targetSection.id);
                
                // Force scroll to research section to make it visible
                setTimeout(() => {
                    researchSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 200);
            }
        } else if (!targetSection) {
            // If no target section exists yet, position after blog output
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode === mainContent) {
                const nextSibling = blogOutput.nextSibling;
                if (nextSibling && nextSibling !== researchSection) {
                    mainContent.insertBefore(researchSection, nextSibling);
                    console.log('🔄 Positioned research section after blog output');
                }
            }
        }
    }

    async generateSocialMedia(topic, keypoints, keywords, platforms, isTrending = false) {
        try {
            Utils.hideError();
            Utils.showLoading(true, 'Researching Market Data...');
            // Don't hide blog output when generating social media - keep blog visible

            console.log('📊 Starting market research-based social media generation');
            
            // NEW: Two-step process with research for social media
            let type, data;
            
            if (isTrending) {
                type = 'trending';
                data = {
                    topic: topic,
                    description: this.selectedTrendingTopic ? this.selectedTrendingTopic.description : '',
                    additionalInfo: this.buildAdditionalInfoForTrending(keypoints, keywords),
                    platforms: platforms,
                    model: this.currentAiModel || 'gpt-3.5-turbo',
                    humanize: this.currentHumanize ?? true
                };
            } else {
                type = 'custom';
                data = {
                    topic: topic,
                    keypoints: keypoints,
                    keywords: keywords,
                    platforms: platforms,
                    additionalInfo: '',
                    model: this.currentAiModel || 'gpt-3.5-turbo',
                    humanize: this.currentHumanize ?? true
                };
            }

            console.log('Starting social media generation with market research:', { type, data });

            // Update progress for social media generation
            Utils.updateProgress(60, 'Analyzing market trends and research...');
            
            // Use the API client for social media generation
            const result = await this.apiClient.generateSocialMediaPosts(type, data);

            Utils.updateProgress(90, 'Finalizing social media posts...');
            Utils.showLoading(false);
            
            // Show research info FIRST - before social media posts and images
            console.log('🔍 Social media generation - checking research:', result.research);
            if (result.research && result.research.source !== 'fallback') {
                console.log('🔍 Showing research info for social media');
                this.showResearchInfo(result.research);
            } else {
                console.log('🔍 Not showing research - either no research or fallback source');
            }
            
            this.showSocialMediaOutput(result);

        } catch (error) {
            Utils.showLoading(false);
            Utils.showError(`Failed to generate social media posts: ${error.message}`);
            console.error('Social media generation error:', error);
        }
    }

    async generateSocialMediaFromBlog(topic, blogContent, platforms) {
        try {
            Utils.hideError();
            Utils.showLoading(true, 'Generating Social Media Posts...');

            console.log('Generating social media posts from blog content:', { topic, platforms, blogLength: blogContent.length });

            // Use the new 'from-blog' type
            const result = await this.apiClient.generateSocialMediaPosts('from-blog', {
                topic: topic,
                blogContent: blogContent,
                platforms: platforms,
                model: this.currentAiModel || 'gpt-3.5-turbo',
                humanize: this.currentHumanize ?? true
            });

            Utils.showLoading(false);
            this.showSocialMediaOutput(result);
            
            // Don't show research info for blog-based generation since there's no external research

        } catch (error) {
            Utils.showLoading(false);
            Utils.showError(`Failed to generate social media posts from blog: ${error.message}`);
            console.error('Social media from blog generation error:', error);
        }
    }

    showSocialMediaOutput(result) {
        // Create separate social media output container instead of overwriting blog
        let socialMediaOutput = document.getElementById('socialMediaOutput');
        if (!socialMediaOutput) {
            socialMediaOutput = document.createElement('div');
            socialMediaOutput.id = 'socialMediaOutput';
            socialMediaOutput.className = 'blog-output'; // Use same styling as blog
            
            // Insert after blog output
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode) {
                blogOutput.parentNode.insertBefore(socialMediaOutput, blogOutput.nextSibling);
            } else {
                document.body.appendChild(socialMediaOutput);
            }
        }
        
        // Don't include research here - it should be shown separately via showResearchInfo()
        let content = '';
        
        // Format social media posts for display
        content += `<div class="social-media-container">
            <h2><i class="fas fa-share-alt"></i> Your Social Media Posts</h2>
            <div class="posts-summary">
                <span class="summary-item"><i class="fas fa-hashtag"></i> ${result.summary.totalPosts} Posts</span>
                <span class="summary-item"><i class="fas fa-chart-line"></i> ${result.summary.averageLength} avg chars</span>
                <span class="summary-item"><i class="fas fa-globe"></i> ${result.summary.platforms.join(', ')}</span>
            </div>
        `;

        result.posts.forEach((post, index) => {
            content += `
                <div class="social-media-post" data-platform="${post.platform}">
                    <div class="post-header">
                        <div class="post-platform">
                            <i class="fab fa-${post.platform}"></i>
                            <span>${post.platform.charAt(0).toUpperCase() + post.platform.slice(1)}</span>
                        </div>
                        <div class="post-meta">
                            <span class="post-style">${post.style}</span>
                            <span class="post-length">${post.characterCount} chars</span>
                        </div>
                    </div>
                    <div class="post-content">
                        ${post.content.replace(/\n/g, '<br>')}
                    </div>
                    <div class="post-hashtags">
                        ${post.hashtags}
                    </div>
                    <div class="post-actions">
                        <button class="btn btn-sm copy-post" data-content="${encodeURIComponent(post.content + '\n\n' + post.hashtags)}">
                            <i class="fas fa-copy"></i> Copy
                        </button>
                        <button class="btn btn-sm edit-social-post-btn" 
                                data-platform="${post.platform}" 
                                data-post-index="${index}"
                                data-post-data="${encodeURIComponent(JSON.stringify(post))}">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="btn btn-sm regenerate-individual-post-btn" 
                                data-platform="${post.platform}" 
                                data-post-data="${encodeURIComponent(JSON.stringify(post))}">
                            <i class="fas fa-redo"></i> Regenerate
                        </button>
                    </div>
                </div>
            `;
        });

        content += '</div>';

        // Display social media content in separate container
        socialMediaOutput.innerHTML = `
            <div class="output-header">
                <h3><i class="fas fa-share-alt"></i> Your Social Media Posts</h3>
            </div>
            <div class="social-content">
                ${content}
            </div>
        `;
        socialMediaOutput.style.display = 'block';
        socialMediaOutput.scrollIntoView({ behavior: 'smooth' });

        // Add event listeners for post actions (copy, edit, and individual regeneration)
        this.addSocialMediaEventListeners();
        this.addIndividualPostRegenerationListeners();
        this.addSocialMediaEditListeners();
        
        // Store current social media content for verification
        this.currentSocialMediaContent = result;
        
        // Show success toast
        this.showToast(`${result.summary.totalPosts} social media posts generated!`, 'success', 'Posts Ready');
        
        // Add regeneration controls after content is displayed
        setTimeout(() => {
            this.regenerationManager.addRegenerationControls('socialMediaOutput', 'social', {
                content: result,
                topic: this.currentTopic,
                keypoints: this.currentKeypoints,
                keywords: this.currentKeywords
            });
        }, 500);
        
        // Trigger social media verification immediately after generation
        this.triggerSocialMediaVerification(result);
    }

    formatResearchContent(rawContent) {
        if (!rawContent || rawContent.trim() === '') {
            return '<p>Research completed successfully.</p>';
        }

        // Split content into paragraphs and format
        let formattedContent = rawContent
            .split('\n')
            .filter(line => line.trim() !== '')
            .map(paragraph => {
                paragraph = paragraph.trim();
                
                // Check if it's a heading (starts with specific patterns)
                if (paragraph.match(/^(Key\s|Main\s|Important\s|Summary\s|Overview\s|Analysis\s)/i)) {
                    return `<h4><i class="fas fa-key"></i> ${paragraph}</h4>`;
                }
                
                // Check if it's a bullet point
                if (paragraph.startsWith('•') || paragraph.startsWith('-') || paragraph.startsWith('*')) {
                    return `<li>${paragraph.substring(1).trim()}</li>`;
                }
                
                // Regular paragraph
                return `<p>${paragraph}</p>`;
            });

        // Wrap consecutive list items in <ul> tags
        let processedContent = [];
        let inList = false;

        formattedContent.forEach(item => {
            if (item.startsWith('<li>')) {
                if (!inList) {
                    processedContent.push('<ul class="research-list">');
                    inList = true;
                }
                processedContent.push(item);
            } else {
                if (inList) {
                    processedContent.push('</ul>');
                    inList = false;
                }
                processedContent.push(item);
            }
        });

        if (inList) {
            processedContent.push('</ul>');
        }

        return processedContent.join('');
    }

    addSocialMediaEventListeners() {
        // Copy post functionality
        document.querySelectorAll('.copy-post').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const content = decodeURIComponent(e.target.closest('.copy-post').dataset.content);
                navigator.clipboard.writeText(content).then(() => {
                    e.target.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    setTimeout(() => {
                        e.target.innerHTML = '<i class="fas fa-copy"></i> Copy';
                    }, 2000);
                });
            });
        });
    }

    async checkServerHealth() {
        try {
            const health = await this.apiClient.checkHealth();
            console.log('Server health:', health);
            
            if (health.status !== 'OK') {
                Utils.showError('Server is not responding properly. Please check the backend connection.');
            } else {
                const missingApis = [];
                if (!health.apis.openai) missingApis.push('OpenAI');
                if (!health.apis.serpapi) missingApis.push('SerpAPI');
                
                if (missingApis.length > 0) {
                    console.warn(`Missing API keys: ${missingApis.join(', ')}`);
                }
            }
        } catch (error) {
            console.error('Failed to check server health:', error);
            Utils.showError('Unable to connect to server. Please make sure the backend server is running.');
        }
    }

    async generateImages(topic, content, platforms = [], type = 'blog', keypoints = [], keywords = [], overrideModel = null) {
        // Generate unique operation ID for duplicate prevention
        const operationId = duplicatePreventionManager.generateOperationId('image_generation', {
            type: type,
            platforms: platforms.join('_'),
            topic: topic.substring(0, 20)
        });

        // Prevent duplicate requests using the new manager
        if (!duplicatePreventionManager.canStartOperation(operationId, 'Image Generation')) {
            return;
        }

        try {
            console.log('Starting image generation:', { topic, type, platforms, keypoints, keywords, overrideModel });
            
            // Get custom description from the textarea
            const customDescriptionElement = document.getElementById('customImageDescription');
            const customDescription = customDescriptionElement ? customDescriptionElement.value.trim() : '';
            
            // Get selected image model (use override if provided, otherwise from UI)
            const imageModelElement = document.getElementById('imageModelSelect');
            const imageModel = overrideModel || (imageModelElement ? imageModelElement.value : 'freepik');
            
            console.log('Custom description:', customDescription);
            console.log('Image model selected:', imageModel);
            console.log('Keypoints for image:', keypoints);
            console.log('Keywords for image:', keywords);
            
            // Start progress tracking
            const progressSteps = [
                { name: 'preparation', weight: 10 },
                { name: 'generation', weight: 70 },
                { name: 'processing', weight: 20 }
            ];
            progressManager.startOperation(operationId, 'Image Generation', progressSteps);
            
            // Show loading indicator for images
            this.showImageLoadingStatus(true, type, platforms);
            
            // Start simulated progress updates
            const totalImages = type === 'both' ? 1 + platforms.length : 
                               type === 'social' ? platforms.length : 1;
            let progressInterval = this.startProgressSimulation(totalImages, platforms);

            let imageResult;

            if (type === 'both') {
                // Generate both blog and social media images
                imageResult = await this.apiClient.generateBothImages(
                    content, 
                    content, // Use blog content for social images too
                    platforms, 
                    topic,
                    customDescription,
                    imageModel,
                    keypoints,
                    keywords
                );
            } else if (type === 'blog') {
                // Generate only blog image
                imageResult = await this.apiClient.generateBlogImage(content, topic, customDescription, imageModel, keypoints, keywords);
            } else if (type === 'social') {
                // Generate only social media images
                imageResult = await this.apiClient.generateSocialImages(content, platforms, topic, customDescription, imageModel, keypoints, keywords);
            }

            // Clear progress simulation
            if (progressInterval) {
                clearInterval(progressInterval);
            }
            
            // Update to 100%
            this.updateImageProgress(totalImages, totalImages, 'Completed');

            console.log('Image generation result:', imageResult);

            // Display generated images and handle polling for completion if needed
            if (imageResult) {
                console.log('Image generation result received, checking for task completion...');
                
                // Check if we need to poll for completion (if task_id is present but no generated images yet)
                let finalResult = imageResult;
                
                if (this.needsPollingForCompletion(imageResult)) {
                    console.log('🔄 Image generation requires polling for completion...');
                    try {
                        finalResult = await this.pollForAllImageCompletion(imageResult);
                        console.log('✅ All image tasks completed:', finalResult);
                    } catch (pollingError) {
                        console.error('❌ Polling failed:', pollingError);
                        // Continue with original result, but show warning
                    }
                }
                
                // Wrap the result to match the expected structure for displayGeneratedImages
                const wrappedResult = {
                    success: true,
                    data: finalResult
                };
                
                console.log('Wrapped result for display:', wrappedResult);
                this.displayGeneratedImages(wrappedResult, type);
                
                // Complete processing step and operation
                progressManager.completeStep('processing', 'Images processed and displayed');
                progressManager.completeOperation('Images generated successfully!');
                
                // Complete operation in duplicate prevention manager
                duplicatePreventionManager.completeOperation(operationId, 'Image Generation');
                
                // Show success toast
                this.showToast('All images generated successfully!', 'success', 'Images Ready');
                
                // Update the generate button to show completion
                this.updateGenerateButtonState('completed');
                
                // Show inline regenerate option for custom descriptions
                this.showCustomDescriptionRegenerateOption();
                
                // Trigger image verification immediately after generation
                this.triggerImageVerification(finalResult);
                
                // Show Step 6: Template Generation after images are generated
                setTimeout(async () => {
                    // Get selected content types
                    const contentTypes = this.getSelectedContentTypes();
                    
                    // Show template selection BEFORE template generation form
                    await this.showTemplateSelectionStep(contentTypes, finalResult);
                    
                    // After template selection, show template generation step
                    this.showStep6TemplateGeneration(finalResult);
                }, 2000);
            } else {
                console.error('No image result returned from API');
                throw new Error('Image generation failed - no image data returned');
            }

        } catch (error) {
            console.error('Image generation error:', error);
            
            // Clear progress interval on error
            if (progressInterval) {
                clearInterval(progressInterval);
            }
            
            this.showImageLoadingStatus(false, type, platforms);
            
            // Handle error in managers
            progressManager.handleError(error.message, 0);
            duplicatePreventionManager.handleOperationError(operationId, 'Image Generation', error.message);
            
            // Show error toast
            this.showToast(`Image generation failed: ${error.message}`, 'error', 'Error');
            
            // Show error but don't fail the entire content generation
            this.showImageError(`Image generation failed: ${error.message}`);
        }
    }

    needsPollingForCompletion(imageResult) {
        // Check if there are task_ids but no generated images yet
        try {
            if (!imageResult) return false;
            
            // Check blog image
            if (imageResult.image && imageResult.image.task_id && (!imageResult.image.generated || imageResult.image.generated.length === 0)) {
                console.log('🔍 Blog image has task_id but no generated images, needs polling');
                return true;
            }
            
            // Check social images
            if (imageResult.images) {
                for (const img of imageResult.images) {
                    if (img.image && img.image.task_id && (!img.image.generated || img.image.generated.length === 0)) {
                        console.log('🔍 Social image has task_id but no generated images, needs polling');
                        return true;
                    }
                }
            }
            
            return false;
        } catch (error) {
            console.error('Error checking polling requirements:', error);
            return false;
        }
    }

    async pollForAllImageCompletion(imageResult) {
        console.log('🔄 Polling for all image completion...');
        let updatedResult = { ...imageResult };
        
        try {
            // Poll for blog image if needed
            if (updatedResult.image && updatedResult.image.task_id && (!updatedResult.image.generated || updatedResult.image.generated.length === 0)) {
                console.log('🔄 Polling for blog image completion:', updatedResult.image.task_id);
                const blogStatus = await this.apiClient.checkImageTaskStatus(updatedResult.image.task_id);
                
                if (blogStatus && blogStatus.status === 'COMPLETED') {
                    updatedResult.image = {
                        ...updatedResult.image,
                        generated: blogStatus.generated,
                        success: true,
                        status: 'COMPLETED'
                    };
                    console.log('✅ Blog image polling completed');
                }
            }
            
            // Poll for social images if needed
            if (updatedResult.images) {
                for (let i = 0; i < updatedResult.images.length; i++) {
                    const img = updatedResult.images[i];
                    if (img.image && img.image.task_id && (!img.image.generated || img.image.generated.length === 0)) {
                        console.log(`🔄 Polling for social image completion (${img.platform}):`, img.image.task_id);
                        const socialStatus = await this.apiClient.checkImageTaskStatus(img.image.task_id);
                        
                        if (socialStatus && socialStatus.status === 'COMPLETED') {
                            updatedResult.images[i].image = {
                                ...img.image,
                                generated: socialStatus.generated,
                                success: true,
                                status: 'COMPLETED'
                            };
                            console.log(`✅ Social image polling completed for ${img.platform}`);
                        }
                    }
                }
            }
            
            return updatedResult;
        } catch (error) {
            console.error('Error during image polling:', error);
            return imageResult; // Return original if polling fails
        }
    }

    showImageLoadingStatus(isLoading, type, platforms = []) {
        // Create or update image loading section
        let loadingSection = document.getElementById('imageLoadingStatus');
        
        if (!loadingSection) {
            loadingSection = document.createElement('div');
            loadingSection.id = 'imageLoadingStatus';
            loadingSection.className = 'image-loading-status';
            
            // Insert after blog output
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode) {
                blogOutput.parentNode.insertBefore(loadingSection, blogOutput.nextSibling);
            } else {
                document.body.appendChild(loadingSection);
            }
        }

        if (isLoading) {
            let statusText = 'Generating AI images...';
            let estimatedTime = '60-120 seconds';
            let imageCount = 0;
            
            if (type === 'both') {
                imageCount = 1 + platforms.length;
                statusText = `Generating blog image and ${platforms.length} social media images...`;
                estimatedTime = `${imageCount * 60}-${imageCount * 120} seconds`;
            } else if (type === 'social') {
                imageCount = platforms.length;
                statusText = `Generating ${platforms.length} social media images...`;
                estimatedTime = `${imageCount * 60}-${imageCount * 120} seconds`;
            } else if (type === 'blog') {
                imageCount = 1;
                statusText = 'Generating blog header image...';
                estimatedTime = '60-120 seconds';
            }

            // Store image count for progress tracking
            this.totalImagesToGenerate = imageCount;
            this.imagesGenerated = 0;

            loadingSection.innerHTML = `
                <div class="image-loading-content">
                    <div class="loading-spinner"></div>
                    <h3>${statusText}</h3>
                    <div class="loading-details">
                        <div class="detail-item">
                            <i class="fas fa-images"></i>
                            <span id="imageProgressCount">0 / ${imageCount} images complete</span>
                        </div>
                        <div class="detail-item">
                            <i class="fas fa-clock"></i>
                            <span>Est. time: ${estimatedTime}</span>
                        </div>
                        <div class="detail-item">
                            <i class="fas fa-robot"></i>
                            <span>Using AI Image Generation</span>
                        </div>
                    </div>
                    <div class="loading-progress">
                        <div class="progress-bar">
                            <div class="progress-fill" id="imageProgressBar" style="width: 0%"></div>
                        </div>
                        <p id="imageProgressText">Initializing image generation...</p>
                        <small>Please wait while we create high-quality, professional images</small>
                    </div>
                </div>
            `;
            loadingSection.style.display = 'block';
            
            // Start progress animation
            this.startProgressAnimation();
        } else {
            loadingSection.style.display = 'none';
        }
    }

    startProgressAnimation() {
        const progressFill = document.querySelector('.progress-fill');
        if (!progressFill) return;
        
        // Animate progress bar over expected duration
        progressFill.style.width = '0%';
        progressFill.style.transition = 'width 90s ease-out';
        
        // Start animation
        setTimeout(() => {
            progressFill.style.width = '95%';
        }, 100);
    }

    displayGeneratedImages(imageResult, type) {
        console.log('=== DISPLAY GENERATED IMAGES DEBUG ===');
        console.log('Type:', type);
        console.log('ImageResult:', imageResult);
        console.log('ImageResult.success:', imageResult ? imageResult.success : 'no imageResult');
        console.log('ImageResult.data:', imageResult ? imageResult.data : 'no data');
        console.log('Full structure:', JSON.stringify(imageResult, null, 2));
        
        // Create or update images display section
        let imagesSection = document.getElementById('generatedImages');
        
        if (!imagesSection) {
            imagesSection = document.createElement('div');
            imagesSection.id = 'generatedImages';
            imagesSection.className = 'generated-images-section';
            
            // Insert after blog output
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode) {
                blogOutput.parentNode.insertBefore(imagesSection, blogOutput.nextSibling);
            } else {
                document.body.appendChild(imagesSection);
            }
        }

        let content = `
            <div class="images-header">
                <h2><i class="fas fa-images"></i> Generated Images</h2>
                <p>AI-generated images based on your content</p>
            </div>
        `;

        if (type === 'both' && imageResult.data) {
            console.log('Displaying both blog and social images:', imageResult.data);
            // Display both blog and social images
            const { blog, social } = imageResult.data;
            
            if (blog && blog.success) {
                console.log('Adding blog image display:', blog);
                content += this.formatBlogImageDisplay(blog);
            }
            
            if (social && social.success) {
                console.log('Adding social images display:', social);
                content += this.formatSocialImagesDisplay(social);
            }
        } else if (type === 'blog' && imageResult.data) {
            console.log('Displaying blog image:', imageResult.data);
            content += this.formatBlogImageDisplay(imageResult.data);
        } else if (type === 'social' && imageResult.data) {
            console.log('Displaying social images:', imageResult.data);
            content += this.formatSocialImagesDisplay(imageResult.data);
        }

        console.log('Final HTML content for images:', content);
        imagesSection.innerHTML = content;
        imagesSection.style.display = 'block';
        imagesSection.scrollIntoView({ behavior: 'smooth' });
        
        // Add success indicators when images load
        const imageElements = imagesSection.querySelectorAll('img');
        imageElements.forEach(img => {
            img.onload = () => {
                console.log('Image loaded successfully:', img.src);
                img.style.border = '2px solid #48bb78'; // Green border for successful load
                img.classList.add('loaded');
            };
        });
        
        // Add event listeners for copy functionality
        this.addImageEventListeners();
        
        // Store current image data for regeneration
        this.currentImageData = imageResult.data;
        
        // Hide loading indicator - this is the critical call that was missing
        this.showImageLoadingStatus(false, type);
        
        // Note: Progress and duplicate prevention completion handled in generateImages method
        
        // Add regeneration controls after images are displayed
        setTimeout(() => {
            this.regenerationManager.addRegenerationControls('generatedImages', 'image', {
                content: imageResult.data,
                topic: this.currentTopic,
                type: type
            });
        }, 500);
    }

    formatBlogImageDisplay(blogImageData) {
        const { image, description } = blogImageData;
        
        return `
            <div class="blog-image-section">
                <h3><i class="fas fa-blog"></i> Blog Header Image</h3>
                <div class="image-item">
                    <div class="image-status">
                        <span class="status-badge ${image.success ? 'success' : 'error'}">
                            ${image.success ? 'Generated' : 'Failed'}
                        </span>
                        ${image.task_id ? `<span class="task-id">Task ID: ${image.task_id}</span>` : ''}
                    </div>
                    ${image.generated && image.generated.length > 0 ? `
                        <div class="image-preview">
                            <img src="${image.generated[0]}" alt="Generated blog image" loading="lazy" 
                                 onerror="console.error('Failed to load image:', '${image.generated[0]}'); this.style.display='none'; this.nextElementSibling.innerHTML='<p style=color:red;>Image failed to load</p>'"
                                 onload="console.log('✅ Blog image loaded successfully'); this.style.border='2px solid #48bb78'; this.classList.add('loaded');" />
                            <div class="image-actions">
                                <a href="${image.generated[0]}" target="_blank" class="btn btn-primary">
                                    <i class="fas fa-external-link-alt"></i> View Full Size
                                </a>
                                <button class="btn btn-secondary copy-image-url" data-url="${image.generated[0]}">
                                    <i class="fas fa-copy"></i> Copy URL
                                </button>
                                <button class="btn btn-success download-image-btn" data-url="${image.generated[0]}" data-filename="blog-image.png">
                                    <i class="fas fa-download"></i> Download
                                </button>
                                <button class="btn regenerate-individual-btn" 
                                        data-platform="blog" 
                                        data-image-data="${encodeURIComponent(JSON.stringify(blogImageData))}">
                                    <i class="fas fa-redo"></i> Regenerate
                                </button>
                            </div>
                        </div>
                    ` : `
                        <div class="image-placeholder" data-task-id="${image.task_id || ''}" data-platform="blog">
                            <i class="fas fa-clock"></i>
                            <p>Image generation in progress...</p>
                            ${image.task_id ? `<small>Task ID: ${image.task_id}</small>` : ''}
                            <div class="image-preview" style="display: none;">
                                <img src="" alt="Generated blog image" loading="lazy" 
                                     onerror="console.error('Failed to load image'); this.style.display='none'"
                                     onload="console.log('✅ Blog image loaded successfully'); this.style.border='2px solid #48bb78'; this.classList.add('loaded');" />
                            </div>
                        </div>
                    `}
                    <div class="image-description">
                        <h4>AI Description Used:</h4>
                        <p>${description.description}</p>
                    </div>
                </div>
            </div>
        `;
    }

    formatSocialImagesDisplay(socialImagesData) {
        const { images } = socialImagesData;
        
        let content = `
            <div class="social-images-section">
                <h3><i class="fas fa-share-alt"></i> Social Media Images</h3>
                <div class="social-images-grid">
        `;

        images.forEach(imageItem => {
            content += `
                <div class="social-image-item" data-platform="${imageItem.platform}">
                    <div class="platform-header">
                        <i class="fab fa-${imageItem.platform}"></i>
                        <span>${imageItem.platform.charAt(0).toUpperCase() + imageItem.platform.slice(1)}</span>
                        <span class="status-badge ${imageItem.success ? 'success' : 'error'}">
                            ${imageItem.success ? 'Generated' : 'Failed'}
                        </span>
                    </div>
                    
                    ${imageItem.success && imageItem.image ? `
                        ${imageItem.image.generated && imageItem.image.generated.length > 0 ? `
                            <div class="image-preview">
                                <img src="${imageItem.image.generated[0]}" alt="${imageItem.platform} image" loading="lazy" 
                                     onerror="console.error('Failed to load ${imageItem.platform} image:', '${imageItem.image.generated[0]}'); this.style.display='none'; this.nextElementSibling.innerHTML='<p style=color:red;>Image failed to load</p>'"
                                     onload="console.log('✅ ${imageItem.platform} image loaded successfully'); this.style.border='2px solid #48bb78'; this.classList.add('loaded');" />
                                <div class="image-actions">
                                    <a href="${imageItem.image.generated[0]}" target="_blank" class="btn btn-sm btn-primary">
                                        <i class="fas fa-external-link-alt"></i> View
                                    </a>
                                    <button class="btn btn-sm btn-secondary copy-image-url" data-url="${imageItem.image.generated[0]}">
                                        <i class="fas fa-copy"></i> Copy
                                    </button>
                                    <button class="btn btn-sm btn-success download-image-btn" data-url="${imageItem.image.generated[0]}" data-filename="${imageItem.platform}-image.png">
                                        <i class="fas fa-download"></i> Download
                                    </button>
                                    <button class="btn btn-sm regenerate-individual-btn" 
                                            data-platform="${imageItem.platform}" 
                                            data-image-data="${encodeURIComponent(JSON.stringify(imageItem))}">
                                        <i class="fas fa-redo"></i> Regenerate
                                    </button>
                                </div>
                            </div>
                        ` : `
                            <div class="image-placeholder" data-task-id="${imageItem.image.task_id || ''}" data-platform="${imageItem.platform}">
                                <i class="fas fa-clock"></i>
                                <p>Processing...</p>
                                ${imageItem.image.task_id ? `<small>Task ID: ${imageItem.image.task_id}</small>` : ''}
                                <div class="image-preview" style="display: none;">
                                    <img src="" alt="${imageItem.platform} image" loading="lazy" 
                                         onerror="console.error('Failed to load image'); this.style.display='none'"
                                         onload="console.log('✅ ${imageItem.platform} image loaded successfully'); this.style.border='2px solid #48bb78'; this.classList.add('loaded');" />
                                </div>
                            </div>
                        `}
                    ` : `
                        <div class="image-failed-container">
                            <div class="error-icon"><i class="fas fa-exclamation-triangle"></i></div>
                            <p class="error-message">${imageItem.error || 'Image generation failed'}</p>
                            <button class="retry-btn" 
                                    data-platform="${imageItem.platform}"
                                    onclick="window.retryImageGeneration && window.retryImageGeneration('${imageItem.platform}')">
                                <i class="fas fa-redo"></i> Retry
                            </button>
                        </div>
                    `}
                </div>
            `;
        });

        content += `
                </div>
            </div>
        `;

        return content;
    }
    
    // Start simulated progress updates
    startProgressSimulation(totalImages, platforms = []) {
        let currentImage = 0;
        const platformList = ['blog', ...platforms];
        const intervalTime = 8000; // Update every 8 seconds (approx time per image)
        
        const interval = setInterval(() => {
            if (currentImage < totalImages) {
                const currentPlatform = platformList[currentImage] || `Image ${currentImage + 1}`;
                this.updateImageProgress(currentImage, totalImages, currentPlatform);
                currentImage++;
            }
        }, intervalTime);
        
        // Initial update
        this.updateImageProgress(0, totalImages, platformList[0] || 'Initializing');
        
        return interval;
    }
    
    // Update image generation progress
    updateImageProgress(completed, total, currentPlatform = '') {
        const countEl = document.getElementById('imageProgressCount');
        const barEl = document.getElementById('imageProgressBar');
        const textEl = document.getElementById('imageProgressText');
        
        if (countEl) {
            countEl.textContent = `${completed} / ${total} images complete`;
        }
        
        if (barEl) {
            const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
            barEl.style.width = `${percentage}%`;
        }
        
        if (textEl) {
            if (completed === total) {
                textEl.textContent = 'All images generated! Processing...';
            } else if (currentPlatform) {
                textEl.textContent = `Generating image for ${currentPlatform}...`;
            } else {
                textEl.textContent = `Generating image ${completed + 1} of ${total}...`;
            }
        }
    }
    
    // Retry failed image generation for a specific platform
    async retryImageGeneration(platform) {
        const retryBtn = document.querySelector(`.retry-btn[data-platform="${platform}"]`);
        if (retryBtn) {
            retryBtn.disabled = true;
            retryBtn.classList.add('loading');
            retryBtn.innerHTML = '<i class="fas fa-spinner"></i> Retrying...';
        }
        
        try {
            const topic = this.currentTopic || 'General content';
            const imageModel = document.getElementById('imageModelSelect')?.value || 'freepik';
            
            this.showToast(`Retrying ${platform} image generation...`, 'info', 'Retrying');
            
            const response = await this.apiClient.post('/api/images/generate-social', {
                topic: topic,
                platforms: [platform],
                imageModel: imageModel,
                keypoints: this.currentKeypoints || [],
                keywords: this.currentKeywords || []
            });
            
            if (response.success) {
                this.showToast(`${platform} image generated successfully!`, 'success', 'Success');
                // Refresh the image display
                if (this.currentImageData) {
                    const imageContainer = document.querySelector(`.social-image-item[data-platform="${platform}"]`);
                    if (imageContainer && response.images?.[0]) {
                        const imgData = response.images[0];
                        if (imgData.success && imgData.image?.generated?.[0]) {
                            // Add timestamp to URL for cache-busting
                            const freshUrl = imgData.image.generated[0] + (imgData.image.generated[0].includes('?') ? '&' : '?') + '_t=' + Date.now();
                            imageContainer.innerHTML = `
                                <div class="platform-header">
                                    <i class="fab fa-${platform}"></i>
                                    <span>${platform.charAt(0).toUpperCase() + platform.slice(1)}</span>
                                    <span class="status-badge success">Generated</span>
                                </div>
                                <div class="image-preview">
                                    <img src="${freshUrl}" alt="${platform} image" loading="lazy" />
                                    <div class="image-actions">
                                        <a href="${imgData.image.generated[0]}" target="_blank" class="btn btn-sm btn-primary">
                                            <i class="fas fa-external-link-alt"></i> View
                                        </a>
                                        <button class="btn btn-sm btn-success download-image-btn" data-url="${imgData.image.generated[0]}" data-filename="${platform}-image.png">
                                            <i class="fas fa-download"></i> Download
                                        </button>
                                    </div>
                                </div>
                            `;
                            // Re-attach event listeners after innerHTML replacement
                            this.addImageEventListeners();
                        }
                    }
                }
            } else {
                throw new Error(response.error || 'Failed to regenerate image');
            }
        } catch (error) {
            console.error('Retry failed:', error);
            this.showToast(`Retry failed: ${error.message}`, 'error', 'Error');
            if (retryBtn) {
                retryBtn.disabled = false;
                retryBtn.classList.remove('loading');
                retryBtn.innerHTML = '<i class="fas fa-redo"></i> Retry';
            }
        }
    }

    updateGenerateButtonState(state) {
        const generateBtn = document.getElementById('generateImagesBtn');
        const skipBtn = document.getElementById('skipImagesBtn');
        
        if (!generateBtn) return;
        
        switch (state) {
            case 'generating':
                generateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating Images...';
                generateBtn.disabled = true;
                generateBtn.className = 'btn btn-secondary btn-large';
                if (skipBtn) skipBtn.style.display = 'none';
                break;
                
            case 'completed':
                generateBtn.innerHTML = '<i class="fas fa-check"></i> Images Generated Successfully';
                generateBtn.disabled = true;
                generateBtn.className = 'btn btn-success btn-large';
                if (skipBtn) skipBtn.style.display = 'none';
                
                // Hide most of the generation section but keep model selection and custom description for regeneration
                setTimeout(() => {
                    // Hide individual parts - KEEP imageModelSection visible for model changes during regeneration
                    const uploadSection = document.querySelector('.manual-upload-section');
                    const uploadDivider = document.querySelector('.upload-section-divider');
                    const generationInfo = document.querySelector('.generation-info');
                    const platformCards = document.querySelector('.ready-to-generate');
                    
                    // Keep model selection visible so users can change model when regenerating
                    if (uploadSection) uploadSection.style.display = 'none';
                    if (uploadDivider) uploadDivider.style.display = 'none';
                    if (generationInfo) generationInfo.style.display = 'none';
                    if (platformCards) platformCards.style.display = 'none';
                    if (generateBtn) generateBtn.style.display = 'none';
                }, 3000);
                break;
                
            case 'error':
                generateBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Image Generation Failed';
                generateBtn.disabled = false;
                generateBtn.className = 'btn btn-danger btn-large';
                break;
                
            default:
                generateBtn.innerHTML = '<i class="fas fa-images"></i> Generate All Images';
                generateBtn.disabled = false;
                generateBtn.className = 'btn btn-primary btn-large';
        }
    }

    showImageError(message) {
        // Create or update error display
        let errorSection = document.getElementById('imageError');
        
        if (!errorSection) {
            errorSection = document.createElement('div');
            errorSection.id = 'imageError';
            errorSection.className = 'image-error-section';
            
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && blogOutput.parentNode) {
                blogOutput.parentNode.insertBefore(errorSection, blogOutput.nextSibling);
            }
        }

        errorSection.innerHTML = `
            <div class="error-content">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Image Generation Issue</h3>
                <p>${message}</p>
                <small>Content generation completed successfully, but images could not be created.</small>
            </div>
        `;
        
        errorSection.style.display = 'block';
        
        // Auto-hide after 10 seconds
        setTimeout(() => {
            errorSection.style.display = 'none';
        }, 10000);
    }

    addImageEventListeners() {
        // Copy image URL functionality
        document.querySelectorAll('.copy-image-url').forEach(btn => {
            // Skip if listener already attached (prevent duplicates)
            if (btn.dataset.listenerAttached === 'true') return;
            btn.dataset.listenerAttached = 'true';
            
            btn.addEventListener('click', (e) => {
                const url = e.target.closest('.copy-image-url').dataset.url;
                navigator.clipboard.writeText(url).then(() => {
                    const originalText = e.target.innerHTML;
                    e.target.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    setTimeout(() => {
                        e.target.innerHTML = originalText;
                    }, 2000);
                }).catch(() => {
                    // Fallback for older browsers
                    const textArea = document.createElement('textarea');
                    textArea.value = url;
                    document.body.appendChild(textArea);
                    textArea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textArea);
                    
                    const originalText = e.target.innerHTML;
                    e.target.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    setTimeout(() => {
                        e.target.innerHTML = originalText;
                    }, 2000);
                });
            });
        });
        
        // Download image functionality
        document.querySelectorAll('.download-image-btn').forEach(btn => {
            // Skip if listener already attached (prevent duplicates)
            if (btn.dataset.listenerAttached === 'true') return;
            btn.dataset.listenerAttached = 'true';
            
            btn.addEventListener('click', async (e) => {
                const button = e.target.closest('.download-image-btn');
                const url = button.dataset.url;
                const filename = button.dataset.filename || 'image.png';
                
                const originalText = button.innerHTML;
                button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading...';
                button.disabled = true;
                
                try {
                    // Fetch the image with cache-busting to ensure fresh download
                    const cacheBustUrl = url + (url.includes('?') ? '&' : '?') + '_t=' + Date.now();
                    const response = await fetch(cacheBustUrl, {
                        cache: 'no-store',
                        headers: {
                            'Cache-Control': 'no-cache, no-store, must-revalidate',
                            'Pragma': 'no-cache'
                        }
                    });
                    const blob = await response.blob();
                    
                    // Create download link
                    const downloadUrl = window.URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = downloadUrl;
                    link.download = filename;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    window.URL.revokeObjectURL(downloadUrl);
                    
                    button.innerHTML = '<i class="fas fa-check"></i> Downloaded!';
                    setTimeout(() => {
                        button.innerHTML = originalText;
                        button.disabled = false;
                    }, 2000);
                } catch (error) {
                    console.error('Download failed:', error);
                    button.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Failed';
                    setTimeout(() => {
                        button.innerHTML = originalText;
                        button.disabled = false;
                    }, 2000);
                }
            });
        });
        
        // Individual regenerate button functionality
        document.querySelectorAll('.regenerate-individual-btn').forEach(btn => {
            // Skip if listener already attached (prevent duplicates)
            if (btn.dataset.listenerAttached === 'true') return;
            btn.dataset.listenerAttached = 'true';
            
            btn.addEventListener('click', (e) => {
                const platform = e.target.closest('.regenerate-individual-btn').dataset.platform;
                const imageData = JSON.parse(decodeURIComponent(e.target.closest('.regenerate-individual-btn').dataset.imageData));
                
                console.log('🔄 Individual regenerate clicked for platform:', platform, imageData);
                
                // Show individual regeneration modal
                this.regenerationManager.showIndividualModal(platform, imageData);
            });
        });
    }

    // Download functionality moved to BlogEditor

    // New Step: Template Selection (after image generation, before template generation)
    async showTemplateSelectionStep(contentTypes, imageData) {
        console.log('Showing Template Selection Step', { contentTypes, imageData });
        
        // Show template selection UI and wait for user selection
        const selectedTemplates = await this.templateSelector.showTemplateSelection(contentTypes, true);
        
        console.log('Templates selected:', selectedTemplates);
        return selectedTemplates;
    }

    // Create selected templates display
    createSelectedTemplatesDisplay() {
        const blogTemplateInfo = this.templateSelector?.getSelectedBlogTemplateInfo();
        const socialTemplateInfo = this.templateSelector?.getSelectedSocialTemplateInfo();
        
        if (!blogTemplateInfo && !socialTemplateInfo) {
            return '';
        }

        let display = `
            <div class="selected-templates-display">
                <h3><i class="fas fa-check-circle"></i> Selected Templates</h3>
                <div class="selected-templates-grid">
        `;

        if (blogTemplateInfo) {
            display += `
                <div class="selected-template-item blog-template">
                    <div class="template-icon">
                        <i class="fas fa-blog"></i>
                    </div>
                    <div class="template-info">
                        <h4>Blog Template</h4>
                        <p class="template-name">${blogTemplateInfo.name || 'Blog Template'}</p>
                        <p class="template-id">ID: ${blogTemplateInfo.id.substring(0, 8)}...</p>
                    </div>
                </div>
            `;
        }

        if (socialTemplateInfo) {
            display += `
                <div class="selected-template-item social-template">
                    <div class="template-icon">
                        <i class="fas fa-share-alt"></i>
                    </div>
                    <div class="template-info">
                        <h4>Social Media Template</h4>
                        <p class="template-name">${socialTemplateInfo.name || 'Social Template'}</p>
                        <p class="template-id">ID: ${socialTemplateInfo.id.substring(0, 8)}...</p>
                    </div>
                </div>
            `;
        }

        display += `
                </div>
            </div>
        `;

        return display;
    }

    // Update selected templates display
    updateSelectedTemplatesDisplay() {
        const templateSection = document.getElementById('templateGenerationSection');
        if (!templateSection) return;

        // Find or create the selected templates display
        let selectedTemplatesDisplay = templateSection.querySelector('.selected-templates-display');
        
        if (!selectedTemplatesDisplay) {
            // Create the display if it doesn't exist
            const selectedTemplatesHTML = this.createSelectedTemplatesDisplay();
            if (selectedTemplatesHTML) {
                const templateHeader = templateSection.querySelector('.template-header');
                if (templateHeader) {
                    templateHeader.insertAdjacentHTML('afterend', selectedTemplatesHTML);
                }
            }
        } else {
            // Update existing display
            const newDisplay = this.createSelectedTemplatesDisplay();
            if (newDisplay) {
                selectedTemplatesDisplay.outerHTML = newDisplay;
            } else {
                selectedTemplatesDisplay.remove();
            }
        }
    }

    // Step 6: Template Generation
    showStep6TemplateGeneration(imageData) {
        console.log('Showing Step 6: Template Generation', imageData);
        
        // Update step indicator
        this.updateStepIndicators(6);
        
        // Create template generation section
        let templateSection = document.getElementById('templateGenerationSection');
        
        if (!templateSection) {
            templateSection = document.createElement('div');
            templateSection.id = 'templateGenerationSection';
            templateSection.className = 'template-generation-section';
            
            // Insert after generated images
            const imagesSection = document.getElementById('generatedImages');
            if (imagesSection && imagesSection.parentNode) {
                imagesSection.parentNode.insertBefore(templateSection, imagesSection.nextSibling);
            } else {
                document.body.appendChild(templateSection);
            }
        }

        // Store current image data for template generation
        this.currentImageData = imageData;
        
        const hasImages = this.hasValidImages(imageData);
        
        let content = `
            <div class="template-header">
                <h2><i class="fas fa-palette"></i> BannerBear Template Generation</h2>
                <p>Create professional templates using your generated images</p>
            </div>
        `;

        // Add selected templates display
        const selectedTemplatesDisplay = this.createSelectedTemplatesDisplay();
        if (selectedTemplatesDisplay) {
            content += selectedTemplatesDisplay;
        }

        // Always show the template generation form regardless of images
        {
            content += `
                <div class="template-form">
                    <div class="template-preview">
                        <h3>Available Images</h3>
                        <div class="available-images">
                            ${this.renderAvailableImages(imageData)}
                        </div>
                    </div>
                    
                    <div class="template-customization">
                        ${this.renderTemplateCustomizationFields()}
                    </div>
                    
                    <div class="template-actions">
                        <button class="btn btn-primary btn-large" id="generateTemplatesBtn" onclick="app.generateTemplates()">
                            <i class="fas fa-magic"></i> Generate Templates
                        </button>
                    </div>
                    
                    <div class="template-info">
                        <small><i class="fas fa-info-circle"></i> Templates will be generated using BannerBear with your custom text overlays</small>
                    </div>
                </div>
            `;
        }

        templateSection.innerHTML = content;
        templateSection.style.display = 'block';
        templateSection.scrollIntoView({ behavior: 'smooth' });
    }

    hasValidImages(imageData) {
        console.log('Checking for valid images:', imageData);
        console.log('Image data structure:', JSON.stringify(imageData, null, 2));
        
        if (!imageData) return false;
        
        // Check for Freepik generated image structure (type: 'both')
        if (imageData.blog || imageData.social) {
            console.log('Found blog/social structure from Freepik');
            
            // Check blog images from Freepik
            if (imageData.blog && imageData.blog.success && imageData.blog.image && 
                imageData.blog.image.generated && imageData.blog.image.generated.length > 0 &&
                imageData.blog.image.generated[0]) {
                console.log('Found valid Freepik blog image:', imageData.blog.image.generated[0].substring(0, 50) + '...');
                return true;
            }
            
            // Check social images from Freepik
            if (imageData.social && imageData.social.success && imageData.social.images && 
                Array.isArray(imageData.social.images)) {
                const validSocialImages = imageData.social.images.some(img => 
                    img.success && img.image && img.image.generated && img.image.generated.length > 0 && img.image.generated[0]
                );
                if (validSocialImages) {
                    console.log('Found valid Freepik social images');
                    return true;
                }
            }
        }
        
        // Check for direct blog image structure from Freepik (type: 'blog')
        if (imageData.image && imageData.image.generated && imageData.image.generated.length > 0 && imageData.image.generated[0]) {
            console.log('Found valid Freepik blog image in direct structure:', imageData.image.generated[0].substring(0, 50) + '...');
            return true;
        }
        
        // Check for direct social images structure from Freepik (type: 'social')
        if (imageData.images && Array.isArray(imageData.images)) {
            const validSocialImages = imageData.images.some(img => 
                img.success && img.image && img.image.generated && img.image.generated.length > 0 && img.image.generated[0]
            );
            if (validSocialImages) {
                console.log('Found valid Freepik social images in direct structure');
                return true;
            }
        }
        
        // Legacy checks for other possible structures
        if (imageData.blogImage && imageData.blogImage.url) {
            console.log('Found blog image URL');
            return true;
        }
        
        if (imageData.socialImages && Array.isArray(imageData.socialImages) && imageData.socialImages.length > 0) {
            console.log('Found social image URLs');
            return true;
        }
        
        // Check for any image property with URL
        if (imageData.url || imageData.imageUrl) {
            console.log('Found image URL');
            return true;
        }
        
        console.log('No valid images found - imageData keys:', Object.keys(imageData || {}));
        return false;
    }

    renderAvailableImages(imageData) {
        let html = '';
        
        // Handle Freepik blog/social structure (type: 'both')
        if (imageData.blog || imageData.social) {
            // Blog images from Freepik
            if (imageData.blog && imageData.blog.success && imageData.blog.image && 
                imageData.blog.image.generated && imageData.blog.image.generated.length > 0) {
                html += `
                    <div class="available-image-item" data-type="blog">
                        <img src="${imageData.blog.image.generated[0]}" alt="Blog image" class="available-image-thumb">
                        <div class="image-info">
                            <span class="image-type">Blog Image</span>
                            <small>1:1 Format (Freepik)</small>
                        </div>
                    </div>
                `;
            }
            
            // Social images from Freepik
            if (imageData.social && imageData.social.success && imageData.social.images && 
                Array.isArray(imageData.social.images)) {
                imageData.social.images.forEach(img => {
                    if (img.success && img.image && img.image.generated && img.image.generated.length > 0) {
                        html += `
                            <div class="available-image-item" data-type="social" data-platform="${img.platform}">
                                <img src="${img.image.generated[0]}" alt="${img.platform} image" class="available-image-thumb">
                                <div class="image-info">
                                    <span class="image-type">${img.platform.charAt(0).toUpperCase() + img.platform.slice(1)}</span>
                                    <small>16:9 Format (Freepik)</small>
                                </div>
                            </div>
                        `;
                    }
                });
            }
        } else {
            // Handle direct structure
            if (imageData.image && imageData.image.generated && imageData.image.generated.length > 0) {
                html += `
                    <div class="available-image-item" data-type="blog">
                        <img src="${imageData.image.generated[0]}" alt="Blog image" class="available-image-thumb">
                        <div class="image-info">
                            <span class="image-type">Blog Image</span>
                            <small>1:1 Format</small>
                        </div>
                    </div>
                `;
            }
            
            if (imageData.images && Array.isArray(imageData.images)) {
                imageData.images.forEach(img => {
                    if (img.image && img.image.generated && img.image.generated.length > 0) {
                        html += `
                            <div class="available-image-item" data-type="social" data-platform="${img.platform}">
                                <img src="${img.image.generated[0]}" alt="${img.platform} image" class="available-image-thumb">
                                <div class="image-info">
                                    <span class="image-type">${img.platform.charAt(0).toUpperCase() + img.platform.slice(1)}</span>
                                    <small>16:9 Format</small>
                                </div>
                            </div>
                        `;
                    }
                });
            }
        }
        
        return html || '<p>No images available for template generation</p>';
    }

    renderTemplateCustomizationFields() {
        const contentTypes = this.selectedContentTypes || [];
        const hasBlog = contentTypes.includes('blog');
        const hasSocial = contentTypes.includes('social');
        const hasBoth = hasBlog && hasSocial;

        let content = '<h3>Customize Template Text</h3>';
        
        if (hasBoth) {
            // When both content types are selected, show unified form
            content += `
                <div class="content-type-notice">
                    <i class="fas fa-info-circle"></i>
                    <p>Creating templates for <strong>Blog</strong> and <strong>Social Media</strong>. Text 1 and Text 2 will be shared across both types.</p>
                </div>
                <div class="text-fields">
                    <div class="shared-fields-section">
                        <h4><i class="fas fa-share-alt"></i> Shared Content (Used in Both Blog & Social Templates)</h4>
                        <div class="text-field-group">
                            <label for="templateText1">Text 1 (Shared)</label>
                            <input type="text" id="templateText1" maxlength="100" 
                                   placeholder="Enter main headline text" 
                                   value="${this.getDefaultText('headline')}">
                            <small>Primary text used in both blog and social media templates</small>
                        </div>
                        
                        <div class="text-field-group">
                            <label for="templateText2">Text 2 (Shared)</label>
                            <input type="text" id="templateText2" maxlength="100" 
                                   placeholder="Enter subtitle text"
                                   value="${this.getDefaultText('subtitle')}">
                            <small>Secondary text used in both blog and social media templates</small>
                        </div>
                    </div>
                    
                    <div class="blog-specific-fields-section">
                        <h4><i class="fas fa-blog"></i> Blog Template Only</h4>
                        <div class="text-field-group">
                            <label for="templateIconText1">Feature 1 (Blog Only)</label>
                            <input type="text" id="templateIconText1" maxlength="100" 
                                   placeholder="First feature point"
                                   value="${this.getDefaultText('feature1')}">
                            <small>First bullet point - only for blog template</small>
                        </div>
                        
                        <div class="text-field-group">
                            <label for="templateIconText2">Feature 2 (Blog Only)</label>
                            <input type="text" id="templateIconText2" maxlength="100" 
                                   placeholder="Second feature point"
                                   value="${this.getDefaultText('feature2')}">
                            <small>Second bullet point - only for blog template</small>
                        </div>
                        
                        <div class="text-field-group">
                            <label for="templateIconText3">Feature 3 (Blog Only)</label>
                            <input type="text" id="templateIconText3" maxlength="100" 
                                   placeholder="Third feature point"
                                   value="${this.getDefaultText('feature3')}">
                            <small>Third bullet point - only for blog template</small>
                        </div>
                        
                        <div class="text-field-group">
                            <label for="templateIconText4">Feature 4 (Blog Only)</label>
                            <input type="text" id="templateIconText4" maxlength="100" 
                                   placeholder="Fourth feature point"
                                   value="${this.getDefaultText('feature4')}">
                            <small>Fourth bullet point - only for blog template</small>
                        </div>
                    </div>
                </div>
            `;
        } else if (hasBlog) {
            // Blog only
            content += `
                <div class="content-type-notice">
                    <i class="fas fa-blog"></i>
                    <p>Creating templates for <strong>Blog Content</strong> with full customization options.</p>
                </div>
                <div class="text-fields">
                    <div class="text-field-group">
                        <label for="templateText1">Headline Text</label>
                        <input type="text" id="templateText1" maxlength="100" 
                               placeholder="Enter headline text" 
                               value="${this.getDefaultText('headline')}">
                        <small>Main title text for your template</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateText2">Subtitle Text</label>
                        <input type="text" id="templateText2" maxlength="100" 
                               placeholder="Enter subtitle text"
                               value="${this.getDefaultText('subtitle')}">
                        <small>Secondary description text</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateIconText1">Feature 1</label>
                        <input type="text" id="templateIconText1" maxlength="100" 
                               placeholder="First feature point"
                               value="${this.getDefaultText('feature1')}">
                        <small>First bullet point or feature</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateIconText2">Feature 2</label>
                        <input type="text" id="templateIconText2" maxlength="100" 
                               placeholder="Second feature point"
                               value="${this.getDefaultText('feature2')}">
                        <small>Second bullet point or feature</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateIconText3">Feature 3</label>
                        <input type="text" id="templateIconText3" maxlength="100" 
                               placeholder="Third feature point"
                               value="${this.getDefaultText('feature3')}">
                        <small>Third bullet point or feature</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateIconText4">Feature 4</label>
                        <input type="text" id="templateIconText4" maxlength="100" 
                               placeholder="Fourth feature point"
                               value="${this.getDefaultText('feature4')}">
                        <small>Fourth bullet point or feature</small>
                    </div>
                </div>
            `;
        } else if (hasSocial) {
            // Social only
            content += `
                <div class="content-type-notice">
                    <i class="fas fa-share-alt"></i>
                    <p>Creating templates for <strong>Social Media</strong> platforms.</p>
                </div>
                <div class="text-fields">
                    <div class="text-field-group">
                        <label for="templateText1">Primary Text</label>
                        <input type="text" id="templateText1" maxlength="100" 
                               placeholder="Enter main text" 
                               value="${this.getDefaultText('headline')}">
                        <small>Main text for your social media template</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateText2">Secondary Text</label>
                        <input type="text" id="templateText2" maxlength="100" 
                               placeholder="Enter secondary text"
                               value="${this.getDefaultText('subtitle')}">
                        <small>Additional text for your social media template</small>
                    </div>
                </div>
            `;
        } else {
            // Fallback if no content types selected
            content += `
                <div class="text-fields">
                    <div class="text-field-group">
                        <label for="templateText1">Text 1</label>
                        <input type="text" id="templateText1" maxlength="100" 
                               placeholder="Enter text" 
                               value="${this.getDefaultText('headline')}">
                        <small>Primary text for your template</small>
                    </div>
                    
                    <div class="text-field-group">
                        <label for="templateText2">Text 2</label>
                        <input type="text" id="templateText2" maxlength="100" 
                               placeholder="Enter text"
                               value="${this.getDefaultText('subtitle')}">
                        <small>Secondary text for your template</small>
                    </div>
                </div>
            `;
        }

        return content;
    }

    getDefaultText(type) {
        // Use currentTopic (which is set during content generation) as the headline
        const topic = this.currentTopic || 'Your Topic';
        
        switch(type) {
            case 'headline':
                return topic;
            case 'subtitle':
                // Generate a relevant subtitle based on the topic
                return this.generateSubtitle(topic);
            case 'feature1':
                return 'Expert Insights';
            case 'feature2':
                return 'Comprehensive Guide';
            case 'feature3':
                return 'Key Benefits';
            case 'feature4':
                return 'Learn More';
            default:
                return '';
        }
    }

    /**
     * Generate a relevant subtitle based on the topic
     * @param {string} topic - The blog topic
     * @returns {string} - A relevant subtitle
     */
    generateSubtitle(topic) {
        if (!topic || topic === 'Your Topic') {
            return 'Everything You Need to Know';
        }
        
        // Create a topic-relevant subtitle
        const topicLower = topic.toLowerCase();
        
        if (topicLower.includes('service') || topicLower.includes('services')) {
            return 'Professional Services for Your Needs';
        } else if (topicLower.includes('health') || topicLower.includes('medical') || topicLower.includes('phlebotomy')) {
            return 'Your Health, Our Priority';
        } else if (topicLower.includes('test') || topicLower.includes('testing')) {
            return 'What You Need to Know';
        } else if (topicLower.includes('guide') || topicLower.includes('how')) {
            return 'A Complete Guide';
        } else {
            return 'Everything You Need to Know';
        }
    }


    async generateTemplates() {
        // Generate unique operation ID for duplicate prevention
        const operationId = duplicatePreventionManager.generateOperationId('template_generation', {
            contentTypes: (this.selectedContentTypes || []).join('_')
        });

        // Prevent duplicate requests using the new manager
        if (!duplicatePreventionManager.canStartOperation(operationId, 'Template Generation')) {
            return;
        }

        try {
            console.log('Generating BannerBear templates...');
            
            // CHECK IF USING UPLOADED IMAGES
            // BannerBear API supports base64 data URLs, so we can apply templates to uploaded images too!
            // We log this but continue with normal BannerBear template generation
            if (this.currentImageData && this.currentImageData.uploaded === true) {
                console.log('📤 Using manually uploaded images with BannerBear templates');
                console.log('📤 BannerBear will apply the selected template to your uploaded images');
                // Continue with normal BannerBear template generation - don't return early
            }
            
            this.updateTemplateButtonState('generating');
            
            // Start progress tracking
            const progressSteps = [
                { name: 'preparation', weight: 15 },
                { name: 'creation', weight: 70 },
                { name: 'finalization', weight: 15 }
            ];
            progressManager.startOperation(operationId, 'Template Generation', progressSteps);
            
            const textElements = {
                text1: document.getElementById('templateText1')?.value || '',
                text2: document.getElementById('templateText2')?.value || '',
                iconText1: document.getElementById('templateIconText1')?.value || '',
                iconText2: document.getElementById('templateIconText2')?.value || '',
                iconText3: document.getElementById('templateIconText3')?.value || '',
                iconText4: document.getElementById('templateIconText4')?.value || ''
            };
            
            console.log('🔍 Frontend collected textElements:', JSON.stringify(textElements, null, 2));
            console.log('🔍 templateText1 element exists:', !!document.getElementById('templateText1'));
            console.log('🔍 templateText1 value:', document.getElementById('templateText1')?.value);
            console.log('🔍 templateText2 element exists:', !!document.getElementById('templateText2'));
            console.log('🔍 templateText2 value:', document.getElementById('templateText2')?.value);
            
            console.log('🔍 Frontend collected textElements:', JSON.stringify(textElements, null, 2));
            
            let templateResult;
            
            const contentTypes = this.selectedContentTypes || [];
            console.log('Selected content types for template generation:', contentTypes);
            console.log('Current image data structure:', this.currentImageData);
            
            // Extract blog and social image data properly
            let blogImageData = null;
            let socialImageData = [];
            
            if (this.hasValidImages(this.currentImageData)) {
                if (this.currentImageData.blog || this.currentImageData.social) {
                    // Handle Freepik combined structure (type: 'both')
                    if (this.currentImageData.blog && this.currentImageData.blog.success && this.currentImageData.blog.image) {
                        blogImageData = this.currentImageData.blog;
                        console.log('🔍 Blog image data includes originalUrls:', !!blogImageData.image.originalUrls);
                    }
                    if (this.currentImageData.social && this.currentImageData.social.success && this.currentImageData.social.images) {
                        // Map social images to the expected structure with platform information
                        // ✅ CRITICAL FIX: Preserve originalUrls for BannerBear (it needs HTTP URLs, not base64)
                        socialImageData = this.currentImageData.social.images.map(img => ({
                            platform: img.platform,
                            image: { 
                                generated: img.image.generated,  // base64 for display
                                originalUrls: img.image.originalUrls  // HTTP URLs for BannerBear
                            }
                        }));
                        console.log('🔍 Social images include originalUrls:', socialImageData.every(img => img.image.originalUrls));
                    }
                } else {
                    // Handle direct Freepik structure (type: 'blog' or 'social')
                    if (this.currentImageData.image) {
                        blogImageData = this.currentImageData;
                        console.log('🔍 Direct blog image includes originalUrls:', !!blogImageData.image.originalUrls);
                    }
                    if (this.currentImageData.images) {
                        // Map social images to the expected structure with platform information
                        // ✅ CRITICAL FIX: Preserve originalUrls for BannerBear (it needs HTTP URLs, not base64)
                        socialImageData = this.currentImageData.images.map(img => ({
                            platform: img.platform,
                            image: { 
                                generated: img.image.generated,  // base64 for display
                                originalUrls: img.image.originalUrls  // HTTP URLs for BannerBear
                            }
                        }));
                        console.log('🔍 Direct social images include originalUrls:', socialImageData.every(img => img.image.originalUrls));
                    }
                }
            } else {
                console.log('No valid images found, proceeding with text-only template generation');
                // Use default/placeholder image URLs or let the service handle missing images
                blogImageData = { image: { generated: [''] } }; // Empty image URL - service will handle
                socialImageData = [{ image: { generated: [''] } }]; // Empty image URL - service will handle
            }
            
            console.log('Extracted blog image data:', blogImageData);
            console.log('Extracted social image data:', socialImageData);
            console.log('🔍 Full currentImageData structure:', JSON.stringify(this.currentImageData, null, 2));
            
            templateResult = await this.apiClient.createComprehensiveTemplates(
                contentTypes,
                blogImageData, 
                socialImageData, 
                textElements
            );
            
            this.displayGeneratedTemplates(templateResult);
            this.updateTemplateButtonState('completed');
            this.updateStepIndicators(6, true);
            
            // Store template data for social media publishing
            this.currentTemplateData = templateResult;
            console.log('🔍 Template generation completed, stored template data:', this.currentTemplateData);
            console.log('🔍 Selected content types at template completion:', this.selectedContentTypes);
            
            // Complete finalization step
            progressManager.completeStep('finalization', 'Templates finalized and ready');
            progressManager.completeOperation('Templates generated successfully!');
            
            // Complete operation in duplicate prevention manager
            duplicatePreventionManager.completeOperation(operationId, 'Template Generation');
            
            // Show social media publishing options after template generation
            this.showSocialMediaPublishingOptions();
            
        } catch (error) {
            console.error('Template generation error:', error);
            this.updateTemplateButtonState('error');
            this.showTemplateError(`Template generation failed: ${error.message}`);
            
            // Handle error in managers
            progressManager.handleError(error.message, 0);
            duplicatePreventionManager.handleOperationError(operationId, 'Template Generation', error.message);
        }
    }

    // Create template result structure from uploaded images (for direct publishing without BannerBear)
    createUploadedImagesTemplateResult() {
        const contentTypes = this.selectedContentTypes || [];
        const includesBlog = contentTypes.includes('blog');
        const includesSocial = contentTypes.includes('social');
        
        const result = {
            uploaded: true, // Flag to indicate these are uploaded images, not BannerBear templates
            blogTemplate: null,
            socialTemplates: null
        };
        
        // Handle blog template from uploaded image
        if (includesBlog && this.currentImageData.image && this.currentImageData.image.generated) {
            result.blogTemplate = {
                success: true,
                imageUrl: this.currentImageData.image.generated[0],
                uid: 'uploaded-blog-' + Date.now(),
                isUploaded: true
            };
        }
        
        // Handle social templates from uploaded images
        if (includesSocial && this.currentImageData.images && this.currentImageData.images.length > 0) {
            const templates = this.currentImageData.images.map((img, index) => ({
                success: true,
                platform: img.platform || this.selectedPlatforms[index] || 'social',
                imageUrl: img.image.generated[0],
                uid: `uploaded-social-${img.platform || index}-${Date.now()}`,
                isUploaded: true
            }));
            
            result.socialTemplates = {
                success: true,
                templates: templates
            };
        }
        
        console.log('📤 Created uploaded images template result:', result);
        return result;
    }

    // Display uploaded images as templates (different UI than BannerBear templates)
    displayUploadedImagesAsTemplates(templateResult) {
        let templatesSection = document.getElementById('generatedTemplates');
        
        if (!templatesSection) {
            templatesSection = document.createElement('div');
            templatesSection.id = 'generatedTemplates';
            templatesSection.className = 'generated-templates-section';
            
            const templateGenSection = document.getElementById('templateGenerationSection');
            if (templateGenSection && templateGenSection.parentNode) {
                templateGenSection.parentNode.insertBefore(templatesSection, templateGenSection.nextSibling);
            } else {
                document.body.appendChild(templatesSection);
            }
        }

        let content = `
            <div class="templates-header">
                <h2><i class="fas fa-images"></i> Your Uploaded Images</h2>
                <p>Your images are ready for publishing</p>
                <div class="uploaded-badge">
                    <i class="fas fa-upload"></i> Manually Uploaded
                </div>
            </div>
        `;

        if (templateResult.blogTemplate && templateResult.blogTemplate.success) {
            content += `
                <div class="blog-template-section">
                    <h3><i class="fas fa-blog"></i> Blog Image</h3>
                    <div class="template-item uploaded-template">
                        <div class="template-preview">
                            <img src="${templateResult.blogTemplate.imageUrl}" alt="Uploaded blog image" class="template-image" />
                            <div class="template-actions">
                                <a href="${templateResult.blogTemplate.imageUrl}" download="blog-image.jpg" class="btn btn-primary">
                                    <i class="fas fa-download"></i> Download
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        if (templateResult.socialTemplates && templateResult.socialTemplates.success) {
            content += `
                <div class="social-templates-section">
                    <h3><i class="fas fa-share-alt"></i> Social Media Images</h3>
                    <div class="social-templates-grid">
            `;

            templateResult.socialTemplates.templates.forEach(templateItem => {
                if (templateItem.success) {
                    const platformName = templateItem.platform.charAt(0).toUpperCase() + templateItem.platform.slice(1);
                    const platformIcon = this.getPlatformIcon(templateItem.platform);
                    
                    content += `
                        <div class="social-template-item uploaded-template" data-platform="${templateItem.platform}">
                            <div class="platform-header">
                                <i class="${platformIcon}"></i>
                                <span>${platformName}</span>
                                <span class="status-badge success">Ready</span>
                            </div>
                            
                            <div class="template-preview">
                                <img src="${templateItem.imageUrl}" alt="${platformName} image" class="template-image" />
                                <div class="template-actions">
                                    <a href="${templateItem.imageUrl}" download="${templateItem.platform}-image.jpg" class="btn btn-sm btn-primary">
                                        <i class="fas fa-download"></i> Download
                                    </a>
                                </div>
                            </div>
                        </div>
                    `;
                }
            });

            content += `
                    </div>
                </div>
            `;
        }

        templatesSection.innerHTML = content;
        templatesSection.style.display = 'block';
        templatesSection.scrollIntoView({ behavior: 'smooth' });
        
        // Hide the template generation section
        const templateGenSection = document.getElementById('templateGenerationSection');
        if (templateGenSection) {
            templateGenSection.style.display = 'none';
        }
    }

    // Helper to get platform icon class
    getPlatformIcon(platform) {
        const icons = {
            'facebook': 'fab fa-facebook',
            'instagram': 'fab fa-instagram',
            'twitter': 'fab fa-twitter',
            'linkedin': 'fab fa-linkedin',
            'pinterest': 'fab fa-pinterest',
            'tiktok': 'fab fa-tiktok',
            'youtube': 'fab fa-youtube'
        };
        return icons[platform.toLowerCase()] || 'fas fa-share-alt';
    }

    displayGeneratedTemplates(templateResult) {
        let templatesSection = document.getElementById('generatedTemplates');
        
        if (!templatesSection) {
            templatesSection = document.createElement('div');
            templatesSection.id = 'generatedTemplates';
            templatesSection.className = 'generated-templates-section';
            
            const templateGenSection = document.getElementById('templateGenerationSection');
            if (templateGenSection && templateGenSection.parentNode) {
                templateGenSection.parentNode.insertBefore(templatesSection, templateGenSection.nextSibling);
            } else {
                document.body.appendChild(templatesSection);
            }
        }

        let content = `
            <div class="templates-header">
                <h2><i class="fas fa-images"></i> Generated Templates</h2>
                <p>Your custom BannerBear templates are ready</p>
            </div>
        `;

        if (templateResult.blogTemplate && templateResult.blogTemplate.success) {
            content += `
                <div class="blog-template-section">
                    <h3><i class="fas fa-blog"></i> Blog Template</h3>
                    <div class="template-item">
                        <div class="template-preview">
                            <img src="${templateResult.blogTemplate.imageUrl}" alt="Generated blog template" class="template-image" />
                            <div class="template-actions">
                                <a href="${templateResult.blogTemplate.imageUrl}" target="_blank" class="btn btn-primary">
                                    <i class="fas fa-external-link-alt"></i> View Full Size
                                </a>
                                <button class="btn btn-secondary copy-template-url" data-url="${templateResult.blogTemplate.imageUrl}">
                                    <i class="fas fa-copy"></i> Copy URL
                                </button>
                                <button class="btn btn-success download-image-btn" data-url="${templateResult.blogTemplate.imageUrl}" data-filename="blog-template.png">
                                    <i class="fas fa-download"></i> Download
                                </button>
                            </div>
                        </div>
                        <div class="template-details">
                            <span class="template-id">ID: ${templateResult.blogTemplate.uid}</span>
                        </div>
                    </div>
                </div>
            `;
        }

        if (templateResult.socialTemplates && templateResult.socialTemplates.success) {
            content += `
                <div class="social-templates-section">
                    <h3><i class="fas fa-share-alt"></i> Social Media Templates</h3>
                    <div class="social-templates-grid">
            `;

            templateResult.socialTemplates.templates.forEach(templateItem => {
                if (templateItem.success) {
                    content += `
                        <div class="social-template-item" data-platform="${templateItem.platform}">
                            <div class="platform-header">
                                <i class="fab fa-${templateItem.platform}"></i>
                                <span>${templateItem.platform.charAt(0).toUpperCase() + templateItem.platform.slice(1)}</span>
                                <span class="status-badge success">Generated</span>
                            </div>
                            
                            <div class="template-preview">
                                <img src="${templateItem.imageUrl}" alt="${templateItem.platform} template" class="template-image" />
                                <div class="template-actions">
                                    <a href="${templateItem.imageUrl}" target="_blank" class="btn btn-sm btn-primary">
                                        <i class="fas fa-external-link-alt"></i> View
                                    </a>
                                    <button class="btn btn-sm btn-secondary copy-template-url" data-url="${templateItem.imageUrl}">
                                        <i class="fas fa-copy"></i> Copy
                                    </button>
                                    <button class="btn btn-sm btn-success download-image-btn" data-url="${templateItem.imageUrl}" data-filename="${templateItem.platform}-template.png">
                                        <i class="fas fa-download"></i> Download
                                    </button>
                                </div>
                            </div>
                            
                            <div class="template-details">
                                <small>ID: ${templateItem.uid}</small>
                            </div>
                        </div>
                    `;
                }
            });

            content += `
                    </div>
                </div>
            `;
        }

        templatesSection.innerHTML = content;
        templatesSection.style.display = 'block';
        templatesSection.scrollIntoView({ behavior: 'smooth' });
        
        this.addTemplateEventListeners();
        
        // Trigger content verification after templates are generated
        this.triggerContentVerification();
    }

    updateTemplateButtonState(state) {
        const generateBtn = document.getElementById('generateTemplatesBtn');
        const skipBtn = document.getElementById('skipTemplatesBtn');
        
        if (!generateBtn) return;
        
        switch (state) {
            case 'generating':
                generateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating Templates...';
                generateBtn.disabled = true;
                generateBtn.className = 'btn btn-secondary btn-large';
                if (skipBtn) skipBtn.style.display = 'none';
                break;
                
            case 'completed':
                generateBtn.innerHTML = '<i class="fas fa-check"></i> Templates Generated Successfully';
                generateBtn.disabled = true;
                generateBtn.className = 'btn btn-success btn-large';
                if (skipBtn) skipBtn.style.display = 'none';
                
                setTimeout(() => {
                    const templateGenerationSection = document.getElementById('templateGenerationSection');
                    if (templateGenerationSection) {
                        templateGenerationSection.style.display = 'none';
                    }
                }, 3000);
                break;
                
            case 'error':
                generateBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Template Generation Failed';
                generateBtn.disabled = false;
                generateBtn.className = 'btn btn-danger btn-large';
                if (skipBtn) skipBtn.style.display = 'inline-block';
                break;
                
            default:
                generateBtn.innerHTML = '<i class="fas fa-magic"></i> Generate Templates';
                generateBtn.disabled = false;
                generateBtn.className = 'btn btn-primary btn-large';
        }
    }

    skipTemplates() {
        console.log('Skipping template generation - using uploaded image directly');
        const templateSection = document.getElementById('templateGenerationSection');
        if (templateSection) {
            templateSection.style.display = 'none';
        }
        this.updateStepIndicators(6, true);
        
        // Show success message
        Utils.showSuccess('Template step skipped - your uploaded image will be used directly');
    }

    showTemplateError(message) {
        let errorSection = document.getElementById('templateError');
        
        if (!errorSection) {
            errorSection = document.createElement('div');
            errorSection.id = 'templateError';
            errorSection.className = 'template-error-section';
            
            const templateSection = document.getElementById('templateGenerationSection');
            if (templateSection && templateSection.parentNode) {
                templateSection.parentNode.insertBefore(errorSection, templateSection.nextSibling);
            }
        }

        errorSection.innerHTML = `
            <div class="error-content">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Template Generation Issue</h3>
                <p>${message}</p>
            </div>
        `;
        
        errorSection.style.display = 'block';
        
        setTimeout(() => {
            if (errorSection) {
                errorSection.style.display = 'none';
            }
        }, 10000);
    }

    addTemplateEventListeners() {
        document.querySelectorAll('.copy-template-url').forEach(button => {
            button.addEventListener('click', async (e) => {
                const url = e.currentTarget.dataset.url;
                try {
                    await navigator.clipboard.writeText(url);
                    
                    const originalText = e.currentTarget.innerHTML;
                    e.currentTarget.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    e.currentTarget.classList.add('copied');
                    
                    setTimeout(() => {
                        e.currentTarget.innerHTML = originalText;
                        e.currentTarget.classList.remove('copied');
                    }, 2000);
                } catch (error) {
                    console.error('Failed to copy URL:', error);
                    alert('Failed to copy URL to clipboard');
                }
            });
        });
    }

    // Trigger blog verification immediately after blog generation
    async triggerBlogVerification() {
        try {
            console.log('🔍 Triggering blog content verification...');
            console.log('Current state:', {
                topic: this.currentTopic,
                contentType: this.currentContentType,
                blogContent: this.currentBlogContent ? this.currentBlogContent.substring(0, 100) + '...' : 'NONE',
                verificationManager: !!this.verificationManager
            });
            
            // Check if verification is available
            console.log('🔍 Checking verification service availability...');
            const isAvailable = await this.verificationManager.checkVerificationStatus();
            console.log('🔍 Verification service available:', isAvailable);
            
            if (!isAvailable) {
                console.log('⚠️ Content verification is not available (Claude API not configured)');
                return;
            }
            
            // Prepare verification data for blog only
            const verificationData = {
                blogContent: this.currentBlogContent,
                topic: this.currentTopic || 'Unknown Topic',
                contentType: this.currentContentType || 'custom',
                imageUrls: [] // No images yet
            };
            
            // Add custom topic data if applicable
            if (this.currentContentType === 'custom') {
                verificationData.customTopicData = {
                    topic: this.currentTopic,
                    keyPoints: this.currentKeypoints || [],
                    keywords: this.currentKeywords || []
                };
            } else if (this.currentContentType === 'trending') {
                verificationData.trendingTopic = this.currentTopic;
            }
            
            console.log('📋 Blog verification data prepared:', {
                topic: verificationData.topic,
                contentType: verificationData.contentType,
                hasContent: !!verificationData.blogContent
            });
            
            // Trigger verification for blog content only
            await this.verificationManager.verifyContent(verificationData);
            
        } catch (error) {
            console.error('❌ Blog verification trigger failed:', error);
        }
    }

    // Trigger social media verification immediately after social media generation
    async triggerSocialMediaVerification(socialMediaResult) {
        try {
            console.log('🔍 Triggering social media posts verification...');
            
            // Check if verification is available
            const isAvailable = await this.verificationManager.checkVerificationStatus();
            if (!isAvailable) {
                console.log('⚠️ Social media verification is not available (Claude API not configured)');
                return;
            }
            
            // Extract market research content from social media result
            let marketResearchContent = '';
            if (socialMediaResult.research && socialMediaResult.research.content) {
                marketResearchContent = '# Market Research\n\n' + socialMediaResult.research.content + '\n\n';
            }
            
            // Create verification content from social media posts
            const socialMediaContent = this.formatSocialMediaForVerification(socialMediaResult);
            
            // Combine research and social media content for verification
            const fullContent = marketResearchContent + socialMediaContent;
            
            // Prepare verification data specifically for social media posts and research
            const verificationData = {
                blogContent: fullContent,
                topic: this.currentTopic || 'Unknown Topic',
                contentType: this.currentContentType || 'custom',
                imageUrls: [], // No images yet in social media generation
                isSpecificVerification: 'social_media_posts' // Flag to indicate this is specifically for social posts
            };
            
            // Add topic data for context
            if (this.currentContentType === 'custom') {
                verificationData.customTopicData = {
                    topic: this.currentTopic,
                    keyPoints: this.currentKeypoints || [],
                    keywords: this.currentKeywords || []
                };
            } else if (this.currentContentType === 'trending') {
                verificationData.trendingTopic = this.currentTopic;
            }
            
            console.log('📋 Social media posts verification data prepared:', {
                topic: verificationData.topic,
                contentType: verificationData.contentType,
                hasMarketResearch: !!marketResearchContent,
                socialPostsCount: socialMediaResult.posts?.length || 0,
                platforms: socialMediaResult.posts?.map(p => p.platform) || []
            });
            
            // Trigger verification specifically for social media posts and research
            await this.verificationManager.verifyContent(verificationData);
            
        } catch (error) {
            console.error('❌ Social media posts verification trigger failed:', error);
        }
    }

    // Format social media posts for verification
    formatSocialMediaForVerification(socialMediaResult) {
        if (!socialMediaResult.posts || socialMediaResult.posts.length === 0) {
            return '';
        }
        
        let content = '# Social Media Posts for Verification\n\n';
        content += `**Total Posts Generated**: ${socialMediaResult.posts.length}\n`;
        content += `**Platforms**: ${socialMediaResult.posts.map(p => p.platform).join(', ')}\n\n`;
        
        socialMediaResult.posts.forEach((post, index) => {
            content += `## Post ${index + 1}: ${post.platform.charAt(0).toUpperCase() + post.platform.slice(1)}\n\n`;
            content += `**Style**: ${post.style || 'Standard'}\n`;
            content += `**Character Count**: ${post.characterCount || post.content.length}\n\n`;
            content += `**Content**:\n${post.content}\n\n`;
            if (post.hashtags) {
                content += `**Hashtags**: ${post.hashtags}\n\n`;
            }
            content += '---\n\n';
        });
        
        return content;
    }

    // Trigger image verification immediately after image generation
    async triggerImageVerification(imageResult) {
        try {
            console.log('🔍 Triggering image verification...');
            
            // Check if verification is available
            const isAvailable = await this.verificationManager.checkVerificationStatus();
            if (!isAvailable) {
                console.log('⚠️ Image verification is not available (Claude API not configured)');
                return;
            }
            
            // Extract image URLs from the result
            const imageUrls = this.extractImageUrlsFromResult(imageResult);
            
            if (imageUrls.length === 0) {
                console.log('⚠️ No images found for verification');
                console.log('⚠️ Image result structure:', imageResult);
                return;
            }
            
            console.log('📋 Found images for verification:', imageUrls);
            
            // Prepare comprehensive content for verification including social media context
            let contentForVerification = this.currentBlogContent || '';
            
            // Include social media posts if available for better context
            if (this.currentSocialMediaContent && this.currentSocialMediaContent.posts) {
                const socialMediaContext = this.formatSocialMediaForVerification(this.currentSocialMediaContent);
                contentForVerification = contentForVerification + '\n\n' + socialMediaContext;
            }
            
            // Prepare verification data for images with full context
            const verificationData = {
                blogContent: contentForVerification,
                topic: this.currentTopic || 'Unknown Topic',
                contentType: this.currentContentType || 'custom',
                imageUrls: imageUrls,
                isSpecificVerification: this.currentSocialMediaContent ? 'social_media_images' : 'blog_images'
            };
            
            // Add topic data for context
            if (this.currentContentType === 'custom') {
                verificationData.customTopicData = {
                    topic: this.currentTopic,
                    keyPoints: this.currentKeypoints || [],
                    keywords: this.currentKeywords || []
                };
            } else if (this.currentContentType === 'trending') {
                verificationData.trendingTopic = this.currentTopic;
            }
            
            console.log('📋 Image verification data prepared:', {
                topic: verificationData.topic,
                contentType: verificationData.contentType,
                imageCount: imageUrls.length,
                verificationType: verificationData.isSpecificVerification,
                hasSocialContext: !!this.currentSocialMediaContent,
                hasBlogContent: !!this.currentBlogContent
            });
            
            // Trigger verification with updated images
            await this.verificationManager.verifyContent(verificationData);
            
        } catch (error) {
            console.error('❌ Image verification trigger failed:', error);
        }
    }

    // Extract image URLs from image generation result
    extractImageUrlsFromResult(imageResult) {
        const imageUrls = [];
        
        if (!imageResult) {
            return imageUrls;
        }
        
        console.log('🔍 Extracting images from result structure:', imageResult);
        
        try {
            // Extract blog image URLs
            if (imageResult.blog?.image?.generated) {
                console.log('📸 Found blog images:', imageResult.blog.image.generated);
                imageUrls.push(...imageResult.blog.image.generated);
            }
            
            // Extract social media image URLs
            if (imageResult.social?.images) {
                console.log('📱 Found social images:', imageResult.social.images);
                imageResult.social.images.forEach(socialImg => {
                    if (socialImg.image?.generated) {
                        console.log(`📱 Adding ${socialImg.platform} images:`, socialImg.image.generated);
                        imageUrls.push(...socialImg.image.generated);
                    }
                });
            }
            
            // Handle direct image structure (for single type generations)
            if (imageResult.image?.generated) {
                console.log('📸 Found direct image structure:', imageResult.image.generated);
                imageUrls.push(...imageResult.image.generated);
            }
            
            // Handle images array structure (alternative format)
            if (imageResult.images) {
                console.log('📸 Found images array:', imageResult.images);
                imageResult.images.forEach(img => {
                    if (img.image?.generated) {
                        console.log('📸 Adding image from array:', img.image.generated);
                        imageUrls.push(...img.image.generated);
                    } else if (img.generated) {
                        console.log('📸 Adding image direct generated:', img.generated);
                        imageUrls.push(...img.generated);
                    }
                });
            }
            
            console.log('📸 Total extracted image URLs:', imageUrls);
            
        } catch (error) {
            console.error('Error extracting image URLs from result:', error);
        }
        
        // Filter out empty URLs and duplicates
        const filteredUrls = [...new Set(imageUrls.filter(url => url && url.trim()))];
        console.log('📸 Filtered unique image URLs:', filteredUrls);
        return filteredUrls;
    }

    // Trigger comprehensive content verification after all generation is complete
    async triggerContentVerification() {
        try {
            console.log('🔍 Triggering comprehensive content verification...');
            
            // Check if verification is available
            const isAvailable = await this.verificationManager.checkVerificationStatus();
            if (!isAvailable) {
                console.log('⚠️ Content verification is not available (Claude API not configured)');
                return;
            }
            
            // Determine what content we have
            const hasBlogContent = this.currentBlogContent && this.currentBlogContent.trim();
            const hasSocialMediaContent = this.currentSocialMediaContent && this.currentSocialMediaContent.posts;
            const hasImages = this.currentImageData;
            
            // Build comprehensive content for verification
            let comprehensiveContent = '';
            
            if (hasBlogContent) {
                comprehensiveContent += this.currentBlogContent;
            }
            
            if (hasSocialMediaContent) {
                if (comprehensiveContent) comprehensiveContent += '\n\n';
                comprehensiveContent += this.formatSocialMediaForVerification(this.currentSocialMediaContent);
                
                // Include market research if available
                if (this.currentSocialMediaContent.research && this.currentSocialMediaContent.research.content) {
                    comprehensiveContent = this.currentSocialMediaContent.research.content + '\n\n' + comprehensiveContent;
                }
            }
            
            // Prepare verification data
            const verificationData = {
                blogContent: comprehensiveContent,
                topic: this.currentTopic || 'Unknown Topic',
                contentType: this.currentContentType || 'custom',
                imageUrls: this.extractImageUrls()
            };
            
            // Add custom topic data if applicable
            if (this.currentContentType === 'custom') {
                verificationData.customTopicData = {
                    topic: this.currentTopic,
                    keyPoints: this.currentKeypoints || [],
                    keywords: this.currentKeywords || []
                };
            } else if (this.currentContentType === 'trending') {
                verificationData.trendingTopic = this.currentTopic;
            }
            
            console.log('📋 Comprehensive verification data prepared:', {
                topic: verificationData.topic,
                contentType: verificationData.contentType,
                hasBlog: hasBlogContent,
                hasSocialMedia: hasSocialMediaContent,
                imageCount: verificationData.imageUrls?.length || 0,
                contentLength: comprehensiveContent.length
            });
            
            // Trigger comprehensive verification
            await this.verificationManager.verifyContent(verificationData);
            
        } catch (error) {
            console.error('❌ Comprehensive content verification trigger failed:', error);
        }
    }
    
    // Extract image URLs from current image data
    extractImageUrls() {
        const imageUrls = [];
        
        if (!this.currentImageData) {
            return imageUrls;
        }
        
        try {
            // Extract blog image URLs
            if (this.currentImageData.blog?.image?.generated) {
                imageUrls.push(...this.currentImageData.blog.image.generated);
            }
            
            // Extract social media image URLs
            if (this.currentImageData.social?.images) {
                this.currentImageData.social.images.forEach(socialImg => {
                    if (socialImg.image?.generated) {
                        imageUrls.push(...socialImg.image.generated);
                    }
                });
            }
            
            // Handle direct image structure (for single type generations)
            if (this.currentImageData.image?.generated) {
                imageUrls.push(...this.currentImageData.image.generated);
            }
            
            if (this.currentImageData.images) {
                this.currentImageData.images.forEach(img => {
                    if (img.image?.generated) {
                        imageUrls.push(...img.image.generated);
                    }
                });
            }
            
        } catch (error) {
            console.error('Error extracting image URLs:', error);
        }
        
        // Filter out empty URLs and duplicates
        return [...new Set(imageUrls.filter(url => url && url.trim()))];
    }

    addIndividualPostRegenerationListeners() {
        document.querySelectorAll('.regenerate-individual-post-btn').forEach(button => {
            button.addEventListener('click', (e) => {
                const platform = e.currentTarget.dataset.platform;
                const postData = JSON.parse(decodeURIComponent(e.currentTarget.dataset.postData));
                
                console.log('🔄 Individual post regeneration clicked:', platform, postData);
                
                // Show regeneration modal for individual post
                this.regenerationManager.showIndividualPostModal(platform, postData);
            });
        });
    }

    addSocialMediaEditListeners() {
        document.querySelectorAll('.edit-social-post-btn').forEach(button => {
            button.addEventListener('click', (e) => {
                const platform = e.currentTarget.dataset.platform;
                const postIndex = parseInt(e.currentTarget.dataset.postIndex);
                const postData = JSON.parse(decodeURIComponent(e.currentTarget.dataset.postData));
                
                console.log('✏️ Social media post edit clicked:', platform, postIndex, postData);
                
                // Start editing the social media post
                this.startEditingSocialPost(platform, postIndex, postData);
            });
        });
    }

    startEditingSocialPost(platform, postIndex, postData) {
        // Find the specific post element
        const postElement = document.querySelector(`.social-media-post[data-platform="${platform}"]:nth-child(${postIndex + 1})`);
        if (!postElement) {
            console.error('Post element not found for editing');
            return;
        }

        // Store original content for undo functionality
        if (!this.socialPostEditHistory) {
            this.socialPostEditHistory = {};
        }
        const editKey = `${platform}_${postIndex}`;
        this.socialPostEditHistory[editKey] = {
            originalContent: postData.content,
            originalHashtags: postData.hashtags,
            history: [{
                content: postData.content,
                hashtags: postData.hashtags,
                timestamp: Date.now()
            }],
            historyIndex: 0
        };

        // Replace the post content with an editable textarea
        const contentElement = postElement.querySelector('.post-content');
        const hashtagsElement = postElement.querySelector('.post-hashtags');
        const actionsElement = postElement.querySelector('.post-actions');

        // Store original content
        const originalContent = contentElement.innerHTML;
        const originalHashtags = hashtagsElement.innerHTML;

        // Platform-specific character limits
        const platformLimits = {
            'twitter': 200,
            'facebook': 500,
            'instagram': 400,
            'linkedin': 800
        };
        const maxChars = platformLimits[platform.toLowerCase()] || 500;

        // Create editor interface
        const editorHTML = `
            <div class="social-post-editor">
                <div class="editor-header">
                    <h4><i class="fas fa-edit"></i> Edit ${platform.charAt(0).toUpperCase() + platform.slice(1)} Post</h4>
                    <div class="editor-actions">
                        <button class="btn btn-sm btn-secondary undo-social-post" title="Undo">
                            <i class="fas fa-undo"></i>
                        </button>
                        <button class="btn btn-sm btn-secondary redo-social-post" title="Redo">
                            <i class="fas fa-redo"></i>
                        </button>
                    </div>
                </div>
                <div class="editor-content">
                    <label>Post Content:</label>
                    <textarea class="social-post-content-editor" rows="4" placeholder="Enter your post content...">${postData.content}</textarea>
                    <label>Hashtags:</label>
                    <input type="text" class="social-post-hashtags-editor" placeholder="Enter hashtags..." value="${postData.hashtags.replace(/<[^>]*>/g, '')}">
                    <div class="character-count">
                        <span class="current-count">${postData.content.length}</span> / <span class="max-count">${maxChars}</span> characters
                    </div>
                </div>
                <div class="editor-footer">
                    <button class="btn btn-sm btn-success save-social-post">
                        <i class="fas fa-save"></i> Save
                    </button>
                    <button class="btn btn-sm btn-secondary cancel-social-post">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                </div>
            </div>
        `;

        // Replace the content with editor
        contentElement.innerHTML = editorHTML;
        hashtagsElement.style.display = 'none';
        actionsElement.style.display = 'none';

        // Add event listeners for the editor
        this.addSocialPostEditorListeners(postElement, platform, postIndex, postData, originalContent, originalHashtags);
    }

    addSocialPostEditorListeners(postElement, platform, postIndex, postData, originalContent, originalHashtags) {
        const editKey = `${platform}_${postIndex}`;
        const contentEditor = postElement.querySelector('.social-post-content-editor');
        const hashtagsEditor = postElement.querySelector('.social-post-hashtags-editor');
        const currentCountSpan = postElement.querySelector('.current-count');
        const undoBtn = postElement.querySelector('.undo-social-post');
        const redoBtn = postElement.querySelector('.redo-social-post');
        const saveBtn = postElement.querySelector('.save-social-post');
        const cancelBtn = postElement.querySelector('.cancel-social-post');

        // Platform-specific character limits for validation
        const platformLimitsForValidation = {
            'twitter': 200,
            'facebook': 500,
            'instagram': 400,
            'linkedin': 800
        };
        const maxCharsForValidation = platformLimitsForValidation[platform.toLowerCase()] || 500;
        const warningThreshold = Math.floor(maxCharsForValidation * 0.9); // 90% of max

        // Character count update
        const updateCharacterCount = () => {
            const content = contentEditor.value;
            const hashtags = hashtagsEditor.value;
            const totalLength = content.length + (hashtags ? hashtags.length + 1 : 0); // +1 for space
            currentCountSpan.textContent = totalLength;
            
            // Change color based on platform-specific character limit
            if (totalLength > maxCharsForValidation) {
                currentCountSpan.style.color = '#e53e3e'; // Red - over limit
            } else if (totalLength > warningThreshold) {
                currentCountSpan.style.color = '#f6ad55'; // Orange - near limit
            } else {
                currentCountSpan.style.color = '#38a169'; // Green - good
            }
        };

        // Update character count on input
        contentEditor.addEventListener('input', updateCharacterCount);
        hashtagsEditor.addEventListener('input', updateCharacterCount);

        // Save functionality
        saveBtn.addEventListener('click', () => {
            const newContent = contentEditor.value.trim();
            const newHashtags = hashtagsEditor.value.trim();
            
            if (!newContent) {
                this.showNotification('Post content cannot be empty', 'error');
                return;
            }

            // Update the post data
            const updatedPostData = {
                ...postData,
                content: newContent,
                hashtags: newHashtags,
                characterCount: newContent.length + (newHashtags ? newHashtags.length + 1 : 0)
            };

            // Update the current social media content
            if (this.currentSocialMediaContent && this.currentSocialMediaContent.posts) {
                this.currentSocialMediaContent.posts[postIndex] = updatedPostData;
            }

            // Restore the original display
            this.exitSocialPostEditor(postElement, platform, postIndex, updatedPostData);
            
            this.showNotification(`✅ ${platform.charAt(0).toUpperCase() + platform.slice(1)} post updated successfully!`, 'success');
        });

        // Cancel functionality
        cancelBtn.addEventListener('click', () => {
            this.exitSocialPostEditor(postElement, platform, postIndex, postData);
        });

        // Undo functionality
        undoBtn.addEventListener('click', () => {
            const history = this.socialPostEditHistory[editKey];
            if (history && history.historyIndex > 0) {
                history.historyIndex--;
                const historyItem = history.history[history.historyIndex];
                contentEditor.value = historyItem.content;
                hashtagsEditor.value = historyItem.hashtags.replace(/<[^>]*>/g, '');
                updateCharacterCount();
                this.updateUndoRedoButtons(undoBtn, redoBtn, history);
            }
        });

        // Redo functionality
        redoBtn.addEventListener('click', () => {
            const history = this.socialPostEditHistory[editKey];
            if (history && history.historyIndex < history.history.length - 1) {
                history.historyIndex++;
                const historyItem = history.history[history.historyIndex];
                contentEditor.value = historyItem.content;
                hashtagsEditor.value = historyItem.hashtags.replace(/<[^>]*>/g, '');
                updateCharacterCount();
                this.updateUndoRedoButtons(undoBtn, redoBtn, history);
            }
        });

        // Auto-save to history on significant changes
        let saveTimeout;
        const saveToHistory = () => {
            clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                const currentContent = contentEditor.value;
                const currentHashtags = hashtagsEditor.value;
                
                // Only save if content has actually changed
                const history = this.socialPostEditHistory[editKey];
                const lastHistoryItem = history.history[history.history.length - 1];
                
                if (lastHistoryItem.content !== currentContent || lastHistoryItem.hashtags !== currentHashtags) {
                    // Remove any future history if we're not at the end
                    history.history = history.history.slice(0, history.historyIndex + 1);
                    
                    // Add new history item
                    history.history.push({
                        content: currentContent,
                        hashtags: currentHashtags,
                        timestamp: Date.now()
                    });
                    
                    history.historyIndex = history.history.length - 1;
                    
                    // Limit history to 20 items
                    if (history.history.length > 20) {
                        history.history.shift();
                        history.historyIndex--;
                    }
                    
                    this.updateUndoRedoButtons(undoBtn, redoBtn, history);
                }
            }, 1000); // Save after 1 second of inactivity
        };

        contentEditor.addEventListener('input', saveToHistory);
        hashtagsEditor.addEventListener('input', saveToHistory);

        // Initialize undo/redo button states
        this.updateUndoRedoButtons(undoBtn, redoBtn, this.socialPostEditHistory[editKey]);
    }

    updateUndoRedoButtons(undoBtn, redoBtn, history) {
        if (!history) return;
        
        undoBtn.disabled = history.historyIndex <= 0;
        redoBtn.disabled = history.historyIndex >= history.history.length - 1;
        
        undoBtn.style.opacity = undoBtn.disabled ? '0.5' : '1';
        redoBtn.style.opacity = redoBtn.disabled ? '0.5' : '1';
    }

    exitSocialPostEditor(postElement, platform, postIndex, postData) {
        const contentElement = postElement.querySelector('.post-content');
        const hashtagsElement = postElement.querySelector('.post-hashtags');
        const actionsElement = postElement.querySelector('.post-actions');

        // Restore original display
        contentElement.innerHTML = postData.content.replace(/\n/g, '<br>');
        hashtagsElement.innerHTML = postData.hashtags;
        hashtagsElement.style.display = 'block';
        actionsElement.style.display = 'block';

        // Update the post data attributes for the buttons
        const editBtn = actionsElement.querySelector('.edit-social-post-btn');
        const regenerateBtn = actionsElement.querySelector('.regenerate-individual-post-btn');
        const copyBtn = actionsElement.querySelector('.copy-post');
        
        if (editBtn) {
            editBtn.dataset.postData = encodeURIComponent(JSON.stringify(postData));
        }
        if (regenerateBtn) {
            regenerateBtn.dataset.postData = encodeURIComponent(JSON.stringify(postData));
        }
        if (copyBtn) {
            copyBtn.dataset.content = encodeURIComponent(postData.content + '\n\n' + postData.hashtags);
        }

        // Update character count in meta
        const metaElement = postElement.querySelector('.post-length');
        if (metaElement) {
            metaElement.textContent = `${postData.characterCount} chars`;
        }
    }

    needsPollingForCompletion(imageResult) {
        // Check if there are task_ids but no generated images yet
        try {
            if (!imageResult) return false;
            
            // Check blog image
            if (imageResult.image && imageResult.image.task_id && (!imageResult.image.generated || imageResult.image.generated.length === 0)) {
                console.log('🔍 Blog image has task_id but no generated images, needs polling');
                return true;
            }
            
            // Check social images
            if (imageResult.images) {
                for (const img of imageResult.images) {
                    if (img.image && img.image.task_id && (!img.image.generated || img.image.generated.length === 0)) {
                        console.log('🔍 Social image has task_id but no generated images, needs polling');
                        return true;
                    }
                }
            }
            
            return false;
        } catch (error) {
            console.error('Error checking polling requirements:', error);
            return false;
        }
    }

    async pollForAllImageCompletion(imageResult) {
        console.log('🔄 Polling for all image completion...');
        let updatedResult = { ...imageResult };
        
        try {
            // Poll for blog image if needed
            if (updatedResult.image && updatedResult.image.task_id && (!updatedResult.image.generated || updatedResult.image.generated.length === 0)) {
                console.log('🔄 Polling for blog image completion:', updatedResult.image.task_id);
                const blogStatus = await this.apiClient.checkImageTaskStatus(updatedResult.image.task_id);
                
                if (blogStatus && blogStatus.status === 'COMPLETED') {
                    updatedResult.image = {
                        ...updatedResult.image,
                        generated: blogStatus.generated,
                        success: true,
                        status: 'COMPLETED'
                    };
                    console.log('✅ Blog image polling completed');
                }
            }
            
            // Poll for social images if needed
            if (updatedResult.images) {
                for (let i = 0; i < updatedResult.images.length; i++) {
                    const img = updatedResult.images[i];
                    if (img.image && img.image.task_id && (!img.image.generated || img.image.generated.length === 0)) {
                        console.log(`🔄 Polling for social image completion (${img.platform}):`, img.image.task_id);
                        const socialStatus = await this.apiClient.checkImageTaskStatus(img.image.task_id);
                        
                        if (socialStatus && socialStatus.status === 'COMPLETED') {
                            updatedResult.images[i].image = {
                                ...img.image,
                                generated: socialStatus.generated,
                                success: true,
                                status: 'COMPLETED'
                            };
                            console.log(`✅ Social image polling completed for ${img.platform}`);
                        }
                    }
                }
            }
            
            return updatedResult;
        } catch (error) {
            console.error('Error during image polling:', error);
            return imageResult; // Return original if polling fails
        }
    }

    startBackgroundImagePolling() {
        // Prevent multiple polling instances
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
        }
        
        this.pollingInterval = setInterval(async () => {
            try {
                await this.checkAndUpdatePendingImages();
            } catch (error) {
                console.error('Background polling error:', error);
            }
        }, 15000); // Check every 15 seconds
        
        console.log('🔄 Started background image polling');
    }

    async checkAndUpdatePendingImages() {
        // Find all images with task_ids but no generated images
        const placeholders = document.querySelectorAll('.image-placeholder[data-task-id]');
        const emptyImages = document.querySelectorAll('.image-preview img[src=""]');
        
        if (placeholders.length === 0 && emptyImages.length === 0) {
            // No pending images, stop polling
            if (this.pollingInterval) {
                clearInterval(this.pollingInterval);
                this.pollingInterval = null;
                console.log('🛑 Stopped background polling - no pending images');
            }
            return;
        }
        
        console.log(`🔍 Checking ${placeholders.length + emptyImages.length} pending images...`);
        
        // Check if current image data has pending tasks
        if (this.currentImageData) {
            let updated = false;
            
            // Check blog image
            if (this.currentImageData.image && this.currentImageData.image.task_id && (!this.currentImageData.image.generated || this.currentImageData.image.generated.length === 0)) {
                try {
                    const status = await this.apiClient.checkImageTaskStatus(this.currentImageData.image.task_id);
                    if (status && status.status === 'COMPLETED' && status.generated) {
                        console.log('✅ Blog image completed during background polling');
                        this.currentImageData.image.generated = status.generated;
                        this.currentImageData.image.success = true;
                        
                        // Find and update blog image placeholder or empty image
                        const blogPlaceholder = document.querySelector('.image-placeholder[data-platform="blog"]');
                        if (blogPlaceholder) {
                            // Replace placeholder with image
                            const imagePreview = blogPlaceholder.querySelector('.image-preview');
                            const img = imagePreview.querySelector('img');
                            img.src = status.generated[0];
                            imagePreview.style.display = 'block';
                            blogPlaceholder.style.display = 'none';
                            
                            // Update view and copy buttons
                            const blogSection = blogPlaceholder.closest('.blog-image-section') || document.querySelector('.blog-image-section');
                            if (blogSection) {
                                const viewLink = blogSection.querySelector('a[target="_blank"]');
                                if (viewLink) {
                                    viewLink.href = status.generated[0];
                                }
                                const copyBtn = blogSection.querySelector('.copy-image-url');
                                if (copyBtn) {
                                    copyBtn.dataset.url = status.generated[0];
                                }
                            }
                            console.log('✅ Blog placeholder replaced with image');
                        } else {
                            // Update existing image
                            const blogImg = document.querySelector('.blog-image-section .image-preview img');
                            if (blogImg) {
                                blogImg.src = status.generated[0];
                                blogImg.onload = () => {
                                    blogImg.style.border = '2px solid #48bb78';
                                    blogImg.classList.add('loaded');
                                };
                                
                                // Update view and copy buttons for the new image URL
                                const blogSection = document.querySelector('.blog-image-section');
                                if (blogSection) {
                                    // Update view link
                                    const viewLink = blogSection.querySelector('a[target="_blank"]');
                                    if (viewLink) {
                                        viewLink.href = status.generated[0];
                                        console.log('✅ Blog view link updated to:', status.generated[0]);
                                    }
                                    
                                    // Update copy button
                                    const copyBtn = blogSection.querySelector('.copy-image-url');
                                    if (copyBtn) {
                                        copyBtn.dataset.url = status.generated[0];
                                        console.log('✅ Blog copy button updated');
                                    }
                                }
                                console.log('✅ Blog image updated');
                            }
                        }
                        updated = true;
                    }
                } catch (error) {
                    console.error('Error checking blog image status:', error);
                }
            }
            
            // Check social images
            if (this.currentImageData.images) {
                for (let i = 0; i < this.currentImageData.images.length; i++) {
                    const img = this.currentImageData.images[i];
                    if (img.image && img.image.task_id && (!img.image.generated || img.image.generated.length === 0)) {
                        try {
                            const status = await this.apiClient.checkImageTaskStatus(img.image.task_id);
                            if (status && status.status === 'COMPLETED' && status.generated) {
                                console.log(`✅ Social image completed during background polling: ${img.platform}`);
                                this.currentImageData.images[i].image.generated = status.generated;
                                this.currentImageData.images[i].image.success = true;
                                
                                                        // Find and update social image placeholder or empty image
                        const socialPlaceholder = document.querySelector(`.image-placeholder[data-platform="${img.platform}"]`);
                        if (socialPlaceholder) {
                            // Replace placeholder with image
                            const imagePreview = socialPlaceholder.querySelector('.image-preview');
                            const imgEl = imagePreview.querySelector('img');
                            imgEl.src = status.generated[0];
                            
                            // Show the image and hide placeholder
                            imagePreview.style.display = 'block';
                            socialPlaceholder.querySelector('i.fas.fa-clock').style.display = 'none';
                            socialPlaceholder.querySelector('p').style.display = 'none';
                            socialPlaceholder.querySelector('small').style.display = 'none';
                            
                            // Update view and copy buttons
                            const socialSection = socialPlaceholder.closest('.social-image-item') || document.querySelector(`[data-platform="${img.platform}"]`);
                            if (socialSection) {
                                const viewLink = socialSection.querySelector('a[target="_blank"]');
                                if (viewLink) {
                                    viewLink.href = status.generated[0];
                                }
                                const copyBtn = socialSection.querySelector('.copy-image-url');
                                if (copyBtn) {
                                    copyBtn.dataset.url = status.generated[0];
                                }
                            }
                            console.log(`✅ ${img.platform} placeholder replaced with image`);
                        } else {
                                                            // Update existing image using multiple selectors
                            const socialImg = document.querySelector(`[data-platform="${img.platform}"] .image-preview img`) || 
                                              document.querySelector(`.social-image-item[data-platform="${img.platform}"] img`);
                            if (socialImg) {
                                socialImg.src = status.generated[0];
                                socialImg.onload = () => {
                                    socialImg.style.border = '2px solid #48bb78';
                                    socialImg.classList.add('loaded');
                                };
                                
                                // Update view and copy buttons for the new image URL
                                const socialSection = document.querySelector(`[data-platform="${img.platform}"]`);
                                if (socialSection) {
                                    // Update view link
                                    const viewLink = socialSection.querySelector('a[target="_blank"]');
                                    if (viewLink) {
                                        viewLink.href = status.generated[0];
                                        console.log(`✅ ${img.platform} view link updated to:`, status.generated[0]);
                                    }
                                    
                                    // Update copy button
                                    const copyBtn = socialSection.querySelector('.copy-image-url');
                                    if (copyBtn) {
                                        copyBtn.dataset.url = status.generated[0];
                                        console.log(`✅ ${img.platform} copy button updated`);
                                    }
                                }
                                console.log(`✅ ${img.platform} image updated`);
                            }
                        }
                                updated = true;
                            }
                        } catch (error) {
                            console.error(`Error checking social image status for ${img.platform}:`, error);
                        }
                    }
                }
            }
            
            if (updated) {
                console.log('🔄 Updated pending images in background');
            }
        }
    }

    showImageLoadingStatus(isLoading, type, platforms = []) {
        // Create or update image loading section
        let loadingSection = document.getElementById('imageLoadingStatus');
        
        if (!loadingSection) {
            loadingSection = document.createElement('div');
            loadingSection.id = 'imageLoadingStatus';
            loadingSection.className = 'image-loading-status';
            
            // Insert after blog content or at the start of main content
            const blogOutput = document.getElementById('blogOutput');
            const mainContent = document.querySelector('.main-content');
            
            if (blogOutput) {
                blogOutput.parentNode.insertBefore(loadingSection, blogOutput.nextSibling);
            } else if (mainContent) {
                mainContent.appendChild(loadingSection);
            } else {
                document.body.appendChild(loadingSection);
            }
        }
        
        if (isLoading) {
            const platformText = platforms.length > 0 ? ` for ${platforms.join(', ')}` : '';
            loadingSection.innerHTML = `
                <div class="loading-indicator">
                    <div class="spinner"></div>
                    <p>Generating ${type} images${platformText}...</p>
                    <small>This may take 30-60 seconds</small>
                </div>
            `;
            loadingSection.style.display = 'block';
        } else {
            loadingSection.style.display = 'none';
        }
    }

    // Helper method to get selected content types
    getSelectedContentTypes() {
        return this.selectedContentTypes || [];
    }

    // Social Media Publishing Methods
    showSocialMediaPublishingOptions() {
        console.log('🚀 showSocialMediaPublishingOptions called');
        
        // Show if social media or blog content types are selected
        const contentTypes = this.getSelectedContentTypes();
        console.log('🔍 Selected content types:', contentTypes);
        
        if (!contentTypes.includes('social') && !contentTypes.includes('both') && !contentTypes.includes('blog')) {
            console.log('❌ No relevant content types selected, skipping publishing options');
            console.log('🔍 Available content types:', contentTypes);
            console.log('🔍 Looking for: social, both, or blog');
            return;
        }
        
        console.log('✅ Relevant content types found, proceeding with publishing options');

        let publishSection = document.getElementById('socialMediaPublishingSection');
        
        if (!publishSection) {
            publishSection = document.createElement('div');
            publishSection.id = 'socialMediaPublishingSection';
            publishSection.className = 'social-media-publishing-section';
            
            // Insert after generated templates
            const templatesSection = document.getElementById('generatedTemplates');
            if (templatesSection) {
                templatesSection.parentNode.insertBefore(publishSection, templatesSection.nextSibling);
            } else {
                document.body.appendChild(publishSection);
            }
        }

        const platformImages = this.getPlatformSpecificImages();
        const availablePlatforms = Object.keys(platformImages);

        console.log('🔍 Platform images found:', platformImages);
        console.log('🔍 Available platforms:', availablePlatforms);
        console.log('🔍 Full currentTemplateData structure:', JSON.stringify(this.currentTemplateData, null, 2));

        if (availablePlatforms.length === 0) {
            console.warn('❌ No platform images available for social media publishing');
            console.log('🔍 This might be because:');
            console.log('  - Templates were not generated successfully');
            console.log('  - Data structure is different than expected');
            console.log('  - currentTemplateData is not set properly');
            console.log('🔍 Let me try to show publishing options anyway for debugging...');
            
            // For debugging, let's try to show the publishing section even without platform images
            const hasBlogContent = contentTypes.includes('blog') || contentTypes.includes('both');
            if (hasBlogContent) {
                console.log('🔍 Showing WordPress publishing section for debugging...');
                this.showWordPressPublishingSection(contentTypes);
            }
            
            // Also try to show social media publishing with empty platform data for debugging
            const hasSocialContent = contentTypes.includes('social') || contentTypes.includes('both');
            if (hasSocialContent) {
                console.log('🔍 Showing social media publishing section with empty platform data for debugging...');
                this.showSocialMediaPublishingSectionWithEmptyData(contentTypes);
            }
            return;
        }

        const hasBlogContent = contentTypes.includes('blog') || contentTypes.includes('both');
        const hasSocialContent = contentTypes.includes('social') || contentTypes.includes('both');

        let content = `
            <div class="social-media-header">
                <h2><i class="fas fa-share-alt"></i> Publish Content</h2>
                <p>Your content is ready! Choose where to publish.</p>
            </div>
        `;

        // WordPress Publishing Section
        if (hasBlogContent) {
            const blogImageUrl = this.getBlogImageUrl();
            content += `
                <div class="wordpress-publishing-section">
                    <h3><i class="fab fa-wordpress"></i> WordPress Blog</h3>
                    <div class="wordpress-post">
                        <div class="wordpress-preview">
                            ${blogImageUrl ? `<img src="${blogImageUrl}" alt="Blog featured image" class="wordpress-image" />` : ''}
                            <div class="wordpress-content">
                                <div class="wordpress-title">${this.currentTopic || 'Blog Post'}</div>
                                <div class="wordpress-excerpt">${this.getBlogExcerpt()}</div>
                            </div>
                        </div>
                        
                        <div class="wordpress-actions">
                            <div class="publish-options">
                                <label class="publish-option">
                                    <input type="radio" name="wordpressStatus" value="draft" checked>
                                    <span class="option-label">
                                        <i class="fas fa-save"></i> Save as Draft
                                    </span>
                                </label>
                                <label class="publish-option">
                                    <input type="radio" name="wordpressStatus" value="publish">
                                    <span class="option-label">
                                        <i class="fas fa-globe"></i> Publish Live
                                    </span>
                                </label>
                            </div>
                            
                            <button class="btn btn-primary btn-publish-wordpress">
                                <i class="fab fa-wordpress"></i> Publish to WordPress
                            </button>
                            <div class="wordpress-status" id="wordpressStatus" style="display: none;"></div>
                        </div>
                    </div>
                </div>
            `;
        }

        // Social Media Publishing Section
        if (hasSocialContent && availablePlatforms.length > 0) {
            content += `
                <div class="social-platforms-section">
                    <h3><i class="fas fa-share-alt"></i> Social Media Platforms</h3>
                    <div class="platform-posts">
                        ${availablePlatforms.map(platform => `
                            <div class="platform-post" data-platform="${platform}">
                                <div class="platform-header">
                                    <i class="fab fa-${platform}"></i>
                                    <span>${this.getPlatformDisplayName(platform)}</span>
                                </div>
                                
                                <div class="platform-preview">
                                    <img src="${platformImages[platform]}" alt="${platform} template" class="platform-image" />
                                    <div class="platform-content">
                                        <div class="platform-text">
                                            ${this.getSocialPostContent(platform)}
                                        </div>
                                        <div class="platform-hashtags">
                                            ${this.generatePlatformHashtags(platform).map(tag => `<span class="hashtag">${tag}</span>`).join('')}
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="platform-actions">
                                    <button class="btn btn-primary btn-post-platform" data-platform="${platform}">
                                        <i class="fab fa-${platform}"></i> Post to ${this.getPlatformDisplayName(platform)}
                                    </button>
                                    <div class="platform-status" id="status-${platform}" style="display: none;"></div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                    
                    <div class="bulk-actions">
                        <button class="btn btn-success btn-large" id="publishAllPlatforms">
                            <i class="fas fa-rocket"></i> Publish to All Social Platforms
                        </button>
                        <div class="bulk-posting-status" id="bulkStatus" style="display: none;"></div>
                    </div>
                </div>
            `;
        }

        publishSection.innerHTML = content;

        publishSection.style.display = 'block';
        publishSection.scrollIntoView({ behavior: 'smooth' });
        
        this.addSocialMediaEventListeners();
    }

    // Helper method to show WordPress publishing section for debugging
    showWordPressPublishingSection(contentTypes) {
        let publishSection = document.getElementById('socialMediaPublishingSection');
        
        if (!publishSection) {
            publishSection = document.createElement('div');
            publishSection.id = 'socialMediaPublishingSection';
            publishSection.className = 'social-media-publishing-section';
            
            // Insert after generated templates
            const templatesSection = document.getElementById('generatedTemplates');
            if (templatesSection) {
                templatesSection.parentNode.insertBefore(publishSection, templatesSection.nextSibling);
            } else {
                document.body.appendChild(publishSection);
            }
        }

        const hasBlogContent = contentTypes.includes('blog') || contentTypes.includes('both');
        
        if (hasBlogContent) {
            const blogImageUrl = this.getBlogImageUrl();
            const content = `
                <div class="social-media-header">
                    <h2><i class="fas fa-share-alt"></i> Publish Content</h2>
                    <p>Your content is ready! Choose where to publish.</p>
                </div>
                
                <div class="wordpress-publishing-section">
                    <h3><i class="fab fa-wordpress"></i> WordPress Blog</h3>
                    <div class="wordpress-post">
                        <div class="wordpress-preview">
                            ${blogImageUrl ? `<img src="${blogImageUrl}" alt="Blog featured image" class="wordpress-image" />` : ''}
                            <div class="wordpress-content">
                                <div class="wordpress-title">${this.currentTopic || 'Blog Post'}</div>
                                <div class="wordpress-excerpt">${this.getBlogExcerpt()}</div>
                            </div>
                        </div>
                        
                        <div class="wordpress-actions">
                            <div class="publish-options">
                                <label class="publish-option">
                                    <input type="radio" name="wordpressStatus" value="draft" checked>
                                    <span class="option-label">
                                        <i class="fas fa-save"></i> Save as Draft
                                    </span>
                                </label>
                                <label class="publish-option">
                                    <input type="radio" name="wordpressStatus" value="publish">
                                    <span class="option-label">
                                        <i class="fas fa-globe"></i> Publish Live
                                    </span>
                                </label>
                            </div>
                            
                            <button class="btn btn-primary btn-publish-wordpress">
                                <i class="fab fa-wordpress"></i> Publish to WordPress
                            </button>
                            <div class="wordpress-status" id="wordpressStatus" style="display: none;"></div>
                        </div>
                    </div>
                </div>
            `;
            
            publishSection.innerHTML = content;
            publishSection.style.display = 'block';
            publishSection.scrollIntoView({ behavior: 'smooth' });
            
            this.addSocialMediaEventListeners();
        }
    }

    // Helper method to show social media publishing section with empty data for debugging
    showSocialMediaPublishingSectionWithEmptyData(contentTypes) {
        let publishSection = document.getElementById('socialMediaPublishingSection');
        
        if (!publishSection) {
            publishSection = document.createElement('div');
            publishSection.id = 'socialMediaPublishingSection';
            publishSection.className = 'social-media-publishing-section';
            
            // Insert after generated templates
            const templatesSection = document.getElementById('generatedTemplates');
            if (templatesSection) {
                templatesSection.parentNode.insertBefore(publishSection, templatesSection.nextSibling);
            } else {
                document.body.appendChild(publishSection);
            }
        }

        const hasSocialContent = contentTypes.includes('social') || contentTypes.includes('both');
        
        if (hasSocialContent) {
            const content = `
                <div class="social-media-header">
                    <h2><i class="fas fa-share-alt"></i> Publish Content</h2>
                    <p>Your content is ready! Choose where to publish.</p>
                </div>
                
                <div class="social-platforms-section">
                    <h3><i class="fas fa-share-alt"></i> Social Media Platforms</h3>
                    <div class="platform-posts">
                        <div class="platform-post" data-platform="facebook">
                            <div class="platform-header">
                                <i class="fab fa-facebook"></i>
                                <span>Facebook</span>
                            </div>
                            
                            <div class="platform-preview">
                                <div class="platform-content">
                                    <div class="platform-text">
                                        <p>⚠️ No template image available for Facebook</p>
                                        <p>This is a debugging view. The template generation may have failed.</p>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="platform-actions">
                                <button class="btn btn-primary btn-post-platform" data-platform="facebook" disabled>
                                    <i class="fab fa-facebook"></i> Post to Facebook
                                </button>
                                <div class="platform-status" id="status-facebook" style="display: none;"></div>
                            </div>
                        </div>
                        
                        <div class="platform-post" data-platform="instagram">
                            <div class="platform-header">
                                <i class="fab fa-instagram"></i>
                                <span>Instagram</span>
                            </div>
                            
                            <div class="platform-preview">
                                <div class="platform-content">
                                    <div class="platform-text">
                                        <p>⚠️ No template image available for Instagram</p>
                                        <p>This is a debugging view. The template generation may have failed.</p>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="platform-actions">
                                <button class="btn btn-primary btn-post-platform" data-platform="instagram" disabled>
                                    <i class="fab fa-instagram"></i> Post to Instagram
                                </button>
                                <div class="platform-status" id="status-instagram" style="display: none;"></div>
                            </div>
                        </div>
                    </div>
                    
                    <div class="bulk-actions">
                        <button class="btn btn-success btn-large" id="publishAllPlatforms" disabled>
                            <i class="fas fa-rocket"></i> Publish to All Social Platforms
                        </button>
                        <div class="bulk-posting-status" id="bulkStatus" style="display: none;"></div>
                    </div>
                </div>
            `;
            
            publishSection.innerHTML = content;
            publishSection.style.display = 'block';
            publishSection.scrollIntoView({ behavior: 'smooth' });
            
            this.addSocialMediaEventListeners();
        }
    }

    getPlatformSpecificImages() {
        console.log('🔍 Getting platform-specific images from currentTemplateData:', this.currentTemplateData);
        
        const platformImages = {};
        
        if (!this.currentTemplateData) {
            console.warn('⚠️ No template data found');
            return platformImages;
        }

        // Handle uploaded images - these are data URLs from manually uploaded images
        if (this.currentTemplateData.uploaded === true) {
            console.log('📤 Getting platform images from uploaded images');
            
            // First, try to get images from socialTemplates structure
            if (this.currentTemplateData.socialTemplates && this.currentTemplateData.socialTemplates.templates) {
                this.currentTemplateData.socialTemplates.templates.forEach(template => {
                    if (template.success && template.imageUrl) {
                        platformImages[template.platform] = template.imageUrl;
                        console.log(`📤 Found uploaded ${template.platform} image`);
                    }
                });
            }
            
            // If no social templates but have blog image, use it for all selected platforms
            if (Object.keys(platformImages).length === 0 && this.currentTemplateData.blogTemplate) {
                const selectedPlatforms = this.selectedPlatforms || [];
                selectedPlatforms.forEach(platform => {
                    platformImages[platform] = this.currentTemplateData.blogTemplate.imageUrl;
                    console.log(`📤 Using blog image for ${platform}`);
                });
            }
            
            console.log('📤 Platform images from uploaded:', platformImages);
            return platformImages;
        }

        // Check different possible data structures (for BannerBear generated templates)
        let socialTemplates = null;
        
        if (this.currentTemplateData.socialTemplates) {
            socialTemplates = this.currentTemplateData.socialTemplates;
        } else if (this.currentTemplateData.social) {
            socialTemplates = this.currentTemplateData.social;
        } else if (this.currentTemplateData.templates) {
            socialTemplates = this.currentTemplateData.templates;
        }

        if (!socialTemplates) {
            console.warn('⚠️ No social template data found in any expected structure');
            console.log('🔍 Available keys in currentTemplateData:', Object.keys(this.currentTemplateData));
            return platformImages;
        }

        console.log('🔍 Found social templates:', socialTemplates);

        // Extract image URLs from BannerBear template results
        if (socialTemplates.templates && Array.isArray(socialTemplates.templates)) {
            socialTemplates.templates.forEach(templateItem => {
                if (templateItem.success && templateItem.imageUrl) {
                    platformImages[templateItem.platform] = templateItem.imageUrl;
                    console.log(`✅ Found ${templateItem.platform} image URL:`, templateItem.imageUrl);
                }
            });
        } else if (Array.isArray(socialTemplates)) {
            // Handle case where socialTemplates is directly an array
            socialTemplates.forEach(templateItem => {
                if (templateItem.success && templateItem.imageUrl) {
                    platformImages[templateItem.platform] = templateItem.imageUrl;
                    console.log(`✅ Found ${templateItem.platform} image URL:`, templateItem.imageUrl);
                }
            });
        } else {
            // Handle case where socialTemplates is an object with platform keys
            Object.entries(socialTemplates).forEach(([platform, templateData]) => {
                if (templateData && templateData.imageUrl) {
                    platformImages[platform] = templateData.imageUrl;
                    console.log(`✅ Found ${platform} image URL:`, templateData.imageUrl);
                } else if (templateData && templateData.image_url) {
                    platformImages[platform] = templateData.image_url;
                    console.log(`✅ Found ${platform} image URL:`, templateData.image_url);
                }
            });
        }

        // Also check for direct template results in the root structure
        if (this.currentTemplateData.socialTemplates && this.currentTemplateData.socialTemplates.templates) {
            this.currentTemplateData.socialTemplates.templates.forEach(templateItem => {
                if (templateItem.success && templateItem.imageUrl) {
                    platformImages[templateItem.platform] = templateItem.imageUrl;
                    console.log(`✅ Found ${templateItem.platform} image URL from direct structure:`, templateItem.imageUrl);
                }
            });
        }

        console.log('🔍 Final platform images mapping:', platformImages);
        return platformImages;
    }

    getSocialPostContent(platform) {
        // Get the social media content for this platform
        if (this.currentSocialMediaContent && this.currentSocialMediaContent.posts) {
            const post = this.currentSocialMediaContent.posts.find(p => p.platform === platform);
            if (post) {
                return post.content || '';
            }
        }
        
        // Fallback to topic-based content
        return this.currentTopic ? `Check out this amazing content about ${this.currentTopic}!` : 'Amazing content coming your way!';
    }

    // ============================================================
    // Update Social Media Captions from Image Analysis
    // Called after hybrid AI generates new captions from uploaded image
    // ============================================================
    updateSocialMediaCaptions(newCaptions) {
        console.log('📝 Updating social media captions with image-based content...');
        
        // Initialize social media content if it doesn't exist
        if (!this.currentSocialMediaContent) {
            this.currentSocialMediaContent = {
                posts: [],
                summary: { totalPosts: 0 }
            };
        }
        
        if (!this.currentSocialMediaContent.posts) {
            this.currentSocialMediaContent.posts = [];
        }
        
        // Update or add captions for each platform
        for (const [platform, captionData] of Object.entries(newCaptions)) {
            const existingPostIndex = this.currentSocialMediaContent.posts.findIndex(
                p => p.platform === platform
            );
            
            const newPost = {
                platform: platform,
                content: captionData.content || '',
                hashtags: captionData.hashtags || '',
                style: 'Image-based caption',
                generatedFromImage: true
            };
            
            if (existingPostIndex >= 0) {
                // Update existing post
                console.log(`   📱 Updating ${platform} caption (was ${this.currentSocialMediaContent.posts[existingPostIndex].content?.length || 0} chars, now ${newPost.content.length} chars)`);
                this.currentSocialMediaContent.posts[existingPostIndex] = {
                    ...this.currentSocialMediaContent.posts[existingPostIndex],
                    ...newPost
                };
            } else {
                // Add new post
                console.log(`   📱 Adding new ${platform} caption (${newPost.content.length} chars)`);
                this.currentSocialMediaContent.posts.push(newPost);
            }
        }
        
        // Update summary
        this.currentSocialMediaContent.summary = {
            totalPosts: this.currentSocialMediaContent.posts.length,
            updatedFromImage: true,
            updatedAt: new Date().toISOString()
        };
        
        console.log('✅ Social media captions updated:', {
            totalPosts: this.currentSocialMediaContent.posts.length,
            platforms: this.currentSocialMediaContent.posts.map(p => p.platform)
        });
        
        // Refresh social media display if it's currently visible
        this.refreshSocialMediaDisplay();
    }

    // ============================================================
    // Refresh Social Media Display
    // Updates the UI to show new captions after image analysis
    // ============================================================
    refreshSocialMediaDisplay() {
        // Check if social media output section exists
        const socialOutput = document.getElementById('socialMediaOutput');
        if (!socialOutput) {
            console.log('ℹ️ Social media output section not visible, skipping UI refresh');
            return;
        }
        
        // Update each platform's content display
        if (this.currentSocialMediaContent && this.currentSocialMediaContent.posts) {
            for (const post of this.currentSocialMediaContent.posts) {
                // Update content text
                const contentElement = socialOutput.querySelector(`[data-platform="${post.platform}"] .post-content`);
                if (contentElement) {
                    contentElement.textContent = post.content;
                }
                
                // Update hashtags
                const hashtagsElement = socialOutput.querySelector(`[data-platform="${post.platform}"] .post-hashtags`);
                if (hashtagsElement) {
                    hashtagsElement.textContent = post.hashtags;
                }
            }
            console.log('🔄 Social media display refreshed with new captions');
        }
    }

    generatePlatformHashtags(platform) {
        // Use hashtags from the original social media posts instead of generating new ones
        if (this.currentSocialMediaContent && this.currentSocialMediaContent.posts) {
            const platformPost = this.currentSocialMediaContent.posts.find(post => post.platform === platform);
            if (platformPost && platformPost.hashtags) {
                // Extract hashtags from the original post (remove HTML tags if any)
                const hashtagsText = platformPost.hashtags.replace(/<[^>]*>/g, '');
                // Split by spaces and filter out empty strings
                return hashtagsText.split(' ').filter(tag => tag.trim() && tag.startsWith('#'));
            }
        }
        
        // Fallback: return empty array if no original post found
        // User doesn't want generic hashtags - captions already have appropriate hashtags
        return [];
    }

    getPlatformDisplayName(platform) {
        const displayNames = {
            instagram: 'Instagram',
            facebook: 'Facebook',
            twitter: 'Twitter',
            linkedin: 'LinkedIn'
        };
        
        return displayNames[platform] || platform;
    }

    addSocialMediaEventListeners() {
        // WordPress publishing
        const wordpressBtn = document.querySelector('.btn-publish-wordpress');
        if (wordpressBtn) {
            wordpressBtn.addEventListener('click', () => {
                this.publishToWordPress();
            });
        }

        // Individual platform posting
        document.querySelectorAll('.btn-post-platform').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const platform = e.target.closest('.btn-post-platform').dataset.platform;
                this.publishToPlatform(platform);
            });
        });

        // Bulk posting
        const publishAllBtn = document.getElementById('publishAllPlatforms');
        if (publishAllBtn) {
            publishAllBtn.addEventListener('click', () => {
                this.publishToAllPlatforms();
            });
        }
    }

    async publishToPlatform(platform) {
        // Generate unique operation ID for duplicate prevention
        const operationId = duplicatePreventionManager.generateOperationId('social_posting', {
            platform: platform
        });

        // Prevent duplicate requests using the new manager
        if (!duplicatePreventionManager.canStartOperation(operationId, `Social Media Posting to ${platform}`)) {
            return;
        }

        try {
            console.log(`🚀 Publishing to ${platform}...`);
            
            // Start progress tracking
            const progressSteps = [
                { name: 'preparation', weight: 20 },
                { name: 'posting', weight: 60 },
                { name: 'confirmation', weight: 20 }
            ];
            progressManager.startOperation(operationId, `Posting to ${platform}`, progressSteps);
            
            const platformImages = this.getPlatformSpecificImages();
            const imageUrl = platformImages[platform];
            
            if (!imageUrl) {
                throw new Error(`No image URL found for ${platform}`);
            }

            const postData = {
                imageUrl: imageUrl,
                caption: this.getSocialPostContent(platform),
                hashtags: this.generatePlatformHashtags(platform)
            };

            // Complete preparation step
            progressManager.completeStep('preparation', 'Preparing post data...');

            // Update UI to show posting status
            this.updatePlatformPostStatus(platform, 'posting', 'Publishing...');

            const result = await this.apiClient.postToSpecificPlatform(platform, postData);

            // The API client returns the data property, so we check if result exists and has data
            // Check for all possible post ID field names from different platforms
            if (result && (result.id || result.mediaId || result.postId || result.post_id)) {
                // Complete posting step
                progressManager.completeStep('posting', 'Post published successfully');
                progressManager.completeStep('confirmation', 'Post confirmed');
                progressManager.completeOperation(`Successfully posted to ${platform}!`);
                
                // Complete operation in duplicate prevention manager
                duplicatePreventionManager.completeOperation(operationId, `Social Media Posting to ${platform}`);
                
                this.updatePlatformPostStatus(platform, 'success', 'Posted successfully!');
                this.showNotification(`✅ Successfully posted to ${this.getPlatformDisplayName(platform)}!`, 'success');
            } else {
                throw new Error(result.error || 'Unknown error occurred');
            }

        } catch (error) {
            console.error(`❌ Failed to post to ${platform}:`, error);
            
            // Handle error in managers
            progressManager.handleError(error.message, 0);
            duplicatePreventionManager.handleOperationError(operationId, `Social Media Posting to ${platform}`, error.message);
            
            this.updatePlatformPostStatus(platform, 'error', error.message);
            this.showNotification(`❌ Failed to post to ${this.getPlatformDisplayName(platform)}: ${error.message}`, 'error');
        }
    }

    async publishToAllPlatforms() {
        try {
            console.log('🚀 Publishing to all platforms...');
            
            const platformImages = this.getPlatformSpecificImages();
            const platforms = Object.keys(platformImages);
            
            if (platforms.length === 0) {
                throw new Error('No platforms available for posting');
            }

            // Update UI to show bulk posting status
            this.updateBulkPostingStatus('posting', 'Publishing to all platforms...');

            const results = {};
            
            // Post to each platform
            for (const platform of platforms) {
                try {
                    const postData = {
                        imageUrl: platformImages[platform],
                        caption: this.getSocialPostContent(platform),
                        hashtags: this.generatePlatformHashtags(platform)
                    };

                    const result = await this.apiClient.postToSpecificPlatform(platform, postData);
                    results[platform] = result;
                    
                    // API client returns result.data which contains post data (id, post_id, etc.)
                    // Check for presence of any post identifier to determine success
                    const isSuccess = result && (result.id || result.mediaId || result.postId || result.post_id);
                    
                    if (isSuccess) {
                        this.updatePlatformPostStatus(platform, 'success', 'Posted successfully!');
                        results[platform] = { success: true, data: result };
                    } else {
                        this.updatePlatformPostStatus(platform, 'error', result?.error || 'Failed to post');
                        results[platform] = { success: false, error: result?.error || 'No post ID returned' };
                    }
                } catch (error) {
                    results[platform] = { success: false, error: error.message };
                    this.updatePlatformPostStatus(platform, 'error', error.message);
                }
            }

            // Show overall results
            const successCount = Object.values(results).filter(r => r.success).length;
            const totalCount = platforms.length;
            
            if (successCount === totalCount) {
                this.updateBulkPostingStatus('success', `Successfully posted to all ${totalCount} platforms!`);
                this.showNotification(`✅ Successfully posted to all ${totalCount} platforms!`, 'success');
            } else {
                this.updateBulkPostingStatus('partial', `Posted to ${successCount} of ${totalCount} platforms`);
                this.showNotification(`⚠️ Posted to ${successCount} of ${totalCount} platforms`, 'warning');
            }

        } catch (error) {
            console.error('❌ Bulk posting failed:', error);
            this.updateBulkPostingStatus('error', error.message);
            this.showNotification(`❌ Bulk posting failed: ${error.message}`, 'error');
        }
    }

    updatePlatformPostStatus(platform, status, message) {
        const statusElement = document.getElementById(`status-${platform}`);
        if (statusElement) {
            statusElement.className = `platform-status ${status}`;
            statusElement.textContent = message;
            statusElement.style.display = 'block';
        }
    }

    updateBulkPostingStatus(status, message) {
        const statusElement = document.getElementById('bulkStatus');
        if (statusElement) {
            statusElement.className = `bulk-posting-status ${status}`;
            statusElement.textContent = message;
            statusElement.style.display = 'block';
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <div class="notification-content">
                <span class="notification-message">${message}</span>
                <button class="notification-close">&times;</button>
            </div>
        `;

        // Add to page
        document.body.appendChild(notification);

        // Show notification
        setTimeout(() => notification.classList.add('show'), 100);

        // Auto-hide after 5 seconds
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 5000);

        // Close button functionality
        notification.querySelector('.notification-close').addEventListener('click', () => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        });
    }

    // WordPress Publishing Methods
    getBlogImageUrl() {
        if (!this.currentTemplateData || !this.currentTemplateData.blogTemplate) {
            return null;
        }
        
        return this.currentTemplateData.blogTemplate.imageUrl;
    }

    getBlogExcerpt() {
        if (!this.currentBlogContent) {
            return 'Generated blog content...';
        }
        
        // Get first paragraph or first 200 characters
        const firstParagraph = this.currentBlogContent.split('\n\n')[0];
        if (firstParagraph && firstParagraph.length > 0) {
            return firstParagraph.length > 200 ? firstParagraph.substring(0, 200) + '...' : firstParagraph;
        }
        
        return this.currentBlogContent.length > 200 ? this.currentBlogContent.substring(0, 200) + '...' : this.currentBlogContent;
    }

    async publishToWordPress() {
        try {
            console.log('🚀 Publishing to WordPress...');
            
            // Get selected status
            const statusRadio = document.querySelector('input[name="wordpressStatus"]:checked');
            const status = statusRadio ? statusRadio.value : 'draft';
            
            console.log('📝 WordPress publish status:', status);
            
            // Update UI to show publishing status
            this.updateWordPressStatus('posting', 'Publishing to WordPress...');

            const blogImageUrl = this.getBlogImageUrl();
            const title = this.currentTopic || 'Generated Blog Post';
            const content = this.currentBlogContent || '';

            console.log('📝 Blog details:', { title, contentLength: content.length, hasImage: !!blogImageUrl });

            const result = await this.apiClient.postBlogToWordPress(title, content, blogImageUrl, status);

            // The API client returns the data property, so we check if result exists and has post data
            if (result && (result.post || result.id)) {
                this.updateWordPressStatus('success', 'Published successfully!');
                this.showNotification(`✅ Successfully published to WordPress!`, 'success');
                
                // Show post link if available
                if (result.post && result.post.link) {
                    this.showWordPressPostLink(result.post.link);
                }
            } else {
                throw new Error(result.error || 'Unknown error occurred');
            }

        } catch (error) {
            console.error('❌ WordPress publishing failed:', error);
            this.updateWordPressStatus('error', error.message);
            this.showNotification(`❌ WordPress publishing failed: ${error.message}`, 'error');
        }
    }

    updateWordPressStatus(status, message) {
        const statusElement = document.getElementById('wordpressStatus');
        if (statusElement) {
            statusElement.className = `wordpress-status ${status}`;
            statusElement.textContent = message;
            statusElement.style.display = 'block';
        }
    }

    showWordPressPostLink(postUrl) {
        const statusElement = document.getElementById('wordpressStatus');
        if (statusElement) {
            statusElement.innerHTML = `
                <div class="wordpress-success">
                    <span>✅ Published successfully!</span>
                    <a href="${postUrl}" target="_blank" class="wordpress-link">
                        <i class="fas fa-external-link-alt"></i> View Post
                    </a>
                </div>
            `;
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new BlogGeneratorApp();
    window.blogGeneratorApp = window.app; // Make it available for templateSelector
    window.templateSelector = window.app.templateSelector; // Make templateSelector globally available
});

// Clean up polling when page is unloaded
window.addEventListener('beforeunload', () => {
    if (window.app && window.app.pollingInterval) {
        clearInterval(window.app.pollingInterval);
        console.log('🛑 Cleaned up image polling on page unload');
    }
});