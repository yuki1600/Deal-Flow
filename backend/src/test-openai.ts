import { AzureOpenAI } from 'openai';
import dotenv from 'dotenv';

dotenv.config();

const endpoint = process.env.OPENAI_API_BASE || '';
const apiKey = process.env.OPENAI_API_KEY || '';
const deployment = process.env.OPENAI_DEPLOYMENT_ID || '';
const apiVersion = process.env.OPENAI_API_VERSION || '2024-05-01-preview';

console.log('Endpoint:', endpoint);
console.log('API Key length:', apiKey.length);
console.log('Deployment:', deployment);

try {
    const client = new AzureOpenAI({
        endpoint,
        apiKey,
        apiVersion,
        deployment,
    });
    console.log('Client created successfully');

    // Try a simple completion to verify connectivity
    console.log('Testing connection...');
    client.chat.completions.create({
        messages: [{ role: 'user', content: 'Hello' }],
        model: deployment, // In Azure OpenAI, model often refers to deployment name
        max_tokens: 5,
    }).then(response => {
        console.log('Response received:', response.choices[0].message.content);
    }).catch(err => {
        console.error('API Error:', err.message);
    });

} catch (error) {
    console.error('Error:', error);
}
