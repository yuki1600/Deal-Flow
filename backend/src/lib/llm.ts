import { AzureOpenAI } from 'openai';
import dotenv from 'dotenv';

dotenv.config();

// Azure OpenAI configuration
const endpoint = process.env.OPENAI_API_BASE || '';
const apiKey = process.env.OPENAI_API_KEY || '';
const deployment = process.env.OPENAI_DEPLOYMENT_ID || 'dev-sd-gpt-4o-excel-3';
const apiVersion = process.env.OPENAI_API_VERSION || '2024-05-01-preview';

export interface ExtractedDeal {
    companyName: string | null;
    website: string | null;
    stage: string | null;
    yearFounded: number | null;
    country: string | null;
    theme: string | null;
    fundingRequested: string | null;
    summary: string;
}

const EXTRACTION_PROMPT = `You are an assistant for a VC deal flow system. Given the email body and/or attached pitch deck text, extract details about the startup.

Return valid JSON ONLY (no extra commentary, no markdown, just raw JSON) in this exact schema:
{
  "companyName": string | null,
  "website": string | null,
  "stage": string | null,
  "yearFounded": number | null,
  "country": string | null,
  "theme": string | null,
  "fundingRequested": string | null,
  "summary": string
}

If a value is not specified in the text, use null.

CRITICAL INSTRUCTION FOR "summary":
Generate a detailed, structured summary of approximately 500 words. The summary MUST be formatted with clear section headers using Markdown (e.g., ## Problem). Include the following sections if information is available:
1. **Problem**: What pain point are they solving?
2. **Solution**: What is their product/service?
3. **Market**: How big is the opportunity?
4. **Business Model**: How do they make money?
5. **Traction**: Revenue, users, growth, partnerships.
6. **Team**: Key founders and their background.
7. **Ask**: Funding amount and use of funds.

Important:
- Extract the company name carefully
- For "stage", use terms like: Seed, Series A, Series B, Pre-Seed, etc.
- For "theme", categorize into sectors like: Fintech, HealthTech, EdTech, SaaS, E-commerce, etc.
- For "fundingRequested", preserve the format as written (e.g., "$5M", "₹40 Cr", "€2M")`;

export async function extractDealFromText(text: string): Promise<ExtractedDeal> {
    try {
        console.log('Extracting deal from text using Azure OpenAI...');
        console.log('Text length:', text.length);

        const client = new AzureOpenAI({
            endpoint,
            apiKey,
            apiVersion,
            deployment,
        });

        const response = await client.chat.completions.create({
            messages: [
                {
                    role: 'system',
                    content: EXTRACTION_PROMPT,
                },
                {
                    role: 'user',
                    content: `Extract deal information from the following text:\n\n${text.substring(0, 15000)}`,
                },
            ],
            model: deployment,
            temperature: 0.3,
            max_tokens: 1500,
        });

        const content = response.choices[0]?.message?.content || '{}';
        console.log('LLM Response:', content);

        // Clean the response - remove markdown code blocks if present
        let cleanedContent = content.trim();
        if (cleanedContent.startsWith('```json')) {
            cleanedContent = cleanedContent.replace(/```json\n?/g, '').replace(/```\n?/g, '');
        } else if (cleanedContent.startsWith('```')) {
            cleanedContent = cleanedContent.replace(/```\n?/g, '');
        }

        const parsed = JSON.parse(cleanedContent);

        // Validate and return
        return {
            companyName: parsed.companyName || null,
            website: parsed.website || null,
            stage: parsed.stage || null,
            yearFounded: parsed.yearFounded ? parseInt(String(parsed.yearFounded)) : null,
            country: parsed.country || null,
            theme: parsed.theme || null,
            fundingRequested: parsed.fundingRequested || null,
            summary: parsed.summary || 'No summary available.',
        };
    } catch (error) {
        console.error('Error extracting deal from text:', error);

        // Return a fallback deal structure
        return {
            companyName: 'Unknown Company',
            website: null,
            stage: null,
            yearFounded: null,
            country: null,
            theme: null,
            fundingRequested: null,
            summary: 'Failed to extract deal information from the provided text. Error: ' + (error instanceof Error ? error.message : 'Unknown error'),
        };
    }
}

export function isLLMConfigured(): boolean {
    return !!(apiKey && endpoint);
}
