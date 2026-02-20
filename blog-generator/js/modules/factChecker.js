import { Utils } from './utils.js';

export class FactChecker {
    constructor(apiClient) {
        this.apiClient = apiClient;
    }

    async factCheckTopic(topic) {
        try {
            Utils.updateProgress(70, 'Fact-checking and gathering latest information...');
            return await this.apiClient.factCheckTopic(topic);
        } catch (error) {
            console.error('Error fact-checking:', error);
            return '';
        }
    }

    async getRelatedQuestions(topic) {
        try {
            return await this.apiClient.getRelatedQuestions(topic);
        } catch (error) {
            console.error('Error getting related questions:', error);
            return [];
        }
    }

    async verifyInformation(claims) {
        try {
            return await this.apiClient.verifyInformation(claims);
        } catch (error) {
            console.error('Error verifying information:', error);
            return [];
        }
    }
}