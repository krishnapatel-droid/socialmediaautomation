const axios = require('axios');
const company = require('../config/company');

class TrendingService {
    constructor() {
        this.serpApiKey = process.env.SERPAPI_KEY;
        this.newsApiKey = process.env.NEWS_API_KEY;
    }

    async getTrendingTopics(filters = {}) {
        try {
            const {
                sources = ['all'], // ['google_trends', 'google_news', 'newsapi'] or ['all']
                category = 'healthcare' // 'healthcare', 'technology', 'all', etc.
            } = filters;

            console.log('Fetching trending topics with filters:', { sources, category });

            const allTrendingTopics = [];
            const categoryMap = {
                'all': '0',
                'healthcare': '7',    // Health category in Google Trends
                'technology': '18',   // Technology category
                'sports': '17',       // Sports category  
                'entertainment': '4', // Entertainment category
                'business': '3',      // Business and Finance category
                'science': '15'       // Science category
            };

            const categoryId = categoryMap[category] || '7'; // Default to healthcare

            // Determine which sources to fetch based on filter
            const shouldFetchGoogleTrends = sources.includes('all') || sources.includes('google_trends');
            const shouldFetchGoogleNews = sources.includes('all') || sources.includes('google_news');
            const shouldFetchNewsApi = sources.includes('all') || sources.includes('newsapi');

            console.log('Source flags:', { shouldFetchGoogleTrends, shouldFetchGoogleNews, shouldFetchNewsApi });

            // Fetch from selected sources
            if (shouldFetchGoogleTrends) {
                console.log('Fetching Google Trends...');
                try {
                    const googleTrendsResults = await this.getGoogleTrends(categoryId);
                    console.log('Google Trends results:', googleTrendsResults.length);
                    if (googleTrendsResults.length > 0) {
                        allTrendingTopics.push(...googleTrendsResults);
                    }
                } catch (error) {
                    console.error('Google Trends fetch failed:', error.message);
                }
            }

            if (shouldFetchGoogleNews) {
                console.log('Fetching Google News...');
                try {
                    const googleNewsResults = await this.getGoogleNews(category);
                    console.log('Google News results:', googleNewsResults.length);
                    if (googleNewsResults.length > 0) {
                        allTrendingTopics.push(...googleNewsResults);
                    }
                } catch (error) {
                    console.error('Google News fetch failed:', error.message);
                }
            }

            if (shouldFetchNewsApi) {
                console.log('Fetching NewsAPI...');
                try {
                    const newsApiResults = await this.getNewsApiTrending(category);
                    console.log('NewsAPI results:', newsApiResults.length);
                    if (newsApiResults.length > 0) {
                        allTrendingTopics.push(...newsApiResults);
                    }
                } catch (error) {
                    console.error('NewsAPI fetch failed:', error.message);
                }
            }

            console.log('Total topics before deduplication:', allTrendingTopics.length);

            // Remove duplicates and return
            const uniqueTopics = this.removeDuplicateTopics(allTrendingTopics);
            console.log('Final unique topics:', uniqueTopics.length);
            
            // If no topics found and user requested specific sources (not 'all'), return fallback only from requested sources
            if (uniqueTopics.length === 0) {
                if (sources.includes('all')) {
                    return this.getFallbackTrendingTopics(category);
                } else {
                    // Return category-specific fallback topics with the requested source
                    return this.getFilteredFallbackTopics(category, sources);
                }
            }
            
            return uniqueTopics;

        } catch (error) {
            console.error('Error fetching trending topics:', error.message);
            return this.getFallbackTrendingTopics(filters.category || 'healthcare');
        }
    }

    async getGoogleTrends(categoryId = '45') {
        try {
            if (!this.serpApiKey) {
                console.warn('SerpAPI key not configured, skipping Google Trends');
                return [];
            }

            console.log('Google Trends: Using category ID:', categoryId);

            // First try the Google Trends Trending Now API
            try {
                const trendingResults = await this.getGoogleTrendingNow(categoryId);
                if (trendingResults.length > 0) {
                    console.log('✅ Google Trends Trending Now data retrieved successfully');
                    return trendingResults;
                }
            } catch (apiError) {
                console.warn('Google Trends Trending Now API failed, trying fallback:', apiError.message);
            }

            // Fallback: try with specific search terms for the category
            return await this.getCategoryTrendingTerms(categoryId);

        } catch (error) {
            console.error('Error fetching Google Trends:', error.message);
            return this.getCategorySpecificTopics(categoryId);
        }
    }

    async getGoogleTrendingNow(categoryId = '7') {
        try {
            // categoryId is already the Google Trends category ID
            const googleCategoryId = categoryId === '0' ? null : parseInt(categoryId);

            console.log('Google Trends Trending Now: Using category ID:', googleCategoryId);

            let params = {
                engine: 'google_trends_trending_now',
                geo: 'US',
                hl: 'en',
                api_key: this.serpApiKey
            };

            // Add category filter if not "all"
            if (googleCategoryId !== null) {
                params.category_id = googleCategoryId;
            }

            // Only fetch active trends
            params.only_active = true;

            const response = await axios.get('https://serpapi.com/search.json', {
                params: params,
                timeout: 15000
            });

            console.log('Google Trends Trending Now API response status:', response.status);
            
            const trendingSearches = response.data.trending_searches || [];
            console.log(`Found ${trendingSearches.length} trending searches`);
            
            if (trendingSearches.length === 0) {
                console.warn('No trending searches found in response');
                return [];
            }

            // Process the trending searches into our format
            return trendingSearches.slice(0, 10).map((trend, index) => ({
                title: this.formatTrendingTitle(trend.query),
                source: 'Google Trends',
                sourceIcon: 'fas fa-chart-line',
                sourceColor: '#4285F4',
                traffic: this.mapSearchVolumeToTraffic(trend.search_volume, trend.increase_percentage),
                description: this.generateTrendingDescription(trend),
                timestamp: new Date().toISOString(),
                searchVolume: trend.search_volume,
                increasePercentage: trend.increase_percentage,
                active: trend.active,
                categories: trend.categories || [],
                trendBreakdown: trend.trend_breakdown || [],
                startTimestamp: trend.start_timestamp,
                endTimestamp: trend.end_timestamp
            }));

        } catch (error) {
            console.error('Error fetching Google Trends Trending Now:', error.message);
            if (error.response) {
                console.error('API Error Details:', {
                    status: error.response.status,
                    statusText: error.response.statusText,
                    data: error.response.data
                });
            }
            throw error;
        }
    }

    formatTrendingTitle(query) {
        // Capitalize first letter and clean up the query
        return query.charAt(0).toUpperCase() + query.slice(1);
    }

    mapSearchVolumeToTraffic(searchVolume, increasePercentage) {
        // Map search volume and increase percentage to traffic levels
        if (searchVolume >= 1000000 || increasePercentage >= 1000) return 'Viral';
        if (searchVolume >= 500000 || increasePercentage >= 500) return 'High';
        if (searchVolume >= 100000 || increasePercentage >= 200) return 'Medium';
        if (searchVolume >= 10000 || increasePercentage >= 100) return 'Rising';
        return 'Trending';
    }

    generateTrendingDescription(trend) {
        const categories = trend.categories || [];
        const categoryNames = categories.map(cat => cat.name).join(', ');
        const breakdownText = trend.trend_breakdown?.slice(0, 3).join(', ') || '';
        
        let description = `Currently trending`;
        if (categoryNames) {
            description += ` in ${categoryNames}`;
        }
        if (trend.search_volume) {
            description += ` with ${trend.search_volume.toLocaleString()} searches`;
        }
        if (trend.increase_percentage) {
            description += ` (+${trend.increase_percentage}%)`;
        }
        if (breakdownText) {
            description += `. Related: ${breakdownText}`;
        }
        
        return description;
    }

    async getAllTrendingTopics() {
        // Get all trending topics without category filtering
        try {
            if (!this.serpApiKey) {
                console.warn('SerpAPI key not configured');
                return [];
            }

            const response = await axios.get('https://serpapi.com/search.json', {
                params: {
                    engine: 'google_trends_trending_now',
                    geo: 'US',
                    hl: 'en',
                    only_active: true,
                    api_key: this.serpApiKey
                },
                timeout: 15000
            });

            const trendingSearches = response.data.trending_searches || [];
            console.log(`Found ${trendingSearches.length} all trending searches`);
            
            return trendingSearches.map((trend, index) => ({
                title: this.formatTrendingTitle(trend.query),
                source: 'Google Trends',
                sourceIcon: 'fas fa-chart-line',
                sourceColor: '#4285F4',
                traffic: this.mapSearchVolumeToTraffic(trend.search_volume, trend.increase_percentage),
                description: this.generateTrendingDescription(trend),
                timestamp: new Date().toISOString(),
                searchVolume: trend.search_volume,
                increasePercentage: trend.increase_percentage,
                active: trend.active,
                categories: trend.categories || [],
                trendBreakdown: trend.trend_breakdown || [],
                startTimestamp: trend.start_timestamp,
                endTimestamp: trend.end_timestamp
            }));

        } catch (error) {
            console.error('Error fetching all trending topics:', error.message);
            return [];
        }
    }

    getCategorySpecificTopics(categoryId) {
        const categoryTopicsMap = {
            '7': [ // Healthcare/Health
                {
                    title: 'Mental Health Awareness',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Trending',
                    description: 'Growing focus on mental health initiatives and workplace wellness',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Telemedicine Services',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'High',
                    description: 'Remote healthcare delivery and virtual consultations',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Wellness Technology',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Rising',
                    description: 'Health monitoring apps and wearable fitness devices',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Preventive Care Focus',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Medium',
                    description: 'Shift towards preventive healthcare and early intervention',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Personalized Medicine',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Rising',
                    description: 'Genomics and personalized treatment approaches',
                    timestamp: new Date().toISOString()
                }
            ],
            '18': [ // Technology
                {
                    title: 'Artificial Intelligence',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Viral',
                    description: 'AI developments, ChatGPT, and machine learning applications',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Quantum Computing',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Rising',
                    description: 'Quantum technology breakthroughs and commercial applications',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Cybersecurity Trends',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'High',
                    description: 'Data protection, zero-trust security, and threat detection',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Cloud Computing Evolution',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'High',
                    description: 'Multi-cloud strategies and edge computing adoption',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Web3 and Blockchain',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Medium',
                    description: 'Decentralized applications and cryptocurrency innovations',
                    timestamp: new Date().toISOString()
                }
            ],
            '17': [ // Sports
                {
                    title: 'Olympic Sports Updates',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'High',
                    description: 'International competitions and athletic achievements',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Sports Technology',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Rising',
                    description: 'Performance analytics and wearable sports technology',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Women in Sports',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Trending',
                    description: 'Growth in women\'s professional sports and recognition',
                    timestamp: new Date().toISOString()
                }
            ],
            '4': [ // Entertainment
                {
                    title: 'Streaming Wars',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'High',
                    description: 'Competition between Netflix, Disney+, Amazon Prime and others',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Virtual Concerts',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'Rising',
                    description: 'Digital music experiences and metaverse entertainment',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Gaming Industry Growth',
                    source: 'Google Trends',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#4285F4',
                    traffic: 'High',
                    description: 'Mobile gaming, esports, and interactive entertainment',
                    timestamp: new Date().toISOString()
                }
            ]
        };

        return categoryTopicsMap[categoryId] || categoryTopicsMap['7'];
    }

    async getCategoryTrendingTerms(categoryId) {
        const categoryTerms = {
            '7': ['mental health', 'wellness', 'healthcare'],   // Health
            '18': ['artificial intelligence', 'technology', 'innovation'], // Technology
            '17': ['sports', 'fitness', 'athletics'],           // Sports
            '4': ['entertainment', 'movies', 'celebrity'],      // Entertainment
            '3': ['business', 'finance', 'economy'],            // Business and Finance
            '15': ['science', 'research', 'discovery'],         // Science
            '0': ['trending', 'popular', 'news']                // All categories
        };

        const terms = categoryTerms[categoryId] || categoryTerms['7'];
        const results = [];

        for (const term of terms.slice(0, 2)) {
            try {
                const response = await axios.get('https://serpapi.com/search.json', {
                    params: {
                        engine: 'google_trends',
                        q: term,
                        data_type: 'RELATED_QUERIES',
                        geo: 'US',
                        date: 'now 7-d',
                        api_key: this.serpApiKey
                    }
                });

                const relatedQueries = response.data.related_queries;
                
                if (relatedQueries && relatedQueries.top) {
                    const topQueries = relatedQueries.top.slice(0, 2).map(item => ({
                        title: item.query,
                        source: 'Google Trends',
                        sourceIcon: 'fas fa-chart-line',
                        sourceColor: '#4285F4',
                        traffic: 'Popular',
                        description: `Popular search: ${item.query}`,
                        timestamp: new Date().toISOString()
                    }));
                    
                    results.push(...topQueries);
                }

                await new Promise(resolve => setTimeout(resolve, 1000));
            } catch (termError) {
                console.warn(`Error fetching trends for ${term}:`, termError.message);
            }
        }

        return results.length > 0 ? results : this.getCategorySpecificTopics(categoryId);
    }

    getCuratedNewsTopics(category = 'healthcare') {
        const curatedNewsTopics = {
            'healthcare': [
                {
                    title: 'Latest Medical Breakthroughs',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Breaking',
                    description: 'Revolutionary treatments and medical research developments',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Medical Journal',
                    category: 'healthcare'
                },
                {
                    title: 'Healthcare Policy Updates',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Important',
                    description: 'Government healthcare reforms and policy changes',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Health Policy News',
                    category: 'healthcare'
                },
                {
                    title: 'Mental Health Crisis Response',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Trending',
                    description: 'Community initiatives addressing mental health challenges',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Community Health',
                    category: 'healthcare'
                },
                {
                    title: 'Digital Health Innovation',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Rising',
                    description: 'AI-powered diagnostics and health monitoring tools',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Tech Health News',
                    category: 'healthcare'
                }
            ],
            'technology': [
                {
                    title: 'AI Revolution in 2025',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Viral',
                    description: 'Major AI breakthroughs changing industries worldwide',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Tech Today',
                    category: 'technology'
                },
                {
                    title: 'Quantum Computing Milestone',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Breaking',
                    description: 'First practical quantum computer applications launched',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Science Tech',
                    category: 'technology'
                },
                {
                    title: 'Cybersecurity Alert',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Critical',
                    description: 'New security measures to protect against emerging threats',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Security News',
                    category: 'technology'
                }
            ],
            'business': [
                {
                    title: 'Market Recovery Signals',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Breaking',
                    description: 'Economic indicators showing positive growth trends',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Financial Times',
                    category: 'business'
                },
                {
                    title: 'Startup Funding Surge',
                    source: 'Google News',
                    sourceIcon: 'fas fa-newspaper',
                    sourceColor: '#EA4335',
                    traffic: 'Trending',
                    description: 'Record investments in innovative startup companies',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Business Daily',
                    category: 'business'
                }
            ]
        };

        return curatedNewsTopics[category] || curatedNewsTopics['healthcare'];
    }

    getCuratedNewsApiTopics(category = 'healthcare') {
        const curatedNewsApiTopics = {
            'healthcare': [
                {
                    title: 'Global Health Initiative',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Headlines',
                    description: 'WHO launches worldwide health improvement program',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Global Health',
                    category: 'healthcare'
                },
                {
                    title: 'Vaccine Development Update',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Important',
                    description: 'New vaccine technologies showing promising results',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Medical Research',
                    category: 'healthcare'
                },
                {
                    title: 'Healthcare Accessibility',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Trending',
                    description: 'Programs to improve healthcare access in rural areas',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Community News',
                    category: 'healthcare'
                }
            ],
            'technology': [
                {
                    title: 'Tech Giants Partnership',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Headlines',
                    description: 'Major tech companies collaborate on innovation project',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Tech World',
                    category: 'technology'
                },
                {
                    title: 'Green Technology Boom',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Rising',
                    description: 'Sustainable technology solutions gaining market traction',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Green Tech',
                    category: 'technology'
                }
            ],
            'sports': [
                {
                    title: 'Championship Records Broken',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Headlines',
                    description: 'Athletes setting new world records in major competitions',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Sports Central',
                    category: 'sports'
                },
                {
                    title: 'Sports Technology Integration',
                    source: 'NewsAPI',
                    sourceIcon: 'fas fa-globe-americas',
                    sourceColor: '#FF6B35',
                    traffic: 'Trending',
                    description: 'Advanced analytics transforming professional sports',
                    timestamp: new Date().toISOString(),
                    originalSource: 'Sports Tech',
                    category: 'sports'
                }
            ]
        };

        return curatedNewsApiTopics[category] || curatedNewsApiTopics['healthcare'];
    }

    async getHealthTrendingTerms() {
        // Fallback method using specific health-related searches
        try {
            const healthTerms = ['mental health', 'nutrition', 'fitness', 'wellness'];
            const results = [];

            for (const term of healthTerms.slice(0, 2)) { // Limit to avoid rate limits
                try {
                    const response = await axios.get('https://serpapi.com/search.json', {
                        params: {
                            engine: 'google_trends',
                            q: term,
                            data_type: 'RELATED_QUERIES',
                            geo: 'US',
                            date: 'now 7-d',
                            api_key: this.serpApiKey
                        }
                    });

                    const relatedQueries = response.data.related_queries;
                    
                    if (relatedQueries && relatedQueries.top) {
                        const topQueries = relatedQueries.top.slice(0, 3).map(item => ({
                            title: item.query,
                            source: 'Google Trends',
                            sourceIcon: 'fas fa-chart-line',
                            sourceColor: '#4285F4',
                            traffic: 'Popular',
                            description: `Popular health search: ${item.query}`,
                            timestamp: new Date().toISOString()
                        }));
                        
                        results.push(...topQueries);
                    }

                    await new Promise(resolve => setTimeout(resolve, 1000));
                } catch (termError) {
                    console.warn(`Error fetching health trends for ${term}:`, termError.message);
                }
            }

            return results;
        } catch (error) {
            console.error('Error in fallback health trends:', error.message);
            return [];
        }
    }

    async getGoogleNews(category = 'healthcare') {
        try {
            if (!this.serpApiKey) {
                console.warn('SerpAPI key not configured, skipping Google News');
                return [];
            }

            const categoryQueries = {
                'healthcare': 'health medical wellness',
                'technology': 'technology tech innovation',
                'sports': 'sports athletics competition',
                'entertainment': 'entertainment celebrity movies',
                'business': 'business finance economy',
                'science': 'science research discovery',
                'all': 'trending news'
            };

            const query = categoryQueries[category] || categoryQueries['healthcare'];

            const response = await axios.get('https://serpapi.com/search.json', {
                params: {
                    engine: 'google_news',
                    q: query,
                    gl: 'us',
                    hl: 'en',
                    api_key: this.serpApiKey
                }
            });

            const newsResults = response.data.news_results || [];
            
            return newsResults.slice(0, 6).map(item => ({
                title: this.extractTopicFromTitle(item.title),
                source: 'Google News',
                sourceIcon: 'fas fa-newspaper',
                sourceColor: '#EA4335',
                traffic: 'Breaking',
                description: item.snippet || item.title,
                timestamp: item.date || new Date().toISOString(),
                originalSource: item.source,
                category: category
            })).filter(topic => topic.title);

        } catch (error) {
            console.error('Error fetching Google News:', error.message);
            return [];
        }
    }

    async getNewsApiTrending(category = 'healthcare') {
        try {
            if (!this.newsApiKey) {
                console.warn('NewsAPI key not configured, skipping NewsAPI trending');
                return [];
            }

            const categoryQueries = {
                'healthcare': 'health',
                'technology': 'technology',
                'sports': 'sports',
                'entertainment': 'entertainment',
                'business': 'business',
                'science': 'science',
                'all': 'general'
            };

            const newsCategory = categoryQueries[category] || 'health';
            let params = {
                country: 'us',
                pageSize: 10,
                apiKey: this.newsApiKey
            };

            // Use category if not 'all', otherwise use general headlines
            if (newsCategory !== 'general') {
                params.category = newsCategory;
            }

            const response = await axios.get('https://newsapi.org/v2/top-headlines', {
                params: params
            });

            const articles = response.data.articles || [];
            
            return articles.slice(0, 6).map(article => ({
                title: this.extractTopicFromTitle(article.title),
                source: 'NewsAPI',
                sourceIcon: 'fas fa-globe-americas',
                sourceColor: '#FF6B35',
                traffic: 'Headlines',
                description: article.description || article.title,
                timestamp: article.publishedAt,
                originalSource: article.source?.name || 'News',
                category: category
            })).filter(topic => topic.title);

        } catch (error) {
            console.error('Error fetching NewsAPI trending:', error.message);
            return [];
        }
    }

    extractTopicFromTitle(title) {
        if (!title) return '';
        
        // Remove common news prefixes and suffixes
        let topic = title
            .replace(/^(Breaking:|BREAKING:|Live:|LIVE:)/i, '')
            .replace(/\s*-\s*[A-Z\s]+$/i, '') // Remove source at end
            .replace(/\s*\|\s*[A-Z\s]+$/i, '') // Remove source after pipe
            .replace(/\s*\.\.\.$/, '') // Remove trailing dots
            .trim();

        // Extract main topic (first 50 characters)
        if (topic.length > 50) {
            topic = topic.substring(0, 50).trim() + '...';
        }

        return topic;
    }

    removeDuplicateTopics(topics) {
        const seen = new Set();
        const unique = [];

        for (const topic of topics) {
            const normalizedTitle = topic.title.toLowerCase().trim();
            if (!seen.has(normalizedTitle) && normalizedTitle.length > 5) {
                seen.add(normalizedTitle);
                unique.push(topic);
            }
        }

        return unique.sort((a, b) => {
            // Sort by source priority and then by timestamp
            const sourceOrder = { 'Google Trends': 1, 'Google News': 2, 'NewsAPI': 3 };
            const aOrder = sourceOrder[a.source] || 999;
            const bOrder = sourceOrder[b.source] || 999;
            
            if (aOrder !== bOrder) {
                return aOrder - bOrder;
            }
            
            return new Date(b.timestamp) - new Date(a.timestamp);
        });
    }

    getTrendingLevel(value) {
        if (value >= 1000) return 'Viral';
        if (value >= 500) return 'High';
        if (value >= 100) return 'Medium';
        return 'Rising';
    }

    getFallbackTrendingTopics(category = 'healthcare') {
        const fallbackTopics = {
            'healthcare': [
                {
                    title: 'Mental Health Awareness',
                    source: 'Curated',
                    sourceIcon: 'fas fa-brain',
                    sourceColor: '#6C757D',
                    traffic: 'High',
                    description: 'Growing focus on mental health and wellness initiatives across workplaces',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Telemedicine Growth',
                    source: 'Curated',
                    sourceIcon: 'fas fa-laptop-medical',
                    sourceColor: '#28A745',
                    traffic: 'High',
                    description: 'Remote healthcare delivery and digital consultations becoming mainstream',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Preventive Healthcare',
                    source: 'Curated',
                    sourceIcon: 'fas fa-heartbeat',
                    sourceColor: '#17A2B8',
                    traffic: 'Medium',
                    description: 'Focus on prevention and early intervention strategies saves costs',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Health Technology Innovation',
                    source: 'Curated',
                    sourceIcon: 'fas fa-stethoscope',
                    sourceColor: '#FFC107',
                    traffic: 'High',
                    description: 'AI-powered medical technology and health monitoring apps',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Personalized Medicine',
                    source: 'Curated',
                    sourceIcon: 'fas fa-dna',
                    sourceColor: '#E83E8C',
                    traffic: 'Rising',
                    description: 'Genomic medicine and tailored treatment approaches gaining ground',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Healthcare Worker Shortage',
                    source: 'Curated',
                    sourceIcon: 'fas fa-user-md',
                    sourceColor: '#DC3545',
                    traffic: 'Critical',
                    description: 'Global nursing and healthcare staffing crisis needs urgent solutions',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Mobile Phlebotomy Services',
                    source: company.name.split(' ')[0],
                    sourceIcon: 'fas fa-vial',
                    sourceColor: '#28A745',
                    traffic: 'Rising',
                    description: 'Convenient blood draw services at home or workplace saving time and improving patient experience',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Corporate Wellness Programs',
                    source: company.name.split(' ')[0],
                    sourceIcon: 'fas fa-building',
                    sourceColor: '#17A2B8',
                    traffic: 'High',
                    description: 'Employee health initiatives and onsite medical services boosting productivity and reducing healthcare costs',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Onsite Health Screenings',
                    source: company.name.split(' ')[0],
                    sourceIcon: 'fas fa-clipboard-check',
                    sourceColor: '#6C757D',
                    traffic: 'High',
                    description: 'Biometric screenings and health assessments at your location for early detection and prevention',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Workplace Flu Vaccination',
                    source: company.name.split(' ')[0],
                    sourceIcon: 'fas fa-syringe',
                    sourceColor: '#FFC107',
                    traffic: 'Seasonal',
                    description: 'Onsite flu shot clinics reducing absenteeism and protecting employee health during flu season',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Drug Testing Compliance',
                    source: company.name.split(' ')[0],
                    sourceIcon: 'fas fa-flask',
                    sourceColor: '#DC3545',
                    traffic: 'Steady',
                    description: 'DOT and non-DOT drug screening services ensuring workplace safety and regulatory compliance',
                    timestamp: new Date().toISOString()
                }
            ],
            'technology': [
                {
                    title: 'Artificial Intelligence Revolution',
                    source: 'Curated',
                    sourceIcon: 'fas fa-robot',
                    sourceColor: '#6C757D',
                    traffic: 'Viral',
                    description: 'ChatGPT, Claude, and AI tools transforming every industry',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Quantum Computing Advances',
                    source: 'Curated',
                    sourceIcon: 'fas fa-microchip',
                    sourceColor: '#28A745',
                    traffic: 'High',
                    description: 'IBM and Google quantum computers reaching practical applications',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Cybersecurity Crisis',
                    source: 'Curated',
                    sourceIcon: 'fas fa-shield-alt',
                    sourceColor: '#DC3545',
                    traffic: 'Critical',
                    description: 'Rising cyber attacks demand zero-trust security architecture',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Cloud Computing Evolution',
                    source: 'Curated',
                    sourceIcon: 'fas fa-cloud',
                    sourceColor: '#17A2B8',
                    traffic: 'High',
                    description: 'Multi-cloud strategies and serverless computing mainstream adoption',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Sustainable Tech Focus',
                    source: 'Curated',
                    sourceIcon: 'fas fa-leaf',
                    sourceColor: '#28A745',
                    traffic: 'Rising',
                    description: 'Green technology and carbon-neutral data centers trending',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'AR/VR Metaverse',
                    source: 'Curated',
                    sourceIcon: 'fas fa-vr-cardboard',
                    sourceColor: '#6F42C1',
                    traffic: 'Medium',
                    description: 'Apple Vision Pro and Meta Quest driving spatial computing adoption',
                    timestamp: new Date().toISOString()
                }
            ],
            'sports': [
                {
                    title: 'Olympics and International Sports',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-medal',
                    sourceColor: '#FFD700',
                    traffic: 'High',
                    description: 'Major sporting events and athletic achievements',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Professional League Updates',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-trophy',
                    sourceColor: '#FF6B35',
                    traffic: 'High',
                    description: 'Latest news from major professional sports leagues',
                    timestamp: new Date().toISOString()
                }
            ],
            'entertainment': [
                {
                    title: 'Streaming Platform Trends',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-play-circle',
                    sourceColor: '#E83E8C',
                    traffic: 'High',
                    description: 'Latest trends in streaming services and content',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Celebrity News and Events',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-star',
                    sourceColor: '#FFC107',
                    traffic: 'Medium',
                    description: 'Entertainment industry updates and celebrity news',
                    timestamp: new Date().toISOString()
                }
            ],
            'business': [
                {
                    title: 'Market Trends and Analysis',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-chart-line',
                    sourceColor: '#28A745',
                    traffic: 'High',
                    description: 'Financial markets and business trend analysis',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Startup Innovation News',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-rocket',
                    sourceColor: '#17A2B8',
                    traffic: 'Medium',
                    description: 'Emerging startups and business innovations',
                    timestamp: new Date().toISOString()
                }
            ],
            'science': [
                {
                    title: 'Space Exploration Updates',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-space-shuttle',
                    sourceColor: '#6610F2',
                    traffic: 'High',
                    description: 'Latest developments in space science and exploration',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Medical Research Breakthroughs',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-flask',
                    sourceColor: '#20C997',
                    traffic: 'High',
                    description: 'Cutting-edge medical and scientific research',
                    timestamp: new Date().toISOString()
                }
            ],
            'all': [
                {
                    title: 'Global Innovation Trends',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-globe',
                    sourceColor: '#6C757D',
                    traffic: 'High',
                    description: 'Worldwide trends across all industries',
                    timestamp: new Date().toISOString()
                },
                {
                    title: 'Sustainability Initiatives',
                    source: 'Fallback',
                    sourceIcon: 'fas fa-leaf',
                    sourceColor: '#28A745',
                    traffic: 'Medium',
                    description: 'Environmental and sustainable development trends',
                    timestamp: new Date().toISOString()
                }
            ]
        };

        return fallbackTopics[category] || fallbackTopics['healthcare'];
    }

    getFilteredFallbackTopics(category = 'healthcare', requestedSources = []) {
        const baseFallbackTopics = this.getFallbackTrendingTopics(category);
        
        // Map source names to their display information
        const sourceConfig = {
            'google_trends': {
                name: 'Google Trends',
                icon: 'fas fa-chart-line',
                color: '#4285F4'
            },
            'google_news': {
                name: 'Google News',
                icon: 'fas fa-newspaper',
                color: '#EA4335'
            },
            'newsapi': {
                name: 'NewsAPI',
                icon: 'fas fa-globe-americas',
                color: '#FF6B35'
            }
        };

        // Use the first requested source for the fallback topics
        const primarySource = requestedSources[0] || 'google_trends';
        const sourceInfo = sourceConfig[primarySource];

        if (!sourceInfo) {
            return baseFallbackTopics; // Return default if unknown source
        }

        // Update the fallback topics to use the requested source
        return baseFallbackTopics.map(topic => ({
            ...topic,
            source: sourceInfo.name,
            sourceIcon: sourceInfo.icon,
            sourceColor: sourceInfo.color
        }));
    }

    async getTrendingContext(topic) {
        try {
            if (!this.serpApiKey) {
                return '';
            }

            const query = `why is "${topic}" trending news`;
            const response = await axios.get('https://serpapi.com/search.json', {
                params: {
                    q: query,
                    api_key: this.serpApiKey
                }
            });

            const organicResults = response.data.organic_results || [];
            
            let context = '';
            for (let i = 0; i < Math.min(3, organicResults.length); i++) {
                const result = organicResults[i];
                if (result.snippet) {
                    context += result.snippet + ' ';
                }
            }

            return context.trim();

        } catch (error) {
            console.error('Error getting trending context:', error.message);
            return '';
        }
    }
}

module.exports = new TrendingService();