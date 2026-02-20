export class BlogEditor {
    constructor() {
        this.editor = null;
        this.isEditing = false;
        this.isSaving = false;
        this.history = [];
        this.historyIndex = -1;
        this.maxHistorySize = 50;
        this.autoSaveInterval = null;
        this.autoSaveDelay = 2000; // 2 seconds
        
        this.initializeEditor();
    }

    initializeEditor() {
        // Create editor controls if they don't exist
        this.createEditorControls();
        
        // Listen for blog content events
        window.addEventListener('blogContentReady', (e) => {
            this.showEditor(e.detail.content);
        });
        
        window.addEventListener('blogContentHidden', () => {
            this.hideEditor();
        });
    }

    createEditorControls() {
        const blogOutput = document.getElementById('blogOutput');
        const outputHeader = document.querySelector('.output-header');
        if (!blogOutput || !outputHeader) return;

        // Check if controls already exist
        let editorControls = document.getElementById('editorControls');
        if (editorControls) return;

        // Create editor controls
        editorControls = document.createElement('div');
        editorControls.id = 'editorControls';
        editorControls.className = 'editor-controls hidden';
        editorControls.innerHTML = `
            <div class="editor-toolbar">
                <div class="editor-actions">
                    <button id="editBtn" class="btn btn-edit">
                        <i class="fas fa-edit"></i> Edit Blog
                    </button>
                    <button id="saveBtn" class="btn btn-save hidden">
                        <i class="fas fa-save"></i> Save Changes
                    </button>
                    <button id="cancelBtn" class="btn btn-cancel hidden">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                </div>
                <div class="editor-history hidden">
                    <button id="undoBtn" class="btn btn-undo" disabled>
                        <i class="fas fa-undo"></i> Undo
                    </button>
                    <button id="redoBtn" class="btn btn-redo" disabled>
                        <i class="fas fa-redo"></i> Redo
                    </button>
                    <div class="history-indicator">
                        <span id="historyStatus">No changes</span>
                    </div>
                </div>
                <div class="storage-actions">
                    <button id="downloadBlogBtn" class="btn btn-download">
                        <i class="fas fa-download"></i> Download
                    </button>
                    <button id="clearStorageBtn" class="btn btn-clear">
                        <i class="fas fa-trash"></i> Clear Saved
                    </button>
                </div>
            </div>
            <div class="editor-status">
                <span id="editorStatus" class="status-indicator">Ready to edit</span>
                <span id="autoSaveStatus" class="auto-save-status"></span>
            </div>
        `;

        // Insert controls right after the output header
        outputHeader.parentNode.insertBefore(editorControls, outputHeader.nextSibling);

        // Add event listeners
        this.attachEventListeners();
    }

    attachEventListeners() {
        const editBtn = document.getElementById('editBtn');
        const saveBtn = document.getElementById('saveBtn');
        const cancelBtn = document.getElementById('cancelBtn');
        const undoBtn = document.getElementById('undoBtn');
        const redoBtn = document.getElementById('redoBtn');
        const downloadBlogBtn = document.getElementById('downloadBlogBtn');
        const clearStorageBtn = document.getElementById('clearStorageBtn');

        if (editBtn) editBtn.addEventListener('click', () => this.enableEditing());
        if (saveBtn) saveBtn.addEventListener('click', () => this.saveChanges());
        if (cancelBtn) cancelBtn.addEventListener('click', () => this.cancelEditing());
        if (undoBtn) undoBtn.addEventListener('click', () => this.undo());
        if (redoBtn) redoBtn.addEventListener('click', () => this.redo());
        if (downloadBlogBtn) downloadBlogBtn.addEventListener('click', () => this.downloadBlog());
        if (clearStorageBtn) clearStorageBtn.addEventListener('click', () => this.clearStorage());

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (this.isEditing && e.ctrlKey) {
                if (e.key === 'z' && !e.shiftKey) {
                    e.preventDefault();
                    this.undo();
                } else if ((e.key === 'y') || (e.key === 'z' && e.shiftKey)) {
                    e.preventDefault();
                    this.redo();
                } else if (e.key === 's') {
                    e.preventDefault();
                    this.saveChanges();
                }
            }
        });
    }

    showEditor(blogContent) {
        const editorControls = document.getElementById('editorControls');
        if (editorControls) {
            editorControls.classList.remove('hidden');
        }

        // Load any saved version from storage
        const savedContent = this.loadFromStorage();
        const contentToShow = savedContent || blogContent;

        // Initialize history with the current content
        this.initializeHistory(contentToShow);
        
        // Ensure we start in non-editing mode
        this.disableEditing();
        
        // Update status based on content source
        if (savedContent) {
            this.updateStatus('Loaded saved version from browser storage');
        } else {
            this.updateStatus('New blog ready to edit');
        }
    }

    hideEditor() {
        const editorControls = document.getElementById('editorControls');
        if (editorControls) {
            editorControls.classList.add('hidden');
        }
        this.disableEditing();
    }

    enableEditing() {
        const blogContent = document.getElementById('blogContent');
        if (!blogContent) return;

        this.isEditing = true;
        
        // Store original content if not already stored
        if (this.history.length === 0) {
            this.addToHistory(blogContent.innerHTML);
        }

        // Make content editable
        blogContent.contentEditable = true;
        blogContent.classList.add('editing');
        
        // Show editing controls
        this.showEditingControls();
        
        // Add input listener for real-time history tracking
        blogContent.addEventListener('input', this.handleInput.bind(this));
        blogContent.addEventListener('paste', this.handlePaste.bind(this));
        
        // Focus on editor
        blogContent.focus();
        
        this.updateStatus('Editing mode enabled - Use Ctrl+Z/Y for undo/redo, Ctrl+S to save');
        this.startAutoSave();
    }

    disableEditing() {
        const blogContent = document.getElementById('blogContent');
        if (!blogContent) return;

        this.isEditing = false;
        
        // Make content non-editable
        blogContent.contentEditable = false;
        blogContent.classList.remove('editing');
        
        // Remove event listeners (only if they were added)
        blogContent.removeEventListener('input', this.handleInput.bind(this));
        blogContent.removeEventListener('paste', this.handlePaste.bind(this));
        
        // Hide editing controls
        this.hideEditingControls();
        
        this.stopAutoSave();
        
        // Don't update status here if we're being called from saveChanges
        // The caller will set the appropriate status
        if (!this.isSaving) {
            this.updateStatus('Ready to edit');
        }
    }

    showEditingControls() {
        const editBtn = document.getElementById('editBtn');
        const saveBtn = document.getElementById('saveBtn');
        const cancelBtn = document.getElementById('cancelBtn');
        const historyControls = document.querySelector('.editor-history');

        if (editBtn) editBtn.classList.add('hidden');
        if (saveBtn) saveBtn.classList.remove('hidden');
        if (cancelBtn) cancelBtn.classList.remove('hidden');
        if (historyControls) historyControls.classList.remove('hidden');
    }

    hideEditingControls() {
        const editBtn = document.getElementById('editBtn');
        const saveBtn = document.getElementById('saveBtn');
        const cancelBtn = document.getElementById('cancelBtn');
        const historyControls = document.querySelector('.editor-history');

        if (editBtn) editBtn.classList.remove('hidden');
        if (saveBtn) saveBtn.classList.add('hidden');
        if (cancelBtn) cancelBtn.classList.add('hidden');
        if (historyControls) historyControls.classList.add('hidden');
    }

    handleInput(e) {
        // Debounced history update
        clearTimeout(this.inputTimeout);
        this.inputTimeout = setTimeout(() => {
            this.addToHistory(e.target.innerHTML);
            this.triggerAutoSave();
        }, 500);
    }

    handlePaste(e) {
        // Add to history after paste
        setTimeout(() => {
            this.addToHistory(e.target.innerHTML);
            this.triggerAutoSave();
        }, 100);
    }

    initializeHistory(content) {
        this.history = [content];
        this.historyIndex = 0;
        this.updateHistoryButtons();
        this.updateHistoryStatus();
    }

    addToHistory(content) {
        // Don't add if content is the same as current
        if (this.history[this.historyIndex] === content) return;

        // Remove any future history if we're not at the end
        if (this.historyIndex < this.history.length - 1) {
            this.history = this.history.slice(0, this.historyIndex + 1);
        }

        // Add new content
        this.history.push(content);
        this.historyIndex = this.history.length - 1;

        // Limit history size
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
            this.historyIndex--;
        }

        this.updateHistoryButtons();
        this.updateHistoryStatus();
    }

    undo() {
        if (this.historyIndex > 0) {
            this.historyIndex--;
            this.restoreFromHistory();
        }
    }

    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.historyIndex++;
            this.restoreFromHistory();
        }
    }

    restoreFromHistory() {
        const blogContent = document.getElementById('blogContent');
        if (!blogContent || this.historyIndex < 0 || this.historyIndex >= this.history.length) return;

        const content = this.history[this.historyIndex];
        blogContent.innerHTML = content;
        
        this.updateHistoryButtons();
        this.updateHistoryStatus();
        this.triggerAutoSave();
    }

    updateHistoryButtons() {
        const undoBtn = document.getElementById('undoBtn');
        const redoBtn = document.getElementById('redoBtn');

        if (undoBtn) {
            undoBtn.disabled = this.historyIndex <= 0;
        }
        if (redoBtn) {
            redoBtn.disabled = this.historyIndex >= this.history.length - 1;
        }
    }

    updateHistoryStatus() {
        const historyStatus = document.getElementById('historyStatus');
        if (historyStatus) {
            const changesCount = Math.max(0, this.historyIndex);
            historyStatus.textContent = changesCount === 0 ? 'No changes' : `${changesCount} changes`;
        }
    }

    saveChanges() {
        const blogContent = document.getElementById('blogContent');
        if (!blogContent) return;

        const content = blogContent.innerHTML;
        
        // Set saving flag to prevent status conflicts
        this.isSaving = true;
        
        // Save to browser storage
        this.saveToStorage(content);
        
        // Update status
        this.updateStatus('Changes saved successfully!');
        this.updateAutoSaveStatus('Saved');
        
        // Disable editing mode after saving
        this.disableEditing();
        
        // Clear saving flag
        this.isSaving = false;
        
        // Show success feedback
        const editBtn = document.getElementById('editBtn');
        if (editBtn) {
            editBtn.classList.add('btn-success');
            editBtn.innerHTML = '<i class="fas fa-check"></i> Saved';
            setTimeout(() => {
                editBtn.classList.remove('btn-success');
                editBtn.innerHTML = '<i class="fas fa-edit"></i> Edit Blog';
            }, 2000);
        }
    }

    cancelEditing() {
        // Restore to original content (first item in history)
        if (this.history.length > 0) {
            const blogContent = document.getElementById('blogContent');
            if (blogContent) {
                blogContent.innerHTML = this.history[0];
            }
        }
        
        this.disableEditing();
        this.updateStatus('Editing cancelled - reverted to original content');
    }

    // Browser Storage Methods
    saveToStorage(content) {
        try {
            const blogData = {
                content: content,
                timestamp: new Date().toISOString(),
                history: this.history,
                historyIndex: this.historyIndex
            };
            localStorage.setItem('blog_editor_content', JSON.stringify(blogData));
        } catch (error) {
            console.error('Failed to save to storage:', error);
            this.updateStatus('Failed to save to browser storage');
        }
    }

    loadFromStorage() {
        try {
            const saved = localStorage.getItem('blog_editor_content');
            if (saved) {
                const blogData = JSON.parse(saved);
                
                // Restore history if available
                if (blogData.history) {
                    this.history = blogData.history;
                    this.historyIndex = blogData.historyIndex || 0;
                }
                
                return blogData.content;
            }
        } catch (error) {
            console.error('Failed to load from storage:', error);
        }
        return null;
    }

    clearStorage() {
        if (confirm('Are you sure you want to clear all saved blog data? This cannot be undone.')) {
            localStorage.removeItem('blog_editor_content');
            this.updateStatus('Saved blog data cleared');
            
            // Reset history
            const blogOutput = document.getElementById('blogOutput');
            if (blogOutput && this.history.length > 0) {
                this.initializeHistory(blogOutput.innerHTML);
            }
        }
    }

    // Auto-save functionality
    startAutoSave() {
        this.stopAutoSave(); // Clear any existing interval
        this.autoSaveInterval = setInterval(() => {
            if (this.isEditing) {
                const blogContent = document.getElementById('blogContent');
                if (blogContent) {
                    this.saveToStorage(blogContent.innerHTML);
                    this.updateAutoSaveStatus('Auto-saved');
                }
            }
        }, this.autoSaveDelay);
    }

    stopAutoSave() {
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
            this.autoSaveInterval = null;
        }
    }

    triggerAutoSave() {
        // Debounced auto-save
        clearTimeout(this.autoSaveTimeout);
        this.autoSaveTimeout = setTimeout(() => {
            if (this.isEditing) {
                const blogContent = document.getElementById('blogContent');
                if (blogContent) {
                    this.saveToStorage(blogContent.innerHTML);
                    this.updateAutoSaveStatus('Auto-saved');
                }
            }
        }, 1000);
    }

    // Download functionality
    downloadBlog() {
        const blogContent = document.getElementById('blogContent');
        if (!blogContent) return;

        const content = blogContent.innerText || blogContent.textContent;
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `blog_${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.updateStatus('Blog downloaded successfully');
    }

    // Status update methods
    updateStatus(message) {
        const editorStatus = document.getElementById('editorStatus');
        if (editorStatus) {
            editorStatus.textContent = message;
            
            // Clear status after 3 seconds
            setTimeout(() => {
                if (editorStatus.textContent === message) {
                    if (this.isEditing) {
                        editorStatus.textContent = 'Editing...';
                    } else {
                        // Check if content was saved
                        const savedContent = this.loadFromStorage();
                        editorStatus.textContent = savedContent ? 'Saved content ready to edit' : 'Ready to edit';
                    }
                }
            }, 3000);
        }
    }

    updateAutoSaveStatus(message) {
        const autoSaveStatus = document.getElementById('autoSaveStatus');
        if (autoSaveStatus) {
            autoSaveStatus.textContent = message;
            autoSaveStatus.classList.add('visible');
            
            // Clear auto-save status after 2 seconds
            setTimeout(() => {
                autoSaveStatus.classList.remove('visible');
            }, 2000);
        }
    }

    // Check if there are unsaved changes
    hasUnsavedChanges() {
        const blogContent = document.getElementById('blogContent');
        if (!blogContent || this.history.length === 0) return false;
        
        const currentContent = blogContent.innerHTML;
        const savedData = this.loadFromStorage();
        
        return savedData ? currentContent !== savedData : currentContent !== this.history[0];
    }

    // Warn about unsaved changes
    warnUnsavedChanges() {
        if (this.hasUnsavedChanges() && this.isEditing) {
            return confirm('You have unsaved changes. Are you sure you want to continue? Your changes will be lost.');
        }
        return true;
    }
}