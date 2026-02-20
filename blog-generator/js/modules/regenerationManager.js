export class RegenerationManager {
    constructor(apiClient, app) {
        this.apiClient = apiClient;
        this.app = app;
        this.modal = null;
        this.currentType = null;
        this.currentContent = null;
        this.currentSuggestions = null;
        
        this.initializeModal();
        this.bindEvents();
    }

    initializeModal() {
        // Create modal HTML
        const modalHTML = `
            <div class="regeneration-modal" id="regenerationModal">
                <div class="regeneration-modal-content">
                    <div class="regeneration-modal-header">
                        <h3 class="regeneration-modal-title" id="regenerationModalTitle">
                            <i class="fas fa-redo"></i>
                            Regenerate Content
                        </h3>
                        <button class="regeneration-modal-close" id="regenerationModalClose">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    
                    <div class="regeneration-suggestions" id="regenerationSuggestions" style="display: none;">
                        <h4><i class="fas fa-lightbulb"></i> AI Suggestions for Improvement</h4>
                        <ul id="regenerationSuggestionsList"></ul>
                    </div>
                    
                    <form class="regeneration-form" id="regenerationForm">
                        <!-- Model Selection Dropdown (hidden by default, shown for image type) -->
                        <div class="regeneration-field" id="allImagesModelField" style="display: none;">
                            <label for="allImagesModelSelect">
                                <i class="fas fa-robot"></i>
                                Image Generation Model
                            </label>
                            <select id="allImagesModelSelect" name="imageModel" class="regeneration-model-select">
                                <option value="auto" selected>Auto Mode (Recommended)</option>
                                <option value="freepik">Freepik Mystic (Photorealistic)</option>
                                <option value="gemini">Google Gemini (Versatile)</option>
                                <option value="dalle">DALL-E 3 by ChatGPT (Creative)</option>
                            </select>
                        </div>
                        
                        <div class="regeneration-predefined-options" id="regenerationPredefinedOptions">
                            <!-- Predefined options will be populated here -->
                        </div>
                        
                        <div class="regeneration-field">
                            <label for="regenerationComments">Specific Requirements (Optional)</label>
                            <textarea 
                                id="regenerationComments" 
                                name="comments"
                                placeholder="Describe exactly what kind of content/image you need..."
                            ></textarea>
                            <small>Provide specific details about what you want to see in the regenerated content. For images, describe visual elements, style, composition, colors, mood, etc.</small>
                        </div>
                        
                        <div class="regeneration-actions">
                            <button type="button" class="btn-cancel" id="regenerationCancel">
                                Cancel
                            </button>
                            <button type="submit" class="btn-regenerate-submit">
                                <i class="fas fa-redo"></i>
                                Regenerate
                            </button>
                        </div>
                    </form>
                    
                    <div class="regeneration-loading" id="regenerationLoading" style="display: none;">
                        <div class="spinner"></div>
                        <span>Regenerating content with your feedback...</span>
                    </div>
                </div>
            </div>
        `;

        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        this.modal = document.getElementById('regenerationModal');
    }

    bindEvents() {
        // Close modal events
        document.getElementById('regenerationModalClose').addEventListener('click', () => this.closeModal());
        document.getElementById('regenerationCancel').addEventListener('click', () => this.closeModal());
        
        // Close on overlay click
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.closeModal();
            }
        });

        // Form submission
        document.getElementById('regenerationForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleRegeneration();
        });

        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal.classList.contains('active')) {
                this.closeModal();
            }
        });
    }

    // Add regeneration controls to content
    addRegenerationControls(containerId, contentType, currentContent = null) {
        const container = document.getElementById(containerId);
        if (!container) return;

        // Remove existing controls
        const existingControls = container.querySelector('.regeneration-controls');
        if (existingControls) {
            existingControls.remove();
        }

        // Create controls HTML
        const controlsHTML = `
            <div class="regeneration-controls">
                <button class="regenerate-btn" data-type="${contentType}" data-content="${encodeURIComponent(JSON.stringify(currentContent || {}))}">
                    <i class="fas fa-redo"></i>
                    Regenerate ${this.getContentTypeLabel(contentType)}
                </button>
            </div>
        `;

        container.insertAdjacentHTML('beforeend', controlsHTML);

        // Bind regeneration button
        const regenerateBtn = container.querySelector('.regenerate-btn');
        regenerateBtn.addEventListener('click', (e) => {
            const type = e.target.closest('.regenerate-btn').dataset.type;
            const content = JSON.parse(decodeURIComponent(e.target.closest('.regenerate-btn').dataset.content));
            this.showModal(type, content);
        });
    }

    getContentTypeLabel(type) {
        switch (type) {
            case 'blog': return 'Blog Content';
            case 'image': return 'All Images';
            case 'social': return 'Social Media Posts';
            default: return 'Content';
        }
    }

    showModal(type, currentContent, suggestions = null) {
        this.currentType = type;
        this.currentContent = currentContent;
        this.currentSuggestions = suggestions;

        // Update modal title and styling
        const title = document.getElementById('regenerationModalTitle');
        const modal = this.modal;
        
        // Clear previous type classes
        modal.classList.remove('regeneration-type-blog', 'regeneration-type-image', 'regeneration-type-social');
        modal.classList.add(`regeneration-type-${type}`);

        // Update title
        title.innerHTML = `<i class="fas fa-redo"></i> Regenerate ${this.getContentTypeLabel(type)}`;

        // Show/hide model selection based on type
        const modelField = document.getElementById('allImagesModelField');
        if (modelField) {
            modelField.style.display = type === 'image' ? 'block' : 'none';
        }

        // Update predefined options based on type
        this.updatePredefinedOptions(type);

        // Show suggestions if available
        this.displaySuggestions(suggestions);

        // Reset form
        document.getElementById('regenerationForm').reset();

        // Show modal
        this.modal.classList.add('active');
        document.body.style.overflow = 'hidden';

        // Focus on first field
        setTimeout(() => {
            document.getElementById('regenerationComments').focus();
        }, 300);
    }



    displaySuggestions(suggestions) {
        const suggestionsContainer = document.getElementById('regenerationSuggestions');
        const suggestionsList = document.getElementById('regenerationSuggestionsList');

        if (!suggestions || !suggestions.shouldRegenerate) {
            suggestionsContainer.style.display = 'none';
            return;
        }

        // Clear existing suggestions
        suggestionsList.innerHTML = '';

        // Add primary issues
        if (suggestions.primaryIssues && suggestions.primaryIssues.length > 0) {
            suggestions.primaryIssues.forEach(issue => {
                const li = document.createElement('li');
                li.textContent = issue;
                suggestionsList.appendChild(li);
            });
        }

        // Add specific improvements
        if (suggestions.specificImprovements) {
            Object.entries(suggestions.specificImprovements).forEach(([key, value]) => {
                if (value && value.trim()) {
                    const li = document.createElement('li');
                    li.innerHTML = `<strong>${this.formatImprovementKey(key)}:</strong> ${value}`;
                    suggestionsList.appendChild(li);
                }
            });
        }

        suggestionsContainer.style.display = 'block';
    }

    formatImprovementKey(key) {
        return key.replace(/([A-Z])/g, ' $1')
                 .replace(/^./, str => str.toUpperCase())
                 .trim();
    }

    updatePredefinedOptions(type) {
        const container = document.getElementById('regenerationPredefinedOptions');
        
        const options = this.getPredefinedOptions(type);
        
        let html = `
            <div class="regeneration-field">
                <label>Quick Improvement Options (Optional)</label>
                <div class="regeneration-options-grid">
        `;
        
        options.forEach((option, index) => {
            html += `
                <div class="regeneration-option" onclick="this.classList.toggle('selected')">
                    <input type="checkbox" name="predefinedOptions" value="${option.value}" id="option_${index}">
                    <div class="regeneration-option-icon">${option.icon}</div>
                    <div class="regeneration-option-title">${option.title}</div>
                    <div class="regeneration-option-desc">${option.description}</div>
                </div>
            `;
        });
        
        html += `
                </div>
                <small>Select any specific areas you'd like to improve (optional)</small>
            </div>
        `;
        
        container.innerHTML = html;
        
        // Bind click events for option selection
        container.querySelectorAll('.regeneration-option').forEach(option => {
            option.addEventListener('click', () => {
                const checkbox = option.querySelector('input[type="checkbox"]');
                checkbox.checked = !checkbox.checked;
                option.classList.toggle('selected', checkbox.checked);
            });
        });
    }

    getPredefinedOptions(type) {
        switch (type) {
            case 'blog':
                return [
                    {
                        value: 'improve_structure',
                        title: 'Improve Structure',
                        icon: '📝',
                        description: 'Better organization and flow of content'
                    },
                    {
                        value: 'enhance_tone',
                        title: 'Enhance Tone',
                        icon: '🎭',
                        description: 'More engaging and appropriate writing style'
                    },
                    {
                        value: 'add_examples',
                        title: 'Add Examples',
                        icon: '💡',
                        description: 'Include more practical examples and case studies'
                    },
                    {
                        value: 'make_shorter',
                        title: 'Make It Shorter',
                        icon: '✂️',
                        description: 'Reduce content length while keeping key points'
                    },
                    {
                        value: 'make_longer',
                        title: 'Make It Longer',
                        icon: '📏',
                        description: 'Add more detail, examples, and comprehensive coverage'
                    },
                    {
                        value: 'enhance_seo',
                        title: 'Enhance SEO',
                        icon: '🔍',
                        description: 'Better keyword integration and optimization'
                    },
                    {
                        value: 'improve_readability',
                        title: 'Improve Readability',
                        icon: '👁️',
                        description: 'Clearer language and better formatting'
                    }
                ];
            case 'image':
                return [
                    {
                        value: 'improve_visual_style',
                        title: 'Visual Style',
                        icon: '🎨',
                        description: 'Better colors, composition, and aesthetic'
                    },
                    {
                        value: 'enhance_clarity',
                        title: 'Enhance Clarity',
                        icon: '🔍',
                        description: 'Clearer subject focus and better definition'
                    },
                    {
                        value: 'improve_lighting',
                        title: 'Improve Lighting',
                        icon: '💡',
                        description: 'Better lighting and contrast'
                    },
                    {
                        value: 'change_composition',
                        title: 'Change Composition',
                        icon: '📐',
                        description: 'Different layout and element arrangement'
                    },
                    {
                        value: 'enhance_details',
                        title: 'Enhance Details',
                        icon: '🔬',
                        description: 'More detailed and refined elements'
                    },
                    {
                        value: 'improve_mood',
                        title: 'Improve Mood',
                        icon: '🌟',
                        description: 'Better emotional tone and atmosphere'
                    }
                ];
            case 'social':
                return [
                    {
                        value: 'improve_engagement',
                        title: 'Boost Engagement',
                        icon: '🚀',
                        description: 'More compelling calls-to-action and hooks'
                    },
                    {
                        value: 'optimize_hashtags',
                        title: 'Optimize Hashtags',
                        icon: '#️⃣',
                        description: 'Better hashtag selection and placement'
                    },
                    {
                        value: 'enhance_platform_fit',
                        title: 'Platform Optimization',
                        icon: '📱',
                        description: 'Better adaptation to each platform\'s style'
                    },
                    {
                        value: 'improve_timing',
                        title: 'Improve Timing',
                        icon: '⏰',
                        description: 'Better posting schedule and timing'
                    },
                    {
                        value: 'enhance_visuals',
                        title: 'Enhance Visuals',
                        icon: '🖼️',
                        description: 'More appealing visual content'
                    },
                    {
                        value: 'improve_copy',
                        title: 'Improve Copy',
                        icon: '✍️',
                        description: 'More effective post text and messaging'
                    }
                ];
            default:
                return [];
        }
    }

    getOptionDescription(optionValue, type) {
        const options = this.getPredefinedOptions(type);
        const option = options.find(opt => opt.value === optionValue);
        return option ? option.title : optionValue;
    }







    // Show individual regeneration modal for specific platform
    showIndividualModal(platform, imageData) {
        this.currentPlatform = platform;
        this.currentImageData = imageData;
        
        // Create individual modal HTML
        const modalHTML = this.createIndividualModalHTML(platform, imageData);
        
        // Remove existing individual modal if any
        const existingModal = document.getElementById('individualRegenerationModal');
        if (existingModal) {
            existingModal.remove();
        }
        
        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        // Get new modal
        this.individualModal = document.getElementById('individualRegenerationModal');
        
        // Bind events
        this.bindIndividualModalEvents();
        
        // Show modal
        this.individualModal.classList.add('active');
        document.body.style.overflow = 'hidden';
        
        // Focus on first field
        setTimeout(() => {
            document.getElementById('individualRegenerationComments').focus();
        }, 300);
    }

    getIndividualPredefinedOptions() {
        return [
            {
                value: 'use_custom_description',
                title: 'Use Custom Description',
                icon: '📝',
                description: 'Generate image based on the custom description you provided'
            },
            {
                value: 'more_visuals',
                title: 'More Visual Elements',
                icon: '🎨',
                description: 'Add more visual interest and design elements'
            },
            {
                value: 'better_styling',
                title: 'Better Styling',
                icon: '✨',
                description: 'Improve overall visual design and aesthetics'
            },
            {
                value: 'human_component',
                title: 'Human Component',
                icon: '👥',
                description: 'Add human elements, faces, or people interactions'
            },
            {
                value: 'topic_relevance',
                title: 'Topic Relevance',
                icon: '🎯',
                description: 'Better alignment with the main topic'
            },
            {
                value: 'better_composition',
                title: 'Better Composition',
                icon: '📐',
                description: 'Improve layout and element arrangement'
            },
            {
                value: 'enhanced_colors',
                title: 'Enhanced Colors',
                icon: '🌈',
                description: 'More vibrant or appropriate color scheme'
            },
            {
                value: 'professional_look',
                title: 'Professional Look',
                icon: '💼',
                description: 'More polished and professional appearance'
            },
            {
                value: 'modern_style',
                title: 'Modern Style',
                icon: '🚀',
                description: 'Contemporary and trendy visual style'
            },
            {
                value: 'clearer_focus',
                title: 'Clearer Focus',
                icon: '🔍',
                description: 'Better subject clarity and focal point'
            }
        ];
    }

    createIndividualModalHTML(platform, imageData) {
        const platformName = platform.charAt(0).toUpperCase() + platform.slice(1);
        
        return `
            <div class="regeneration-modal" id="individualRegenerationModal">
                <div class="regeneration-modal-content">
                    <div class="regeneration-modal-header">
                        <h3 class="regeneration-modal-title regeneration-type-image">
                            <i class="fas fa-redo"></i>
                            Regenerate ${platformName} Image
                        </h3>
                        <button class="regeneration-modal-close" onclick="window.regenerationManager.closeIndividualModal()">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    
                    <form class="regeneration-form" id="individualRegenerationForm">
                        <!-- Model Selection Dropdown -->
                        <div class="regeneration-field">
                            <label for="regenerationModelSelect">
                                <i class="fas fa-robot"></i>
                                Image Generation Model
                            </label>
                            <select id="regenerationModelSelect" name="imageModel" class="regeneration-model-select">
                                <option value="freepik" selected>Freepik Mystic (Photorealistic)</option>
                                <option value="gemini">Google Gemini (NanoBanana)</option>
                                <option value="dalle">DALL-E 3 by ChatGPT (Creative)</option>
                                <option value="manual">Manual Upload (Use Your Own Image)</option>
                            </select>
                            <small>Choose which AI model to use or upload your own image</small>
                        </div>
                        
                        <!-- Manual Upload Section (hidden by default) -->
                        <div class="regeneration-field" id="manualUploadSection" style="display: none;">
                            <label for="manualImageUpload">
                                <i class="fas fa-upload"></i>
                                Upload Your Image
                            </label>
                            <div class="manual-upload-dropzone" id="regenManualDropzone">
                                <input type="file" id="regenManualImageInput" accept="image/*" style="display: none;">
                                <div class="dropzone-content">
                                    <i class="fas fa-cloud-upload-alt"></i>
                                    <p>Drop image here or <span class="browse-link">browse</span></p>
                                    <small>Supports: JPG, PNG, WebP (Max 10MB)</small>
                                </div>
                                <div class="manual-upload-preview" id="regenManualPreview" style="display: none;">
                                    <img id="regenManualPreviewImg" src="" alt="Preview">
                                    <button type="button" class="remove-preview-btn" id="regenRemovePreview">
                                        <i class="fas fa-times"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                        
                        <div class="regeneration-predefined-options">
                            <div class="regeneration-field">
                                <label>Quick Improvement Options (Optional)</label>
                                <div class="regeneration-options-grid">
                                    ${this.getIndividualPredefinedOptions().map((option, index) => `
                                        <div class="regeneration-option" onclick="this.classList.toggle('selected')">
                                            <input type="checkbox" name="predefinedOptions" value="${option.value}" id="individual_option_${index}">
                                            <div class="regeneration-option-icon">${option.icon}</div>
                                            <div class="regeneration-option-title">${option.title}</div>
                                            <div class="regeneration-option-desc">${option.description}</div>
                                        </div>
                                    `).join('')}
                                </div>
                                <small>Select any specific areas you'd like to improve for this image</small>
                            </div>
                        </div>
                        
                        <div class="regeneration-field" id="customDescriptionFeedbackField" style="display: none;">
                            <label for="customDescriptionFeedback">What's wrong with the current image? What do you need more?</label>
                            <textarea 
                                id="customDescriptionFeedback" 
                                name="customDescriptionFeedback"
                                placeholder="Describe what's wrong with the current image and what improvements you need..."
                                rows="3"
                            ></textarea>
                            <small>This will be used to enhance your original custom description for better results</small>
                        </div>
                        
                        <div class="regeneration-actions">
                            <button type="button" class="btn-cancel" onclick="window.regenerationManager.closeIndividualModal()">
                                Cancel
                            </button>
                            <button type="submit" class="btn-regenerate-submit">
                                <i class="fas fa-redo"></i>
                                Regenerate ${platformName} Image
                            </button>
                        </div>
                    </form>
                    
                    <div class="regeneration-loading" id="individualRegenerationLoading" style="display: none;">
                        <div class="spinner"></div>
                        <span>Regenerating ${platformName} image with your feedback...</span>
                    </div>
                </div>
            </div>
        `;
    }



    bindIndividualModalEvents() {
        // Bind predefined options
        this.individualModal.querySelectorAll('.regeneration-option').forEach(option => {
            option.addEventListener('click', () => {
                const checkbox = option.querySelector('input[type="checkbox"]');
                checkbox.checked = !checkbox.checked;
                option.classList.toggle('selected', checkbox.checked);
                
                // Show/hide custom description feedback field
                this.toggleCustomDescriptionFeedbackField();
            });
        });
        
        // Also bind checkbox change events directly
        this.individualModal.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', () => {
                this.toggleCustomDescriptionFeedbackField();
            });
        });
        
        // Bind model select change to show/hide manual upload section
        const modelSelect = document.getElementById('regenerationModelSelect');
        const manualUploadSection = document.getElementById('manualUploadSection');
        const predefinedOptions = this.individualModal.querySelector('.regeneration-predefined-options');
        
        if (modelSelect) {
            modelSelect.addEventListener('change', (e) => {
                if (e.target.value === 'manual') {
                    manualUploadSection.style.display = 'block';
                    if (predefinedOptions) predefinedOptions.style.display = 'none';
                } else {
                    manualUploadSection.style.display = 'none';
                    if (predefinedOptions) predefinedOptions.style.display = 'block';
                }
            });
        }
        
        // Bind manual upload events
        this.bindManualUploadEvents();
        
        // Bind form submission
        document.getElementById('individualRegenerationForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleIndividualRegeneration();
        });
        
        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.individualModal && this.individualModal.classList.contains('active')) {
                this.closeIndividualModal();
            }
        });
    }
    
    bindManualUploadEvents() {
        const dropzone = document.getElementById('regenManualDropzone');
        const fileInput = document.getElementById('regenManualImageInput');
        const preview = document.getElementById('regenManualPreview');
        const previewImg = document.getElementById('regenManualPreviewImg');
        const removeBtn = document.getElementById('regenRemovePreview');
        const browseLink = dropzone?.querySelector('.browse-link');
        
        if (!dropzone || !fileInput) return;
        
        // Store uploaded file
        this.manualUploadedFile = null;
        
        // Click to browse
        if (browseLink) {
            browseLink.addEventListener('click', (e) => {
                e.stopPropagation();
                fileInput.click();
            });
        }
        
        dropzone.addEventListener('click', () => {
            if (!this.manualUploadedFile) {
                fileInput.click();
            }
        });
        
        // File input change
        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                this.handleManualFileSelected(e.target.files[0]);
            }
        });
        
        // Drag and drop
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        });
        
        dropzone.addEventListener('dragleave', () => {
            dropzone.classList.remove('dragover');
        });
        
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                this.handleManualFileSelected(e.dataTransfer.files[0]);
            }
        });
        
        // Remove preview
        if (removeBtn) {
            removeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.clearManualUpload();
            });
        }
    }
    
    handleManualFileSelected(file) {
        if (!file.type.startsWith('image/')) {
            alert('Please select an image file');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            alert('File size must be less than 10MB');
            return;
        }
        
        this.manualUploadedFile = file;
        
        const preview = document.getElementById('regenManualPreview');
        const previewImg = document.getElementById('regenManualPreviewImg');
        const dropzoneContent = document.querySelector('#regenManualDropzone .dropzone-content');
        
        // Show preview
        const reader = new FileReader();
        reader.onload = (e) => {
            previewImg.src = e.target.result;
            preview.style.display = 'block';
            if (dropzoneContent) dropzoneContent.style.display = 'none';
        };
        reader.readAsDataURL(file);
    }
    
    clearManualUpload() {
        this.manualUploadedFile = null;
        const preview = document.getElementById('regenManualPreview');
        const previewImg = document.getElementById('regenManualPreviewImg');
        const dropzoneContent = document.querySelector('#regenManualDropzone .dropzone-content');
        const fileInput = document.getElementById('regenManualImageInput');
        
        if (preview) preview.style.display = 'none';
        if (previewImg) previewImg.src = '';
        if (dropzoneContent) dropzoneContent.style.display = 'block';
        if (fileInput) fileInput.value = '';
    }

    toggleCustomDescriptionFeedbackField() {
        const customDescriptionCheckbox = this.individualModal.querySelector('input[value="use_custom_description"]');
        const feedbackField = document.getElementById('customDescriptionFeedbackField');
        
        if (customDescriptionCheckbox && feedbackField) {
            if (customDescriptionCheckbox.checked) {
                feedbackField.style.display = 'block';
                // Focus on the textarea after a short delay
                setTimeout(() => {
                    const textarea = document.getElementById('customDescriptionFeedback');
                    if (textarea) textarea.focus();
                }, 100);
            } else {
                feedbackField.style.display = 'none';
            }
        }
    }

    closeIndividualModal() {
        if (this.individualModal) {
            this.individualModal.classList.remove('active');
            document.body.style.overflow = '';
            
            // Remove modal after animation
            setTimeout(() => {
                if (this.individualModal) {
                    this.individualModal.remove();
                    this.individualModal = null;
                }
            }, 300);
        }
    }

    async handleIndividualRegeneration() {
        const formData = new FormData(document.getElementById('individualRegenerationForm'));
        
        // Get selected model from dropdown
        const selectedModel = document.getElementById('regenerationModelSelect')?.value || 'freepik';
        console.log('🎨 Selected image model for regeneration:', selectedModel);
        
        // Handle manual upload separately
        if (selectedModel === 'manual') {
            await this.handleManualUploadRegeneration();
            return;
        }
        
        // Collect predefined options
        const selectedOptions = [];
        const predefinedOptionsCheckboxes = document.querySelectorAll('#individualRegenerationForm input[name="predefinedOptions"]:checked');
        predefinedOptionsCheckboxes.forEach(checkbox => {
            selectedOptions.push(checkbox.value);
        });
        
        // Get custom description feedback if provided
        const customDescriptionFeedback = document.getElementById('customDescriptionFeedback')?.value?.trim() || '';
        
        const feedback = {
            comments: formData.get('comments'),
            predefinedOptions: selectedOptions,
            platform: this.currentPlatform,
            imageData: this.currentImageData,
            customDescriptionFeedback: customDescriptionFeedback,
            imageModel: selectedModel  // Add selected model to feedback
        };

        // Store feedback for use in generateIndividualImage
        this.currentFeedback = feedback;

        console.log('🔄 Individual regeneration feedback:', feedback);

        // Show loading state
        this.showIndividualLoadingState();

        try {
            // Step 1: Get the original image description
            const originalDescription = this.extractOriginalDescription(this.currentImageData);
            console.log('📝 Original description:', originalDescription);
            
            // Step 2: Use OpenAI to enhance the description based on feedback
            const enhancedDescription = await this.enhanceImageDescriptionWithOpenAI(originalDescription, feedback);
            console.log('✨ Enhanced description:', enhancedDescription);
            
            // Step 3: Generate new image with enhanced description
            feedback.targetPlatform = this.currentPlatform; // Ensure platform is identified
            const newImage = await this.generateIndividualImage(enhancedDescription, this.currentPlatform);
            console.log('🖼️ New image generated:', newImage);
            
            // Step 4: Update the UI with the new image  
            this.updateSpecificImageInUI(newImage, this.currentPlatform);
            
            // Close modal and show success
            this.closeIndividualModal();
            this.showIndividualRegenerationSuccess(this.currentPlatform);
            
        } catch (error) {
            console.error('Individual regeneration failed:', error);
            this.showIndividualRegenerationError(error.message);
        } finally {
            this.hideIndividualLoadingState();
        }
    }
    
    async handleManualUploadRegeneration() {
        if (!this.manualUploadedFile) {
            alert('Please select an image to upload');
            return;
        }
        
        console.log('📤 Manual upload regeneration for platform:', this.currentPlatform);
        
        // Show loading state
        this.showIndividualLoadingState();
        
        try {
            // Upload the image to S3
            const formData = new FormData();
            formData.append('image', this.manualUploadedFile);
            formData.append('platform', this.currentPlatform);
            formData.append('type', 'manual-regeneration');
            
            const response = await fetch('/api/upload-image', {
                method: 'POST',
                body: formData
            });
            
            if (!response.ok) {
                throw new Error('Failed to upload image');
            }
            
            const result = await response.json();
            console.log('📤 Image uploaded:', result);
            
            // Create new image data object
            const newImage = {
                url: result.url || result.imageUrl,
                platform: this.currentPlatform,
                source: 'manual-upload',
                success: true
            };
            
            // Update the UI with the uploaded image
            this.updateSpecificImageInUI(newImage, this.currentPlatform);
            
            // Close modal and show success
            this.closeIndividualModal();
            this.showIndividualRegenerationSuccess(this.currentPlatform, 'Image uploaded successfully!');
            
        } catch (error) {
            console.error('Manual upload failed:', error);
            this.showIndividualRegenerationError('Failed to upload image: ' + error.message);
        } finally {
            this.hideIndividualLoadingState();
            this.clearManualUpload();
        }
    }

    extractOriginalDescription(imageData) {
        // Try to extract the original description from various possible locations
        let description = '';
        
        try {
            if (imageData.description && imageData.description.description) {
                description = imageData.description.description;
            } else if (imageData.image && imageData.image.description) {
                description = imageData.image.description;
            } else if (imageData.prompt) {
                description = imageData.prompt;
            } else {
                // Fallback to topic-based description
                description = this.app.currentTopic || 'Professional business image';
            }
        } catch (error) {
            console.error('Error extracting original description:', error);
            description = this.app.currentTopic || 'Professional business image';
        }
        
        return description;
    }

    async enhanceImageDescriptionWithOpenAI(originalDescription, feedback) {
        try {
            // Create enhancement prompt for OpenAI
            const enhancementPrompt = this.createDescriptionEnhancementPrompt(originalDescription, feedback);
            
            // Call OpenAI API
            const response = await this.apiClient.callOpenAI([
                {
                    role: 'system',
                    content: 'You are an expert at creating detailed, vivid image descriptions for AI image generation. Your task is to enhance image descriptions based on user feedback to create better, more relevant images.'
                },
                {
                    role: 'user',
                    content: enhancementPrompt
                }
            ]);
            
            return response.content || originalDescription;
            
        } catch (error) {
            console.error('Error enhancing description with OpenAI:', error);
            // Fallback to manual enhancement
            return this.manuallyEnhanceDescription(originalDescription, feedback);
        }
    }

    createDescriptionEnhancementPrompt(originalDescription, feedback) {
        let prompt = `Original image description: "${originalDescription}"\n\n`;
        prompt += `User requirements:\n`;
        
        if (feedback.comments) {
            prompt += `- Specific image requirements: ${feedback.comments}\n`;
        }
        
        if (feedback.predefinedOptions && feedback.predefinedOptions.length > 0) {
            const optionDescriptions = feedback.predefinedOptions.map(option => {
                const optionData = this.getIndividualPredefinedOptions().find(opt => opt.value === option);
                return optionData ? optionData.description : option;
            });
            prompt += `- Selected improvement areas: ${optionDescriptions.join(', ')}\n`;
        }
        

        
        prompt += `\nPlatform: ${feedback.platform}\n\n`;
        
        prompt += `Please create an enhanced image description that addresses the user's requirements. The new description should:\n`;
        prompt += `1. Incorporate the specific requirements\n`;
        prompt += `2. Be optimized for ${feedback.platform} platform\n`;
        prompt += `3. Be detailed and specific for AI image generation\n`;
        prompt += `4. Maintain relevance to the original topic\n`;
        prompt += `5. Be between 50-200 words\n\n`;
        prompt += `Enhanced description:`;
        
        return prompt;
    }

    manuallyEnhanceDescription(originalDescription, feedback) {
        let enhanced = originalDescription;
        
        // Add enhancements based on predefined options
        if (feedback.predefinedOptions) {
            if (feedback.predefinedOptions.includes('more_visuals')) {
                enhanced += ', with rich visual elements and detailed graphics';
            }
            if (feedback.predefinedOptions.includes('better_styling')) {
                enhanced += ', featuring modern design aesthetics and polished styling';
            }
            if (feedback.predefinedOptions.includes('human_component')) {
                enhanced += ', including human elements and people interactions';
            }
            if (feedback.predefinedOptions.includes('topic_relevance')) {
                enhanced += `, closely aligned with ${this.app.currentTopic}`;
            }
            if (feedback.predefinedOptions.includes('professional_look')) {
                enhanced += ', with a professional and polished appearance';
            }
            if (feedback.predefinedOptions.includes('modern_style')) {
                enhanced += ', featuring contemporary and trendy visual style';
            }
        }
        
        // Add user-specific requirements
        if (feedback.comments) {
            enhanced += `, with specific requirements: ${feedback.comments}`;
        }
        
        return enhanced;
    }

    async generateIndividualImage(enhancedDescription, platform) {
        try {
            // Use the new individual regeneration API endpoint
            const imageType = platform === 'blog' ? 'blog' : 'social';
            
            // Get the selected model from feedback
            const selectedModel = this.currentFeedback?.imageModel || 'freepik';
            console.log('🎨 Sending regeneration request with model:', selectedModel);
            
            const requestData = {
                content: this.app.currentBlogContent || enhancedDescription,
                type: imageType,
                platform: platform === 'blog' ? null : platform,
                userFeedback: this.currentFeedback,
                topic: this.app.currentTopic,
                provider: selectedModel  // Pass the selected model to the backend
            };

            const response = await this.apiClient.makeRequest('/images/regenerate-individual', 'POST', requestData);
            
            return response;
        } catch (error) {
            console.error('Error generating individual image:', error);
            throw error;
        }
    }

    updateIndividualImageInUI(newImageResult, platform) {
        // Use the centralized method for consistency  
        this.updateSpecificImageInUI(newImageResult, platform);
        
        // Additional UI updates specific to individual regeneration
        try {
            const platformContainer = document.querySelector(`[data-platform="${platform}"]`);
            if (platformContainer && newImageResult && newImageResult.image && newImageResult.image.generated) {
                const newImageUrl = newImageResult.image.generated[0];
                
                // Update copy buttons
                const copyBtns = platformContainer.querySelectorAll('.copy-image-url');
                copyBtns.forEach(btn => {
                    btn.dataset.url = newImageUrl;
                });
                
                // Update view links
                const viewLinks = platformContainer.querySelectorAll('a[target="_blank"]');
                viewLinks.forEach(link => {
                    link.href = newImageUrl;
                });
            }
        } catch (error) {
            console.error('Error updating additional UI elements:', error);
        }
    }

    showIndividualLoadingState() {
        const loadingElement = document.getElementById('individualRegenerationLoading');
        const formElement = document.getElementById('individualRegenerationForm');
        if (loadingElement && formElement) {
            formElement.style.display = 'none';
            loadingElement.style.display = 'flex';
        }
    }

    hideIndividualLoadingState() {
        const loadingElement = document.getElementById('individualRegenerationLoading');
        const formElement = document.getElementById('individualRegenerationForm');
        if (loadingElement && formElement) {
            loadingElement.style.display = 'none';
            formElement.style.display = 'block';
        }
    }

    showIndividualRegenerationSuccess(platform) {
        const platformName = platform.charAt(0).toUpperCase() + platform.slice(1);
        // You could add a toast notification or success message here
        console.log(`✅ ${platformName} image regenerated successfully!`);
    }

    showIndividualRegenerationError(message) {
        // You could add an error notification here
        console.error('❌ Individual regeneration error:', message);
        alert(`Regeneration failed: ${message}`);
    }

    closeModal() {
        this.modal.classList.remove('active');
        document.body.style.overflow = '';
        
        // Reset state
        setTimeout(() => {
            this.currentType = null;
            this.currentContent = null;
            this.currentSuggestions = null;
            document.getElementById('regenerationForm').reset();
            document.getElementById('regenerationSuggestions').style.display = 'none';
        }, 300);
    }

    async handleRegeneration() {
        const formData = new FormData(document.getElementById('regenerationForm'));
        
        // Collect predefined options
        const selectedOptions = [];
        const predefinedOptionsCheckboxes = document.querySelectorAll('input[name="predefinedOptions"]:checked');
        predefinedOptionsCheckboxes.forEach(checkbox => {
            selectedOptions.push(checkbox.value);
        });
        
        const feedback = {
            comments: formData.get('comments'),
            predefinedOptions: selectedOptions
        };

        // Show loading state
        this.showLoadingState();

        try {
            let result;
            
            switch (this.currentType) {
                case 'blog':
                    result = await this.regenerateBlog(feedback);
                    break;
                case 'image':
                    result = await this.regenerateImages(feedback);
                    break;
                case 'social':
                    result = await this.regenerateSocialMedia(feedback);
                    break;
                default:
                    throw new Error('Unknown content type');
            }

            // Close modal and show success
            this.closeModal();
            this.showRegenerationSuccess(this.currentType);
            
        } catch (error) {
            console.error('Regeneration failed:', error);
            this.showRegenerationError(error.message);
        } finally {
            this.hideLoadingState();
        }
    }

    async regenerateBlog(feedback) {
        console.log('🔄 Regenerating blog with feedback:', feedback);
        
        // Enhance the original prompt with user feedback
        const enhancedPrompt = this.createEnhancedBlogPrompt(feedback);
        
        // Determine length based on feedback
        let length = 'medium'; // default
        if (feedback.predefinedOptions) {
            if (feedback.predefinedOptions.includes('make_shorter')) {
                length = 'short';
                console.log('📏 Adjusting blog length to SHORT based on user feedback');
            } else if (feedback.predefinedOptions.includes('make_longer')) {
                length = 'long';
                console.log('📏 Adjusting blog length to LONG based on user feedback');
            }
        }
        
        // Call the blog generation API with enhanced prompt and adjusted length
        const result = await this.apiClient.generateBlog(
            this.app.currentTopic,
            this.app.currentKeypoints || [],
            this.app.currentKeywords || [],
            length,
            enhancedPrompt,
            ''
        );

        // Update the blog content display
        this.app.currentBlogContent = result;
        this.app.displayBlogContent(result);
        
        // Trigger verification for the new content
        if (this.app.verificationManager) {
            setTimeout(() => {
                this.app.triggerBlogVerification();
            }, 1000);
        }

        return result;
    }

    async regenerateImages(feedback) {
        console.log('🔄 Regenerating images with feedback:', feedback);
        
        // If this is called for individual regeneration, use the individual method
        if (feedback.targetPlatform) {
            return this.regenerateIndividualImage(feedback);
        }
        
        // Get selected model from the "Regenerate All Images" modal
        const modelSelect = document.getElementById('allImagesModelSelect');
        const selectedModel = modelSelect ? modelSelect.value : 'freepik';
        console.log('🎨 Selected model for regenerating all images:', selectedModel);
        
        // Create enhanced image prompt
        const enhancedPrompt = this.createEnhancedImagePrompt(feedback);
        
        // Determine what types of images were generated originally
        const hasBlogImages = this.app.currentBlogContent && this.app.selectedContentTypes?.includes('blog');
        const platforms = this.getCurrentImagePlatforms();
        const hasSocialImages = platforms.length > 0;
        
        console.log('🔄 Regenerating images - Blog:', hasBlogImages, 'Social platforms:', platforms);
        
        let result = {};
        
        // Regenerate BOTH blog and social images if they were both selected
        if (hasBlogImages && hasSocialImages) {
            console.log('🔄 Regenerating BOTH blog and social images');
            result = await this.app.generateImages(
            this.app.currentTopic,
            enhancedPrompt,
            platforms,
                'both',  // Generate both blog AND social images
                [],      // keypoints
                [],      // keywords
                selectedModel  // Override model
            );
        } else if (hasSocialImages) {
            console.log('🔄 Regenerating social images only');
            result = await this.app.generateImages(
                this.app.currentTopic,
                enhancedPrompt,
                platforms,
                'social',
                [],
                [],
                selectedModel
            );
        } else if (hasBlogImages) {
            console.log('🔄 Regenerating blog image only');
            result = await this.app.generateImages(
                this.app.currentTopic,
                enhancedPrompt,
                [],
                'blog',
                [],
                [],
                selectedModel
            );
        }

        return result;
    }

    async regenerateIndividualImage(feedback) {
        console.log('🔄 Regenerating individual image with feedback:', feedback);
        
        try {
            // Use the new individual regeneration API endpoint
            const imageType = feedback.targetPlatform === 'blog' ? 'blog' : 'social';
            
            // Check if user wants to use custom description
            let customDescription = '';
            if (feedback.predefinedOptions && feedback.predefinedOptions.includes('use_custom_description')) {
                const customDescriptionElement = document.getElementById('customImageDescription');
                customDescription = customDescriptionElement ? customDescriptionElement.value.trim() : '';
                console.log('🔄 Using custom description for regeneration:', customDescription);
            }
            
            const requestData = {
                content: this.app.currentBlogContent || this.app.currentTopic,
                type: imageType,
                platform: feedback.targetPlatform === 'blog' ? null : feedback.targetPlatform,
                userFeedback: feedback,
                topic: this.app.currentTopic,
                customDescription: customDescription
            };

            const response = await this.apiClient.makeRequest('/images/regenerate-individual', 'POST', requestData);
            
            // If we get a task_id, poll for completion
            if (response && response.image && response.image.task_id) {
                console.log('🔄 Polling for regeneration completion, task ID:', response.image.task_id);
                const completedResult = await this.pollForImageCompletion(response.image.task_id, feedback.targetPlatform);
                if (completedResult) {
                    // Update UI with completed result
                    this.updateSpecificImageInUI(completedResult, feedback.targetPlatform);
                    this.updateIndividualImageInUI(completedResult, feedback.targetPlatform); // Also update URLs
                    return completedResult;
                }
            }
            
            // Update only the specific image in UI (for immediate results or if no task_id)
            this.updateSpecificImageInUI(response, feedback.targetPlatform);
            this.updateIndividualImageInUI(response, feedback.targetPlatform); // Also update URLs
            
            return response;
        } catch (error) {
            console.error('Error regenerating individual image:', error);
            throw error;
        }
    }

    updateSpecificImageInUI(imageResult, platform) {
        try {
            console.log('🔄 Updating specific image in UI for platform:', platform);
            console.log('🖼️ Image result:', imageResult);

            if (platform === 'blog') {
                // Update blog image using correct selector
                const blogImageContainer = document.querySelector('.blog-image-section .image-preview img');
                if (blogImageContainer && imageResult.image && imageResult.image.generated && imageResult.image.generated[0]) {
                    const newImageUrl = imageResult.image.generated[0];
                    // Add cache-busting timestamp to ensure fresh image loads
                    const cacheBustUrl = newImageUrl + (newImageUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                    console.log('🔄 Updating blog image source to:', cacheBustUrl);
                    blogImageContainer.src = cacheBustUrl;
                    blogImageContainer.onload = () => {
                        console.log('✅ Blog image updated and loaded successfully');
                        blogImageContainer.style.border = '2px solid #48bb78';
                        blogImageContainer.classList.add('loaded');
                    };
                    
                    // CRITICAL: Update View and Copy button URLs (use original URL without cache-bust for download)
                    const blogSection = document.querySelector('.blog-image-section');
                    if (blogSection) {
                        
                        // Update view link
                        const viewLink = blogSection.querySelector('a[target="_blank"]');
                        if (viewLink) {
                            viewLink.href = newImageUrl;
                            console.log('✅ Blog view link updated to:', newImageUrl);
                        }
                        
                        // Update copy button
                        const copyBtn = blogSection.querySelector('.copy-image-url');
                        if (copyBtn) {
                            copyBtn.dataset.url = newImageUrl;
                            console.log('✅ Blog copy button updated');
                        }
                        
                        // CRITICAL FIX: Update download button data-url
                        const downloadBtn = blogSection.querySelector('.download-image-btn');
                        if (downloadBtn) {
                            downloadBtn.dataset.url = newImageUrl;
                            console.log('✅ Blog download button URL updated');
                        }
                    }
                } else {
                    console.warn('❌ Blog image container not found or no image data available');
                    console.log('Available elements:', document.querySelectorAll('.blog-image-section .image-preview img').length);
                }
            } else {
                // Update social media platform image using correct selectors
                const platformContainer = document.querySelector(`[data-platform="${platform}"] .image-preview img`) || 
                                          document.querySelector(`.social-image-item[data-platform="${platform}"] img`);
                if (platformContainer && imageResult.image && imageResult.image.generated && imageResult.image.generated[0]) {
                    const newImageUrl = imageResult.image.generated[0];
                    // Add cache-busting timestamp to ensure fresh image loads
                    const cacheBustUrl = newImageUrl + (newImageUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                    console.log('🔄 Updating social media image source to:', cacheBustUrl);
                    platformContainer.src = cacheBustUrl;
                    platformContainer.onload = () => {
                        console.log(`✅ ${platform} image updated and loaded successfully`);
                        platformContainer.style.border = '2px solid #48bb78';
                        platformContainer.classList.add('loaded');
                    };
                    
                    // CRITICAL: Update View and Copy button URLs for social media
                    const socialSection = document.querySelector(`[data-platform="${platform}"]`) || 
                                         document.querySelector(`.social-image-item[data-platform="${platform}"]`);
                    if (socialSection) {
                        const newImageUrl = imageResult.image.generated[0];
                        
                        // Update view link
                        const viewLink = socialSection.querySelector('a[target="_blank"]');
                        if (viewLink) {
                            viewLink.href = newImageUrl;
                            console.log(`✅ ${platform} view link updated to:`, newImageUrl);
                        }
                        
                        // Update copy button
                        const copyBtn = socialSection.querySelector('.copy-image-url');
                        if (copyBtn) {
                            copyBtn.dataset.url = newImageUrl;
                            console.log(`✅ ${platform} copy button updated`);
                        }
                        
                        // CRITICAL FIX: Update download button data-url
                        const downloadBtn = socialSection.querySelector('.download-image-btn');
                        if (downloadBtn) {
                            downloadBtn.dataset.url = newImageUrl;
                            console.log(`✅ ${platform} download button URL updated`);
                        }
                    }
                } else {
                    console.warn(`Platform container not found for: ${platform}`);
                    // Try to update placeholder structure
                    const socialPlaceholder = document.querySelector(`.image-placeholder[data-platform="${platform}"]`);
                    if (socialPlaceholder && imageResult.image && imageResult.image.generated && imageResult.image.generated[0]) {
                        const imagePreview = socialPlaceholder.querySelector('.image-preview');
                        const img = imagePreview.querySelector('img');
                        if (img) {
                            const placeholderUrl = imageResult.image.generated[0];
                            // Add cache-busting timestamp
                            const cacheBustUrl = placeholderUrl + (placeholderUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                            img.src = cacheBustUrl;
                            imagePreview.style.display = 'block';
                            socialPlaceholder.querySelector('i.fas.fa-clock').style.display = 'none';
                            socialPlaceholder.querySelector('p').style.display = 'none';
                            socialPlaceholder.querySelector('small').style.display = 'none';
                            
                            // Update URLs for placeholder structure too
                            const socialSection = socialPlaceholder.closest('.social-image-item') || socialPlaceholder;
                            if (socialSection) {
                                const newImageUrl = imageResult.image.generated[0];
                                const viewLink = socialSection.querySelector('a[target="_blank"]');
                                if (viewLink) {
                                    viewLink.href = newImageUrl;
                                }
                                const copyBtn = socialSection.querySelector('.copy-image-url');
                                if (copyBtn) {
                                    copyBtn.dataset.url = newImageUrl;
                                }
                                // CRITICAL FIX: Update download button data-url
                                const downloadBtn = socialSection.querySelector('.download-image-btn');
                                if (downloadBtn) {
                                    downloadBtn.dataset.url = newImageUrl;
                                }
                            }
                            console.log(`✅ ${platform} placeholder replaced with image`);
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Error updating specific image in UI:', error);
        }
    }

    async regenerateSocialMedia(feedback) {
        console.log('🔄 Regenerating social media with feedback:', feedback);
        
        // Create enhanced social media prompt
        const enhancedContext = this.createEnhancedSocialPrompt(feedback);
        
        // Regenerate social media posts
        const platforms = ['twitter', 'facebook', 'instagram', 'linkedin'];
        const result = await this.apiClient.generateSocialMediaPosts(
            this.app.currentTopic,
            this.app.currentKeypoints || [],
            this.app.currentKeywords || [],
            platforms,
            1, // postCount
            enhancedContext
        );

        // Update social media display
        this.app.currentSocialMediaContent = result;
        this.app.showSocialMediaOutput(result);
        
        // Trigger verification for the new content
        if (this.app.verificationManager) {
            setTimeout(() => {
                this.app.triggerSocialMediaVerification(result);
            }, 1000);
        }

        return result;
    }

    createEnhancedBlogPrompt(feedback) {
        let enhancedPrompt = `User requirements for content regeneration:\n\n`;
        
        if (feedback.comments) {
            enhancedPrompt += `Specific requirements: ${feedback.comments}\n\n`;
        }
        
        // Add predefined options if selected
        if (feedback.predefinedOptions && feedback.predefinedOptions.length > 0) {
            enhancedPrompt += `Focus areas for improvement: ${feedback.predefinedOptions.map(option => this.getOptionDescription(option, 'blog')).join(', ')}\n\n`;
        }
        


        // Add AI suggestions if available
        if (this.currentSuggestions && this.currentSuggestions.regenerationPrompt) {
            enhancedPrompt += `AI Analysis: ${this.currentSuggestions.regenerationPrompt}\n\n`;
        }

        enhancedPrompt += `Please regenerate the content according to these specific requirements.`;
        
        return enhancedPrompt;
    }

    createEnhancedImagePrompt(feedback) {
        let enhancedPrompt = this.app.currentTopic || '';
        
        if (feedback.comments) {
            enhancedPrompt += `. User requirements: ${feedback.comments}`;
        }
        
        // Add predefined options if selected
        if (feedback.predefinedOptions && feedback.predefinedOptions.length > 0) {
            enhancedPrompt += `. Focus on: ${feedback.predefinedOptions.map(option => this.getOptionDescription(option, 'image')).join(', ')}`;
        }
        


        // Add AI suggestions if available
        if (this.currentSuggestions && this.currentSuggestions.newImagePrompt) {
            enhancedPrompt += `. ${this.currentSuggestions.newImagePrompt}`;
        }

        return enhancedPrompt;
    }

    createEnhancedSocialPrompt(feedback) {
        let enhancedContext = `User requirements for social media content regeneration:\n\n`;
        
        if (feedback.comments) {
            enhancedContext += `Specific requirements: ${feedback.comments}\n\n`;
        }
        
        // Add predefined options if selected
        if (feedback.predefinedOptions && feedback.predefinedOptions.length > 0) {
            enhancedContext += `Focus areas: ${feedback.predefinedOptions.map(option => this.getOptionDescription(option, 'social')).join(', ')}\n\n`;
        }
        


        // Add AI suggestions if available
        if (this.currentSuggestions && this.currentSuggestions.regenerationPrompt) {
            enhancedContext += `AI recommendations: ${this.currentSuggestions.regenerationPrompt}\n\n`;
        }

        return enhancedContext;
    }

    getCurrentImagePlatforms() {
        // Determine current platforms based on app state
        if (this.app.currentSocialMediaContent && this.app.currentSocialMediaContent.posts) {
            return this.app.currentSocialMediaContent.posts.map(post => post.platform);
        }
        return [];
    }

    showLoadingState() {
        document.getElementById('regenerationForm').style.display = 'none';
        document.getElementById('regenerationLoading').style.display = 'flex';
    }

    hideLoadingState() {
        document.getElementById('regenerationForm').style.display = 'block';
        document.getElementById('regenerationLoading').style.display = 'none';
    }

    showRegenerationSuccess(type) {
        // You could add a toast notification here
        console.log(`✅ ${this.getContentTypeLabel(type)} regenerated successfully`);
    }

    showRegenerationError(message) {
        // Show error state in modal
        const loadingElement = document.getElementById('regenerationLoading');
        loadingElement.innerHTML = `
            <i class="fas fa-exclamation-triangle" style="color: #dc3545;"></i>
            <span style="color: #dc3545;">Regeneration failed: ${message}</span>
        `;
        
        setTimeout(() => {
            this.hideLoadingState();
        }, 3000);
    }

    // Called by verification manager when content is below threshold
    showRegenerationSuggestion(type, content, suggestions) {
        if (suggestions && suggestions.shouldRegenerate) {
            // Add a prominent regeneration suggestion to the UI
            this.addRegenerationSuggestionBanner(type, content, suggestions);
        }
    }

    addRegenerationSuggestionBanner(type, content, suggestions) {
        const containerId = this.getContainerIdForType(type);
        const container = document.getElementById(containerId);
        if (!container) return;

        // Remove existing banner
        const existingBanner = container.querySelector('.regeneration-suggestion-banner');
        if (existingBanner) {
            existingBanner.remove();
        }

        // Create suggestion banner
        const bannerHTML = `
            <div class="regeneration-suggestion-banner" style="
                background: #fff3cd;
                border: 1px solid #ffeaa7;
                border-radius: var(--radius);
                padding: var(--space-4);
                margin: var(--space-4) 0;
                display: flex;
                align-items: center;
                gap: var(--space-3);
            ">
                <i class="fas fa-exclamation-triangle" style="color: #856404; font-size: 1.2rem;"></i>
                <div style="flex: 1;">
                    <strong style="color: #856404;">Quality Below Threshold</strong>
                    <p style="margin: var(--space-1) 0 0 0; color: #856404; font-size: 0.9rem;">
                        AI analysis suggests regenerating this content. Click below to improve it with specific feedback.
                    </p>
                </div>
                <button class="regenerate-btn regenerate-suggestion-btn" style="margin: 0;">
                    <i class="fas fa-redo"></i>
                    Improve
                </button>
            </div>
        `;

        container.insertAdjacentHTML('afterbegin', bannerHTML);

        // Bind the suggestion button
        const suggestionBtn = container.querySelector('.regenerate-suggestion-btn');
        suggestionBtn.addEventListener('click', () => {
            this.showModal(type, content, suggestions);
        });
    }

    getContainerIdForType(type) {
        switch (type) {
            case 'blog': return 'blogOutput';
            case 'image': return 'imageOutput';
            case 'social': return 'socialMediaOutput';
            default: return 'blogOutput';
        }
    }

    async pollForImageCompletion(taskId, platform) {
        console.log('🔄 Starting polling for task completion:', taskId);
        const maxAttempts = 15;
        const intervalMs = 10000; // 10 seconds
        
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                console.log(`⏳ Polling attempt ${attempt}/${maxAttempts} for task ${taskId}`);
                
                const statusResult = await this.apiClient.checkImageTaskStatus(taskId);
                console.log('📊 Task status result:', statusResult);
                
                if (statusResult && statusResult.status === 'COMPLETED' && statusResult.generated) {
                    console.log('✅ Task completed successfully!', statusResult);
                    
                    // Format the result to match expected structure
                    return {
                        image: {
                            success: true,
                            generated: statusResult.generated,
                            task_id: taskId,
                            status: 'COMPLETED'
                        }
                    };
                } else if (statusResult && (statusResult.status === 'FAILED' || statusResult.status === 'ERROR')) {
                    console.error('❌ Task failed:', statusResult);
                    throw new Error(`Image generation failed: ${statusResult.status}`);
                } else {
                    console.log(`⏳ Task still in progress (${statusResult?.status}), waiting...`);
                }
                
                // Wait before next poll
                if (attempt < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, intervalMs));
                }
                
            } catch (error) {
                console.error(`❌ Error checking task status (attempt ${attempt}):`, error);
                if (attempt === maxAttempts) {
                    throw error;
                }
                await new Promise(resolve => setTimeout(resolve, intervalMs));
            }
        }
        
        throw new Error(`Task ${taskId} did not complete within ${maxAttempts} attempts`);
    }

    // Show individual regeneration modal for social media posts
    showIndividualPostModal(platform, postData) {
        this.currentPlatform = platform;
        this.currentPostData = postData;
        
        // Create individual post modal HTML
        const modalHTML = this.createIndividualPostModalHTML(platform, postData);
        
        // Remove existing modal if any
        const existingModal = document.getElementById('individualPostRegenerationModal');
        if (existingModal) {
            existingModal.remove();
        }
        
        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        // Get new modal
        this.individualPostModal = document.getElementById('individualPostRegenerationModal');
        
        // Bind events
        this.bindIndividualPostEvents();
        
        // Show modal
        setTimeout(() => {
            this.individualPostModal.classList.add('active');
        }, 10);
    }

    createIndividualPostModalHTML(platform, postData) {
        const platformName = platform.charAt(0).toUpperCase() + platform.slice(1);
        
        return `
            <div id="individualPostRegenerationModal" class="regeneration-modal">
                <div class="regeneration-modal-content">
                    <div class="regeneration-modal-header">
                        <h3><i class="fab fa-${platform}"></i> Regenerate ${platformName} Post</h3>
                        <button class="close-individual-post-modal" type="button">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <div class="regeneration-modal-body">
                        <div class="current-content-preview">
                            <h4>Current Post:</h4>
                            <div class="current-post-content">
                                ${postData.content.replace(/\n/g, '<br>')}
                                <div class="hashtags">${postData.hashtags}</div>
                            </div>
                        </div>
                        
                        <form id="individualPostRegenerationForm">
                            <div class="feedback-section">
                                <label for="postComments">
                                    <i class="fas fa-edit"></i> What would you like to improve?
                                </label>
                                <textarea id="postComments" name="comments" rows="4" 
                                    placeholder="Example: Make it more engaging, add call-to-action, improve hashtags, change tone to be more professional..."></textarea>
                                <div class="feedback-help">
                                    <small><i class="fas fa-lightbulb"></i> <strong>Pro tip:</strong> Be specific about tone, length, hashtags, engagement style, or call-to-action improvements</small>
                                </div>
                            </div>
                            
                            <div class="predefined-options-section">
                                <label>
                                    <i class="fas fa-magic"></i> Quick Improvement Options:
                                </label>
                                <div class="predefined-options-grid" id="individualPostPredefinedOptions"></div>
                                <small class="options-help">Select one or more areas to focus on for improvement</small>
                            </div>
                            
                            <div class="modal-actions">
                                <button type="button" class="btn btn-secondary cancel-individual-post">
                                    <i class="fas fa-times"></i> Cancel
                                </button>
                                <button type="submit" class="btn btn-primary submit-individual-post-regeneration">
                                    <i class="fas fa-redo"></i> Regenerate ${platformName} Post
                                </button>
                            </div>
                        </form>
                        
                        <div id="individualPostRegenerationLoading" class="loading-section" style="display: none;">
                            <div class="spinner"></div>
                            <p>Regenerating ${platformName} post...</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    bindIndividualPostEvents() {
        // Close modal events
        this.individualPostModal.querySelector('.close-individual-post-modal').addEventListener('click', () => {
            this.closeIndividualPostModal();
        });
        
        this.individualPostModal.querySelector('.cancel-individual-post').addEventListener('click', () => {
            this.closeIndividualPostModal();
        });
        
        // Submit regeneration form
        this.individualPostModal.querySelector('#individualPostRegenerationForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            
            // Validate that user has provided some feedback
            const comments = e.target.querySelector('#postComments').value.trim();
            const selectedOptions = e.target.querySelectorAll('input[name="predefinedOptions"]:checked').length;
            
            if (!comments && selectedOptions === 0) {
                // Show validation message
                this.showValidationMessage('Please provide specific feedback or select at least one improvement option to regenerate the post.');
                return;
            }
            
            await this.handleIndividualPostRegeneration();
        });
        
        // Populate predefined options for social media posts
        this.updateIndividualPostPredefinedOptions();
        
        // Click outside to close
        this.individualPostModal.addEventListener('click', (e) => {
            if (e.target === this.individualPostModal) {
                this.closeIndividualPostModal();
            }
        });
    }

    updateIndividualPostPredefinedOptions() {
        const container = this.individualPostModal.querySelector('#individualPostPredefinedOptions');
        if (!container) return;
        
        const socialOptions = this.getPredefinedOptions('social');
        
        container.innerHTML = socialOptions.map(option => `
            <div class="predefined-option" data-value="${option.value}">
                <label>
                    <input type="checkbox" name="predefinedOptions" value="${option.value}">
                    <span class="option-content">
                        <span class="option-icon">${option.icon}</span>
                        <span class="option-title">${option.title}</span>
                        <span class="option-description">${option.description}</span>
                    </span>
                </label>
            </div>
        `).join('');
        
        // Add event listeners for visual feedback
        container.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                const option = e.target.closest('.predefined-option');
                option.classList.toggle('selected', checkbox.checked);
                
                // Show feedback indicator
                const selectedCount = container.querySelectorAll('input[type="checkbox"]:checked').length;
                const helpText = document.querySelector('.options-help');
                if (helpText) {
                    if (selectedCount > 0) {
                        helpText.innerHTML = `<i class="fas fa-check-circle" style="color: #28a745;"></i> ${selectedCount} improvement area${selectedCount > 1 ? 's' : ''} selected`;
                        helpText.style.color = '#28a745';
                    } else {
                        helpText.innerHTML = 'Select one or more areas to focus on for improvement';
                        helpText.style.color = '';
                    }
                }
            });
        });
    }

    async handleIndividualPostRegeneration() {
        const formData = new FormData(document.getElementById('individualPostRegenerationForm'));
        
        // Collect predefined options
        const selectedOptions = [];
        const predefinedOptionsCheckboxes = document.querySelectorAll('#individualPostRegenerationForm input[name="predefinedOptions"]:checked');
        predefinedOptionsCheckboxes.forEach(checkbox => {
            selectedOptions.push(checkbox.value);
        });
        
        const feedback = {
            comments: formData.get('comments'),
            predefinedOptions: selectedOptions,
            targetPlatform: this.currentPlatform,
            postData: this.currentPostData
        };

        console.log('📝 Collected feedback from modal:', {
            comments: feedback.comments,
            selectedOptions: selectedOptions,
            platform: this.currentPlatform,
            hasComments: !!feedback.comments,
            optionCount: selectedOptions.length
        });

        // Show loading state
        this.showIndividualPostLoadingState();

        try {
            console.log('🔄 Starting individual post regeneration for:', this.currentPlatform, feedback);
            
            // Show what feedback will be applied
            this.showFeedbackSummary(feedback);
            
            const result = await this.regenerateIndividualPost(feedback);
            console.log('✅ Individual post regeneration completed:', result);
            
            // Update the specific post in the UI
            this.updateIndividualPostInUI(result, this.currentPlatform);
            
            // Close modal and show success
            this.closeIndividualPostModal();
            this.showIndividualPostRegenerationSuccess(this.currentPlatform);
            
        } catch (error) {
            console.error('Individual post regeneration failed:', error);
            this.showIndividualPostRegenerationError(error.message);
        } finally {
            this.hideIndividualPostLoadingState();
        }
    }

    async regenerateIndividualPost(feedback) {
        console.log('🔄 Regenerating individual post with feedback:', feedback);
        
        try {
            const response = await this.apiClient.makeRequest('/social-media/regenerate-individual', 'POST', {
                platform: feedback.targetPlatform,
                currentPost: feedback.postData,
                userFeedback: feedback,
                topic: this.app.currentTopic,
                keypoints: this.app.currentKeypoints || [],
                keywords: this.app.currentKeywords || []
            });
            
            return response.data || response; // Handle both response structures
        } catch (error) {
            console.error('Error regenerating individual post:', error);
            throw error;
        }
    }

    updateIndividualPostInUI(newPostResult, platform) {
        try {
            console.log('🔄 Updating individual post in UI for platform:', platform);
            console.log('📝 New post result:', newPostResult);

            // Find the specific post element
            const postElement = document.querySelector(`.social-media-post[data-platform="${platform}"]`);
            if (postElement && newPostResult && newPostResult.content) {
                // Update post content
                const postContentDiv = postElement.querySelector('.post-content');
                if (postContentDiv) {
                    postContentDiv.innerHTML = newPostResult.content.replace(/\n/g, '<br>');
                }
                
                // Update hashtags
                const hashtagsDiv = postElement.querySelector('.post-hashtags');
                if (hashtagsDiv && newPostResult.hashtags) {
                    hashtagsDiv.innerHTML = newPostResult.hashtags;
                }
                
                // Update character count
                const lengthSpan = postElement.querySelector('.post-length');
                if (lengthSpan && newPostResult.characterCount) {
                    lengthSpan.textContent = `${newPostResult.characterCount} chars`;
                }
                
                // Update style if provided
                const styleSpan = postElement.querySelector('.post-style');
                if (styleSpan && newPostResult.style) {
                    styleSpan.textContent = newPostResult.style;
                }
                
                // Update copy button with new content
                const copyBtn = postElement.querySelector('.copy-post');
                if (copyBtn && newPostResult.content && newPostResult.hashtags) {
                    copyBtn.dataset.content = encodeURIComponent(newPostResult.content + '\n\n' + newPostResult.hashtags);
                }
                
                // Update regenerate button with new post data
                const regenerateBtn = postElement.querySelector('.regenerate-individual-post-btn');
                if (regenerateBtn) {
                    regenerateBtn.dataset.postData = encodeURIComponent(JSON.stringify(newPostResult));
                }
                
                // Add visual feedback
                postElement.style.border = '2px solid #48bb78';
                postElement.style.borderRadius = '8px';
                setTimeout(() => {
                    postElement.style.border = '';
                    postElement.style.borderRadius = '';
                }, 3000);
                
                console.log(`✅ ${platform} post updated successfully in UI`);
            } else {
                console.warn(`❌ Post element not found for platform: ${platform} or no content in result`);
                console.log('Available post elements:', document.querySelectorAll('.social-media-post').length);
                console.log('Result structure:', Object.keys(newPostResult || {}));
            }
        } catch (error) {
            console.error('Error updating individual post in UI:', error);
        }
    }

    showIndividualPostLoadingState() {
        const form = document.getElementById('individualPostRegenerationForm');
        const loading = document.getElementById('individualPostRegenerationLoading');
        
        if (form) form.style.display = 'none';
        if (loading) loading.style.display = 'flex';
    }

    hideIndividualPostLoadingState() {
        const form = document.getElementById('individualPostRegenerationForm');
        const loading = document.getElementById('individualPostRegenerationLoading');
        
        if (form) form.style.display = 'block';
        if (loading) loading.style.display = 'none';
    }

    closeIndividualPostModal() {
        if (this.individualPostModal) {
            this.individualPostModal.classList.remove('active');
            
            setTimeout(() => {
                if (this.individualPostModal) {
                    this.individualPostModal.remove();
                    this.individualPostModal = null;
                }
            }, 300);
        }
    }

    showIndividualPostRegenerationSuccess(platform) {
        const platformName = platform.charAt(0).toUpperCase() + platform.slice(1);
        
        // Create temporary success notification
        const notification = document.createElement('div');
        notification.className = 'success-notification';
        notification.innerHTML = `
            <div class="success-content">
                <i class="fas fa-check-circle"></i>
                <span>${platformName} post regenerated successfully!</span>
            </div>
        `;
        
        document.body.appendChild(notification);
        
        // Remove after 3 seconds
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }

    showIndividualPostRegenerationError(errorMessage) {
        console.error('Individual post regeneration error:', errorMessage);
        
        // Show error in modal
        const loadingSection = document.getElementById('individualPostRegenerationLoading');
        if (loadingSection) {
            loadingSection.innerHTML = `
                <div class="error-content">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>Regeneration failed: ${errorMessage}</p>
                    <button class="btn btn-secondary retry-regeneration">Try Again</button>
                </div>
            `;
        }
    }

    showValidationMessage(message) {
        // Remove existing validation message
        const existingValidation = this.individualPostModal.querySelector('.validation-message');
        if (existingValidation) {
            existingValidation.remove();
        }
        
        // Create validation message
        const validationDiv = document.createElement('div');
        validationDiv.className = 'validation-message';
        validationDiv.innerHTML = `
            <div class="validation-content">
                <i class="fas fa-exclamation-circle"></i>
                <span>${message}</span>
            </div>
        `;
        
        // Insert before modal actions
        const modalActions = this.individualPostModal.querySelector('.modal-actions');
        modalActions.parentNode.insertBefore(validationDiv, modalActions);
        
        // Remove after 5 seconds
        setTimeout(() => {
            validationDiv.remove();
        }, 5000);
    }

    showFeedbackSummary(feedback) {
        // Update loading section to show what feedback is being applied
        const loadingSection = document.getElementById('individualPostRegenerationLoading');
        if (loadingSection) {
            let feedbackSummary = '';
            
            if (feedback.comments && feedback.comments.trim()) {
                feedbackSummary += `📝 User feedback: "${feedback.comments.substring(0, 100)}${feedback.comments.length > 100 ? '...' : ''}"\n`;
            }
            
            if (feedback.predefinedOptions && feedback.predefinedOptions.length > 0) {
                const optionLabels = feedback.predefinedOptions.map(opt => {
                    const optionsData = this.getPredefinedOptions('social');
                    const option = optionsData.find(o => o.value === opt);
                    return option ? option.title : opt;
                });
                feedbackSummary += `🎯 Focus areas: ${optionLabels.join(', ')}\n`;
            }
            
            loadingSection.innerHTML = `
                <div class="spinner"></div>
                <p>Regenerating ${feedback.targetPlatform} post with your feedback...</p>
                <div class="feedback-being-applied">
                    <small>${feedbackSummary || 'Processing your requirements...'}</small>
                </div>
            `;
        }
    }
}