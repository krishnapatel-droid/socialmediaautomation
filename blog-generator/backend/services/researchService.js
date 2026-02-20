const axios = require('axios');
const newsService = require('./newsService');
const serpSearchService = require('./serpSearchService');

class ResearchService {
    async generateResearchOnly(type, data) {
        try {
            console.log('Starting research-only generation:', { type, data });

            let researchPrompt;
            let context = '';

            if (type === 'trending') {
                researchPrompt = `${data.topic}${data.description ? ' - ' + data.description : ''}`;
                if (data.additionalInfo) {
                    researchPrompt += `. Additional context: ${data.additionalInfo}`;
                }
            } else if (type === 'custom') {
                researchPrompt = data.topic;
                
                // Add keypoints if available
                if (data.keypoints && data.keypoints.length > 0) {
                    researchPrompt += `. Key points to focus on: ${data.keypoints.join(', ')}`;
                }
                
                // Add keywords if available
                if (data.keywords && data.keywords.length > 0) {
                    researchPrompt += `. Keywords to emphasize: ${data.keywords.join(', ')}`;
                }
                
                if (data.additionalInfo) {
                    researchPrompt += `. ${data.additionalInfo}`;
                }
            }

            console.log('Research prompt created:', researchPrompt.substring(0, 200) + '...');

            // Perform research using available services
            let researchResults = [];
            let researchSource = 'fallback';

            try {
                // Try SERP search first
                console.log('Attempting SERP research...');
                const serpResults = await serpSearchService.searchTopic(researchPrompt);
                if (serpResults && serpResults.success && serpResults.results && serpResults.results.length > 0) {
                    researchResults = serpResults.results.slice(0, 5); // Top 5 results
                    researchSource = 'serp';
                    // Pass full serpData to include People Also Ask and Related Searches
                    context = this.formatSerpResults(serpResults);
                    console.log('SERP research successful');
                }
            } catch (serpError) {
                console.log('SERP research failed, trying news...');
                
                try {
                    // Try news search as fallback
                    // Note: newsService.getLatestNews returns an array directly, not { articles: [...] }
                    const newsResults = await newsService.getLatestNews(data.topic, 3);
                    if (newsResults && Array.isArray(newsResults) && newsResults.length > 0) {
                        researchResults = newsResults.slice(0, 3);
                        researchSource = 'news';
                        context = this.formatNewsResults(researchResults);
                        console.log('News research successful, found', newsResults.length, 'articles');
                    } else {
                        console.log('News API returned no results for topic:', data.topic);
                    }
                } catch (newsError) {
                    console.log('News research also failed, using fallback:', newsError.message);
                }
            }

            // Create research response
            const research = {
                topic: data.topic,
                source: researchSource,
                content: context || this.getFallbackResearch(data.topic),
                results: researchResults,
                summary: this.createResearchSummary(data.topic, context, researchSource)
            };

            console.log('Research generation completed:', {
                source: researchSource,
                resultsCount: researchResults.length,
                contentLength: research.content.length
            });

            return { research };

        } catch (error) {
            console.error('Error in research-only generation:', error);
            throw error;
        }
    }

    formatSerpResults(serpData) {
        // Handle both old format (array of results) and new format (full serpData object)
        const results = Array.isArray(serpData) ? serpData : (serpData.results || serpData);
        
        let formatted = results.map((result, index) => {
            return `${index + 1}. **${result.title}**\n   ${result.snippet}\n   Source: ${result.link}`;
        }).join('\n\n');
        
        // Append People Also Ask data if available (real user questions add depth)
        if (!Array.isArray(serpData) && serpData.peopleAlsoAsk && serpData.peopleAlsoAsk.length > 0) {
            formatted += '\n\n**REAL QUESTIONS PEOPLE ASK ABOUT THIS TOPIC:**\n';
            serpData.peopleAlsoAsk.forEach((paa, index) => {
                formatted += `Q${index + 1}: ${paa.question}\n`;
                if (paa.snippet) {
                    formatted += `   Brief answer: ${paa.snippet}\n`;
                }
            });
        }
        
        // Append related searches if available (reveals adjacent topics)
        if (!Array.isArray(serpData) && serpData.relatedSearches && serpData.relatedSearches.length > 0) {
            formatted += '\n\n**RELATED TOPICS PEOPLE SEARCH FOR:**\n';
            formatted += serpData.relatedSearches.slice(0, 6).map(s => `- ${s}`).join('\n');
        }
        
        return formatted;
    }

    formatNewsResults(articles) {
        return articles.map((article, index) => {
            return `${index + 1}. **${article.title}**\n   ${article.description}\n   Source: ${article.source.name} (${article.publishedAt})`;
        }).join('\n\n');
    }

    formatNewsAsResearchContent(articles, topic) {
        if (!articles || articles.length === 0) {
            return this.getFallbackResearch(topic);
        }

        let content = `**Market Research Analysis for "${topic}"**\n\n`;
        content += `Based on recent news and industry developments:\n\n`;

        articles.forEach((article, index) => {
            const sourceName = article.source?.name || 'News Source';
            const publishDate = article.publishedAt ? new Date(article.publishedAt).toLocaleDateString() : '';
            
            content += `**${index + 1}. ${article.title || 'Untitled Article'}**\n`;
            if (article.description) {
                content += `${article.description}\n`;
            }
            content += `Source: ${sourceName}${publishDate ? ` (${publishDate})` : ''}\n`;
            if (article.url) {
                content += `[${index + 1}]\n`;
            }
            content += '\n';
        });

        content += `\n**Key Insights:**\n`;
        content += `- This topic is currently being discussed in industry news\n`;
        content += `- Recent developments indicate growing interest in this area\n`;
        content += `- Consider incorporating current trends and perspectives\n`;

        return content;
    }

    createResearchSummary(topic, content, source) {
        if (source === 'fallback') {
            return `Basic research conducted on "${topic}". Limited external data available.`;
        }

        return `Market research conducted on "${topic}" using ${source} data. ` +
               `Found ${content.split('\n\n').length} relevant sources with current information.`;
    }

    getFallbackResearch(topic) {
        return `Market research for "${topic}":\n\n` +
               `1. This topic is relevant in current market discussions\n` +
               `2. Consider audience engagement and trending aspects\n` +
               `3. Focus on providing value and actionable insights\n` +
               `4. Tailor content for specific social media platforms\n\n` +
               `Note: External research data was limited. Content should be enhanced with ` +
               `industry knowledge and current best practices.`;
    }

    // Methods required by blogService.js
    async researchCustomTopic(topic, keypoints = [], keywords = [], additionalInfo = '') {
        try {
            console.log('Researching custom topic:', topic);
            
            let researchPrompt = topic;
            
            // Add keypoints if available
            if (keypoints && keypoints.length > 0) {
                researchPrompt += `. Key points to focus on: ${keypoints.join(', ')}`;
            }
            
            // Add keywords if available
            if (keywords && keywords.length > 0) {
                researchPrompt += ` with emphasis on: ${keywords.join(', ')}`;
            }
            
            if (additionalInfo) {
                researchPrompt += `. ${additionalInfo}`;
            }

            return await this.performResearch(researchPrompt, topic);
            
        } catch (error) {
            console.error('Error in researchCustomTopic:', error);
            return this.getFallbackResearchObject(topic);
        }
    }

    async researchTrendingTopic(topic, description = '', additionalInfo = '') {
        try {
            console.log('Researching trending topic:', topic);
            
            let researchPrompt = `${topic}${description ? ' - ' + description : ''}`;
            
            if (additionalInfo) {
                researchPrompt += `. Additional context: ${additionalInfo}`;
            }

            return await this.performResearch(researchPrompt, topic);
            
        } catch (error) {
            console.error('Error in researchTrendingTopic:', error);
            return this.getFallbackResearchObject(topic);
        }
    }

    async performResearch(researchPrompt, topic) {
        console.log('Research prompt created:', researchPrompt.substring(0, 200) + '...');

        // Perform research using available services
        let researchResults = [];
        let researchSource = 'fallback';
        let researchContent = '';
        let serpEnrichment = '';

        // Run SERP search in parallel with Perplexity to get People Also Ask data
        // This enriches research with real user questions regardless of primary source
        let serpPromise = null;
        try {
            serpPromise = serpSearchService.searchTopic(topic);
        } catch (e) {
            console.log('SERP search not available:', e.message);
        }

        try {
            // Use Perplexity API for deep research (primary source)
            console.log('Researching topic with Perplexity (sonar-pro):', topic);
            const perplexityResult = await this.researchWithPerplexity(researchPrompt);
            
            if (perplexityResult && perplexityResult.content) {
                researchContent = perplexityResult.content;
                researchResults = perplexityResult.citations || [];
                researchSource = 'perplexity';
                console.log('Perplexity deep research successful, content length:', researchContent.length);
            }
        } catch (perplexityError) {
            console.log('Perplexity research failed, trying news...', perplexityError.message);
            
            try {
                // Try news search as fallback
                const newsResults = await newsService.getLatestNews(topic, 3);
                if (newsResults && Array.isArray(newsResults) && newsResults.length > 0) {
                    researchResults = newsResults.slice(0, 3);
                    researchSource = 'news';
                    researchContent = this.formatNewsAsResearchContent(newsResults, topic);
                    console.log('News research successful, found', newsResults.length, 'articles');
                } else {
                    console.log('News API returned no results for topic:', topic);
                }
            } catch (newsError) {
                console.log('News research also failed, using fallback:', newsError.message);
            }
        }

        // Collect SERP enrichment data (People Also Ask + Related Searches)
        try {
            if (serpPromise) {
                const serpResult = await serpPromise;
                if (serpResult && serpResult.success) {
                    // Extract People Also Ask questions
                    if (serpResult.peopleAlsoAsk && serpResult.peopleAlsoAsk.length > 0) {
                        serpEnrichment += '\n\n**REAL QUESTIONS PEOPLE ASK (from Google "People Also Ask"):**\n';
                        serpResult.peopleAlsoAsk.forEach((paa, i) => {
                            serpEnrichment += `${i + 1}. "${paa.question}"`;
                            if (paa.snippet) serpEnrichment += ` - ${paa.snippet}`;
                            serpEnrichment += '\n';
                        });
                        console.log(`💡 Enriched with ${serpResult.peopleAlsoAsk.length} People Also Ask questions`);
                    }
                    
                    // Extract related searches for topic breadth
                    if (serpResult.relatedSearches && serpResult.relatedSearches.length > 0) {
                        serpEnrichment += '\n**RELATED TOPICS PEOPLE SEARCH FOR:**\n';
                        serpEnrichment += serpResult.relatedSearches.slice(0, 6).map(s => `- ${s}`).join('\n');
                        console.log(`💡 Enriched with ${serpResult.relatedSearches.length} related search topics`);
                    }
                }
            }
        } catch (serpError) {
            console.log('SERP enrichment failed (non-critical):', serpError.message);
        }

        // Append SERP enrichment to research content
        if (serpEnrichment && researchContent) {
            researchContent += serpEnrichment;
        }

        // Create research object
        const research = {
            topic: topic,
            source: researchSource,
            content: researchContent || this.formatResearchContent(researchResults, researchSource, topic),
            results: researchResults,
            summary: this.createResearchSummary(topic, researchContent || this.formatResearchContent(researchResults, researchSource, topic), researchSource)
        };

        console.log('Research generation completed:', {
            source: researchSource,
            resultsCount: researchResults.length,
            contentLength: research.content.length
        });

        return research;
    }

    formatResearchContent(results, source, topic) {
        if (source === 'serp' && results.length > 0) {
            return this.formatSerpResults(results);
        } else if (source === 'news' && results.length > 0) {
            return this.formatNewsResults(results);
        } else {
            return this.getFallbackResearch(topic);
        }
    }

    formatResearchForBlog(research) {
        if (!research || !research.content) {
            return 'No research data available for this topic.';
        }

        let formatted = `**Research Focus**: ${research.topic}\n\n`;
        
        if (research.source !== 'fallback') {
            formatted += `**Current Market Insights** (Source: ${research.source.toUpperCase()}):\n\n`;
            formatted += research.content;
        } else {
            formatted += research.content;
        }

        return formatted;
    }

    getFallbackResearchObject(topic) {
        return {
            topic: topic,
            source: 'fallback',
            content: this.getFallbackResearch(topic),
            results: [],
            summary: `Basic research conducted on "${topic}". Limited external data available.`
        };
    }

    async researchWithPerplexity(prompt) {
        const perplexityApiKey = process.env.PERPLEXITY_API_KEY;
        
        if (!perplexityApiKey) {
            throw new Error('Perplexity API key not configured');
        }

        try {
            console.log('Calling Perplexity API for deep research...');
            
            // Deep research prompt designed to extract EXCLUSIVE, non-generic content
            const enhancedPrompt = `You are an investigative researcher. Dig DEEP into this topic and find information that is NOT in the first page of Google results. I need EXCLUSIVE insights that make a blog post stand out from every other article on this subject.

TOPIC: ${prompt}

YOUR RESEARCH MISSION - Find information across these categories:

1. CONTRARIAN INSIGHTS (WHAT MOST ARTICLES GET WRONG)
   - What common advice about this topic is outdated or misleading?
   - What do experts privately disagree on?
   - What nuances do generic articles completely miss?
   - What has changed recently that makes old advice obsolete?

2. HARD DATA & SPECIFIC NUMBERS (NOT "many" or "some")
   - Exact statistics with source attribution (e.g., "According to a 2024 CDC report, 68% of...")
   - Year-over-year comparison data
   - Cost figures, timeframes, success rates with actual numbers
   - Regional or demographic breakdowns of data
   - Before/after statistics that tell a compelling story

3. EXPERT-LEVEL PROCESS DETAILS
   - Step-by-step breakdown that goes DEEPER than surface-level "how it works"
   - What happens behind the scenes that most people never learn?
   - Technical details explained in plain language
   - Exact timeframes (not "a few days" but "typically 24-48 hours for standard panels")
   - What variables affect outcomes and by how much?

4. REAL-WORLD SCENARIOS & CASE EXAMPLES
   - Specific situations where this topic matters most
   - Edge cases and exceptions people should know about
   - What distinguishes a good experience from a bad one?
   - Warning signs and red flags with specific examples

5. LESSER-KNOWN FACTS (THE "I DIDN'T KNOW THAT" FACTOR)
   - Facts that would surprise even someone familiar with this topic
   - Historical context that adds depth
   - Cross-industry connections most people miss
   - Recent developments from the last 6-12 months

6. PRACTICAL INSIDER KNOWLEDGE
   - Tips that only professionals or experienced users would know
   - Preparation strategies that actually make a difference
   - Common mistakes and how to avoid them with specifics
   - Questions to ask that most people forget

7. COMPARISON & DECISION-MAKING DATA
   - Side-by-side comparison of different approaches/options
   - Decision criteria with weighted importance
   - Situational recommendations ("If you are X, choose Y because Z")
   - Trade-offs that are rarely discussed honestly

8. QUESTIONS PEOPLE ACTUALLY ASK (BUT RARELY GET GOOD ANSWERS TO)
   - Real concerns from forums, social media, and patient/user communities
   - Misconceptions that need correcting with evidence
   - Taboo or uncomfortable questions people hesitate to ask
   - Follow-up questions that arise after reading generic articles

CRITICAL RESEARCH RULES:
- Every statistic MUST include its source (study name, organization, year)
- Do NOT give surface-level overviews - go DEEP
- Include information from medical journals, government databases, and industry reports
- Prioritize 2024-2025 data; flag anything older than 2023
- Focus on ACTIONABLE information - things a reader can actually use
- Keep brand names of authoritative sources (CDC, Mayo Clinic, WHO, NIH, etc.) - these add credibility
- Do NOT include names of competing commercial businesses
- If data is uncertain, say so explicitly rather than hedging with vague language`;
            
            const response = await axios.post('https://api.perplexity.ai/chat/completions', {
                model: 'sonar-pro',
                messages: [
                    {
                        role: 'system',
                        content: 'You are an elite research analyst who specializes in finding unique, exclusive insights that go far beyond generic information. You dig into academic papers, government databases, industry reports, and expert commentary to find data points and perspectives that most content creators miss. You ALWAYS cite your sources with specifics (organization name, year, study name when available). You never give surface-level answers.'
                    },
                    {
                        role: 'user',
                        content: enhancedPrompt
                    }
                ],
                max_tokens: 4000,
                temperature: 0.5
            }, {
                headers: {
                    'Authorization': `Bearer ${perplexityApiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 60000
            });

            if (response.data && response.data.choices && response.data.choices[0]) {
                let content = response.data.choices[0].message.content;
                const citations = response.data.citations || [];
                const searchResults = response.data.search_results || [];
                
                // Clean content: only strip direct commercial competitors, keep authority sources
                content = this.cleanCompetitorNames(content);
                
                console.log('Deep research completed, source: perplexity (sonar-pro)');
                console.log('Research content length:', content.length, 'chars');
                console.log('Research content preview:', content.substring(0, 300) + '...');
                console.log('Citations found:', citations.length);
                
                return {
                    content: content,
                    citations: citations,
                    searchResults: searchResults,
                    source: 'perplexity'
                };
            }
            
            throw new Error('Invalid response from Perplexity API');
            
        } catch (error) {
            console.error('Perplexity API error:', error.message);
            // If sonar-pro fails (e.g., plan limitation), fall back to sonar
            if (error.response && error.response.status === 400) {
                console.log('sonar-pro not available, falling back to sonar model...');
                return await this.researchWithPerplexityFallback(prompt);
            }
            throw error;
        }
    }

    /**
     * Fallback research with basic sonar model if sonar-pro is not available
     */
    async researchWithPerplexityFallback(prompt) {
        const perplexityApiKey = process.env.PERPLEXITY_API_KEY;

        const response = await axios.post('https://api.perplexity.ai/chat/completions', {
            model: 'sonar',
            messages: [
                {
                    role: 'system',
                    content: 'You are a research analyst providing detailed, factual information with specific statistics and source citations. Go beyond surface-level information. Always cite your sources.'
                },
                {
                    role: 'user',
                    content: `Research this topic deeply. Include specific statistics with sources, expert-level insights, lesser-known facts, and practical details that most articles miss.\n\nTOPIC: ${prompt}\n\nProvide: 1) Specific data with sources 2) What most articles get wrong 3) Expert process details 4) Real scenarios 5) Lesser-known facts 6) Practical insider tips 7) Comparison data`
                }
            ],
            max_tokens: 3000,
            temperature: 0.4
        }, {
            headers: {
                'Authorization': `Bearer ${perplexityApiKey}`,
                'Content-Type': 'application/json'
            },
            timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 45000
        });

        if (response.data && response.data.choices && response.data.choices[0]) {
            let content = response.data.choices[0].message.content;
            const citations = response.data.citations || [];
            const searchResults = response.data.search_results || [];
            
            content = this.cleanCompetitorNames(content);
            
            console.log('Fallback research completed, source: perplexity (sonar)');
            
            return {
                content: content,
                citations: citations,
                searchResults: searchResults,
                source: 'perplexity'
            };
        }
        
        throw new Error('Invalid response from Perplexity fallback');
    }

    /**
     * Clean ONLY direct commercial competitor names from research content.
     * KEEP authoritative medical/research institutions - they add credibility and specificity.
     * 
     * Philosophy: "According to Mayo Clinic research..." is GOOD - it's a citation.
     *             "Quest Diagnostics offers..." is BAD - it promotes a competitor.
     */
    cleanCompetitorNames(content) {
        // ONLY strip direct commercial competitors (mobile phlebotomy, lab, pharmacy companies)
        const competitorReplacements = {
            'Kaiser Permanente': 'major healthcare providers',
            'PTI Health': 'mobile healthcare companies',
            'DocGo': 'mobile healthcare companies',
            'Quest Diagnostics': 'national laboratory chains',
            'LabCorp': 'national laboratory chains',
            'CVS Health': 'retail pharmacy chains',
            'Walgreens': 'retail pharmacy chains',
            'Getlabs': 'mobile phlebotomy companies',
            'Scarlet Health': 'mobile health startups',
            'Phlebfinders': 'mobile phlebotomy platforms'
        };

        let cleanedContent = content;
        
        // Replace ONLY commercial competitor names
        Object.entries(competitorReplacements).forEach(([brand, replacement]) => {
            const regex = new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            cleanedContent = cleanedContent.replace(regex, replacement);
        });
        
        // DO NOT strip authoritative sources like Mayo Clinic, Johns Hopkins, Cleveland Clinic, etc.
        // These are citations that add credibility, not competitors.
        // DO NOT use the aggressive catch-all regex that was removing all "Name Name Health/Medical" patterns.
        
        return cleanedContent;
    }

    /**
     * @deprecated Use cleanCompetitorNames() instead. Kept for backward compatibility.
     */
    cleanBrandNames(content) {
        return this.cleanCompetitorNames(content);
    }
}

module.exports = new ResearchService();