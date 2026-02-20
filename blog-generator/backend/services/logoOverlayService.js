const sharp = require('sharp');
const axios = require('axios');
const path = require('path');
const fs = require('fs');

class LogoOverlayService {
    constructor() {
        // Use environment variables for logo paths with fallback to default paths
        const defaultWhiteLogo = path.resolve(__dirname, '../../../myOnsite Bold Logo.png');
        const defaultBlueLogo = path.resolve(__dirname, '../../../myonsite-healthcare.png');
        
        this.whiteLogoPath = process.env.LOGO_WHITE_PATH 
            ? path.resolve(process.cwd(), process.env.LOGO_WHITE_PATH)
            : defaultWhiteLogo;
        this.blueLogoPath = process.env.LOGO_BLUE_PATH 
            ? path.resolve(process.cwd(), process.env.LOGO_BLUE_PATH)
            : defaultBlueLogo;
        
        console.log('📍 Logo Overlay Service initialized');
        console.log('   White logo path:', this.whiteLogoPath);
        console.log('   Blue logo path:', this.blueLogoPath);
    }

    checkLogoFiles() {
        const whiteExists = fs.existsSync(this.whiteLogoPath);
        const blueExists = fs.existsSync(this.blueLogoPath);
        return { whiteExists, blueExists };
    }

    async downloadImage(imageUrl) {
        try {
            if (imageUrl.startsWith('data:')) {
                const base64Data = imageUrl.split(',')[1];
                return Buffer.from(base64Data, 'base64');
            }
            
            const response = await axios.get(imageUrl, {
                responseType: 'arraybuffer',
                timeout: parseInt(process.env.HTTP_REQUEST_TIMEOUT) || 30000
            });
            
            return Buffer.from(response.data);
        } catch (error) {
            throw new Error(`Failed to download image: ${error.message}`);
        }
    }

    /**
     * Scan ENTIRE image to find best logo placement spot
     * Works for ANY image - vans, labs, uniforms, equipment, etc.
     * Returns the best uniform-colored area suitable for logo
     */
    async scanImageForBestPlacement(imageBuffer) {
        try {
            const metadata = await sharp(imageBuffer).metadata();
            const { width, height } = metadata;
            
            // Scan entire image with a fine grid (10x8 = 80 cells)
            const gridCols = 10;
            const gridRows = 8;
            const cellWidth = Math.floor(width / gridCols);
            const cellHeight = Math.floor(height / gridRows);
            
            const allCells = [];
            
            for (let row = 0; row < gridRows; row++) {
                for (let col = 0; col < gridCols; col++) {
                    try {
                        const left = col * cellWidth;
                        const top = row * cellHeight;
                        
                        const cellBuffer = await sharp(imageBuffer)
                            .extract({
                                left,
                                top,
                                width: Math.min(cellWidth, width - left),
                                height: Math.min(cellHeight, height - top)
                            })
                            .raw()
                            .toBuffer({ resolveWithObject: true });
                        
                        const { data, info } = cellBuffer;
                        const pixelCount = info.width * info.height;
                        
                        // Sample pixels for analysis
                        let totalR = 0, totalG = 0, totalB = 0;
                        const samples = [];
                        const step = Math.max(1, Math.floor(pixelCount / 200)) * info.channels;
                        
                        for (let i = 0; i < data.length; i += step) {
                            const r = data[i];
                            const g = data[i + 1];
                            const b = data[i + 2];
                            totalR += r;
                            totalG += g;
                            totalB += b;
                            samples.push({ r, g, b });
                        }
                        
                        const sampleCount = samples.length;
                        const avgR = totalR / sampleCount;
                        const avgG = totalG / sampleCount;
                        const avgB = totalB / sampleCount;
                        const brightness = avgR * 0.299 + avgG * 0.587 + avgB * 0.114;
                        
                        // Calculate color uniformity (how consistent colors are)
                        let variance = 0;
                        for (const s of samples) {
                            variance += Math.pow(s.r - avgR, 2) + Math.pow(s.g - avgG, 2) + Math.pow(s.b - avgB, 2);
                        }
                        variance = variance / sampleCount;
                        const uniformity = Math.max(0, 100 - Math.sqrt(variance) / 2.5);
                        
                        // Detect color characteristics
                        const isBlue = avgB > avgR * 1.15 && avgB > 60;
                        const isWhite = avgR > 200 && avgG > 200 && avgB > 200;
                        const isSkinTone = avgR > avgB && avgR > 150 && avgG > 100 && avgG < avgR && Math.abs(avgR - avgG) < 80;
                        const isDark = brightness < 60;
                        const isVeryBright = brightness > 220;
                        
                        // Score this cell for logo placement potential
                        let score = 0;
                        
                        // High uniformity = good for logo (solid color surfaces)
                        if (uniformity > 50) {
                            score += uniformity * 0.8;
                        }
                        
                        // Blue areas get strong bonus (company brand color - scrubs, vans, bags, equipment)
                        if (isBlue) {
                            score += 50;
                        }
                        
                        // Avoid skin tones (faces, hands)
                        if (isSkinTone) {
                            score -= 100;
                        }
                        
                        // Avoid very dark or very bright areas (poor contrast)
                        if (isDark || isVeryBright) {
                            score -= 30;
                        }
                        
                        // Prefer medium brightness for good contrast
                        if (brightness > 80 && brightness < 180) {
                            score += 20;
                        }
                        
                        // Slight preference for non-edge cells (more natural placement)
                        if (col > 0 && col < gridCols - 1 && row > 0 && row < gridRows - 1) {
                            score += 10;
                        }
                        
                        allCells.push({
                            row, col,
                            left, top,
                            centerX: left + cellWidth / 2,
                            centerY: top + cellHeight / 2,
                            width: cellWidth,
                            height: cellHeight,
                            avgR, avgG, avgB,
                            brightness,
                            uniformity,
                            isBlue,
                            isSkinTone,
                            score
                        });
                        
                    } catch (e) {
                        // Skip failed cells
                    }
                }
            }
            
            // Sort by score - best placement first
            allCells.sort((a, b) => b.score - a.score);
            
            return { cells: allCells, imageWidth: width, imageHeight: height };
            
        } catch (error) {
            console.error('Error scanning image:', error.message);
            return { cells: [], imageWidth: 0, imageHeight: 0 };
        }
    }

    /**
     * Find connected region of good cells for larger logo placement area
     */
    findBestRegion(cells, gridCols, gridRows) {
        if (cells.length === 0) return null;
        
        // Get top candidates (cells with score > 60)
        const goodCells = cells.filter(c => c.score > 60);
        
        if (goodCells.length === 0) return null;
        
        // Find the best connected region (2x2 or larger area)
        const bestCell = goodCells[0];
        
        // Check if neighboring cells are also good
        const neighbors = goodCells.filter(c => 
            Math.abs(c.row - bestCell.row) <= 1 && 
            Math.abs(c.col - bestCell.col) <= 1 &&
            (c.row !== bestCell.row || c.col !== bestCell.col)
        );
        
        // If we have good neighbors, expand the region
        if (neighbors.length >= 2) {
            const allInRegion = [bestCell, ...neighbors];
            const minX = Math.min(...allInRegion.map(c => c.left));
            const maxX = Math.max(...allInRegion.map(c => c.left + c.width));
            const minY = Math.min(...allInRegion.map(c => c.top));
            const maxY = Math.max(...allInRegion.map(c => c.top + c.height));
            
            return {
                centerX: (minX + maxX) / 2,
                centerY: (minY + maxY) / 2,
                width: maxX - minX,
                height: maxY - minY,
                avgBrightness: allInRegion.reduce((sum, c) => sum + c.brightness, 0) / allInRegion.length,
                avgR: allInRegion.reduce((sum, c) => sum + c.avgR, 0) / allInRegion.length,
                avgB: allInRegion.reduce((sum, c) => sum + c.avgB, 0) / allInRegion.length,
                isBlue: allInRegion.some(c => c.isBlue),
                score: allInRegion.reduce((sum, c) => sum + c.score, 0) / allInRegion.length,
                cellCount: allInRegion.length
            };
        }
        
        // Single cell region
        return {
            centerX: bestCell.centerX,
            centerY: bestCell.centerY,
            width: bestCell.width,
            height: bestCell.height,
            avgBrightness: bestCell.brightness,
            avgR: bestCell.avgR,
            avgB: bestCell.avgB,
            isBlue: bestCell.isBlue,
            score: bestCell.score,
            cellCount: 1
        };
    }

    /**
     * Main logo overlay - places logo in bottom-right corner with smart color selection
     * ALWAYS places logo (professional branding requirement)
     * Small logo (8-10%) in corner for clean, professional look
     */
    async overlayLogo(imageUrl, options = {}) {
        try {
            console.log('🎯 Preparing logo placement...');

            const { whiteExists, blueExists } = this.checkLogoFiles();
            if (!whiteExists && !blueExists) {
                console.warn('⚠️ No logo files found at paths:');
                console.warn('   White:', this.whiteLogoPath);
                console.warn('   Blue:', this.blueLogoPath);
                return imageUrl;
            }

            const imageBuffer = await this.downloadImage(imageUrl);
            const metadata = await sharp(imageBuffer).metadata();
            const { width: imageWidth, height: imageHeight } = metadata;
            
            console.log(`📐 Image dimensions: ${imageWidth}x${imageHeight}`);

            // Analyze bottom-right corner to determine logo color
            const cornerSize = Math.min(200, Math.floor(imageWidth * 0.2));
            const cornerBuffer = await sharp(imageBuffer)
                .extract({
                    left: imageWidth - cornerSize,
                    top: imageHeight - cornerSize,
                    width: cornerSize,
                    height: cornerSize
                })
                .raw()
                .toBuffer({ resolveWithObject: true });
            
            const { data, info } = cornerBuffer;
            let totalR = 0, totalG = 0, totalB = 0;
            const pixelCount = info.width * info.height;
            
            for (let i = 0; i < data.length; i += info.channels) {
                totalR += data[i];
                totalG += data[i + 1];
                totalB += data[i + 2];
            }
            
            const avgR = totalR / pixelCount;
            const avgG = totalG / pixelCount;
            const avgB = totalB / pixelCount;
            const brightness = avgR * 0.299 + avgG * 0.587 + avgB * 0.114;
            const isBlue = avgB > avgR * 1.1 && avgB > 80;
            
            console.log(`🎨 Corner analysis: R=${avgR.toFixed(0)}, G=${avgG.toFixed(0)}, B=${avgB.toFixed(0)}, Brightness=${brightness.toFixed(0)}`);

            // Logo size: 8-10% of image width, between 80-150px
            let logoWidth = Math.round(imageWidth * 0.09);
            logoWidth = Math.max(80, Math.min(150, logoWidth));
            
            // Position: bottom-right corner with padding
            const padding = Math.round(imageWidth * 0.03); // 3% padding
            let logoX = imageWidth - logoWidth - padding;
            let logoY = imageHeight - Math.round(logoWidth * 0.4) - padding; // Adjust for logo aspect ratio
            
            // Choose logo color: white on dark/blue, blue on light
            let logoType;
            if (brightness < 150 || isBlue) {
                logoType = 'white';
            } else {
                logoType = 'blue';
            }
            
            console.log(`📍 Placing ${logoType.toUpperCase()} logo in bottom-right corner:`);
            console.log(`   Position: (${logoX}, ${logoY})`);
            console.log(`   Size: ${logoWidth}px (${((logoWidth/imageWidth)*100).toFixed(1)}% of image)`);

            // Load logo
            const logoPath = logoType === 'white' ? this.whiteLogoPath : this.blueLogoPath;
            const logoExists = logoType === 'white' ? whiteExists : blueExists;
            const actualLogoPath = logoExists ? logoPath : (logoType === 'white' ? this.blueLogoPath : this.whiteLogoPath);
            
            console.log(`📁 Using logo file: ${actualLogoPath}`);
            
            // Load and resize logo
            const logoBuffer = await sharp(actualLogoPath)
                .resize({ width: logoWidth })
                .ensureAlpha()
                .toBuffer();
            
            const logoMeta = await sharp(logoBuffer).metadata();
            console.log(`📐 Logo dimensions: ${logoMeta.width}x${logoMeta.height}`);
            
            // Adjust Y position based on actual logo height
            logoY = imageHeight - logoMeta.height - padding;
            
            // Ensure within bounds
            logoX = Math.max(padding, Math.min(logoX, imageWidth - logoWidth - padding));
            logoY = Math.max(padding, Math.min(logoY, imageHeight - logoMeta.height - padding));

            // Composite logo onto image
            const resultBuffer = await sharp(imageBuffer)
                .composite([
                    {
                        input: logoBuffer,
                        left: logoX,
                        top: logoY,
                        blend: 'over'
                    }
                ])
                .jpeg({ quality: 92 })
                .toBuffer();

            const base64 = resultBuffer.toString('base64');
            console.log('✅ Logo placement complete!');
            
            return `data:image/jpeg;base64,${base64}`;

        } catch (error) {
            console.error('❌ Logo overlay error:', error.message);
            console.error(error.stack);
            return imageUrl;
        }
    }

    async overlayLogoOnMultiple(imageUrls, options = {}) {
        const results = await Promise.all(
            imageUrls.map(async (url) => {
                try {
                    return await this.overlayLogo(url, options);
                } catch (error) {
                    console.error('Error overlaying logo:', error.message);
                    return url;
                }
            })
        );
        return results;
    }

    /**
     * Resize image to exact dimensions
     * Blog: 1200x1200 (1:1 square) - Updated to fit BannerBear templates
     * Social: 1200x1200 (1:1 square)
     */
    async resizeToExactDimensions(imageUrl, imageType = 'blog') {
        try {
            const imageBuffer = await this.downloadImage(imageUrl);
            
            // Define exact dimensions - Both blog and social use 1:1 square
            const dimensions = {
                blog: { width: 1200, height: 1200 },
                social: { width: 1200, height: 1200 }
            };
            
            const targetDims = dimensions[imageType] || dimensions.blog;
            
            console.log(`📐 Resizing image to ${targetDims.width}x${targetDims.height} for ${imageType}...`);
            
            // Resize with cover fit (maintains aspect ratio, crops if needed)
            const resizedBuffer = await sharp(imageBuffer)
                .resize(targetDims.width, targetDims.height, {
                    fit: 'cover',
                    position: 'center'
                })
                .jpeg({ quality: 92 })
                .toBuffer();
            
            const base64 = resizedBuffer.toString('base64');
            console.log(`✅ Image resized to ${targetDims.width}x${targetDims.height}`);
            
            return `data:image/jpeg;base64,${base64}`;
            
        } catch (error) {
            console.error('❌ Image resize error:', error.message);
            return imageUrl; // Return original if resize fails
        }
    }

    /**
     * Process image: resize to exact dimensions, then optionally add logo
     * This is the main method to use for final image processing
     */
    async processImage(imageUrl, imageType = 'blog', addLogo = true) {
        try {
            // Step 1: Resize to exact dimensions
            let processedUrl = await this.resizeToExactDimensions(imageUrl, imageType);
            
            // Step 2: Add logo if requested
            if (addLogo) {
                processedUrl = await this.overlayLogo(processedUrl);
            }
            
            return processedUrl;
            
        } catch (error) {
            console.error('❌ Image processing error:', error.message);
            return imageUrl;
        }
    }

    /**
     * Process multiple images with resize and optional logo
     */
    async processMultipleImages(imageUrls, imageType = 'blog', addLogo = true) {
        const results = await Promise.all(
            imageUrls.map(async (url) => {
                try {
                    return await this.processImage(url, imageType, addLogo);
                } catch (error) {
                    console.error('Error processing image:', error.message);
                    return url;
                }
            })
        );
        return results;
    }
}

module.exports = new LogoOverlayService();
