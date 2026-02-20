import { Utils } from './utils.js';

export class BlogGenerator {
    constructor(apiClient) {
        this.apiClient = apiClient;
    }

    // NEW: Two-step blog generation with research
    async generateBlogWithResearch(type, data) {
        try {
            Utils.updateProgress(20, 'Starting blog generation process...');
            
            // Step 1: Research
            Utils.updateProgress(40, 'Researching topic with AI...');
            
            // Step 2: Generate blog
            Utils.updateProgress(70, 'Generating blog content with research...');
            
            const result = await this.apiClient.generateBlogWithResearch(type, data);
            
            Utils.updateProgress(100, 'Blog generated successfully with research!');
            return result;
        } catch (error) {
            console.error('Error generating blog with research:', error);
            throw error;
        }
    }

    // NEW: Research only (no blog generation) for social media only workflow
    async generateResearchOnly(type, data) {
        try {
            Utils.updateProgress(20, 'Starting market research process...');
            
            // Only research - no blog generation
            Utils.updateProgress(50, 'Doing market research to understand the topic better...');
            
            const result = await this.apiClient.generateResearchOnly(type, data);
            
            Utils.updateProgress(100, 'Market research completed!');
            return result;
        } catch (error) {
            console.error('Error generating research:', error);
            throw error;
        }
    }

    // LEGACY: Original blog generation (kept for backward compatibility)
    async generateBlog(topic, keypoints = [], keywords = [], blogLength = 'medium', context = '', facts = '') {
        try {
            Utils.updateProgress(80, 'Generating blog content with AI...');
            const blogContent = await this.apiClient.generateBlog(topic, keypoints, keywords, blogLength, context, facts);
            Utils.updateProgress(100, 'Blog generated successfully!');
            return blogContent;
        } catch (error) {
            console.error('Error generating blog:', error);
            throw error;
        }
    }

    async enhanceBlogWithSEO(blogContent, primaryKeyword, secondaryKeywords = []) {
        try {
            return await this.apiClient.enhanceBlogWithSEO(blogContent, primaryKeyword, secondaryKeywords);
        } catch (error) {
            console.error('Error enhancing blog with SEO:', error);
            return blogContent;
        }
    }

    async generateBlogOutline(topic, keypoints = []) {
        try {
            return await this.apiClient.generateBlogOutline(topic, keypoints);
        } catch (error) {
            console.error('Error generating blog outline:', error);
            throw error;
        }
    }
}