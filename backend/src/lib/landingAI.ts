import fs from 'fs/promises';
import path from 'path';

const LANDING_AI_API_URL = 'https://api.va.landing.ai/v1/ade/parse';

interface LandingAIResponse {
    markdown?: string;
    chunks?: Array<{
        text: string;
        page?: number;
    }>;
    data?: {
        markdown?: string;
        chunks?: Array<{
            text: string;
            page_number: number;
        }>;
    };
    error?: string;
    message?: string;
}

export interface LandingAIResult {
    success: boolean;
    text: string;
    markdown?: string;
    error?: string;
}

/**
 * Check if Landing AI is configured
 */
export function isLandingAIConfigured(): boolean {
    return !!process.env.LANDING_AI_API_KEY;
}

/**
 * Extract text from a document using Landing AI's Agentic Document Extraction API
 */
export async function extractWithLandingAI(filePath: string): Promise<LandingAIResult> {
    const primaryKey = process.env.LANDING_AI_API_KEY;
    const backupKey = process.env.LANDING_AI_API_KEY_BACKUP;

    if (!primaryKey) {
        return {
            success: false,
            text: '',
            error: 'Landing AI API key not configured',
        };
    }

    try {
        const fileBuffer = await fs.readFile(filePath);
        const fileName = path.basename(filePath);
        const ext = path.extname(filePath).toLowerCase();

        // Determine MIME type
        const mimeTypes: Record<string, string> = {
            '.pdf': 'application/pdf',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            '.txt': 'text/plain',
        };

        const mimeType = mimeTypes[ext] || 'application/octet-stream';

        console.log(`[Landing AI] Processing ${fileName} (${mimeType})...`);

        // Try primary key
        let result = await callLandingAI(primaryKey, fileBuffer, fileName, mimeType);

        // If failed with specific errors and backup key exists, try backup
        if (!result.success && backupKey && isRetryableError(result.error)) {
            console.warn(`[Landing AI] Primary key failed (${result.error}). Switching to backup key...`);
            result = await callLandingAI(backupKey, fileBuffer, fileName, mimeType);
        }

        return result;

    } catch (error) {
        console.error('[Landing AI] Extraction error:', error);
        return {
            success: false,
            text: '',
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}

function isRetryableError(error?: string): boolean {
    if (!error) return false;
    // 401: Unauthorized, 402: Payment Required, 429: Too Many Requests
    return error.includes('401') || error.includes('402') || error.includes('429');
}

async function callLandingAI(apiKey: string, fileBuffer: Buffer, fileName: string, mimeType: string): Promise<LandingAIResult> {
    try {
        // Create multipart form data manually
        const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);

        const formParts = [
            `--${boundary}`,
            `Content-Disposition: form-data; name="document"; filename="${fileName}"`,
            `Content-Type: ${mimeType}`,
            '',
        ].join('\r\n');

        const formEnd = `\r\n--${boundary}--\r\n`;

        const formBuffer = Buffer.concat([
            Buffer.from(formParts + '\r\n'),
            fileBuffer,
            Buffer.from(formEnd),
        ]);

        // Make the API request
        const response = await fetch(LANDING_AI_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`,
            },
            body: formBuffer,
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error(`[Landing AI] API error (${response.status}):`, errorText);
            return {
                success: false,
                text: '',
                error: `Landing AI API error: ${response.status} - ${errorText}`,
            };
        }

        const result: LandingAIResponse = await response.json();

        // Extract text from the response
        let extractedText = '';
        let markdown = '';

        // Try different response formats
        if (result.markdown) {
            markdown = result.markdown;
            extractedText = result.markdown;
        } else if (result.data?.markdown) {
            markdown = result.data.markdown;
            extractedText = result.data.markdown;
        } else if (result.chunks) {
            extractedText = result.chunks.map(c => c.text).join('\n\n');
        } else if (result.data?.chunks) {
            extractedText = result.data.chunks.map(c => c.text).join('\n\n');
        }

        if (!extractedText) {
            console.warn('[Landing AI] No text extracted from response:', JSON.stringify(result).slice(0, 200));
            return {
                success: false,
                text: '',
                error: 'No text content in Landing AI response',
            };
        }

        console.log(`[Landing AI] ✓ Successfully extracted ${extractedText.length} characters`);

        return {
            success: true,
            text: extractedText,
            markdown: markdown,
        };
    } catch (error) {
        return {
            success: false,
            text: '',
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}
