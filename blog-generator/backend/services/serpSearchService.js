const axios = require('axios');

class SerpSearchService {
    constructor() {
        this.apiKey = process.env.SERPAPI_KEY;
        this.baseUrl = 'https://serpapi.com/search.json';
        
        if (!this.apiKey) {
            console.warn('⚠️ SERP API key not found. Trending topic verification will use limited functionality.');
        }
    }

    // Search for any topic (alias for searchTrendingTopic)
    async searchTopic(topic, options = {}) {
        return this.searchTrendingTopic(topic, options);
    }

    // Search for trending topic information
    async searchTrendingTopic(topic, options = {}) {
        if (!this.apiKey) {
            return { error: 'SERP API key not configured' };
        }

        try {
            const searchParams = {
                engine: 'google',
                q: topic,
                api_key: this.apiKey,
                num: options.numResults || 10,
                hl: options.language || 'en',
                gl: options.country || 'us',
                ...options.additionalParams
            };

            console.log(`🔍 Searching for trending topic: "${topic}"`);
            
            const response = await axios.get(this.baseUrl, { params: searchParams });
            
            if (response.data && response.data.organic_results) {
                return this.processSearchResults(response.data, topic);
            } else {
                throw new Error('No search results found');
            }
        } catch (error) {
            console.error('SERP API search error:', error.message);
            return {
                error: 'Search failed',
                details: error.message
            };
        }
    }

    // Search for news related to trending topic
    async searchNews(topic, options = {}) {
        if (!this.apiKey) {
            return { error: 'SERP API key not configured' };
        }

        try {
            const searchParams = {
                engine: 'google_news',
                q: topic,
                api_key: this.apiKey,
                num: options.numResults || 10,
                hl: options.language || 'en',
                gl: options.country || 'us',
                tbm: 'nws',
                ...options.additionalParams
            };

            console.log(`📰 Searching news for trending topic: "${topic}"`);
            
            const response = await axios.get(this.baseUrl, { params: searchParams });
            
            if (response.data && response.data.news_results) {
                return this.processNewsResults(response.data, topic);
            } else {
                throw new Error('No news results found');
            }
        } catch (error) {
            console.error('SERP API news search error:', error.message);
            return {
                error: 'News search failed',
                details: error.message
            };
        }
    }

    // Get comprehensive information for trending topic verification
    async getComprehensiveTopicInfo(topic, options = {}) {
        try {
            console.log(`🔎 Getting comprehensive information for: "${topic}"`);
            
            const results = await Promise.allSettled([
                this.searchTrendingTopic(topic, { numResults: 8 }),
                this.searchNews(topic, { numResults: 5 })
            ]);

            const webResults = results[0].status === 'fulfilled' ? results[0].value : { error: 'Web search failed' };
            const newsResults = results[1].status === 'fulfilled' ? results[1].value : { error: 'News search failed' };

            return this.combineSearchResults(webResults, newsResults, topic);
        } catch (error) {
            console.error('Comprehensive search error:', error.message);
            return {
                error: 'Comprehensive search failed',
                details: error.message
            };
        }
    }

    // Process regular search results
    processSearchResults(data, topic) {
        if (!data.organic_results || data.organic_results.length === 0) {
            return {
                error: 'No organic search results found',
                topic: topic
            };
        }

        const processedResults = data.organic_results.map(result => ({
            title: result.title || 'No title',
            snippet: result.snippet || 'No snippet available',
            link: result.link || '',
            source: this.extractDomain(result.link || ''),
            position: result.position || 0,
            type: 'web'
        }));

        // Extract "People Also Ask" questions if available (enriches research with real user queries)
        const peopleAlsoAsk = (data.related_questions || []).map(q => ({
            question: q.question || '',
            snippet: q.snippet || '',
            link: q.link || '',
            source: q.source?.name || this.extractDomain(q.link || '')
        })).filter(q => q.question);

        if (peopleAlsoAsk.length > 0) {
            console.log(`💡 Found ${peopleAlsoAsk.length} "People Also Ask" questions for "${topic}"`);
        }

        // Extract "Related Searches" if available
        const relatedSearches = (data.related_searches || []).map(s => s.query || '').filter(Boolean);

        return {
            success: true,
            topic: topic,
            totalResults: data.organic_results.length,
            results: processedResults,
            peopleAlsoAsk: peopleAlsoAsk,
            relatedSearches: relatedSearches,
            searchInfo: {
                searchTime: data.search_information?.total_time || 'Unknown',
                totalResults: data.search_information?.total_results || 'Unknown'
            }
        };
    }

    // Process news search results
    processNewsResults(data, topic) {
        if (!data.news_results || data.news_results.length === 0) {
            return {
                error: 'No news results found',
                topic: topic
            };
        }

        const processedResults = data.news_results.map(result => ({
            title: result.title || 'No title',
            snippet: result.snippet || 'No snippet available',
            link: result.link || '',
            source: result.source || this.extractDomain(result.link || ''),
            date: result.date || 'No date',
            type: 'news'
        }));

        return {
            success: true,
            topic: topic,
            totalResults: data.news_results.length,
            results: processedResults,
            searchInfo: {
                searchTime: data.search_information?.total_time || 'Unknown'
            }
        };
    }

    // Combine web and news results
    combineSearchResults(webResults, newsResults, topic) {
        const combined = {
            success: true,
            topic: topic,
            timestamp: new Date().toISOString(),
            webSearch: webResults,
            newsSearch: newsResults,
            combinedResults: []
        };

        // Add web results
        if (webResults.success && webResults.results) {
            combined.combinedResults.push(...webResults.results);
        }

        // Add news results
        if (newsResults.success && newsResults.results) {
            combined.combinedResults.push(...newsResults.results);
        }

        // Sort by relevance (news first, then by position)
        combined.combinedResults.sort((a, b) => {
            if (a.type === 'news' && b.type !== 'news') return -1;
            if (a.type !== 'news' && b.type === 'news') return 1;
            return (a.position || 0) - (b.position || 0);
        });

        // Create summary for Claude verification
        combined.verificationSummary = this.createVerificationSummary(combined.combinedResults);

        return combined;
    }

    // Create summary for Claude verification
    createVerificationSummary(results) {
        const summary = {
            totalSources: results.length,
            newsSources: results.filter(r => r.type === 'news').length,
            webSources: results.filter(r => r.type === 'web').length,
            topSources: results.slice(0, 5).map(r => r.source),
            keyPoints: this.extractKeyPoints(results),
            recency: this.assessRecency(results)
        };

        return summary;
    }

    // Extract key points from search results
    extractKeyPoints(results) {
        const allSnippets = results.map(r => r.snippet).join(' ');
        
        // Simple keyword extraction (can be enhanced with NLP)
        const words = allSnippets.toLowerCase()
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(word => word.length > 4);
            
        const wordCount = {};
        words.forEach(word => {
            wordCount[word] = (wordCount[word] || 0) + 1;
        });

        // Get top keywords
        const topKeywords = Object.entries(wordCount)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 10)
            .map(([word]) => word);

        return topKeywords;
    }

    // Assess recency of search results
    assessRecency(results) {
        const newsResults = results.filter(r => r.type === 'news' && r.date);
        
        if (newsResults.length === 0) {
            return { assessment: 'unknown', recent: false };
        }

        // Check if we have recent news (within last 7 days)
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

        const recentNews = newsResults.filter(result => {
            try {
                const resultDate = new Date(result.date);
                return resultDate > weekAgo;
            } catch {
                return false;
            }
        });

        return {
            assessment: recentNews.length > 0 ? 'recent' : 'older',
            recent: recentNews.length > 0,
            recentCount: recentNews.length,
            totalNewsCount: newsResults.length
        };
    }

    // Extract domain from URL
    extractDomain(url) {
        try {
            const domain = new URL(url).hostname;
            return domain.replace('www.', '');
        } catch {
            return 'Unknown source';
        }
    }

    // Check if service is available
    isAvailable() {
        return !!this.apiKey;
    }

    // Get search suggestions for a topic
    async getSearchSuggestions(topic) {
        if (!this.apiKey) {
            return { error: 'SERP API key not configured' };
        }

        try {
            const searchParams = {
                engine: 'google_autocomplete',
                q: topic,
                api_key: this.apiKey
            };

            const response = await axios.get(this.baseUrl, { params: searchParams });
            
            if (response.data && response.data.suggestions) {
                return {
                    success: true,
                    topic: topic,
                    suggestions: response.data.suggestions.map(s => s.value || s)
                };
            } else {
                return { error: 'No suggestions found' };
            }
        } catch (error) {
            console.error('SERP API suggestions error:', error.message);
            return {
                error: 'Suggestions search failed',
                details: error.message
            };
        }
    }
}

module.exports = new SerpSearchService();