/**
 * Middleware Exports
 * Central export for all middleware modules
 */

const { authenticateRequest, shouldSkipAuth } = require('./auth');

module.exports = {
    authenticateRequest,
    shouldSkipAuth
};

