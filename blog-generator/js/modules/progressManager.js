/**
 * Progress Manager - Handles progress indication throughout the workflow
 * Maintains existing functionality while adding comprehensive progress tracking
 */

export class ProgressManager {
    constructor() {
        this.currentOperation = null;
        this.operationSteps = new Map();
        this.operationProgress = new Map();
        this.operationStartTime = new Map();
    }

    /**
     * Start tracking a new operation
     * @param {string} operationId - Unique identifier for the operation
     * @param {string} operationName - Human-readable operation name
     * @param {Array} steps - Array of step objects with {name, weight}
     */
    startOperation(operationId, operationName, steps = []) {
        this.currentOperation = operationId;
        this.operationSteps.set(operationId, steps);
        this.operationProgress.set(operationId, 0);
        this.operationStartTime.set(operationId, Date.now());
        
        console.log(`🚀 Starting operation: ${operationName}`);
        this.updateProgress(0, `Starting ${operationName}...`);
    }

    /**
     * Update progress for current operation
     * @param {number} percentage - Progress percentage (0-100)
     * @param {string} message - Progress message
     * @param {string} stepName - Optional step name
     */
    updateProgress(percentage, message, stepName = null) {
        if (!this.currentOperation) return;

        const clampedPercentage = Math.max(0, Math.min(100, percentage));
        this.operationProgress.set(this.currentOperation, clampedPercentage);
        
        const elapsed = Date.now() - this.operationStartTime.get(this.currentOperation);
        const elapsedSeconds = Math.round(elapsed / 1000);
        
        console.log(`📊 Progress: ${clampedPercentage}% - ${message} (${elapsedSeconds}s)`);
        
        // Update UI progress indicators
        this.updateUIProgress(clampedPercentage, message, stepName);
    }

    /**
     * Complete a specific step in the operation
     * @param {string} stepName - Name of the completed step
     * @param {string} message - Optional completion message
     */
    completeStep(stepName, message = null) {
        if (!this.currentOperation) return;

        const steps = this.operationSteps.get(this.currentOperation);
        if (!steps || steps.length === 0) return;

        const stepIndex = steps.findIndex(step => step.name === stepName);
        if (stepIndex === -1) return;

        // Calculate progress based on completed steps
        let totalWeight = 0;
        let completedWeight = 0;

        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            totalWeight += step.weight || 1;
            
            if (i <= stepIndex) {
                completedWeight += step.weight || 1;
            }
        }

        const percentage = totalWeight > 0 ? (completedWeight / totalWeight) * 100 : 0;
        const progressMessage = message || `Completed: ${stepName}`;
        
        this.updateProgress(percentage, progressMessage, stepName);
    }

    /**
     * Complete the current operation
     * @param {string} message - Completion message
     */
    completeOperation(message = 'Operation completed successfully!') {
        if (!this.currentOperation) return;

        this.updateProgress(100, message);
        
        const elapsed = Date.now() - this.operationStartTime.get(this.currentOperation);
        const elapsedSeconds = Math.round(elapsed / 1000);
        
        console.log(`✅ Operation completed in ${elapsedSeconds}s: ${message}`);
        
        // Clean up
        setTimeout(() => {
            this.operationSteps.delete(this.currentOperation);
            this.operationProgress.delete(this.currentOperation);
            this.operationStartTime.delete(this.currentOperation);
            this.currentOperation = null;
        }, 2000);
    }

    /**
     * Handle operation error
     * @param {string} error - Error message
     * @param {number} fallbackProgress - Progress to show on error
     */
    handleError(error, fallbackProgress = null) {
        if (!this.currentOperation) return;

        const progress = fallbackProgress !== null ? fallbackProgress : this.operationProgress.get(this.currentOperation);
        this.updateProgress(progress, `Error: ${error}`);
        
        console.error(`❌ Operation failed: ${error}`);
        
        // Clean up on error
        setTimeout(() => {
            this.operationSteps.delete(this.currentOperation);
            this.operationProgress.delete(this.currentOperation);
            this.operationStartTime.delete(this.currentOperation);
            this.currentOperation = null;
        }, 3000);
    }

    /**
     * Update UI progress indicators
     * @param {number} percentage - Progress percentage
     * @param {string} message - Progress message
     * @param {string} stepName - Step name
     */
    updateUIProgress(percentage, message, stepName = null) {
        // Update main progress bar
        const progressBar = document.getElementById('progressBar');
        const progressText = document.getElementById('progressText');
        
        if (progressBar) {
            progressBar.style.width = `${percentage}%`;
            progressBar.setAttribute('aria-valuenow', percentage);
        }
        
        if (progressText) {
            progressText.textContent = message;
        }

        // Update step indicators if available
        if (stepName) {
            const stepElement = document.querySelector(`[data-step="${stepName}"]`);
            if (stepElement) {
                stepElement.classList.add('completed');
            }
        }

        // Update loading states
        const loadingElements = document.querySelectorAll('.loading-indicator');
        loadingElements.forEach(element => {
            if (percentage < 100) {
                element.style.display = 'block';
            } else {
                element.style.display = 'none';
            }
        });
    }

    /**
     * Get current operation status
     * @returns {Object} Current operation info
     */
    getCurrentStatus() {
        if (!this.currentOperation) {
            return { active: false };
        }

        return {
            active: true,
            operationId: this.currentOperation,
            progress: this.operationProgress.get(this.currentOperation),
            elapsed: Date.now() - this.operationStartTime.get(this.currentOperation)
        };
    }

    /**
     * Check if an operation is currently running
     * @returns {boolean} True if operation is active
     */
    isOperationActive() {
        return this.currentOperation !== null;
    }
}

// Create global instance
export const progressManager = new ProgressManager();