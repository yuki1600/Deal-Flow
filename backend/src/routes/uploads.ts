import express, { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import prisma from '../lib/db';
import { extractTextFromFile } from '../lib/textExtractor';
import { extractDealFromText } from '../lib/llm';

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        const uploadDir = path.join(__dirname, '../../uploads');
        try {
            await fs.mkdir(uploadDir, { recursive: true });
        } catch (error) {
            console.error('Error creating upload directory:', error);
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: 50 * 1024 * 1024, // 50MB limit
    },
    fileFilter: (req, file, cb) => {
        const allowedExtensions = ['.pdf', '.docx', '.doc', '.pptx', '.ppt', '.txt'];
        const ext = path.extname(file.originalname).toLowerCase();

        if (allowedExtensions.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error(`File type ${ext} not supported. Allowed: ${allowedExtensions.join(', ')}`));
        }
    },
});

/**
 * POST /api/uploads
 * Upload one or more files and create placeholder deals immediately
 * Processing happens in the background
 */
router.post('/', upload.array('files', 10), async (req: Request, res: Response) => {
    try {
        const files = req.files as Express.Multer.File[];

        if (!files || files.length === 0) {
            return res.status(400).json({ error: 'No files uploaded' });
        }

        console.log(`Received ${files.length} file(s) for upload...`);

        // Create placeholder deals immediately for each file
        const placeholderDeals = [];

        for (const file of files) {
            // Extract company name from filename (remove extension and timestamp prefix)
            const baseName = file.originalname.replace(/\.[^/.]+$/, ''); // Remove extension
            const displayName = baseName.replace(/[-_]/g, ' '); // Replace dashes/underscores with spaces

            // Create placeholder deal with isProcessing = true
            const deal = await prisma.deal.create({
                data: {
                    companyName: displayName || 'Processing...',
                    summary: 'Processing document...',
                    sourceDocuments: JSON.stringify([
                        {
                            name: file.originalname,
                            type: 'attachment',
                            path: file.path,
                        },
                    ]),
                    isProcessing: true,
                    status: 'Review',
                    processedAt: new Date(),
                },
            });

            placeholderDeals.push(deal);
            console.log(`Created placeholder for: ${file.originalname} (ID: ${deal.id})`);

            // Process file in background (don't await)
            processFileAsync(deal.id, file);
        }

        // Return immediately with placeholder deals
        res.json({
            success: true,
            deals: placeholderDeals,
            message: `${files.length} file(s) queued for processing`,
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to process uploads',
        });
    }
});

/**
 * Process file asynchronously and update the deal when complete
 */
async function processFileAsync(dealId: string, file: Express.Multer.File) {
    try {
        console.log(`\n[Async] Processing file: ${file.originalname}`);

        // Extract text from the file
        const extraction = await extractTextFromFile(file.path);

        if (!extraction.success || !extraction.text || extraction.text.length < 10) {
            console.warn(`[Async] Failed to extract meaningful text from ${file.originalname}`);
            await prisma.deal.update({
                where: { id: dealId },
                data: {
                    summary: 'Failed to extract text from document.',
                    isProcessing: false,
                },
            });
            return;
        }

        console.log(`[Async] Extracted ${extraction.text.length} characters using method: ${extraction.method}`);

        // Extract deal data using LLM
        const dealData = await extractDealFromText(extraction.text);

        // Update deal with extracted information
        await prisma.deal.update({
            where: { id: dealId },
            data: {
                companyName: dealData.companyName || 'Unknown Company',
                website: dealData.website,
                stage: dealData.stage,
                yearFounded: dealData.yearFounded,
                country: dealData.country,
                theme: dealData.theme,
                fundingRequested: dealData.fundingRequested,
                summary: dealData.summary,
                isProcessing: false,
            },
        });

        console.log(`[Async] ✓ Updated deal for ${dealData.companyName}`);
    } catch (error) {
        console.error(`[Async] Error processing file ${file.originalname}:`, error);

        // Mark as failed
        await prisma.deal.update({
            where: { id: dealId },
            data: {
                summary: `Error processing document: ${error instanceof Error ? error.message : 'Unknown error'}`,
                isProcessing: false,
            },
        });
    }
}

export default router;
