const axios = require('axios');

class WordPressService {
    constructor() {
        this.siteUrl = process.env.WORDPRESS_SITE_URL;
        this.username = process.env.WORDPRESS_USERNAME;
        this.appPassword = process.env.WORDPRESS_APP_PASSWORD;
        this.apiUrl = `${this.siteUrl}/wp-json/wp/v2`;
        
        console.log('🔍 WordPress Service Initialization:');
        console.log('Site URL:', this.siteUrl ? '✅ SET' : '❌ NOT SET');
        console.log('Username:', this.username ? '✅ SET' : '❌ NOT SET');
        console.log('App Password:', this.appPassword ? '✅ SET' : '❌ NOT SET');
    }

    /**
     * Get authentication headers for WordPress API
     * @returns {Object} - Headers with basic auth
     */
    getAuthHeaders() {
        const credentials = Buffer.from(`${this.username}:${this.appPassword}`).toString('base64');
        return {
            'Authorization': `Basic ${credentials}`,
            'Content-Type': 'application/json'
        };
    }

    /**
     * Test WordPress connection
     * @returns {Promise<Object>} - Connection test result
     */
    async testConnection() {
        try {
            if (!this.siteUrl || !this.username || !this.appPassword) {
                return {
                    success: false,
                    error: 'WordPress credentials not configured'
                };
            }

            console.log('🔍 Testing WordPress connection to:', this.apiUrl);
            
            const response = await axios.get(`${this.apiUrl}/users/me`, {
                headers: this.getAuthHeaders()
            });

            console.log('✅ WordPress connection successful:', response.data.name);

            return {
                success: true,
                data: {
                    name: response.data.name,
                    siteUrl: this.siteUrl,
                    apiUrl: this.apiUrl
                }
            };
        } catch (error) {
            console.error('❌ WordPress connection failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Upload image to WordPress media library
     * @param {string} imageUrl - URL of the image to upload
     * @param {string} title - Title for the image
     * @returns {Promise<Object>} - Upload result with media ID and URL
     */
    async uploadImage(imageUrl, title = 'Blog Image') {
        try {
            console.log('📤 Uploading image to WordPress:', imageUrl);
            
            // Download the image
            const imageResponse = await axios.get(imageUrl, {
                responseType: 'arraybuffer'
            });

            // Create form data for upload
            const FormData = require('form-data');
            const form = new FormData();
            
            form.append('file', imageResponse.data, {
                filename: title.replace(/[^a-zA-Z0-9]/g, '_') + '.jpg',
                contentType: 'image/jpeg'
            });
            form.append('title', title);
            form.append('alt_text', title);

            const uploadResponse = await axios.post(`${this.apiUrl}/media`, form, {
                headers: {
                    ...form.getHeaders(),
                    'Authorization': this.getAuthHeaders().Authorization
                }
            });

            console.log('✅ Image uploaded successfully:', uploadResponse.data.id);

            return {
                success: true,
                data: {
                    id: uploadResponse.data.id,
                    url: uploadResponse.data.source_url,
                    title: uploadResponse.data.title.rendered
                }
            };
        } catch (error) {
            console.error('❌ Image upload failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Format content for WordPress (generate clean HTML code)
     * @param {string} content - Raw content to format
     * @returns {string} - Formatted HTML content
     */
    formatContentForWordPress(content) {
        if (!content) return '';

        // Check if content is already proper HTML (from blogService)
        // If it has <details> tags, it's already properly formatted - preserve it!
        const hasProperHTML = content.includes('<details>') || content.includes('<h1>') || content.includes('<h2>');
        
        if (hasProperHTML) {
            // Content is already HTML - just clean it up, don't transform
            return this.cleanupExistingHTML(content);
        }

        // Remove Divi shortcodes
        let formattedContent = content.replace(/\[et_pb_[^\]]*\]/g, '');
        
        // Normalize line endings
        formattedContent = formattedContent
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n');
        
        // Handle headers first
        formattedContent = formattedContent
            .replace(/^### (.*$)/gm, '<h3>$1</h3>')
            .replace(/^## (.*$)/gm, '<h2>$1</h2>')
            .replace(/^# (.*$)/gm, '<h1>$1</h1>');
        
        // Handle bold and italic formatting
        formattedContent = formattedContent
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>');
        
        // Split into sections by headers
        const sections = formattedContent.split(/(?=^<h[1-3]>)/gm);
        
        formattedContent = sections.map(section => {
            let sectionFormatted = section.trim();
            if (!sectionFormatted) return '';
            
            // Check if this is an FAQ section
            const isFAQ = sectionFormatted.toLowerCase().includes('frequently asked questions') || 
                         sectionFormatted.toLowerCase().includes('faq');
            
            if (isFAQ) {
                return this.formatFAQSection(sectionFormatted);
            } else {
                return this.formatRegularSection(sectionFormatted);
            }
        }).join('');
        
        // Handle paragraphs - split by double line breaks
        const paragraphs = formattedContent.split(/\n\s*\n/);
        formattedContent = paragraphs.map(para => {
            para = para.trim();
            if (!para) return '';
            
            // Skip if already wrapped in HTML tags
            if (para.startsWith('<h') || para.startsWith('<ul') || para.startsWith('<ol') || 
                para.startsWith('<li') || para.startsWith('<div') || para.startsWith('<table')) {
                return para;
            }
            
            // Handle single line breaks within paragraphs
            para = para.replace(/\n/g, '<br>');
            
            // Wrap in paragraph tags
            return `<p>${para}</p>`;
        }).join('');
        
        // Clean up any double paragraph tags
        formattedContent = formattedContent.replace(/<\/p><p><\/p>/g, '</p>');
        formattedContent = formattedContent.replace(/<p><\/p>/g, '');
        
        // Add proper spacing and structure
        formattedContent = this.addProperSpacing(formattedContent);
        
        return formattedContent;
    }

    /**
     * Cleanup existing HTML content without destroying its structure
     * This preserves <details><summary> accordion tags and other proper HTML
     * @param {string} content - HTML content
     * @returns {string} - Cleaned HTML content
     */
    cleanupExistingHTML(content) {
        let cleaned = content;
        
        // Remove Divi shortcodes
        cleaned = cleaned.replace(/\[et_pb_[^\]]*\]/g, '');
        
        // Clean up excessive whitespace first
        cleaned = cleaned
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n');
        
        // Remove the first <h1> tag since WordPress adds the title separately
        // This prevents title duplication (user's topic is used as WordPress title)
        // Use a more robust regex that handles multi-line content
        cleaned = cleaned.replace(/<h1[^>]*>[\s\S]*?<\/h1>\s*/i, '');
        
        // Clean up excessive newlines after H1 removal
        cleaned = cleaned.replace(/^\s*\n+/, ''); // Remove leading empty lines
        cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
        
        // Convert <details><summary> to styled accordion format for WordPress
        // This matches the myonsitehealthcare.com main website FAQ style
        cleaned = this.convertToStyledAccordion(cleaned);
        
        // Remove any stray empty tags
        cleaned = cleaned.replace(/<p>\s*<\/p>/gi, '');
        cleaned = cleaned.replace(/<div>\s*<\/div>/gi, '');
        
        return cleaned.trim();
    }

    /**
     * Convert <details><summary> tags to styled accordion that matches main website
     * Uses inline styles because WordPress strips <style> blocks for security
     * @param {string} content - HTML content with details/summary tags
     * @returns {string} - Content with styled accordion using inline styles
     */
    convertToStyledAccordion(content) {
        // Check if content has FAQ section with details/summary
        if (!content.includes('<details>') || !content.includes('<summary>')) {
            return content;
        }

        // Inline styles for each element (WordPress allows inline styles)
        const detailsStyle = 'border-bottom: 1px solid #e5e5e5; margin: 0; padding: 0;';
        const summaryStyle = 'display: flex; justify-content: space-between; align-items: center; padding: 18px 0; cursor: pointer; font-size: 16px; font-weight: 500; color: #333; list-style: none;';
        const plusIconStyle = 'font-size: 20px; font-weight: 300; color: #008080; margin-left: 15px;';
        const answerStyle = 'padding: 0 0 18px 0; margin: 0; font-size: 15px; line-height: 1.7; color: #555;';
        const containerStyle = 'margin: 20px 0;';

        // Find the FAQ section
        const faqPattern = /(<h2[^>]*>Frequently Asked Questions<\/h2>)([\s\S]*?)(?=<h2|$)/gi;
        
        let result = content.replace(faqPattern, (match, heading, faqContent) => {
            if (!faqContent.includes('<details>')) {
                return match;
            }
            
            // Replace each <details> with inline-styled version
            let styledFaqContent = faqContent
                // Style the <details> tags
                .replace(/<details>/gi, `<details style="${detailsStyle}">`)
                // Style <summary> tags and add + icon as actual HTML content
                .replace(/<summary>([^<]*)<\/summary>/gi, (m, questionText) => {
                    return `<summary style="${summaryStyle}"><span>${questionText.trim()}</span><span style="${plusIconStyle}">+</span></summary>`;
                })
                // Style the answer paragraphs inside details
                .replace(/<details[^>]*>[\s\S]*?<\/summary>([\s\S]*?)<\/details>/gi, (detailsBlock, answerContent) => {
                    // Get the opening details tag and summary
                    const openingMatch = detailsBlock.match(/(<details[^>]*>[\s\S]*?<\/summary>)/i);
                    if (!openingMatch) return detailsBlock;
                    
                    // Style paragraphs in the answer
                    let styledAnswer = answerContent.replace(/<p>/gi, `<p style="${answerStyle}">`);
                    
                    return `${openingMatch[1]}${styledAnswer}</details>`;
                });

            return `${heading}\n<div style="${containerStyle}">${styledFaqContent}</div>`;
        });

        return result;
    }

    /**
     * Add proper spacing and structure to HTML content
     * @param {string} content - HTML content
     * @returns {string} - Well-structured HTML content
     */
    addProperSpacing(content) {
        // Add spacing between major elements
        let formatted = content
            .replace(/<\/h([1-3])><h([1-3])>/g, '</h$1>\n\n<h$2>')
            .replace(/<\/h([1-3])><p>/g, '</h$1>\n\n<p>')
            .replace(/<\/p><h([1-3])>/g, '</p>\n\n<h$1>')
            .replace(/<\/ul><h([1-3])>/g, '</ul>\n\n<h$1>')
            .replace(/<\/ol><h([1-3])>/g, '</ol>\n\n<h$1>')
            .replace(/<\/table><h([1-3])>/g, '</table>\n\n<h$1>')
            .replace(/<\/div><h([1-3])>/g, '</div>\n\n<h$1>')
            .replace(/<\/h([1-3])><ul>/g, '</h$1>\n\n<ul>')
            .replace(/<\/h([1-3])><ol>/g, '</h$1>\n\n<ol>')
            .replace(/<\/h([1-3])><table>/g, '</h$1>\n\n<table>')
            .replace(/<\/h([1-3])><div>/g, '</h$1>\n\n<div>')
            .replace(/<\/p><ul>/g, '</p>\n\n<ul>')
            .replace(/<\/p><ol>/g, '</p>\n\n<ol>')
            .replace(/<\/p><table>/g, '</p>\n\n<table>')
            .replace(/<\/ul><p>/g, '</ul>\n\n<p>')
            .replace(/<\/ol><p>/g, '</ol>\n\n<p>')
            .replace(/<\/table><p>/g, '</table>\n\n<p>');
        
        return formatted;
    }

    /**
     * Format FAQ section with proper structure
     * @param {string} section - FAQ section content
     * @returns {string} - Formatted FAQ section
     */
    formatFAQSection(section) {
        let formatted = section;
        
        // Process FAQ items: "1. **Question?**\n   Answer"
        const lines = formatted.split('\n');
        let result = [];
        let currentFAQ = null;
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            // Check if this is a FAQ question (starts with number and has **)
            const questionMatch = line.match(/^(\d+)\.\s+\*\*(.*?)\*\*(.*)$/);
            if (questionMatch) {
                // Close previous FAQ if exists
                if (currentFAQ) {
                    result.push('</div>');
                }
                
                // Start new FAQ
                const questionNumber = questionMatch[1];
                const questionText = questionMatch[2];
                const questionRest = questionMatch[3];
                
                currentFAQ = `<div class="faq-item" style="margin-bottom: 20px;">
                    <h4 style="margin-bottom: 8px; font-weight: bold;">${questionNumber}. ${questionText}${questionRest}</h4>`;
                result.push(currentFAQ);
            }
            // Check if this is an answer (starts with spaces and doesn't start with number)
            else if (line.match(/^\s+/) && !line.match(/^\s*\d+\./)) {
                const answer = line.trim();
                if (currentFAQ) {
                    result.push(`<p style="margin-left: 20px; margin-top: 5px; color: #666;">${answer}</p>`);
                }
            }
            // Regular content
            else if (line) {
                result.push(line);
            }
        }
        
        // Close last FAQ if exists
        if (currentFAQ) {
            result.push('</div>');
        }
        
        return result.join('\n');
    }

    /**
     * Format regular section with proper lists
     * @param {string} section - Section content
     * @returns {string} - Formatted section
     */
    formatRegularSection(section) {
        let formatted = section;
        
        // Handle tables first (before other formatting)
        formatted = this.formatTables(formatted);
        
        // Handle bullet points
        formatted = formatted.replace(/^[-*]\s+(.*$)/gm, '<li>$1</li>');
        
        // Handle numbered lists
        formatted = formatted.replace(/^(\d+\.\s+.*$)/gm, '<li>$1</li>');
        
        // Wrap consecutive list items in appropriate tags
        formatted = formatted.replace(/(<li>.*<\/li>)/gs, (match) => {
            // Check if it contains numbered items
            if (match.match(/<li>\d+\./)) {
                // This is a numbered list - wrap in <ol>
                return '<ol>' + match + '</ol>';
            } else {
                // This is a bullet list - wrap in <ul>
                return '<ul>' + match + '</ul>';
            }
        });
        
        return formatted;
    }

    /**
     * Format text-based tables into proper HTML tables
     * @param {string} content - Content that may contain tables
     * @returns {string} - Content with formatted tables
     */
    formatTables(content) {
        // Look for table patterns like:
        // Feature | Airport Phlebotomy | Traditional Clinic Visit
        // Best for | Quick tests on-the-go | Comprehensive lab work
        
        const lines = content.split('\n');
        let result = [];
        let inTable = false;
        let tableRows = [];
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            // Check if this line looks like a table row (contains |)
            if (line.includes('|') && line.split('|').length >= 2) {
                if (!inTable) {
                    inTable = true;
                    tableRows = [];
                }
                tableRows.push(line);
            } else {
                // End of table
                if (inTable && tableRows.length > 0) {
                    result.push(this.createHTMLTable(tableRows));
                    inTable = false;
                    tableRows = [];
                }
                result.push(line);
            }
        }
        
        // Handle table at end of content
        if (inTable && tableRows.length > 0) {
            result.push(this.createHTMLTable(tableRows));
        }
        
        return result.join('\n');
    }

    /**
     * Create HTML table from text rows
     * @param {Array} rows - Array of table row strings
     * @returns {string} - HTML table
     */
    createHTMLTable(rows) {
        if (rows.length === 0) return '';
        
        let html = '<table style="border-collapse: collapse; width: 100%; margin: 20px 0; border: 1px solid #ddd; font-family: Arial, sans-serif;">';
        
        rows.forEach((row, index) => {
            const cells = row.split('|').map(cell => cell.trim());
            
            if (index === 0) {
                // Header row
                html += '<thead><tr>';
                cells.forEach(cell => {
                    html += `<th style="border: 1px solid #ddd; padding: 12px; background-color: #f8f9fa; font-weight: bold; text-align: left; color: #333;">${cell}</th>`;
                });
                html += '</tr></thead><tbody>';
            } else {
                // Data row
                html += '<tr>';
                cells.forEach(cell => {
                    html += `<td style="border: 1px solid #ddd; padding: 12px; color: #555;">${cell}</td>`;
                });
                html += '</tr>';
            }
        });
        
        html += '</tbody></table>';
        return html;
    }

    /**
     * Extract title from content
     * @param {string} content - Content to extract title from
     * @returns {string} - Extracted title
     */
    extractTitleFromContent(content) {
        if (!content) return 'Untitled Post';
        
        // Look for first heading
        const headingMatch = content.match(/^#\s+(.+)$/m);
        if (headingMatch) {
            return headingMatch[1].trim();
        }
        
        // Look for first line
        const firstLine = content.split('\n')[0].trim();
        if (firstLine && firstLine.length > 0) {
            return firstLine.substring(0, 100); // Limit to 100 chars
        }
        
        return 'Untitled Post';
    }

    /**
     * Create a WordPress post
     * @param {Object} options - Post options
     * @param {string} options.title - Post title
     * @param {string} options.content - Post content
     * @param {number} options.featuredMedia - Featured image media ID
     * @param {string} options.status - Post status (draft, publish)
     * @param {Array} options.categories - Category IDs
     * @param {Array} options.tags - Tag IDs
     * @returns {Promise<Object>} - Post creation result
     */
    async createPost(options) {
        try {
            const {
                title,
                content,
                featuredMedia,
                status = 'draft',
                categories = [],
                tags = []
            } = options;

            console.log('📝 Creating WordPress post:', title);
            console.log('📝 Post status:', status);
            console.log('📝 Featured media ID:', featuredMedia);

            const postData = {
                title: title,
                content: this.formatContentForWordPress(content),
                status: status,
                featured_media: featuredMedia || 0,
                categories: categories,
                tags: tags
            };

            console.log('📝 Sending post data to WordPress API:', this.apiUrl + '/posts');
            
            const response = await axios.post(`${this.apiUrl}/posts`, postData, {
                headers: this.getAuthHeaders()
            });

            console.log('✅ Post created successfully:', response.data.id);
            console.log('✅ Post URL:', response.data.link);

            return {
                success: true,
                data: {
                    id: response.data.id,
                    title: response.data.title.rendered,
                    link: response.data.link,
                    status: response.data.status,
                    featuredMedia: response.data.featured_media
                }
            };
        } catch (error) {
            console.error('❌ Post creation failed:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Post blog with image to WordPress
     * @param {Object} options - Blog posting options
     * @param {string} options.title - Blog title
     * @param {string} options.content - Blog content
     * @param {string} options.imageUrl - Featured image URL
     * @param {string} options.status - Post status (draft, publish)
     * @returns {Promise<Object>} - Complete posting result
     */
    async postBlogWithImage(options) {
        try {
            const { title, content, imageUrl, status = 'draft' } = options;

            console.log('🚀 Starting WordPress blog posting process...');
            console.log('📝 Title:', title);
            console.log('📝 Status:', status);
            console.log('🖼️ Image URL:', imageUrl);

            let featuredMediaId = null;
            let imageResult = null;

            // Upload image if provided
            if (imageUrl) {
                imageResult = await this.uploadImage(imageUrl, title);
                if (imageResult.success) {
                    featuredMediaId = imageResult.data.id;
                    console.log('✅ Image uploaded, media ID:', featuredMediaId);
                } else {
                    console.warn('⚠️ Image upload failed, continuing without featured image');
                }
            }

            // Create the post
            console.log('📝 Creating WordPress post:', title);
            console.log('📝 Post status:', status);
            console.log('📝 Featured media ID:', featuredMediaId);
            console.log('📝 Sending post data to WordPress API:', `${this.baseURL}/posts`);
            
            const postResult = await this.createPost({
                title: title,
                content: content,
                featuredMedia: featuredMediaId,
                status: status
            });

            if (postResult.success) {
                return {
                    success: true,
                    data: {
                        post: postResult.data,
                        image: imageResult?.data || null
                    }
                };
            } else {
                return postResult;
            }
        } catch (error) {
            console.error('❌ Blog posting failed:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get WordPress categories
     * @returns {Promise<Object>} - Categories list
     */
    async getCategories() {
        try {
            const response = await axios.get(`${this.apiUrl}/categories`, {
                headers: this.getAuthHeaders()
            });

            return {
                success: true,
                data: response.data
            };
        } catch (error) {
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }

    /**
     * Get WordPress tags
     * @returns {Promise<Object>} - Tags list
     */
    async getTags() {
        try {
            const response = await axios.get(`${this.apiUrl}/tags`, {
                headers: this.getAuthHeaders()
            });

            return {
                success: true,
                data: response.data
            };
        } catch (error) {
            return {
                success: false,
                error: error.response?.data || error.message
            };
        }
    }
}

module.exports = WordPressService;
