import { Utils } from './utils.js';

export class NewsApi {
    constructor(apiClient) {
        this.apiClient = apiClient;
    }

    async getLatestNews(topic, maxArticles = 5) {
        try {
            Utils.updateProgress(50, 'Fetching latest news...');
            const newsData = await this.apiClient.getLatestNews(topic, maxArticles);
            return newsData;
        } catch (error) {
            console.error('Error fetching news:', error);
            return { articles: [], context: '', sources: [] };
        }
    }
}