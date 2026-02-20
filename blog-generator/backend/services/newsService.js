const axios = require('axios');

class NewsService {
    constructor() {
        this.newsApiKey = process.env.NEWS_API_KEY;
    }

    async getLatestNews(topic, maxArticles = 5) {
        try {
            if (!this.newsApiKey) {
                console.warn('News API key not configured, skipping news fetch');
                return [];
            }

            const response = await axios.get('https://newsapi.org/v2/everything', {
                params: {
                    q: topic,
                    language: 'en',
                    sortBy: 'publishedAt',
                    pageSize: maxArticles,
                    apiKey: this.newsApiKey
                }
            });

            return response.data.articles || [];

        } catch (error) {
            console.error('Error fetching news:', error.message);
            return [];
        }
    }

    formatNewsContext(articles) {
        if (!articles || articles.length === 0) {
            return '';
        }

        let context = 'Recent news: ';
        
        for (let i = 0; i < Math.min(3, articles.length); i++) {
            const article = articles[i];
            if (article.description) {
                context += article.description + ' ';
            }
        }

        return context.trim();
    }

    getNewsSourcesInfo(articles) {
        if (!articles || articles.length === 0) {
            return [];
        }

        return articles.slice(0, 3).map(article => ({
            title: article.title,
            source: article.source?.name || 'Unknown',
            publishedAt: article.publishedAt,
            url: article.url
        }));
    }
}

module.exports = new NewsService();