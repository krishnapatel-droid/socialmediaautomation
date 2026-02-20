const axios = require('axios');

class FactCheckService {
    constructor() {
        this.serpApiKey = process.env.SERPAPI_KEY;
    }

    async factCheckTopic(topic) {
        try {
            if (!this.serpApiKey) {
                console.warn('SerpAPI key not configured, skipping fact check');
                return '';
            }

            const query = `${topic} latest information facts 2024`;
            const response = await axios.get('https://serpapi.com/search.json', {
                params: {
                    q: query,
                    api_key: this.serpApiKey
                }
            });

            const organicResults = response.data.organic_results || [];
            
            let facts = '';
            for (let i = 0; i < Math.min(5, organicResults.length); i++) {
                const result = organicResults[i];
                if (result.snippet) {
                    facts += result.snippet + ' ';
                }
            }

            return facts.trim();

        } catch (error) {
            console.error('Error fact-checking:', error.message);
            return '';
        }
    }

    async getRelatedQuestions(topic) {
        try {
            if (!this.serpApiKey) {
                return [];
            }

            const query = `${topic} questions`;
            const response = await axios.get('https://serpapi.com/search.json', {
                params: {
                    q: query,
                    api_key: this.serpApiKey
                }
            });

            const relatedQuestions = response.data.related_questions || [];
            
            return relatedQuestions
                .slice(0, 5)
                .map(q => q.question)
                .filter(q => q);

        } catch (error) {
            console.error('Error getting related questions:', error.message);
            return [];
        }
    }

    async verifyInformation(claims) {
        if (!claims || !Array.isArray(claims)) {
            return [];
        }

        const verificationResults = [];

        for (const claim of claims.slice(0, 3)) {
            try {
                if (!this.serpApiKey) break;

                const query = `"${claim}" verify fact check`;
                const response = await axios.get('https://serpapi.com/search.json', {
                    params: {
                        q: query,
                        api_key: this.serpApiKey
                    }
                });

                const results = response.data.organic_results || [];
                
                if (results.length > 0) {
                    verificationResults.push({
                        claim,
                        sources: results.slice(0, 2).map(r => ({
                            title: r.title,
                            snippet: r.snippet,
                            link: r.link
                        }))
                    });
                }

                await new Promise(resolve => setTimeout(resolve, 1000));
            } catch (error) {
                console.error(`Error verifying claim "${claim}":`, error.message);
            }
        }

        return verificationResults;
    }
}

module.exports = new FactCheckService();