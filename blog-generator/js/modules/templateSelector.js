import { ApiClient } from './apiClient.js';

export class TemplateSelector {
    constructor(apiClient) {
        this.apiClient = apiClient;
        this.selectedBlogTemplate = null;
        this.selectedSocialTemplate = null;
        this.selectedBlogTemplateInfo = null;
        this.selectedSocialTemplateInfo = null;
        this.blogTemplates = []; // Initialized as empty array
        this.socialTemplates = []; // Initialized as empty array
        this.initializeEventListeners();
    }

    initializeEventListeners() {
        // Blog template confirmation
        document.addEventListener('click', (e) => {
            if (e.target && e.target.id === 'confirmBlogTemplate') {
                this.confirmBlogTemplateSelection();
            }
        });

        // Social template confirmation
        document.addEventListener('click', (e) => {
            if (e.target && e.target.id === 'confirmSocialTemplate') {
                this.confirmSocialTemplateSelection();
            }
        });
    }

    // Show template selection based on content types
    async showTemplateSelection(contentTypes, waitForSelection = false) {
        console.log('TemplateSelector: Showing template selection for:', contentTypes);
        
        const hasBlog = contentTypes.includes('blog');
        const hasSocial = contentTypes.includes('social');
        
        const selectedTemplates = {
            blog: null,
            social: null
        };

        // Show blog template selection if needed
        if (hasBlog) {
            await this.showBlogTemplateSelection();
            if (waitForSelection) {
                selectedTemplates.blog = await this.waitForBlogTemplateSelection();
            }
        }

        // Show social template selection if needed
        if (hasSocial) {
            await this.showSocialTemplateSelection();
            if (waitForSelection) {
                selectedTemplates.social = await this.waitForSocialTemplateSelection();
            }
        }

        return selectedTemplates;
    }

    // Show blog template selection
    async showBlogTemplateSelection() {
        try {
            const templates = await this.apiClient.getBlogTemplates();
            this.blogTemplates = Array.isArray(templates) ? templates : []; // Store templates
            
            // Populate blog template grid
            const blogGrid = document.getElementById('blogTemplateGrid');
            blogGrid.innerHTML = '';

            this.blogTemplates.forEach((template, index) => {
                const templateCard = this.createTemplateCard(template, 'blog', index);
                blogGrid.appendChild(templateCard);
            });

            // Show the blog template selection section
            document.getElementById('blogTemplateSelection').style.display = 'block';
            document.getElementById('confirmBlogTemplate').style.display = 'block';

            // Scroll to the section
            document.getElementById('blogTemplateSelection').scrollIntoView({ behavior: 'smooth' });

        } catch (error) {
            console.error('Error loading blog templates:', error);
            this.blogTemplates = []; // Ensure it's always an array
            this.showError('Failed to load blog templates');
        }
    }

    // Show social template selection
    async showSocialTemplateSelection() {
        try {
            const templates = await this.apiClient.getSocialTemplates();
            this.socialTemplates = Array.isArray(templates) ? templates : []; // Store templates
            
            // Populate social template grid
            const socialGrid = document.getElementById('socialTemplateGrid');
            socialGrid.innerHTML = '';

            this.socialTemplates.forEach((template, index) => {
                const templateCard = this.createTemplateCard(template, 'social', index);
                socialGrid.appendChild(templateCard);
            });

            // Show the social template selection section
            document.getElementById('socialTemplateSelection').style.display = 'block';
            document.getElementById('confirmSocialTemplate').style.display = 'block';

            // Scroll to the section
            document.getElementById('socialTemplateSelection').scrollIntoView({ behavior: 'smooth' });

        } catch (error) {
            console.error('Error loading social templates:', error);
            this.socialTemplates = []; // Ensure it's always an array
            this.showError('Failed to load social templates');
        }
    }

    // Create a template card element
    createTemplateCard(template, type, index) {
        const card = document.createElement('div');
        card.className = 'template-card';
        card.dataset.templateId = template.id;
        card.dataset.templateType = type;

        // Create unique ID for radio button
        const radioId = `${type}_template_${index}`;

        // Get template preview image
        const previewImage = this.getTemplatePreviewImage(type, index);

        card.innerHTML = `
            <input type="radio" name="${type}_template" id="${radioId}" value="${template.id}">
            <label for="${radioId}" style="cursor: pointer; display: block;">
                <div class="template-card-preview">
                    ${previewImage}
                </div>
                <div class="template-card-name">${template.name}</div>
                <div class="template-card-index">Template ${template.index}</div>
            </label>
        `;

        // Add click event to select the template
        card.addEventListener('click', () => {
            // Remove selected class from all cards of this type
            document.querySelectorAll(`.template-card[data-template-type="${type}"]`).forEach(c => {
                c.classList.remove('selected');
            });
            
            // Add selected class to clicked card
            card.classList.add('selected');
            
            // Set the selected template
            if (type === 'blog') {
                this.selectedBlogTemplate = template.id;
            } else if (type === 'social') {
                this.selectedSocialTemplate = template.id;
            }
        });

        return card;
    }

    // Get template preview image based on type and index
    getTemplatePreviewImage(type, index) {
        if (type === 'social') {
            // Use actual social media template images
            const templateNumber = index + 1;
            const imagePath = `Social_Media_Templates/${templateNumber}.png`;
            
            return `<div class="template-image-container" onclick="templateSelector.showImageModal('${imagePath}', 'Social Template ${templateNumber}')">
                        <img src="${imagePath}" alt="Social Template ${templateNumber}" class="template-preview-image" 
                             onload="console.log('✅ Social Template ${templateNumber} loaded')" 
                             onerror="console.log('❌ Social Template ${templateNumber} failed to load:', this.src); this.style.display='none'; this.nextElementSibling.style.display='block';">
                        <div class="template-fallback" style="display:none; width:100%; height:100%; background:#f0f0f0; display:flex; align-items:center; justify-content:center; border-radius:8px;">
                            <i class="fas fa-share-alt" style="font-size:48px; color:#ccc;"></i>
                        </div>
                        <div class="image-overlay">
                            <i class="fas fa-search-plus"></i>
                            <span>Click to enlarge</span>
                        </div>
                    </div>`;
        } else if (type === 'blog') {
            // Use actual blog template images
            const templateNumber = index + 1;
            const imagePath = `Blog_template/${templateNumber}.png`;
            
            return `<div class="template-image-container" onclick="templateSelector.showImageModal('${imagePath}', 'Blog Template ${templateNumber}')">
                        <img src="${imagePath}" alt="Blog Template ${templateNumber}" class="template-preview-image" 
                             onload="console.log('✅ Blog Template ${templateNumber} loaded')" 
                             onerror="console.log('❌ Blog Template ${templateNumber} failed to load:', this.src); this.style.display='none'; this.nextElementSibling.style.display='block';">
                        <div class="template-fallback" style="display:none; width:100%; height:100%; background:#f0f0f0; display:flex; align-items:center; justify-content:center; border-radius:8px;">
                            <i class="fas fa-newspaper" style="font-size:48px; color:#ccc;"></i>
                        </div>
                        <div class="image-overlay">
                            <i class="fas fa-search-plus"></i>
                            <span>Click to enlarge</span>
                        </div>
                    </div>`;
        }
        
        // Fallback to icon
        return `<i class="fas fa-${type === 'blog' ? 'newspaper' : 'share-alt'}"></i>`;
    }

    // Wait for blog template selection
    waitForBlogTemplateSelection() {
        return new Promise((resolve) => {
            this.blogTemplateResolve = resolve;
            
            // Add timeout to prevent hanging forever (30 seconds)
            setTimeout(() => {
                if (this.blogTemplateResolve) {
                    console.log('⏰ Blog template selection timed out, using default template');
                    // Use first available template or null
                    const defaultTemplate = this.blogTemplates && this.blogTemplates.length > 0 
                        ? this.blogTemplates[0].id 
                        : null;
                    if (defaultTemplate && !this.selectedBlogTemplate) {
                        this.selectedBlogTemplate = defaultTemplate;
                        this.selectedBlogTemplateInfo = this.blogTemplates[0];
                    }
                    this.blogTemplateResolve(this.selectedBlogTemplate);
                    this.blogTemplateResolve = null;
                }
            }, 30000);
        });
    }

    // Wait for social template selection
    waitForSocialTemplateSelection() {
        return new Promise((resolve) => {
            this.socialTemplateResolve = resolve;
            
            // Add timeout to prevent hanging forever (30 seconds)
            setTimeout(() => {
                if (this.socialTemplateResolve) {
                    console.log('⏰ Social template selection timed out, using default template');
                    // Use first available template or null
                    const defaultTemplate = this.socialTemplates && this.socialTemplates.length > 0 
                        ? this.socialTemplates[0].id 
                        : null;
                    if (defaultTemplate && !this.selectedSocialTemplate) {
                        this.selectedSocialTemplate = defaultTemplate;
                        this.selectedSocialTemplateInfo = this.socialTemplates[0];
                    }
                    this.socialTemplateResolve(this.selectedSocialTemplate);
                    this.socialTemplateResolve = null;
                }
            }, 30000);
        });
    }

    // Confirm blog template selection
    async confirmBlogTemplateSelection() {
        if (!this.selectedBlogTemplate) {
            this.showError('Please select a blog template');
            return;
        }

        try {
            console.log('Confirming blog template:', this.selectedBlogTemplate);
            console.log('Available blog templates:', this.blogTemplates);
            
            // Set the selected template on the backend
            await this.apiClient.setBlogTemplate(this.selectedBlogTemplate);
            
            // Store selected template info for display
            this.selectedBlogTemplateInfo = Array.isArray(this.blogTemplates) 
                ? this.blogTemplates.find(t => t.id === this.selectedBlogTemplate) 
                : { id: this.selectedBlogTemplate, name: 'Blog Template' };
            
            console.log('Selected blog template info:', this.selectedBlogTemplateInfo);
            
            // Keep the blog template selection section visible for easy template switching
            // document.getElementById('blogTemplateSelection').style.display = 'none';
            
            // Update the template display in the main app
            if (window.blogGeneratorApp && typeof window.blogGeneratorApp.updateSelectedTemplatesDisplay === 'function') {
                window.blogGeneratorApp.updateSelectedTemplatesDisplay();
            }
            
            // Resolve the promise
            if (this.blogTemplateResolve) {
                this.blogTemplateResolve(this.selectedBlogTemplate);
            }
            
            console.log('Blog template selected:', this.selectedBlogTemplate);
        } catch (error) {
            console.error('Error setting blog template:', error);
            this.showError('Failed to set blog template');
        }
    }

    // Confirm social template selection
    async confirmSocialTemplateSelection() {
        if (!this.selectedSocialTemplate) {
            this.showError('Please select a social media template');
            return;
        }
        try {
            console.log('Confirming social template:', this.selectedSocialTemplate);
            console.log('Available social templates:', this.socialTemplates);
            await this.apiClient.setSocialTemplate(this.selectedSocialTemplate);
            this.selectedSocialTemplateInfo = Array.isArray(this.socialTemplates) 
                ? this.socialTemplates.find(t => t.id === this.selectedSocialTemplate) 
                : { id: this.selectedSocialTemplate, name: 'Social Template' }; // Fallback
            console.log('Selected social template info:', this.selectedSocialTemplateInfo);
            // Keep the social template selection section visible for easy template switching
            // document.getElementById('socialTemplateSelection').style.display = 'none';
            if (window.blogGeneratorApp && typeof window.blogGeneratorApp.updateSelectedTemplatesDisplay === 'function') {
                window.blogGeneratorApp.updateSelectedTemplatesDisplay();
            }
            if (this.socialTemplateResolve) {
                this.socialTemplateResolve(this.selectedSocialTemplate);
            }
            console.log('Social template selected:', this.selectedSocialTemplate);
        } catch (error) {
            console.error('Error setting social template:', error);
            this.showError('Failed to set social media template');
        }
    }

    // Get selected blog template info
    getSelectedBlogTemplateInfo() {
        return this.selectedBlogTemplateInfo;
    }

    // Get selected social template info
    getSelectedSocialTemplateInfo() {
        return this.selectedSocialTemplateInfo;
    }

    // Show error message
    showError(message) {
        console.error('TemplateSelector Error:', message);
        // You can implement a proper error display here
        alert(message);
    }

    // Show image modal for template enlargement
    showImageModal(imagePath, title) {
        // Create modal if it doesn't exist
        let modal = document.getElementById('templateImageModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'templateImageModal';
            modal.className = 'template-image-modal';
            modal.innerHTML = `
                <div class="modal-overlay" onclick="templateSelector.closeImageModal()"></div>
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 id="modalTitle">${title}</h3>
                        <button class="modal-close" onclick="templateSelector.closeImageModal()">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <div class="modal-body">
                        <img id="modalImage" src="${imagePath}" alt="${title}" class="modal-image">
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        } else {
            // Update existing modal
            document.getElementById('modalTitle').textContent = title;
            document.getElementById('modalImage').src = imagePath;
            document.getElementById('modalImage').alt = title;
        }

        // Show modal
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden'; // Prevent background scrolling
    }

    // Close image modal
    closeImageModal() {
        const modal = document.getElementById('templateImageModal');
        if (modal) {
            modal.style.display = 'none';
            document.body.style.overflow = 'auto'; // Restore scrolling
        }
    }
}