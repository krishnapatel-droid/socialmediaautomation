const checkEnvironmentVariables = () => {
    const requiredVars = {
        'OPENAI_API_KEY': process.env.OPENAI_API_KEY,
        'FREEPIK_API_KEY': process.env.FREEPIK_API_KEY
    };
    
    const optionalVars = {
        'PERPLEXITY_API_KEY': process.env.PERPLEXITY_API_KEY,
        'SERPAPI_KEY': process.env.SERPAPI_KEY,
        'NEWS_API_KEY': process.env.NEWS_API_KEY,
        'BANNERBEAR_API_KEY': process.env.BANNERBEAR_API_KEY,
        'BANNERBEAR_PROJECT_API_KEY': process.env.BANNERBEAR_PROJECT_API_KEY,
        'CLAUDE_API_KEY': process.env.CLAUDE_API_KEY
    };
    
    console.log('\n🔍 Environment Variables Check:');
    console.log('================================');
    
    // Check required variables
    let missingRequired = [];
    Object.entries(requiredVars).forEach(([key, value]) => {
        if (value) {
            console.log(`✅ ${key}: Configured`);
        } else {
            console.log(`❌ ${key}: Missing (REQUIRED)`);
            missingRequired.push(key);
        }
    });
    
    // Check optional variables
    console.log('\nOptional APIs:');
    Object.entries(optionalVars).forEach(([key, value]) => {
        if (value) {
            console.log(`✅ ${key}: Configured`);
        } else {
            console.log(`⚠️  ${key}: Not configured (optional)`);
        }
    });
    
    if (missingRequired.length > 0) {
        console.log('\n❌ Missing required environment variables:');
        missingRequired.forEach(key => console.log(`   - ${key}`));
        console.log('\nPlease add these to your .env file or environment variables.');
    } else {
        console.log('\n✅ All required environment variables are configured!');
    }
    
    console.log('================================\n');
    
    return {
        allRequired: missingRequired.length === 0,
        missing: missingRequired,
        hasPerplexity: !!optionalVars.PERPLEXITY_API_KEY,
        hasFreepik: !!requiredVars.FREEPIK_API_KEY,
        hasBannerBear: !!optionalVars.BANNERBEAR_API_KEY,
        hasBannerBearProject: !!optionalVars.BANNERBEAR_PROJECT_API_KEY
    };
};

module.exports = { checkEnvironmentVariables };