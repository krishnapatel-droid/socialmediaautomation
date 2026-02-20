export class Utils {
    static showError(message, container = 'errorSection') {
        const errorSection = document.getElementById(container);
        const errorMessage = document.getElementById('errorMessage');
        
        errorMessage.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${message}`;
        errorSection.style.display = 'block';
        
        setTimeout(() => {
            errorSection.style.display = 'none';
        }, 5000);
    }

    static hideError(container = 'errorSection') {
        const errorSection = document.getElementById(container);
        errorSection.style.display = 'none';
    }
    
    static showSuccess(message) {
        // Create or get success notification element
        let successSection = document.getElementById('successSection');
        if (!successSection) {
            successSection = document.createElement('div');
            successSection.id = 'successSection';
            successSection.className = 'success-notification';
            successSection.innerHTML = '<span id="successMessage"></span>';
            document.body.appendChild(successSection);
        }
        
        const successMessage = successSection.querySelector('#successMessage') || successSection;
        successMessage.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
        successSection.style.display = 'block';
        successSection.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: linear-gradient(135deg, #10b981, #059669);
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 10000;
            animation: slideIn 0.3s ease;
            display: flex;
            align-items: center;
            gap: 0.5rem;
            font-weight: 500;
        `;
        
        setTimeout(() => {
            successSection.style.display = 'none';
        }, 4000);
    }

    static updateProgress(percentage, text) {
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        if (progressFill) progressFill.style.width = `${percentage}%`;
        if (progressText) progressText.textContent = text;
    }

    static showLoading(show = true, title = null) {
        const loadingSection = document.getElementById('loadingSection');
        loadingSection.style.display = show ? 'block' : 'none';
        
        if (show) {
            this.updateProgress(0, 'Initializing...');
            
            // Update title if provided
            if (title) {
                const titleElement = document.getElementById('loadingTitleText');
                if (titleElement) {
                    titleElement.textContent = title;
                }
            }
        }
    }

    static showBlogOutput(content, show = true) {
        console.log('🔍 showBlogOutput called:', { content: content ? content.substring(0, 100) + '...' : 'NO CONTENT', show });
        
        // Check for duplicate blog output sections and remove them
        const allBlogOutputs = document.querySelectorAll('#blogOutput');
        if (allBlogOutputs.length > 1) {
            console.warn('⚠️ Multiple blog output sections found, removing duplicates');
            // Keep only the first one, remove the rest
            for (let i = 1; i < allBlogOutputs.length; i++) {
                allBlogOutputs[i].remove();
            }
        }
        
        const blogOutput = document.getElementById('blogOutput');
        const blogContent = document.getElementById('blogContent');
        
        console.log('🔍 DOM elements found:', { 
            blogOutput: !!blogOutput, 
            blogContent: !!blogContent 
        });
        
        if (show) {
            if (!content) {
                console.error('❌ No content provided to showBlogOutput');
                return;
            }
            
            if (!blogContent) {
                console.error('❌ blogContent element not found');
                return;
            }
            
            // Clear previous content before displaying new content
            blogContent.innerHTML = '';
            
            const formattedContent = this.formatBlogContent(content);
            blogContent.innerHTML = formattedContent;
            console.log('✅ Blog content HTML updated, length:', formattedContent.length);
            
            if (blogOutput) {
                blogOutput.style.display = 'block';
                blogOutput.scrollIntoView({ behavior: 'smooth' });
                console.log('✅ Blog output container made visible and scrolled to');
            } else {
                console.error('❌ blogOutput element not found');
            }
            
            // Notify blog editor that content is available
            window.dispatchEvent(new CustomEvent('blogContentReady', { 
                detail: { content: formattedContent } 
            }));
        } else {
            if (blogOutput) {
                blogOutput.style.display = 'none';
            }
            
            // Hide editor when blog output is hidden
            window.dispatchEvent(new CustomEvent('blogContentHidden'));
        }
    }

    // Remove AI artifacts and make content more human-friendly (frontend safety net)
    static cleanupAIArtifacts(content) {
        if (!content) return content;
        
        let cleaned = content;
        
        // Remove hashtags (blog content should NOT have social media hashtags)
        // Match #word patterns but preserve markdown headings (## at line start)
        cleaned = cleaned.replace(/(?<![#\w])#[a-zA-Z][a-zA-Z0-9_]*/gm, '');
        // Also remove hashtag lines at the end of content
        cleaned = cleaned.replace(/^\s*#\w+(\s+#\w+)*\s*$/gm, '');
        
        // Remove horizontal rule dashes/underscores/asterisks (3+ on a line)
        cleaned = cleaned.replace(/^-{3,}\s*$/gm, '');
        cleaned = cleaned.replace(/^_{3,}\s*$/gm, '');
        cleaned = cleaned.replace(/^\*{3,}\s*$/gm, '');
        cleaned = cleaned.replace(/\n\s*-{3,}\s*\n/g, '\n\n');
        cleaned = cleaned.replace(/\n\s*_{3,}\s*\n/g, '\n\n');
        cleaned = cleaned.replace(/\n\s*\*{3,}\s*\n/g, '\n\n');
        
        // Remove double dashes
        cleaned = cleaned.replace(/\s*--\s*/g, ', ');
        
        // Remove dashes used as separators WITHIN a line (space-dash-space pattern)
        // This is an AI pattern - humans don't write like "topic - explanation"
        // Preserve: bullet points at line start, hyphenated words, date ranges
        // Process line by line to avoid affecting bullet points
        cleaned = cleaned.split('\n').map(line => {
            const trimmedLine = line.trim();
            // Skip lines that start with bullet point (dash, asterisk, or bullet character)
            if (trimmedLine.match(/^[-*\u2022]/)) {
                return line;
            }
            // Remove space-dash-space within the line (hyphen, en-dash, em-dash)
            let processedLine = line.replace(/\s+[\-\u2013\u2014]\s+/g, ', ');
            // Remove standalone em-dash/en-dash separators
            processedLine = processedLine.replace(/\s*[\u2014\u2013]\s*/g, ', ');
            return processedLine;
        }).join('\n');
        
        // Clean up any resulting double commas or comma-period
        cleaned = cleaned.replace(/,\s*,/g, ',');
        cleaned = cleaned.replace(/,\s*\./g, '.');
        cleaned = cleaned.replace(/\.\s*,/g, '.');
        
        // Remove robotic transition words at start of sentences
        const roboticTransitions = [
            /(?:^|\.\s+)Furthermore,?\s+/gim,
            /(?:^|\.\s+)Moreover,?\s+/gim,
            /(?:^|\.\s+)Additionally,?\s+/gim,
            /(?:^|\.\s+)In conclusion,?\s+/gim,
            /(?:^|\.\s+)To summarize,?\s+/gim,
            /(?:^|\.\s+)In summary,?\s+/gim,
            /(?:^|\.\s+)Thus,?\s+/gim,
            /(?:^|\.\s+)Hence,?\s+/gim,
            /(?:^|\.\s+)Consequently,?\s+/gim,
        ];
        
        roboticTransitions.forEach(pattern => {
            cleaned = cleaned.replace(pattern, (match) => {
                return match.startsWith('.') ? '. ' : '';
            });
        });
        
        // Remove ChatGPT-style filler phrases (match with optional punctuation after)
        const chatgptPhrases = [
            /It's worth noting that[,\s]+/gi,
            /It is worth noting that[,\s]+/gi,
            /It is important to note that[,\s]+/gi,
            /It's important to note that[,\s]+/gi,
            /As mentioned earlier[,\s]+/gi,
            /As previously mentioned[,\s]+/gi,
            /In today's world[,\s]+/gi,
            /In this day and age[,\s]+/gi,
            /When it comes to\s+/gi,
            /At the end of the day[,\s]+/gi,
            /It goes without saying that[,\s]+/gi,
            /Needless to say[,\s]+/gi,
            /The fact of the matter is[,\s]+/gi,
            /All things considered[,\s]+/gi,
            /With that being said[,\s]+/gi,
            /That being said[,\s]+/gi,
            /Having said that[,\s]+/gi,
        ];
        
        chatgptPhrases.forEach(pattern => {
            cleaned = cleaned.replace(pattern, '');
        });
        
        // Fix capitalization after removals
        cleaned = cleaned.replace(/\.\s+([a-z])/g, (match, letter) => {
            return '. ' + letter.toUpperCase();
        });
        
        // Remove multiple SPACES on the same line (not newlines)
        cleaned = cleaned.replace(/[ \t]{2,}/g, ' ');
        
        // Remove excess line breaks
        cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
        
        return cleaned.trim();
    }

    /**
     * Format blog content for display
     * NEW: Handles both direct HTML (new flow) and Markdown (legacy fallback)
     * @param {string} content - Blog content (HTML or Markdown)
     * @returns {string} - Formatted HTML for display
     */
    static formatBlogContent(content) {
        if (!content) return '';
        
        // Normalize line endings
        let formatted = content
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n');
        
        // ============================================================
        // NEW: Check if content is already HTML (from new HTML flow)
        // ============================================================
        const isDirectHTML = /<h1>|<h2>|<p>|<ul>|<li>|<details>|<summary>/.test(formatted);
        
        if (isDirectHTML) {
            console.log('📄 Content is direct HTML - minimal processing');
            // Content is already HTML, just do minimal sanitization
            return this.sanitizeDirectHTML(formatted);
        }
        
        console.log('📝 Content is Markdown - converting to HTML');
        // Legacy: Content is Markdown, convert to HTML
        
        // ============================================================
        // STEP 1: Convert markdown headings to HTML (H2, H3, H4)
        // ============================================================
        formatted = formatted.replace(/^\s*####\s+(.+)$/gm, '<h4>$1</h4>');
        formatted = formatted.replace(/^\s*###\s+(.+)$/gm, '<h3>$1</h3>');
        formatted = formatted.replace(/^\s*##\s+(.+)$/gm, '<h2>$1</h2>');
        
        // ============================================================
        // STEP 2: Convert lists
        // ============================================================
        formatted = formatted.replace(/^-\s+(.+)$/gm, '<li>$1</li>');
        formatted = formatted.replace(/^(\d+)\.\s+(.+)$/gm, '<li>$2</li>');
        
        // ============================================================
        // STEP 2.5: Convert markdown tables to HTML tables
        // ============================================================
        
        // First, fix inline tables - AI sometimes generates tables without proper newlines
        // Pattern: | ... | | ... | (multiple | pairs on same line) - convert to multi-line
        formatted = formatted.replace(/(\|[^|\n]+\|)\s*(\|[^|\n]+\|)/g, '$1\n$2');
        
        // Match table pattern: lines starting with | and containing |
        const tablePattern = /(\|[^\n]+\|\n)+/g;
        formatted = formatted.replace(tablePattern, (tableBlock) => {
            const rows = tableBlock.trim().split('\n').filter(row => row.trim() && row.includes('|'));
            if (rows.length < 2) return tableBlock; // Need at least header + separator
            
            let tableHtml = '<table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">';
            let isFirstDataRow = true;
            
            rows.forEach((row, index) => {
                // Skip separator row (contains only |, -, :, and spaces)
                if (row.match(/^\|[\s\-:|]+\|$/) || row.match(/^\|(\s*[-:]+\s*\|)+$/)) {
                    return;
                }
                
                // Clean up the row - remove leading/trailing |
                const cleanRow = row.replace(/^\||\|$/g, '');
                const cells = cleanRow.split('|').map(cell => cell.trim()).filter(cell => cell !== '');
                
                if (cells.length === 0) return;
                
                if (index === 0) {
                    // Header row
                    tableHtml += '<thead><tr style="background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%); color: white;">';
                    cells.forEach(cell => {
                        const cleanCell = cell.replace(/\*\*/g, ''); // Remove bold markers
                        tableHtml += `<th style="border: 1px solid #1e3a5f; padding: 12px 15px; font-weight: 600; text-align: left;">${cleanCell}</th>`;
                    });
                    tableHtml += '</tr></thead><tbody>';
                } else if (!row.match(/^\|[\s\-:|]+\|$/)) {
                    // Data row
                    const bgColor = isFirstDataRow ? '#ffffff' : '#f8f9fa';
                    isFirstDataRow = !isFirstDataRow;
                    
                    tableHtml += `<tr style="background-color: ${bgColor};">`;
                    cells.forEach((cell, cellIndex) => {
                        const cleanCell = cell.replace(/\*\*/g, ''); // Remove bold markers
                        const fontWeight = cellIndex === 0 ? '500' : 'normal';
                        tableHtml += `<td style="border: 1px solid #e0e0e0; padding: 10px 15px; font-weight: ${fontWeight};">${cleanCell}</td>`;
                    });
                    tableHtml += '</tr>';
                }
            });
            
            tableHtml += '</tbody></table>';
            return tableHtml;
        });
        
        // ============================================================
        // STEP 3: FAQ formatting - Accordion style (collapsible)
        // ============================================================
        // First, find if there's a FAQ section and process it separately
        const faqSectionMatch = formatted.match(/(<h2>Frequently Asked Questions<\/h2>)([\s\S]*?)(?=<h2>|$)/i);
        
        if (faqSectionMatch) {
            let faqContent = faqSectionMatch[2];
            
            // Extract all Q&A pairs and convert to accordion items
            const qaPairs = [];
            
            // Pattern for Q:/A: format (handles various spacing)
            const qaPattern = /Q:\s*([^\n?]+\??)\s*\n+A:\s*([^\n]+(?:\n(?!Q:)[^\n]*)*)/gi;
            let qaMatch;
            
            while ((qaMatch = qaPattern.exec(faqContent)) !== null) {
                const question = qaMatch[1].trim().replace(/\?$/, '') + '?';
                const answer = qaMatch[2].trim();
                qaPairs.push({ question, answer });
            }
            
            // Also try bold format **Q:**/**A:**
            const boldQaPattern = /\*\*Q:\s*([^*?]+\??)\*\*\s*\n+\*\*A(?:ns)?:\*\*\s*([^\n]+(?:\n(?!\*\*Q:)[^\n]*)*)/gi;
            while ((qaMatch = boldQaPattern.exec(faqContent)) !== null) {
                const question = qaMatch[1].trim().replace(/\?$/, '') + '?';
                const answer = qaMatch[2].trim().replace(/\*\*/g, '');
                // Avoid duplicates
                if (!qaPairs.some(q => q.question.toLowerCase() === question.toLowerCase())) {
                    qaPairs.push({ question, answer });
                }
            }
            
            // Build accordion HTML using <details>/<summary> - CLEAN structure (CSS handles styling)
            // NO inline styles, NO literal "+" - CSS ::after adds the icon
            if (qaPairs.length > 0) {
                let accordionHtml = '';
                
                qaPairs.forEach((qa, index) => {
                    // Clean, simple structure - CSS handles all styling including the "+" icon
                    accordionHtml += `<details>
<summary>${qa.question}</summary>
<p>${qa.answer}</p>
</details>`;
                });
                
                // Replace the FAQ section with accordion HTML
                formatted = formatted.replace(faqSectionMatch[0], faqSectionMatch[1] + '\n' + accordionHtml);
            }
        }
        
        // Fallback: Handle any remaining Q:/A: not in FAQ section (use proper details/summary)
        formatted = formatted.replace(/^Q:\s*([^\n]+\?)\s*\n+A:\s*([^\n]+(?:\n(?!Q:)[^\n]+)*)/gim, 
            '<details>\n<summary>$1</summary>\n<p>$2</p>\n</details>');
        
        // Handle bold **Q:**/**A:** format (convert to details/summary)
        formatted = formatted.replace(/\*\*Q:\s*([^*]+)\*\*\s*\n+\*\*A(?:ns)?:\*\*\s*([^\n]+(?:\n(?!\*\*Q:)[^\n]+)*)/gi, 
            '<details>\n<summary>$1</summary>\n<p>$2</p>\n</details>');
        
        // ============================================================
        // STEP 4: Bold and italic conversion
        // ============================================================
        formatted = formatted
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>');
        
        // ============================================================
        // STEP 5: Group list items into ul (WordPress style)
        // ============================================================
        // Add WordPress-compatible styling to list items
        formatted = formatted.replace(/<li>([^<]+)<\/li>/g, '<li style="font-weight: 400;" aria-level="1"><span style="font-weight: 400;">$1</span></li>');
        
        formatted = formatted.replace(/<\/li>\s*<li/g, '</li>\n     <li');
        formatted = formatted.replace(/(<li[^>]*>[\s\S]*?<\/li>(?:\s*<li[^>]*>[\s\S]*?<\/li>)*)/g, '<ul style="margin-bottom: -15px;">\n     $1\n</ul>');
        
        // Fix nested ul tags
        formatted = formatted.replace(/<ul[^>]*>\s*<ul/g, '<ul');
        formatted = formatted.replace(/<\/ul>\s*<\/ul>/g, '</ul>');
        
        // ============================================================
        // STEP 6: Wrap remaining text in paragraphs (WordPress style)
        // ============================================================
        const paragraphs = formatted.split(/\n\n+/);
        const processedParagraphs = [];
        
        for (let para of paragraphs) {
            para = para.trim();
            if (!para) continue;
            
            // Skip if already an HTML block element
            if (para.match(/^<(h[1-6]|ul|ol|div|li|button|details|summary)/)) {
                processedParagraphs.push(para);
                continue;
            }
            
            // Skip closing tags
            if (para.match(/^<\/[^>]+>$/)) {
                processedParagraphs.push(para);
                continue;
            }
            
            // Skip details/summary elements
            if (para.includes('<details') || para.includes('<summary') || para.includes('</details>')) {
                processedParagraphs.push(para);
                continue;
            }
            
            // Wrap text in span with font-weight: 400 (WordPress style)
            // Only wrap if not already containing block elements
            if (!para.includes('<h') && !para.includes('<ul') && !para.includes('<ol')) {
                processedParagraphs.push(`<span style="font-weight: 400;">${para}</span>`);
            } else {
                processedParagraphs.push(para);
            }
        }
        
        formatted = processedParagraphs.join('\n\n');
        
        // ============================================================
        // STEP 7: Final cleanup
        // ============================================================
        // Remove empty paragraphs
        formatted = formatted.replace(/<p><\/p>/g, '');
        formatted = formatted.replace(/<p>\s*<\/p>/g, '');
        
        // Fix paragraphs incorrectly wrapping HTML tags
        formatted = formatted.replace(/<p>(<h[1-6]>)/g, '$1');
        formatted = formatted.replace(/(<\/h[1-6]>)<\/p>/g, '$1');
        formatted = formatted.replace(/<p>(<ul>)/g, '$1');
        formatted = formatted.replace(/(<\/ul>)<\/p>/g, '$1');
        formatted = formatted.replace(/<p>(<div)/g, '$1');
        formatted = formatted.replace(/(<\/div>)<\/p>/g, '$1');
        
        // Handle any remaining Q: that became paragraphs
        formatted = formatted.replace(/<p>Q:\s*([^<]+\?)<\/p>/g, '<div class="faq-question">Q: $1</div>');
        formatted = formatted.replace(/<p>A:\s*([^<]+)<\/p>/g, '<div class="faq-answer">A: $1</div>');
        
        // CRITICAL: Ensure ALL links open in new tab to prevent navigation away from the app
        formatted = formatted.replace(/<a\s+([^>]*?)>/gi, (match, attrs) => {
            if (/target\s*=\s*["']_blank["']/i.test(attrs)) return match;
            let cleanAttrs = attrs.replace(/target\s*=\s*["'][^"']*["']/gi, '').trim();
            cleanAttrs = cleanAttrs.replace(/rel\s*=\s*["'][^"']*["']/gi, '').trim();
            return `<a ${cleanAttrs} target="_blank" rel="noopener noreferrer">`;
        });
        
        return formatted.trim();
    }
    
    /**
     * Sanitize direct HTML content from the new HTML generation flow
     * Minimal processing - keep HTML clean without extra wrappers
     * @param {string} html - Direct HTML content
     * @returns {string} - Sanitized HTML
     */
    static sanitizeDirectHTML(html) {
        if (!html) return '';
        
        let sanitized = html;
        
        // Remove any code fence wrappers if present
        sanitized = sanitized.replace(/^```html?\s*\n?/gm, '');
        sanitized = sanitized.replace(/\n?```\s*$/gm, '');
        
        // Remove forbidden tags that might have slipped through
        sanitized = sanitized.replace(/<br\s*\/?>/gi, '');
        sanitized = sanitized.replace(/<div[^>]*>|<\/div>/gi, '');
        sanitized = sanitized.replace(/<span[^>]*>([^<]*)<\/span>/gi, '$1'); // Remove spans, keep content
        sanitized = sanitized.replace(/<ol[^>]*>/gi, '<ul>');
        sanitized = sanitized.replace(/<\/ol>/gi, '</ul>');
        
        // Remove any stray Markdown remnants
        sanitized = sanitized.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        sanitized = sanitized.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
        
        // Remove emojis that might have slipped through
        sanitized = sanitized.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');
        
        // Clean up excessive whitespace
        sanitized = sanitized.replace(/\n{3,}/g, '\n\n');
        
        // Fix empty tags
        sanitized = sanitized.replace(/<p>\s*<\/p>/gi, '');
        sanitized = sanitized.replace(/<li>\s*<\/li>/gi, '');
        sanitized = sanitized.replace(/<ul>\s*<\/ul>/gi, '');
        
        // CRITICAL: Ensure ALL links open in new tab to prevent navigation away from the app
        // This is a safety net - links should already have target="_blank" from backend,
        // but this catches any that slip through (including AI-generated links)
        sanitized = sanitized.replace(/<a\s+([^>]*?)>/gi, (match, attrs) => {
            // Skip if already has target="_blank"
            if (/target\s*=\s*["']_blank["']/i.test(attrs)) {
                // Ensure rel attribute is also present
                if (!/rel\s*=/i.test(attrs)) {
                    return `<a ${attrs} rel="noopener noreferrer">`;
                }
                return match;
            }
            // Add target="_blank" and rel="noopener noreferrer"
            // Remove any existing target attribute first
            let cleanAttrs = attrs.replace(/target\s*=\s*["'][^"']*["']/gi, '').trim();
            // Remove any existing rel attribute to avoid duplicates
            cleanAttrs = cleanAttrs.replace(/rel\s*=\s*["'][^"']*["']/gi, '').trim();
            return `<a ${cleanAttrs} target="_blank" rel="noopener noreferrer">`;
        });
        
        return sanitized.trim();
    }
    
    // Helper function to extract heading from a line that may have inline content
    static extractHeadingFromLine(line) {
        // If line is already just a heading (no content after), return as-is
        const cleanHeadingMatch = line.match(/^\s*(#{2,3})\s+([^.!?]+)$/);
        if (cleanHeadingMatch) {
            return line; // Already clean heading
        }
        
        // Common sentence-starting words that indicate content (not heading)
        const sentenceStarters = /\b(Have|Do|Are|Is|Can|Will|Would|If|Here|There|When|This|That|The|It|But|So|As|We|You|Our|For|With|At|In|On|By|To|From|Mobile|At-home|These|Those|Many|Most|Some|All|Any|Each|Every|More|Less|Such|Like|Just|Now|Today|Currently|Recently|Whether|While|Although|Because|Since|After|Before|During|Through|Within|Without|About|Above|Below|Between|Among|Against|Under|Over|Into|Out|Up|Down|Back|Away|However|Therefore|Meanwhile|Furthermore|Additionally|Moreover)\s/;
        
        // Pattern: ## Heading text Content starts here...
        // Strategy: Find where the heading ends and content begins
        
        // Check for H2 or H3
        const h2Match = line.match(/^\s*##\s+(.+)/);
        const h3Match = line.match(/^\s*###\s+(.+)/);
        
        if (h2Match) {
            const afterHash = h2Match[1];
            return this.splitHeadingAndContent(afterHash, '##');
        } else if (h3Match) {
            const afterHash = h3Match[1];
            return this.splitHeadingAndContent(afterHash, '###');
        }
        
        return line;
    }
    
    // Split heading and content intelligently
    static splitHeadingAndContent(text, hashLevel) {
        // Strategy 1: Look for question mark followed by capital letter (question heading + answer)
        const questionMatch = text.match(/^([^?]+\?)\s+([A-Z].*)/);
        if (questionMatch) {
            return `${hashLevel} ${questionMatch[1].trim()}\n\n${questionMatch[2]}`;
        }
        
        // Strategy 2: Detect sentence by looking for "subject + verb" pattern after heading
        // Words that are almost always sentence starters (followed by verb/continuation)
        const definiteSentenceStarters = /\b(Have you|Do you|Are you|Is it|Can you|Will you|Would you|If you|Here is|Here are|There is|There are|This is|This can|That is|It is|It's|We have|We offer|We provide|You can|You will|Consider this|Currently|Recently|Whether you|While this|Although|Because|Since then|After that|Before you|A certified|Our team|Many people|Most patients|Some people|Getting a|Finding a|Making an|Taking a|Using a|Patients can|People often|Convenience is|Quality is)\b/;
        
        // Check if the text has a clear sentence starter pattern
        const sentenceStartMatch = text.match(definiteSentenceStarters);
        if (sentenceStartMatch) {
            const idx = text.indexOf(sentenceStartMatch[0]);
            if (idx > 10) {
                const heading = text.substring(0, idx).trim();
                const content = text.substring(idx).trim();
                
                // Verify heading doesn't end mid-word and is reasonable
                if (!heading.match(/\s$/) && heading.length >= 10 && content.length > 20) {
                    return `${hashLevel} ${heading}\n\n${content}`;
                }
            }
        }
        
        // Strategy 3: Look for colon in first 50 chars, then content after
        const colonMatch = text.match(/^([^:]{10,50}:)\s*(.*)/);
        if (colonMatch && colonMatch[2].length > 20) {
            // Check if content after colon looks like a sentence
            if (colonMatch[2].match(/^[A-Z][a-z]/)) {
                return `${hashLevel} ${colonMatch[1].trim()}\n\n${colonMatch[2]}`;
            }
        }
        
        // Strategy 4: Check for comma followed by bold text (common AI pattern)
        const commaMatch = text.match(/^([^,]{5,40}),\s*(\*\*[^*]+\*\*.*)/);
        if (commaMatch) {
            return `${hashLevel} ${commaMatch[1].trim()}\n\n${commaMatch[2]}`;
        }
        
        // Strategy 5: If text is under 80 chars and has no periods, likely just a heading
        if (text.length < 80 && !text.includes('.') && !text.includes('!')) {
            return `${hashLevel} ${text}`;
        }
        
        // Strategy 6: Look for Title Case heading followed by lowercase content start
        // Pattern: "Title Case Words lowercase content continues..."
        const titleLowerMatch = text.match(/^([A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*){1,6})\s+([a-z].*)/);
        if (titleLowerMatch && titleLowerMatch[1].length >= 10 && titleLowerMatch[2].length > 20) {
            return `${hashLevel} ${titleLowerMatch[1].trim()}\n\n${titleLowerMatch[2]}`;
        }
        
        // Strategy 7: Look for sentence ending punctuation
        const sentenceEndMatch = text.match(/^([^.!?]{10,60}[.!?])\s+([A-Z].*)/);
        if (sentenceEndMatch) {
            // Find where heading likely ends (before first lowercase word that isn't a preposition)
            const firstPart = sentenceEndMatch[1];
            const prepositions = /^(of|to|for|in|on|at|by|with|and|or|the|a|an)$/i;
            const words = firstPart.split(/\s+/);
            
            for (let i = 0; i < words.length; i++) {
                const word = words[i];
                // If we find a lowercase word that's not a preposition, heading ends before it
                if (word.match(/^[a-z]/) && !word.match(prepositions)) {
                    if (i >= 2) {
                        const heading = words.slice(0, i).join(' ');
                        const content = words.slice(i).join(' ') + ' ' + sentenceEndMatch[2];
                        return `${hashLevel} ${heading.trim()}\n\n${content}`;
                    }
                    break;
                }
            }
        }
        
        // Default: Return as-is if no clear split point found
        return `${hashLevel} ${text}`;
    }

    static downloadBlog(content, filename = 'blog.txt') {
        const blob = new Blob([content], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }

    static parseKeywords(keywordsString) {
        if (!keywordsString) return [];
        return keywordsString.split(',').map(kw => kw.trim()).filter(kw => kw);
    }

    static parseKeyPoints(keyPointsString) {
        if (!keyPointsString) return [];
        return keyPointsString.split('\n').map(kp => kp.trim()).filter(kp => kp);
    }

    static delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    static async makeApiRequest(url, options = {}) {
        try {
            const response = await fetch(url, {
                ...options,
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            return await response.json();
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    }
}