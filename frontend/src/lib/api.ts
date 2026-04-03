// API base URL: Uses VITE_API_URL env var if set (for production/tunnel), 
// otherwise uses relative path which works with Vite proxy for local development
const API_BASE = import.meta.env.VITE_API_URL || '/api';

export interface Deal {
    id: string;
    companyName: string;
    website: string | null;
    stage: string | null;
    yearFounded: number | null;
    country: string | null;
    theme: string | null;
    fundingRequested: string | null;
    summary: string;
    sourceDocuments: string;
    status: string;
    isProcessing: boolean;
    processedAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

export interface Metrics {
    total: number;
    active: number;
    closed: number;
    review: number;
}

export interface FetchDealsResponse {
    deals: Deal[];
    pagination: {
        page: number;
        pageSize: number;
        total: number;
        totalPages: number;
    };
}

export async function fetchDeals(params: { page?: number; pageSize?: number; search?: string; status?: string } = {}): Promise<FetchDealsResponse> {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.pageSize) searchParams.set('pageSize', params.pageSize.toString());
    if (params.search) searchParams.set('search', params.search);
    if (params.status) searchParams.set('status', params.status);

    const response = await fetch(`${API_BASE}/deals?${searchParams}`);
    if (!response.ok) throw new Error('Failed to fetch deals');
    return response.json();
}

export async function fetchMetrics(): Promise<Metrics> {
    const response = await fetch(`${API_BASE}/deals/metrics`);
    if (!response.ok) throw new Error('Failed to fetch metrics');
    return response.json();
}

export async function deleteDeal(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/deals/${id}`, { method: 'DELETE' });
    if (!response.ok) throw new Error('Failed to delete deal');
}

export async function updateDealStatus(id: string, status: string): Promise<void> {
    const response = await fetch(`${API_BASE}/deals/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
    });
    if (!response.ok) throw new Error('Failed to update status');
}

export async function uploadFiles(files: FileList): Promise<Deal[]> {
    const formData = new FormData();
    Array.from(files).forEach(file => formData.append('files', file));

    const response = await fetch(`${API_BASE}/uploads`, {
        method: 'POST',
        body: formData,
    });
    if (!response.ok) {
        const errorText = await response.text();
        console.error('Upload failed:', response.status, errorText);
        throw new Error(`Failed to upload files: ${response.status} ${errorText}`);
    }
    return response.json();
}

export async function exportDeals(): Promise<void> {
    const response = await fetch(`${API_BASE}/deals/export`);
    if (!response.ok) throw new Error('Failed to export');

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deals-${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
}

// Gmail sync API
export interface GmailAccount {
    email: string;
    connected: boolean;
}

export interface GmailStatus {
    accounts: GmailAccount[];
}

export async function getGmailStatus(): Promise<GmailStatus> {
    const response = await fetch(`${API_BASE}/gmail/status`);
    if (!response.ok) throw new Error('Failed to get Gmail status');
    return response.json();
}

export async function connectGmail(email: string, appPassword: string): Promise<{ success: boolean; error?: string }> {
    const response = await fetch(`${API_BASE}/gmail/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, appPassword }),
    });
    return response.json();
}

export async function disconnectGmail(email: string): Promise<void> {
    const response = await fetch(`${API_BASE}/gmail/disconnect/${encodeURIComponent(email)}`, {
        method: 'DELETE'
    });
    if (!response.ok) throw new Error('Failed to disconnect Gmail');
}
