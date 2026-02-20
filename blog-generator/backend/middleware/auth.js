/**
 * API Key Authentication Middleware
 * 
 * Validates requests using the x-api-key header against INTERNAL_API_KEY env var.
 * For internal company use - provides simple but effective API protection.
 * 
 * Usage:
 *   const { authenticateRequest } = require('./middleware/auth');
 *   app.use('/api', authenticateRequest);
 */

/**
 * Authenticate incoming requests using API key
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const authenticateRequest = (req, res, next) => {
    // Skip authentication for health check endpoint
    if (req.path === '/health' || req.originalUrl === '/health') {
        return next();
    }

    // Skip authentication for localhost in development mode
    const host = req.headers.host || '';
    const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1');
    if (isLocalhost && process.env.NODE_ENV !== 'production') {
        return next();
    }

    const apiKey = req.headers['x-api-key'];
    const internalKey = process.env.INTERNAL_API_KEY;

    // Check if internal key is configured
    if (!internalKey) {
        console.error('SECURITY ERROR: INTERNAL_API_KEY not set in environment!');
        return res.status(500).json({ 
            success: false, 
            error: 'Server configuration error. Contact administrator.' 
        });
    }

    // Check if API key is provided
    if (!apiKey) {
        return res.status(401).json({ 
            success: false, 
            error: 'Authentication required. Include x-api-key header.' 
        });
    }

    // Validate API key using timing-safe comparison
    if (!timingSafeEqual(apiKey, internalKey)) {
        console.warn(`Invalid API key attempt from IP: ${req.ip}`);
        return res.status(403).json({ 
            success: false, 
            error: 'Invalid API key' 
        });
    }

    // Authentication successful
    next();
};

/**
 * Timing-safe string comparison to prevent timing attacks
 * @param {string} a - First string
 * @param {string} b - Second string
 * @returns {boolean} - True if strings are equal
 */
function timingSafeEqual(a, b) {
    const crypto = require('crypto');
    
    // Convert to buffers with same length
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    
    // If lengths differ, still compare to prevent timing leakage
    if (bufA.length !== bufB.length) {
        // Compare against itself to maintain constant time
        crypto.timingSafeEqual(bufA, bufA);
        return false;
    }
    
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Optional: Skip auth for specific paths
 * Use this if you need to allow certain endpoints without auth
 */
const skipAuthPaths = [
    '/health',
    '/callback'  // OAuth callback needs to work without API key
];

/**
 * Check if path should skip authentication
 * @param {string} path - Request path
 * @returns {boolean} - True if should skip auth
 */
const shouldSkipAuth = (path) => {
    return skipAuthPaths.some(skipPath => 
        path === skipPath || path.startsWith(skipPath)
    );
};

module.exports = { 
    authenticateRequest,
    timingSafeEqual,
    shouldSkipAuth 
};

