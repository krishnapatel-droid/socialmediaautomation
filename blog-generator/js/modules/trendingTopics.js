import { Utils } from './utils.js';

export class TrendingTopics {
    constructor(apiClient) {
        this.apiClient = apiClient;
    }

    async fetchTrendingTopics(filters = {}) {
        try {
            Utils.updateProgress(20, 'Fetching trending topics...');
            const topics = await this.apiClient.getTrendingTopics(filters);
            Utils.updateProgress(40, 'Processing trending topics...');
            return topics;
        } catch (error) {
            console.error('Error fetching trending topics:', error);
            return this.getFallbackTrendingTopics();
        }
    }

    async fetchAllTrendingTopics() {
        try {
            Utils.updateProgress(20, 'Fetching all trending topics from Google Trends...');
            const topics = await this.apiClient.getAllTrendingTopics();
            Utils.updateProgress(40, 'Processing trending topics...');
            return topics;
        } catch (error) {
            console.error('Error fetching all trending topics:', error);
            return this.getFallbackTrendingTopics();
        }
    }

    getFallbackTrendingTopics() {
        return [
            {
                title: 'Artificial Intelligence in 2024',
                source: 'Fallback',
                sourceIcon: 'fas fa-robot',
                sourceColor: '#6C757D',
                traffic: 'High',
                description: 'Latest developments in AI technology and applications',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Climate Change Solutions',
                source: 'Fallback',
                sourceIcon: 'fas fa-leaf',
                sourceColor: '#28A745',
                traffic: 'Medium',
                description: 'Innovative approaches to combat climate change',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Remote Work Trends',
                source: 'Fallback',
                sourceIcon: 'fas fa-home',
                sourceColor: '#17A2B8',
                traffic: 'High',
                description: 'Evolution of remote and hybrid work models',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Cryptocurrency Market',
                source: 'Fallback',
                sourceIcon: 'fas fa-coins',
                sourceColor: '#FFC107',
                traffic: 'Medium',
                description: 'Latest trends in digital currency markets',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Space Exploration',
                source: 'Fallback',
                sourceIcon: 'fas fa-rocket',
                sourceColor: '#6610F2',
                traffic: 'Medium',
                description: 'Recent advances in space technology and exploration',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Health and Wellness',
                source: 'Fallback',
                sourceIcon: 'fas fa-heartbeat',
                sourceColor: '#E83E8C',
                traffic: 'High',
                description: 'Current trends in health, fitness, and wellness',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Sustainable Technology',
                source: 'Fallback',
                sourceIcon: 'fas fa-solar-panel',
                sourceColor: '#20C997',
                traffic: 'Medium',
                description: 'Green tech innovations and sustainable solutions',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Digital Marketing',
                source: 'Fallback',
                sourceIcon: 'fas fa-chart-bar',
                sourceColor: '#FD7E14',
                traffic: 'High',
                description: 'Latest digital marketing strategies and trends',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Electric Vehicles',
                source: 'Fallback',
                sourceIcon: 'fas fa-car-battery',
                sourceColor: '#198754',
                traffic: 'High',
                description: 'EV market developments and automotive innovation',
                timestamp: new Date().toISOString()
            },
            {
                title: 'Cybersecurity Threats',
                source: 'Fallback',
                sourceIcon: 'fas fa-shield-alt',
                sourceColor: '#DC3545',
                traffic: 'Critical',
                description: 'Current cybersecurity challenges and protection strategies',
                timestamp: new Date().toISOString()
            }
        ];
    }

    async getTrendingContext(topic) {
        try {
            Utils.updateProgress(60, 'Getting trending context...');
            return await this.apiClient.getTrendingContext(topic);
        } catch (error) {
            console.error('Error getting trending context:', error);
            return '';
        }
    }
}