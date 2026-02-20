export class VerificationManager {
    constructor(apiClient) {
        this.apiClient = apiClient;
        this.verificationResults = null;
        this.isDrawerOpen = false;
        
        this.initializeElements();
        this.bindEvents();
    }

    initializeElements() {
        this.trigger = document.getElementById('verificationTrigger');
        this.drawer = document.getElementById('verificationDrawer');
        this.overlay = document.getElementById('verificationOverlay');
        this.closeBtn = document.getElementById('verificationClose');
        this.content = document.getElementById('verificationContent');
    }

    bindEvents() {
        // Open drawer
        this.trigger?.addEventListener('click', () => this.openDrawer());
        
        // Close drawer
        this.closeBtn?.addEventListener('click', () => this.closeDrawer());
        this.overlay?.addEventListener('click', () => this.closeDrawer());
        
        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isDrawerOpen) {
                this.closeDrawer();
            }
        });
    }

    openDrawer() {
        this.isDrawerOpen = true;
        this.drawer?.classList.add('open');
        this.overlay?.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    closeDrawer() {
        this.isDrawerOpen = false;
        this.drawer?.classList.remove('open');
        this.overlay?.classList.remove('open');
        document.body.style.overflow = '';
    }

    // Verify blog content and images comprehensively
    async verifyContent(contentData) {
        try {
            console.log('🔍 Starting content verification...');
            
            // Determine if this is a partial update or complete verification
            const hasImages = contentData.imageUrls && contentData.imageUrls.length > 0;
            const hasBlogContent = contentData.blogContent && contentData.blogContent.trim();
            
            // Show loading state with context
            this.showLoadingState(hasImages, hasBlogContent);
            
            const verificationData = {
                blogContent: contentData.blogContent,
                imageUrls: contentData.imageUrls || [],
                topic: contentData.topic,
                contentType: contentData.contentType, // 'custom' or 'trending'
                customTopicData: contentData.customTopicData,
                trendingTopic: contentData.trendingTopic
            };
            
            // Use direct fetch for verification since it doesn't follow the standard data wrapper format
            const response = await fetch(`${this.apiClient.baseUrl}/api/verification/verify-comprehensive`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(verificationData)
            });
            
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
            }
            
            const responseData = await response.json();
            
            if (responseData.success) {
                // Merge with existing results if we have them
                if (this.verificationResults && this.shouldMergeResults(contentData)) {
                    this.verificationResults = this.mergeVerificationResults(this.verificationResults, responseData);
                } else {
                    this.verificationResults = responseData;
                }
                
                this.displayResults(this.verificationResults);
                this.updateTriggerState('has-results');
                console.log('✅ Content verification completed');
            } else {
                throw new Error(responseData.error || 'Verification failed');
            }
            
        } catch (error) {
            console.error('❌ Content verification error:', error);
            this.showError(error.message);
            this.updateTriggerState('error');
        }
    }

    // Determine if we should merge results or replace them
    shouldMergeResults(contentData) {
        if (!this.verificationResults) return false;
        
        // If we have existing results and this is an incremental update (like adding images)
        const existingHasBlog = this.verificationResults.blogVerification?.success;
        const existingHasImages = this.verificationResults.imageVerification?.success;
        const newHasImages = contentData.imageUrls && contentData.imageUrls.length > 0;
        
        // Merge if we're adding images to existing blog verification
        return existingHasBlog && !existingHasImages && newHasImages;
    }

    // Merge verification results intelligently
    mergeVerificationResults(existing, newResults) {
        const merged = { ...existing };
        
        // Update image verification if new results have it
        if (newResults.imageVerification && newResults.imageVerification.success) {
            merged.imageVerification = newResults.imageVerification;
        }
        
        // Update blog verification if new results have it  
        if (newResults.blogVerification && newResults.blogVerification.success) {
            merged.blogVerification = newResults.blogVerification;
        }
        
        // Update overall status
        merged.overallStatus = this.calculateMergedStatus(merged);
        merged.timestamp = newResults.timestamp;
        
        return merged;
    }

    // Calculate overall status from merged results
    calculateMergedStatus(results) {
        let blogPassed = false;
        let imagesPassed = false;
        
        // Check blog verification
        if (results.blogVerification && results.blogVerification.success && results.blogVerification.meetsThreshold) {
            blogPassed = true;
        }
        
        // Check image verification
        if (results.imageVerification && results.imageVerification.success) {
            if (results.imageVerification.summary && results.imageVerification.summary.overallStatus === 'passed') {
                imagesPassed = true;
            }
        } else if (!results.imageVerification) {
            // If no images to verify, consider images as passed
            imagesPassed = true;
        }
        
        if (blogPassed && imagesPassed) {
            return 'excellent';
        } else if (blogPassed || imagesPassed) {
            return 'good';
        } else {
            return 'needs_improvement';
        }
    }

    // Show loading state in drawer
    showLoadingState(hasImages = false, hasBlogContent = false) {
        this.updateTriggerState('loading');
        
        let statusText = 'Verifying Content...';
        let descriptionText = 'Claude AI is analyzing your content';
        
        if (hasBlogContent && hasImages) {
            statusText = 'Comprehensive Verification...';
            descriptionText = 'Claude AI is analyzing content and images...';
        } else if (hasBlogContent) {
            statusText = 'Verifying Content...';
            descriptionText = 'Claude AI is analyzing content quality...';
        } else if (hasImages) {
            statusText = 'Verifying Images...';
            descriptionText = 'Claude AI is analyzing image relevance...';
        }
        
        if (this.content) {
            this.content.innerHTML = `
                <div class="verification-summary">
                    <div class="verification-summary-header">
                        <div class="verification-status loading">
                            <i class="fas fa-spinner fa-spin"></i>
                            ${statusText}
                        </div>
                    </div>
                    <p style="text-align: center; color: var(--text-secondary); margin: 0;">
                        ${descriptionText}
                    </p>
                </div>
            `;
        }
    }

    // Update trigger button state
    updateTriggerState(state) {
        if (!this.trigger) return;
        
        // Remove all state classes
        this.trigger.classList.remove('loading', 'has-results', 'error');
        
        // Add new state
        if (state) {
            this.trigger.classList.add(state);
        }
        
        // Update icon
        const icon = this.trigger.querySelector('i');
        if (icon) {
            icon.className = state === 'loading' ? 'fas fa-spinner fa-spin' : 'fas fa-shield-alt';
        }
    }

    // Display verification results
    displayResults(results) {
        if (!this.content) return;
        
        const html = this.createResultsHTML(results);
        this.content.innerHTML = html;
        
        // Bind regeneration suggestion buttons
        this.bindRegenerationButtons(results);
    }

    // Create HTML for verification results
    createResultsHTML(results) {
        const overallScore = this.calculateOverallScore(results);
        const statusClass = results.overallStatus || 'unknown';
        const statusText = this.getStatusText(statusClass);
        
        let html = `
            <div class="verification-summary">
                <div class="verification-summary-header">
                    <div class="verification-status ${statusClass}">
                        <i class="fas ${this.getStatusIcon(statusClass)}"></i>
                        ${statusText}
                    </div>
                    <div class="verification-score">${overallScore}%</div>
                </div>
                <p style="margin: 0; font-size: 0.875rem; color: var(--text-secondary);">
                    ${this.getVerificationTypeDescription(results)} • Topic: ${results.topic}
                </p>
            </div>
        `;

        // Blog verification section
        if (results.blogVerification) {
            html += this.createBlogVerificationHTML(results.blogVerification);
        }

        // Social media verification section
        if (results.socialMediaVerification) {
            html += this.createSocialMediaVerificationHTML(results.socialMediaVerification);
        }

        // Image verification section
        if (results.imageVerification) {
            html += this.createImageVerificationHTML(results.imageVerification);
        }

        // Timestamp
        html += `
            <div class="verification-timestamp">
                Verified on ${new Date(results.timestamp).toLocaleString()}
            </div>
        `;

        return html;
    }

    // Create blog verification HTML
    createBlogVerificationHTML(blogVerification) {
        if (!blogVerification.success) {
            return `
                <div class="verification-section">
                    <h4><i class="fas fa-file-alt"></i> Blog Content</h4>
                    <div class="verification-details">
                        <strong>Error:</strong> ${blogVerification.error || 'Verification failed'}
                    </div>
                </div>
            `;
        }

        const criteria = this.getBlogCriteria(blogVerification);
        
        let html = `
            <div class="verification-section">
                <h4><i class="fas fa-file-alt"></i> Blog Content Verification</h4>
                <div class="verification-criteria">
        `;

        criteria.forEach(criterion => {
            html += `
                <div class="verification-criteria-item">
                    <span class="verification-criteria-name">${criterion.name}</span>
                    <span class="verification-criteria-score">${criterion.score}%</span>
                </div>
            `;
        });

        html += `</div>`;

        // Add recommendations if available
        if (blogVerification.recommendations && blogVerification.recommendations.length > 0) {
            html += `
                <div class="verification-recommendations">
                    <h5>Recommendations</h5>
                    <ul>
                        ${blogVerification.recommendations.map(rec => `<li>${rec}</li>`).join('')}
                    </ul>
                </div>
            `;
        }

        // Add regeneration suggestions if content is below threshold
        if (blogVerification.regenerationSuggestions && blogVerification.regenerationSuggestions.shouldRegenerate) {
            html += this.createRegenerationSuggestionsHTML(blogVerification.regenerationSuggestions, 'blog');
        }

        html += `</div>`;
        return html;
    }

    // Create social media verification HTML
    createSocialMediaVerificationHTML(socialMediaVerification) {
        if (!socialMediaVerification.success) {
            return `
                <div class="verification-section">
                    <h4><i class="fas fa-share-alt"></i> Social Media Posts</h4>
                    <div class="verification-details">
                        <strong>Error:</strong> ${socialMediaVerification.error || 'Verification failed'}
                    </div>
                </div>
            `;
        }

        const criteria = this.getSocialMediaCriteria(socialMediaVerification);
        
        let html = `
            <div class="verification-section">
                <h4><i class="fas fa-share-alt"></i> Social Media Posts Verification</h4>
                <div class="verification-criteria">
        `;

        criteria.forEach(criterion => {
            html += `
                <div class="verification-criteria-item">
                    <span class="verification-criteria-name">${criterion.name}</span>
                    <span class="verification-criteria-score">${criterion.score}%</span>
                </div>
            `;
        });

        html += `</div>`;

        // Add platform-specific breakdown if available
        if (socialMediaVerification.platformOptimization?.platformBreakdown) {
            html += `
                <div class="verification-platform-breakdown">
                    <h5>Platform Analysis</h5>
                    <div class="platform-scores">
            `;
            
            Object.entries(socialMediaVerification.platformOptimization.platformBreakdown).forEach(([platform, details]) => {
                html += `
                    <div class="platform-score-item">
                        <span class="platform-name">
                            <i class="fab fa-${platform}"></i>
                            ${platform.charAt(0).toUpperCase() + platform.slice(1)}
                        </span>
                        <span class="platform-score">${details.score}%</span>
                    </div>
                `;
            });
            
            html += `
                    </div>
                </div>
            `;
        }

        // Add recommendations if available
        if (socialMediaVerification.recommendations && socialMediaVerification.recommendations.length > 0) {
            html += `
                <div class="verification-recommendations">
                    <h5>Recommendations</h5>
                    <ul>
                        ${socialMediaVerification.recommendations.map(rec => `<li>${rec}</li>`).join('')}
                    </ul>
                </div>
            `;
        }

        // Add regeneration suggestions if content is below threshold
        if (socialMediaVerification.regenerationSuggestions && socialMediaVerification.regenerationSuggestions.shouldRegenerate) {
            html += this.createRegenerationSuggestionsHTML(socialMediaVerification.regenerationSuggestions, 'social');
        }

        html += `</div>`;
        return html;
    }

    // Create image verification HTML
    createImageVerificationHTML(imageVerification) {
        if (!imageVerification.success) {
            return `
                <div class="verification-section">
                    <h4><i class="fas fa-images"></i> Image Verification</h4>
                    <div class="verification-details">
                        <strong>Error:</strong> ${imageVerification.error || 'Verification failed'}
                    </div>
                </div>
            `;
        }

        const summary = imageVerification.summary;
        
        let html = `
            <div class="verification-section">
                <h4><i class="fas fa-images"></i> Image Relevance</h4>
                <div class="verification-criteria">
                    <div class="verification-criteria-item">
                        <span class="verification-criteria-name">Average Score</span>
                        <span class="verification-criteria-score">${summary.averageScore}%</span>
                    </div>
                    <div class="verification-criteria-item">
                        <span class="verification-criteria-name">Images Passed (≥80%)</span>
                        <span class="verification-criteria-score">${summary.passedThreshold}/${summary.totalImages}</span>
                    </div>
                </div>
        `;

        // Image grid
        if (imageVerification.results && imageVerification.results.length > 0) {
            html += `
                <div class="verification-image-grid">
            `;

            imageVerification.results.forEach(result => {
                const passed = result.meetsThreshold;
                html += `
                    <div class="verification-image-item">
                        <img src="${result.imageUrl}" alt="Verified image" class="verification-image-thumb" loading="lazy">
                        <div class="verification-image-info">
                            <div class="verification-image-score">${result.relevanceScore || 0}%</div>
                            <div class="verification-image-status ${passed ? 'passed' : 'failed'}">
                                ${passed ? '✓ Relevant' : '✗ Needs Review'}
                            </div>
                        </div>
                    </div>
                `;
            });

            html += `</div>`;
        }

        html += `</div>`;
        return html;
    }

    // Get blog verification criteria
    getBlogCriteria(verification) {
        const criteria = [];
        
        if (verification.topicCoverage) {
            criteria.push({ name: 'Topic Coverage', score: verification.topicCoverage.score });
        }
        
        if (verification.contentQuality) {
            criteria.push({ name: 'Content Quality', score: verification.contentQuality.score });
        }
        
        if (verification.keyPointsInclusion) {
            criteria.push({ name: 'Key Points', score: verification.keyPointsInclusion.score });
        }
        
        if (verification.keywordIntegration) {
            criteria.push({ name: 'Keywords', score: verification.keywordIntegration.score });
        }
        
        // For trending topics
        if (verification.factualAccuracy) {
            criteria.push({ name: 'Factual Accuracy', score: verification.factualAccuracy.score });
        }
        
        if (verification.currency) {
            criteria.push({ name: 'Currency', score: verification.currency.score });
        }
        
        if (verification.trendingRelevance) {
            criteria.push({ name: 'Trending Relevance', score: verification.trendingRelevance.score });
        }
        
        return criteria;
    }

    // Get social media verification criteria
    getSocialMediaCriteria(verification) {
        const criteria = [];
        
        if (verification.topicAlignment) {
            criteria.push({ name: 'Topic Alignment', score: verification.topicAlignment.score });
        }
        
        if (verification.platformOptimization) {
            criteria.push({ name: 'Platform Optimization', score: verification.platformOptimization.score });
        }
        
        if (verification.contentConsistency) {
            criteria.push({ name: 'Content Consistency', score: verification.contentConsistency.score });
        }
        
        if (verification.engagementPotential) {
            criteria.push({ name: 'Engagement Potential', score: verification.engagementPotential.score });
        }
        
        if (verification.hashtagRelevance) {
            criteria.push({ name: 'Hashtag Relevance', score: verification.hashtagRelevance.score });
        }
        
        if (verification.professionalQuality) {
            criteria.push({ name: 'Professional Quality', score: verification.professionalQuality.score });
        }
        
        return criteria;
    }

    // Create regeneration suggestions HTML
    createRegenerationSuggestionsHTML(suggestions, contentType) {
        if (!suggestions || !suggestions.shouldRegenerate) {
            return '';
        }

        let html = `
            <div class="verification-regeneration-suggestion">
                <div class="regeneration-suggestion-header">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h5>Quality Below Threshold - Regeneration Recommended</h5>
                </div>
                <div class="regeneration-suggestion-content">
                    <p>AI analysis suggests regenerating this ${contentType === 'blog' ? 'blog content' : 'social media posts'} to improve quality.</p>
        `;

        // Add primary issues
        if (suggestions.primaryIssues && suggestions.primaryIssues.length > 0) {
            html += `
                <div class="primary-issues">
                    <strong>Main Issues:</strong>
                    <ul>
                        ${suggestions.primaryIssues.map(issue => `<li>${issue}</li>`).join('')}
                    </ul>
                </div>
            `;
        }

        // Add specific improvements based on content type
        if (suggestions.specificImprovements) {
            html += '<div class="specific-improvements"><strong>Suggested Improvements:</strong><ul>';
            
            Object.entries(suggestions.specificImprovements).forEach(([key, value]) => {
                if (value && value.trim()) {
                    html += `<li><strong>${this.formatImprovementKey(key)}:</strong> ${value}</li>`;
                }
            });
            
            html += '</ul></div>';
        }

        // Add regeneration button
        html += `
                    <div class="regeneration-suggestion-action">
                        <button class="btn-regenerate-suggestion" data-type="${contentType}" data-suggestions="${encodeURIComponent(JSON.stringify(suggestions))}">
                            <i class="fas fa-redo"></i>
                            Regenerate ${contentType === 'blog' ? 'Blog Content' : 'Social Media Posts'}
                        </button>
                    </div>
                </div>
            </div>
        `;

        return html;
    }

    // Bind regeneration suggestion buttons
    bindRegenerationButtons(results) {
        const buttons = this.content.querySelectorAll('.btn-regenerate-suggestion');
        buttons.forEach(button => {
            button.addEventListener('click', (e) => {
                const type = e.target.closest('.btn-regenerate-suggestion').dataset.type;
                const suggestions = JSON.parse(decodeURIComponent(e.target.closest('.btn-regenerate-suggestion').dataset.suggestions));
                
                // Get current content based on type
                let currentContent = null;
                if (type === 'blog' && window.regenerationManager) {
                    currentContent = {
                        content: window.regenerationManager.app.currentBlogContent,
                        topic: window.regenerationManager.app.currentTopic,
                        keypoints: window.regenerationManager.app.currentKeypoints,
                        keywords: window.regenerationManager.app.currentKeywords
                    };
                } else if (type === 'social' && window.regenerationManager) {
                    currentContent = {
                        content: window.regenerationManager.app.currentSocialMediaContent,
                        topic: window.regenerationManager.app.currentTopic,
                        keypoints: window.regenerationManager.app.currentKeypoints,
                        keywords: window.regenerationManager.app.currentKeywords
                    };
                }
                
                // Show regeneration modal with suggestions
                if (window.regenerationManager) {
                    window.regenerationManager.showModal(type, currentContent, suggestions);
                }
            });
        });
    }

    // Format improvement key for display
    formatImprovementKey(key) {
        return key.replace(/([A-Z])/g, ' $1')
                 .replace(/^./, str => str.toUpperCase())
                 .trim();
    }

    // Calculate overall score
    calculateOverallScore(results) {
        let totalScore = 0;
        let count = 0;
        
        if (results.blogVerification && results.blogVerification.overallScore) {
            totalScore += results.blogVerification.overallScore;
            count++;
        }
        
        if (results.socialMediaVerification && results.socialMediaVerification.overallScore) {
            totalScore += results.socialMediaVerification.overallScore;
            count++;
        }
        
        if (results.imageVerification && results.imageVerification.summary) {
            totalScore += results.imageVerification.summary.averageScore;
            count++;
        }
        
        return count > 0 ? Math.round(totalScore / count) : 0;
    }

    // Get status text
    getStatusText(status) {
        switch (status) {
            case 'excellent': return 'Excellent Quality';
            case 'good': return 'Good Quality';
            case 'needs_improvement': return 'Needs Improvement';
            default: return 'Unknown';
        }
    }

    // Get status icon
    getStatusIcon(status) {
        switch (status) {
            case 'excellent': return 'fa-check-circle';
            case 'good': return 'fa-check';
            case 'needs_improvement': return 'fa-exclamation-triangle';
            default: return 'fa-question-circle';
        }
    }

    // Get verification type description
    getVerificationTypeDescription(results) {
        const hasBlog = results.blogVerification?.success;
        const hasImages = results.imageVerification?.success;
        const hasSocialMedia = results.socialMediaVerification?.success;
        const imageCount = results.imageVerification?.results?.length || 0;
        const isSpecificSocial = results.isSpecificVerification === 'social_media_posts';
        const isSpecificSocialImages = results.isSpecificVerification === 'social_media_images';
        const isSpecificBlogImages = results.isSpecificVerification === 'blog_images';
        
        if (hasSocialMedia && hasImages) {
            return `Social media posts + ${imageCount} images verified by Claude AI`;
        } else if (hasSocialMedia || isSpecificSocial) {
            return 'Social media posts alignment verified by Claude AI';
        } else if (isSpecificSocialImages) {
            return `${imageCount} social media images verified by Claude AI`;
        } else if (isSpecificBlogImages) {
            return `${imageCount} blog images verified by Claude AI`;
        } else if (hasBlog && hasImages) {
            return `Content + ${imageCount} images verified by Claude AI`;
        } else if (hasBlog) {
            return 'Content verified by Claude AI';
        } else if (hasImages) {
            return `${imageCount} images verified by Claude AI`;
        } else {
            return 'Verified by Claude AI';
        }
    }

    // Show error state
    showError(message) {
        if (this.content) {
            this.content.innerHTML = `
                <div class="verification-summary">
                    <div class="verification-summary-header">
                        <div class="verification-status needs_improvement">
                            <i class="fas fa-exclamation-triangle"></i>
                            Verification Error
                        </div>
                    </div>
                    <div class="verification-details">
                        <strong>Error:</strong> ${message}
                    </div>
                </div>
            `;
        }
    }

    // Check if verification is available
    async checkVerificationStatus() {
        try {
            console.log('🔍 Checking verification status with API...');
            
            const response = await fetch(`${this.apiClient.baseUrl}/api/verification/status`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const responseData = await response.json();
            console.log('🔍 Verification status response:', responseData);
            
            const isAvailable = responseData.success && responseData.services?.claudeVerification;
            console.log('🔍 Claude verification available:', isAvailable);
            
            return isAvailable;
        } catch (error) {
            console.warn('Could not check verification service status:', error);
            return false;
        }
    }

    // Get current verification results
    getResults() {
        return this.verificationResults;
    }

    // Clear results
    clearResults() {
        this.verificationResults = null;
        this.updateTriggerState(null);
        
        if (this.content) {
            this.content.innerHTML = `
                <div class="verification-empty">
                    <i class="fas fa-shield-alt"></i>
                    <p>No verification results yet</p>
                    <small>Content verification will appear here after generation</small>
                </div>
            `;
        }
    }

    // Test function for debugging - can be called from browser console
    async testVerification() {
        console.log('🧪 Testing verification manually...');
        
        const testData = {
            blogContent: "# Test Blog\n\nThis is a test blog post about mental health awareness in the workplace. It covers important topics like employee wellbeing, stress management, and creating supportive work environments.",
            topic: "Mental Health Awareness",
            contentType: "trending",
            trendingTopic: "Mental Health Awareness",
            imageUrls: []
        };
        
        try {
            await this.verifyContent(testData);
            console.log('✅ Test verification completed');
        } catch (error) {
            console.error('❌ Test verification failed:', error);
        }
    }
}