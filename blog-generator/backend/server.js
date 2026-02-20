const express = require('express');
const cors = require('cors');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

// Configure dotenv to look for .env file in the blog-generator directory
const envPath = path.join(__dirname, '../.env');
require('dotenv').config({ path: envPath });

// Note: API authentication disabled - remove comment to re-enable
// const { authenticateRequest } = require('./middleware/auth');

// Debug: Log environment loading status (only in development)
if (process.env.NODE_ENV !== 'production') {
    console.log(`🔍 Looking for .env file at: ${envPath}`);
    console.log(`✅ OpenAI API Key: ${process.env.OPENAI_API_KEY ? 'LOADED' : 'MISSING'}`);
    console.log(`✅ Freepik API Key: ${process.env.FREEPIK_API_KEY ? 'LOADED' : 'MISSING'}`);
}

const { checkEnvironmentVariables } = require('./utils/envCheck');
const ApiKeyValidationService = require('./services/apiKeyValidationService');

const trendingRoutes = require('./routes/trending');
const newsRoutes = require('./routes/news');
const factCheckRoutes = require('./routes/factcheck');
const blogRoutes = require('./routes/blog');
const socialMediaRoutes = require('./routes/socialMedia');
const imageRoutes = require('./routes/images');
const templateRoutes = require('./routes/templates');
const verificationRoutes = require('./routes/verification');
const researchRoutes = require('./routes/research');
const instagramRoutes = require('./routes/instagram');
const facebookRoutes = require('./routes/facebook');
const linkedinRoutes = require('./routes/linkedin');
const twitterRoutes = require('./routes/twitter');
const socialMediaPostingRoutes = require('./routes/socialMediaPosting');
const wordpressRoutes = require('./routes/wordpress');

const app = express();
const PORT = parseInt(String(process.env.PORT || '3600').trim(), 10);

// =============================================================================
// SECURITY MIDDLEWARE
// =============================================================================

// Security headers (XSS protection, content-type sniffing prevention, etc.)
app.use(helmet({
    contentSecurityPolicy: false, // Disable CSP for now (frontend uses inline scripts)
    crossOriginEmbedderPolicy: false // Allow embedding images from external sources
}));

// CORS configuration - restrict to allowed origins
const allowedOrigins = process.env.ALLOWED_ORIGINS 
    ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
    : ['http://localhost:3600'];

app.use(cors({
    origin: function(origin, callback) {
        // Allow requests with no origin (mobile apps, curl, etc.) in development
        if (!origin && process.env.NODE_ENV !== 'production') {
            return callback(null, true);
        }
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('CORS policy violation'));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-api-key', 'Authorization']
}));

// Rate limiting - general API protection
const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // 100 requests per window
    message: { 
        success: false, 
        error: 'Too many requests. Please try again in 15 minutes.' 
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Stricter rate limiting for expensive AI operations
const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 30, // 30 AI requests per window
    message: { 
        success: false, 
        error: 'AI generation rate limit exceeded. Please wait before generating more content.' 
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Apply general rate limiter to all API routes
app.use('/api/', generalLimiter);

// Apply stricter limiter to AI-intensive endpoints
app.use('/api/blog/generate', aiLimiter);
app.use('/api/blog/regenerate', aiLimiter);
app.use('/api/images/generate-blog', aiLimiter);
app.use('/api/images/generate-social', aiLimiter);
app.use('/api/images/generate-both', aiLimiter);

// API Key Authentication disabled (uncomment to enable)
// app.use('/api', authenticateRequest);

// =============================================================================
// BODY PARSING
// =============================================================================

app.use(express.json({ limit: '50mb' })); // Increased limit for AI content and base64 images
app.use(express.urlencoded({ limit: '50mb', extended: true })); // Also increase URL-encoded limit

// Disable caching for development
app.use(express.static(path.join(__dirname, '..'), {
    etag: false,
    lastModified: false,
    setHeaders: (res, path) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
    }
}));

// Serve uploaded images from /uploads directory
// These are temporary images uploaded by users for BannerBear template generation
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
    setHeaders: (res, path) => {
        // Allow cross-origin access for BannerBear
        res.setHeader('Access-Control-Allow-Origin', '*');
        // Cache for 1 hour (these are temporary files)
        res.setHeader('Cache-Control', 'public, max-age=3600');
    }
}));

app.use('/api/trending', trendingRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/factcheck', factCheckRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/social-media', socialMediaRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/research', researchRoutes);
app.use('/api/instagram', instagramRoutes);
app.use('/api/facebook', facebookRoutes);
app.use('/api/linkedin', linkedinRoutes);

// Helper function to escape HTML and prevent XSS attacks
function escapeHtml(text) {
    if (!text) return '';
    const htmlEntities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '/': '&#x2F;',
        '`': '&#x60;',
        '=': '&#x3D;'
    };
    return String(text).replace(/[&<>"'`=\/]/g, char => htmlEntities[char]);
}

// LinkedIn OAuth callback handler
app.get('/callback', (req, res) => {
    // Sanitize all query parameters to prevent XSS
    const code = escapeHtml(req.query.code);
    const state = escapeHtml(req.query.state);
    const error = escapeHtml(req.query.error);
    const error_description = escapeHtml(req.query.error_description);
    
    if (req.query.error) {
        return res.send(`
            <html>
                <head><title>LinkedIn OAuth Error</title></head>
                <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px;">
                    <h1>LinkedIn Authorization Failed</h1>
                    <p><strong>Error:</strong> ${error}</p>
                    <p><strong>Description:</strong> ${error_description || 'Unknown error'}</p>
                    <button onclick="window.close()">Close Window</button>
                </body>
            </html>
        `);
    }
    
    if (req.query.code) {
        // Store the code in a data attribute to avoid XSS in onclick handler
        return res.send(`
            <html>
                <head><title>LinkedIn OAuth Success</title></head>
                <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px;">
                    <h1>LinkedIn Authorization Successful!</h1>
                    <p>Your authorization code:</p>
                    <div id="codeDisplay" style="background: #f8f9fa; padding: 10px; border-radius: 5px; font-family: monospace; word-break: break-all; margin: 10px 0;">
                        ${code}
                    </div>
                    <p><strong>State:</strong> ${state || 'None'}</p>
                    
                    <h3>Next Steps:</h3>
                    <ol>
                        <li>Copy the authorization code above</li>
                        <li>Use it to exchange for an access token</li>
                        <li>Update your .env file with the new token</li>
                    </ol>
                    
                    <button id="copyBtn">Copy Code</button>
                    <button onclick="window.close()">Close Window</button>
                    <script>
                        document.getElementById('copyBtn').addEventListener('click', function() {
                            var codeText = document.getElementById('codeDisplay').textContent;
                            navigator.clipboard.writeText(codeText).then(function() {
                                alert('Code copied!');
                            });
                        });
                    </script>
                </body>
            </html>
        `);
    }
    
    res.send(`
        <html>
            <head><title>LinkedIn OAuth</title></head>
            <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px;">
                <h1>LinkedIn OAuth Callback</h1>
                <p>No authorization code found. Please try again.</p>
                <button onclick="window.close()">Close Window</button>
            </body>
        </html>
    `);
});

app.use('/api/twitter', twitterRoutes);
app.use('/api/social-posting', socialMediaPostingRoutes);
app.use('/api/wordpress', wordpressRoutes);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'index.html'));
});

app.get('/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        timestamp: new Date().toISOString(),
        apis: {
            openai: !!process.env.OPENAI_API_KEY,
            serpapi: !!process.env.SERPAPI_KEY,
            newsapi: !!process.env.NEWS_API_KEY,
            freepik: !!process.env.FREEPIK_API_KEY,
            perplexity: !!process.env.PERPLEXITY_API_KEY,
            bannerbear: !!process.env.BANNERBEAR_API_KEY,
            claude: !!process.env.CLAUDE_API_KEY
        }
    });
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// =============================================================================
// SERVER STARTUP
// =============================================================================

const server = app.listen(PORT, async () => {
}).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use. Please choose a different port or stop the existing process.`);
    } else {
        console.error(`❌ Server failed to start:`, err.message);
    }
    process.exit(1);
});

server.on('listening', async () => {
    console.log(`🚀 Blog Generator Server running on http://localhost:${PORT}`);
    console.log(`📝 Open http://localhost:${PORT} in your browser`);
    console.log(`🔓 Security: API authentication DISABLED`);;
    
    // Check environment variables
    const envCheck = checkEnvironmentVariables();
    
    // Validate API keys on startup
    try {
        console.log('\n🔍 Starting API Key Validation...');
        const apiValidationService = new ApiKeyValidationService();
        const validationResults = await apiValidationService.validateAllApiKeys();
        
        // Store validation results globally for use by other services
        global.apiValidationResults = validationResults;
        
        // Check if core functionality will work
        const requiredApisValid = Object.values(validationResults.required).every(api => api.valid);
        if (!requiredApisValid) {
            console.log('⚠️ WARNING: Some required APIs are invalid. Core functionality may be limited.');
        } else {
            console.log('✅ All required APIs are valid. Core functionality ready!');
        }
    } catch (error) {
        console.error('❌ API validation failed:', error.message);
        console.log('⚠️ Server started but API validation could not complete.');
    }
});

// =============================================================================
// GRACEFUL SHUTDOWN
// =============================================================================

/**
 * Graceful shutdown handler
 * Properly closes connections before exit to prevent data loss
 */
function gracefulShutdown(signal) {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    
    server.close(() => {
        console.log('✅ HTTP server closed.');
        console.log('✅ All connections closed. Goodbye!');
        process.exit(0);
    });
    
    // Force close after 10 seconds if graceful shutdown fails
    setTimeout(() => {
        console.error('⚠️ Forcefully shutting down after timeout.');
        process.exit(1);
    }, 10000);
}

// Handle termination signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    gracefulShutdown('uncaughtException');
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    // In production, treat unhandled rejections as fatal to prevent undefined state
    if (process.env.NODE_ENV === 'production') {
        gracefulShutdown('unhandledRejection');
    }
});