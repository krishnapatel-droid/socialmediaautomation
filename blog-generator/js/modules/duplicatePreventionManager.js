/**
 * Duplicate Prevention Manager - Prevents duplicate requests across all operations
 * Maintains existing functionality while adding comprehensive duplicate prevention
 */

export class DuplicatePreventionManager {
    constructor() {
        this.activeOperations = new Map();
        this.operationTimeouts = new Map();
        this.defaultTimeout = 30000; // 30 seconds default timeout
    }

    /**
     * Check if an operation is already running
     * @param {string} operationId - Unique identifier for the operation
     * @param {string} operationName - Human-readable operation name
     * @returns {boolean} True if operation can proceed, false if duplicate
     */
    canStartOperation(operationId, operationName = 'Unknown Operation') {
        if (this.activeOperations.has(operationId)) {
            const startTime = this.activeOperations.get(operationId);
            const elapsed = Date.now() - startTime;
            const elapsedSeconds = Math.round(elapsed / 1000);
            
            console.log(`⚠️ ${operationName} already in progress (${elapsedSeconds}s ago), ignoring duplicate request`);
            return false;
        }

        // Start the operation
        this.activeOperations.set(operationId, Date.now());
        
        // Set timeout to auto-cleanup
        const timeoutId = setTimeout(() => {
            this.cleanupOperation(operationId);
        }, this.defaultTimeout);
        
        this.operationTimeouts.set(operationId, timeoutId);
        
        console.log(`✅ Starting ${operationName} (ID: ${operationId})`);
        return true;
    }

    /**
     * Complete an operation and clean up
     * @param {string} operationId - Operation identifier
     * @param {string} operationName - Operation name for logging
     */
    completeOperation(operationId, operationName = 'Operation') {
        if (!this.activeOperations.has(operationId)) {
            console.log(`⚠️ Attempted to complete non-existent operation: ${operationId}`);
            return;
        }

        const startTime = this.activeOperations.get(operationId);
        const elapsed = Date.now() - startTime;
        const elapsedSeconds = Math.round(elapsed / 1000);
        
        console.log(`✅ Completed ${operationName} in ${elapsedSeconds}s (ID: ${operationId})`);
        
        this.cleanupOperation(operationId);
    }

    /**
     * Handle operation error and clean up
     * @param {string} operationId - Operation identifier
     * @param {string} operationName - Operation name for logging
     * @param {string} error - Error message
     */
    handleOperationError(operationId, operationName = 'Operation', error = 'Unknown error') {
        if (!this.activeOperations.has(operationId)) {
            console.log(`⚠️ Attempted to handle error for non-existent operation: ${operationId}`);
            return;
        }

        const startTime = this.activeOperations.get(operationId);
        const elapsed = Date.now() - startTime;
        const elapsedSeconds = Math.round(elapsed / 1000);
        
        console.error(`❌ ${operationName} failed after ${elapsedSeconds}s: ${error} (ID: ${operationId})`);
        
        this.cleanupOperation(operationId);
    }

    /**
     * Clean up operation tracking
     * @param {string} operationId - Operation identifier
     */
    cleanupOperation(operationId) {
        // Clear timeout
        const timeoutId = this.operationTimeouts.get(operationId);
        if (timeoutId) {
            clearTimeout(timeoutId);
            this.operationTimeouts.delete(operationId);
        }

        // Remove from active operations
        this.activeOperations.delete(operationId);
    }

    /**
     * Get active operations status
     * @returns {Object} Status of all active operations
     */
    getActiveOperations() {
        const operations = {};
        
        this.activeOperations.forEach((startTime, operationId) => {
            const elapsed = Date.now() - startTime;
            operations[operationId] = {
                startTime,
                elapsed,
                elapsedSeconds: Math.round(elapsed / 1000)
            };
        });
        
        return operations;
    }

    /**
     * Check if any operations are currently running
     * @returns {boolean} True if any operations are active
     */
    hasActiveOperations() {
        return this.activeOperations.size > 0;
    }

    /**
     * Force cleanup all operations (emergency cleanup)
     */
    forceCleanupAll() {
        console.log(`🧹 Force cleaning up ${this.activeOperations.size} active operations`);
        
        this.operationTimeouts.forEach((timeoutId) => {
            clearTimeout(timeoutId);
        });
        
        this.activeOperations.clear();
        this.operationTimeouts.clear();
    }

    /**
     * Generate unique operation ID
     * @param {string} baseId - Base identifier
     * @param {Object} params - Additional parameters to include in ID
     * @returns {string} Unique operation ID
     */
    generateOperationId(baseId, params = {}) {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substr(2, 9);
        const paramString = Object.keys(params).length > 0 ? 
            '_' + Object.values(params).join('_') : '';
        
        return `${baseId}_${timestamp}_${random}${paramString}`;
    }
}

// Create global instance
export const duplicatePreventionManager = new DuplicatePreventionManager();
