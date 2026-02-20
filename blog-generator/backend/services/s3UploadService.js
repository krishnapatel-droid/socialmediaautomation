const { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

/**
 * S3 Upload Service (AWS SDK v3)
 * Handles uploading base64 images to AWS S3 for BannerBear compatibility
 * 
 * Purpose: Convert Gemini's base64 images to permanent HTTP URLs
 * that BannerBear can access
 */
class S3UploadService {
    constructor() {
        this.s3Client = null;
        this.bucketName = null;
        this.region = null;
        this.bucketFolder = null;
        this.available = false;

        this.initialize();
    }

    initialize() {
        try {
            // Check for required environment variables
            const region = process.env.AWS_REGION || process.env.AWS_S3_REGION;
            const bucketName = process.env.AWS_S3_BUCKET || process.env.AWS_S3_BUCKET_NAME;
            const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
            const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

            if (!region || !bucketName || !accessKeyId || !secretAccessKey) {
                console.log('⚠️  S3 Upload Service: Missing credentials - BannerBear templates with Gemini will not work');
                console.log('   Required env vars: AWS_REGION, AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY');
                return;
            }

            // Configure AWS SDK v3 S3 Client
            this.s3Client = new S3Client({
                region: region,
                credentials: {
                    accessKeyId: accessKeyId,
                    secretAccessKey: secretAccessKey
                }
            });

            this.region = region;
            this.bucketName = bucketName;
            this.bucketFolder = process.env.S3_BUCKET_FOLDER || 'blog-images';
            this.available = true;

            console.log('✅ S3 Upload Service initialized');
            console.log(`   Region: ${this.region}`);
            console.log(`   Bucket: ${this.bucketName}`);
            console.log(`   Folder: ${this.bucketFolder}`);
        } catch (error) {
            console.error('❌ S3 Upload Service initialization failed:', error.message);
            this.available = false;
        }
    }

    /**
     * Check if S3 service is available and configured
     */
    isAvailable() {
        return this.available && this.s3Client !== null;
    }

    /**
     * Generate a unique filename for the uploaded image
     * Format: gemini-{timestamp}-{random}.jpg
     */
    generateFilename() {
        const timestamp = Date.now();
        const randomStr = crypto.randomBytes(6).toString('hex');
        return `gemini-${timestamp}-${randomStr}.jpg`;
    }

    /**
     * Convert base64 data URL to buffer
     * @param {string} base64Data - Data URL format: data:image/jpeg;base64,/9j/4AAQ...
     * @returns {Buffer} - Image buffer
     */
    base64ToBuffer(base64Data) {
        // Remove data URL prefix if present
        const base64String = base64Data.replace(/^data:image\/\w+;base64,/, '');
        return Buffer.from(base64String, 'base64');
    }

    /**
     * Upload a base64 image to S3
     * @param {string} base64Data - Base64 image data (with or without data URL prefix)
     * @param {string} filename - Optional custom filename
     * @returns {Promise<{success: boolean, url?: string, error?: string}>}
     */
    async uploadBase64Image(base64Data, filename = null) {
        if (!this.isAvailable()) {
            return {
                success: false,
                error: 'S3 service not available - missing credentials'
            };
        }

        try {
            // Convert base64 to buffer
            const imageBuffer = this.base64ToBuffer(base64Data);

            // Generate filename if not provided
            const finalFilename = filename || this.generateFilename();
            const key = this.bucketFolder ? `${this.bucketFolder}/${finalFilename}` : finalFilename;

            // Upload parameters (NO ACL - bucket stays private)
            const uploadParams = {
                Bucket: this.bucketName,
                Key: key,
                Body: imageBuffer,
                ContentType: 'image/jpeg',
                CacheControl: process.env.S3_CACHE_CONTROL || 'max-age=3600, must-revalidate' // Default: Cache for 1 hour, then revalidate
            };

            console.log(`☁️  Uploading to S3: ${key}`);

            // Upload to S3 using PutObjectCommand
            const uploadCommand = new PutObjectCommand(uploadParams);
            await this.s3Client.send(uploadCommand);

            // Generate pre-signed URL (use env var or default to 48 hours)
            const expiresInSeconds = parseInt(process.env.S3_PRESIGNED_URL_EXPIRY) || 172800; // Default: 48 hours
            
            const getCommand = new GetObjectCommand({
                Bucket: this.bucketName,
                Key: key
            });
            
            const signedUrl = await getSignedUrl(this.s3Client, getCommand, {
                expiresIn: expiresInSeconds
            });

            const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

            console.log(`✅ S3 upload successful with pre-signed URL`);
            console.log(`   Key: ${key}`);
            console.log(`   Expires: ${expiresAt.toISOString()}`);

            return {
                success: true,
                url: signedUrl,  // Pre-signed URL instead of public URL
                key: key,
                bucket: this.bucketName,
                expiresIn: expiresInSeconds,
                expiresAt: expiresAt.toISOString()
            };
        } catch (error) {
            console.error('❌ S3 upload failed:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Upload multiple images to S3
     * @param {string[]} base64Array - Array of base64 image data
     * @returns {Promise<{success: boolean, urls: string[], errors: string[]}>}
     */
    async uploadMultipleImages(base64Array) {
        if (!this.isAvailable()) {
            return {
                success: false,
                urls: [],
                errors: ['S3 service not available - missing credentials']
            };
        }

        const results = await Promise.all(
            base64Array.map(base64 => this.uploadBase64Image(base64))
        );

        const urls = results.filter(r => r.success).map(r => r.url);
        const errors = results.filter(r => !r.success).map(r => r.error);

        return {
            success: errors.length === 0,
            urls: urls,
            errors: errors
        };
    }

    /**
     * Delete an image from S3
     * @param {string} key - S3 object key (path within bucket)
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async deleteImage(key) {
        if (!this.isAvailable()) {
            return {
                success: false,
                error: 'S3 service not available - missing credentials'
            };
        }

        try {
            const deleteCommand = new DeleteObjectCommand({
                Bucket: this.bucketName,
                Key: key
            });

            await this.s3Client.send(deleteCommand);

            console.log(`🗑️  Deleted from S3: ${key}`);

            return {
                success: true
            };
        } catch (error) {
            console.error('❌ S3 delete failed:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }
}

// Export singleton instance
module.exports = new S3UploadService();
