import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { extractWithLandingAI, isLandingAIConfigured } from './landingAI';

const execFileAsync = promisify(execFile);

export interface ExtractedText {
    text: string;
    pageCount?: number;
    success: boolean;
    method: string;
}

/**
 * Convert PPTX or DOCX to PDF using LibreOffice
 */
async function convertToPdfWithLibreOffice(filePath: string): Promise<string> {
    const outputDir = path.dirname(filePath);
    const fileName = path.basename(filePath);

    try {
        console.log(`Converting ${fileName} to PDF using LibreOffice...`);

        const libreOfficePaths = [
            '/Applications/LibreOffice.app/Contents/MacOS/soffice',
            '/usr/bin/soffice',
            '/usr/local/bin/soffice',
            'soffice',
        ];

        let conversionSuccess = false;
        let lastError: Error | null = null;

        for (const loPath of libreOfficePaths) {
            try {
                await execFileAsync(loPath, [
                    '--headless',
                    '--convert-to',
                    'pdf',
                    '--outdir',
                    outputDir,
                    filePath,
                ], { timeout: 30000 });

                conversionSuccess = true;
                break;
            } catch (error) {
                lastError = error as Error;
                continue;
            }
        }

        if (!conversionSuccess) {
            throw new Error(`LibreOffice not found or conversion failed. Last error: ${lastError?.message}`);
        }

        const pdfPath = filePath.replace(/\.(pptx?|docx?)$/i, '.pdf');
        await new Promise(resolve => setTimeout(resolve, 1000));

        try {
            await fs.access(pdfPath);
            console.log(`Successfully converted to PDF: ${pdfPath}`);
            return pdfPath;
        } catch {
            throw new Error('PDF conversion completed but file not found');
        }
    } catch (error) {
        console.error('LibreOffice conversion error:', error);
        throw error;
    }
}

/**
 * Extract text from PDF using pdf-parse (fallback)
 */
export async function extractFromPdf(filePath: string): Promise<ExtractedText> {
    try {
        const dataBuffer = await fs.readFile(filePath);
        const data = await pdfParse(dataBuffer);

        return {
            text: data.text,
            pageCount: data.numpages,
            success: true,
            method: 'pdf-parse',
        };
    } catch (error) {
        console.error('PDF extraction error:', error);
        return {
            text: '',
            success: false,
            method: 'pdf-parse-failed',
        };
    }
}

/**
 * Extract text from DOCX using mammoth (fallback)
 */
export async function extractFromDocx(filePath: string): Promise<ExtractedText> {
    try {
        const result = await mammoth.extractRawText({ path: filePath });

        if (result.value && result.value.trim().length > 100) {
            return {
                text: result.value,
                success: true,
                method: 'mammoth',
            };
        }

        console.log('Direct DOCX extraction yielded little text, trying LibreOffice...');
        const pdfPath = await convertToPdfWithLibreOffice(filePath);
        const pdfResult = await extractFromPdf(pdfPath);

        try {
            await fs.unlink(pdfPath);
        } catch {
            // Ignore cleanup errors
        }

        return {
            ...pdfResult,
            method: 'mammoth-via-libreoffice-pdf',
        };
    } catch (error) {
        console.error('DOCX extraction error:', error);
        return {
            text: '',
            success: false,
            method: 'docx-failed',
        };
    }
}

/**
 * Extract text from any supported file type
 * Uses Landing AI as primary method when available, falls back to local extraction
 */
export async function extractTextFromFile(filePath: string): Promise<ExtractedText> {
    const ext = path.extname(filePath).toLowerCase();

    // Try Landing AI first if configured (best for complex documents)
    if (isLandingAIConfigured()) {
        console.log(`[TextExtractor] Attempting extraction via Landing AI...`);
        const landingResult = await extractWithLandingAI(filePath);

        if (landingResult.success && landingResult.text.length > 50) {
            console.log(`[TextExtractor] Landing AI extracted ${landingResult.text.length} chars successfully`);
            return {
                text: landingResult.text,
                success: true,
                method: 'landing-ai',
            };
        } else if (landingResult.error) {
            console.warn(`[TextExtractor] Landing AI failed: ${landingResult.error}, falling back...`);
        }
    }

    // Fallback to local extraction methods
    console.log(`[TextExtractor] Using local extraction for ${ext} file...`);

    try {
        switch (ext) {
            case '.pdf':
                return await extractFromPdf(filePath);

            case '.docx':
            case '.doc':
                return await extractFromDocx(filePath);

            case '.pptx':
            case '.ppt':
                try {
                    console.log('Converting PPTX to PDF for text extraction...');
                    const pdfPath = await convertToPdfWithLibreOffice(filePath);
                    const pdfResult = await extractFromPdf(pdfPath);

                    try {
                        await fs.unlink(pdfPath);
                    } catch {
                        // Ignore cleanup
                    }

                    return {
                        ...pdfResult,
                        method: 'pptx-via-libreoffice-pdf',
                    };
                } catch (error) {
                    console.error('PPTX extraction error:', error);
                    return {
                        text: '',
                        success: false,
                        method: 'pptx-failed',
                    };
                }

            case '.txt':
                const textContent = await fs.readFile(filePath, 'utf-8');
                return {
                    text: textContent,
                    success: true,
                    method: 'plain-text',
                };

            default:
                try {
                    const content = await fs.readFile(filePath, 'utf-8');
                    return {
                        text: content,
                        success: true,
                        method: 'fallback-text',
                    };
                } catch {
                    return {
                        text: `Unsupported file type: ${ext}`,
                        success: false,
                        method: 'unsupported',
                    };
                }
        }
    } catch (error) {
        console.error(`Error extracting text from ${filePath}:`, error);
        return {
            text: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
            success: false,
            method: 'error',
        };
    }
}
