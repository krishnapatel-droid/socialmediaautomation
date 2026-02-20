export class Config {
    constructor() {
        this.apiKeys = {
            openai: localStorage.getItem('openai_api_key') || '',
            serpapi: localStorage.getItem('serpapi_key') || '',
            newsapi: localStorage.getItem('newsapi_key') || ''
        };
    }

    saveApiKeys(keys) {
        this.apiKeys = { ...this.apiKeys, ...keys };
        
        if (keys.openai) localStorage.setItem('openai_api_key', keys.openai);
        if (keys.serpapi) localStorage.setItem('serpapi_key', keys.serpapi);
        if (keys.newsapi) localStorage.setItem('newsapi_key', keys.newsapi);
    }

    getApiKey(service) {
        return this.apiKeys[service];
    }

    hasRequiredKeys() {
        return this.apiKeys.openai && this.apiKeys.serpapi;
    }

    clearKeys() {
        localStorage.removeItem('openai_api_key');
        localStorage.removeItem('serpapi_key');
        localStorage.removeItem('newsapi_key');
        this.apiKeys = { openai: '', serpapi: '', newsapi: '' };
    }
}