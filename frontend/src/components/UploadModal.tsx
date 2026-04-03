import { useState, useRef, useCallback, useEffect } from 'react';
import { getGmailStatus, connectGmail, disconnectGmail, type GmailStatus, type GmailAccount } from '../lib/api';

interface UploadModalProps {
    isOpen: boolean;
    onClose: () => void;
    onUpload: (files: FileList) => Promise<void>;
}

export default function UploadModal({ isOpen, onClose, onUpload }: UploadModalProps) {
    const [uploading, setUploading] = useState(false);
    const [dragActive, setDragActive] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Gmail sync state - now supports multiple accounts
    const [gmailAccounts, setGmailAccounts] = useState<GmailAccount[]>([]);
    const [showGmailForm, setShowGmailForm] = useState(false);
    const [gmailEmail, setGmailEmail] = useState('');
    const [gmailAppPassword, setGmailAppPassword] = useState('');
    const [gmailConnecting, setGmailConnecting] = useState(false);
    const [gmailError, setGmailError] = useState('');

    // Fetch Gmail status on open
    useEffect(() => {
        if (isOpen) {
            getGmailStatus()
                .then((status: GmailStatus) => setGmailAccounts(status.accounts || []))
                .catch(console.error);
        }
    }, [isOpen]);

    const handleDrag = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);

        const files = Array.from(e.dataTransfer.files).filter(file => {
            const ext = file.name.toLowerCase().split('.').pop();
            return ['pdf', 'docx', 'doc', 'pptx', 'ppt', 'txt'].includes(ext || '');
        });

        setSelectedFiles(prev => [...prev, ...files]);
    }, []);

    const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setSelectedFiles(prev => [...prev, ...Array.from(e.target.files!)]);
        }
    }, []);

    const removeFile = useCallback((index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    }, []);

    const handleSubmit = useCallback(async () => {
        if (selectedFiles.length === 0) return;

        setUploading(true);
        try {
            const dt = new DataTransfer();
            selectedFiles.forEach(file => dt.items.add(file));
            await onUpload(dt.files);
            setSelectedFiles([]);
            onClose();
        } catch (error) {
            console.error('Upload error:', error);
        } finally {
            setUploading(false);
        }
    }, [selectedFiles, onUpload, onClose]);

    const formatFileSize = useCallback((bytes: number) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }, []);

    const handleClose = useCallback(() => {
        if (!uploading) {
            setSelectedFiles([]);
            setShowGmailForm(false);
            setGmailEmail('');
            setGmailAppPassword('');
            setGmailError('');
            onClose();
        }
    }, [uploading, onClose]);

    const handleGmailConnect = async () => {
        if (!gmailEmail || !gmailAppPassword) {
            setGmailError('Please enter both email and app password');
            return;
        }

        setGmailConnecting(true);
        setGmailError('');

        try {
            const result = await connectGmail(gmailEmail, gmailAppPassword);
            if (result.success) {
                setGmailAccounts(prev => [...prev, { email: gmailEmail, connected: true }]);
                setShowGmailForm(false);
                setGmailEmail('');
                setGmailAppPassword('');
            } else {
                setGmailError(result.error || 'Failed to connect');
            }
        } catch (error) {
            setGmailError('Connection failed. Check credentials.');
        } finally {
            setGmailConnecting(false);
        }
    };

    const handleGmailDisconnect = async (email: string) => {
        try {
            await disconnectGmail(email);
            setGmailAccounts(prev => prev.filter(a => a.email !== email));
        } catch (error) {
            console.error('Disconnect error:', error);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={handleClose}>
            <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>Upload Documents</h2>
                    <button className="modal-close" onClick={handleClose} disabled={uploading}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <div className="modal-body">
                    <p style={{ marginBottom: '16px', color: 'var(--color-text-muted)' }}>
                        Upload pitch decks (PDF, PPTX, DOCX) to extract deal information automatically.
                    </p>

                    {/* Drag and Drop Zone */}
                    <div
                        className={`drop-zone ${dragActive ? 'active' : ''} ${selectedFiles.length > 0 ? 'has-files' : ''}`}
                        onDragEnter={handleDrag}
                        onDragLeave={handleDrag}
                        onDragOver={handleDrag}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept=".pdf,.pptx,.docx,.doc,.ppt,.txt"
                            onChange={handleFileSelect}
                            style={{ display: 'none' }}
                            disabled={uploading}
                        />
                        <div className="drop-zone-content">
                            <div className="drop-zone-icon">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                                    <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                                </svg>
                            </div>
                            <p className="drop-zone-text">
                                <strong>Click to upload</strong> or drag and drop
                            </p>
                            <p className="drop-zone-hint">PDF, DOCX, PPTX up to 50MB each</p>
                        </div>
                    </div>

                    {/* File List */}
                    {selectedFiles.length > 0 && (
                        <div className="file-list">
                            <h4>{selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected</h4>
                            {selectedFiles.map((file, index) => (
                                <div key={index} className="file-item">
                                    <div className="file-info">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                                            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                                            <polyline points="14,2 14,8 20,8" />
                                        </svg>
                                        <span className="file-name">{file.name}</span>
                                        <span className="file-size">{formatFileSize(file.size)}</span>
                                    </div>
                                    <button
                                        className="file-remove"
                                        onClick={(e) => { e.stopPropagation(); removeFile(index); }}
                                        disabled={uploading}
                                    >
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                                            <path d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {uploading && (
                        <div style={{ marginTop: '20px', textAlign: 'center' }}>
                            <div className="spinner" style={{ margin: '0 auto 10px' }}></div>
                            <p style={{ color: 'var(--color-primary)', fontWeight: 500 }}>
                                Uploading files...
                            </p>
                        </div>
                    )}

                    {/* Gmail Sync Section */}
                    <div className="gmail-sync-section">
                        <div className="gmail-sync-header">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                                <polyline points="22,6 12,13 2,6" />
                            </svg>
                            <span>Gmail Sync</span>
                            {gmailAccounts.length > 0 && (
                                <span className="gmail-count">{gmailAccounts.length} connected</span>
                            )}
                        </div>

                        {/* Connected Accounts */}
                        {gmailAccounts.length > 0 && (
                            <div className="gmail-accounts-list">
                                {gmailAccounts.map((account) => (
                                    <div key={account.email} className="gmail-connected">
                                        <div className="gmail-status">
                                            <span className="gmail-status-dot"></span>
                                            <span>{account.email}</span>
                                        </div>
                                        <button
                                            className="btn btn-danger-outline"
                                            onClick={() => handleGmailDisconnect(account.email)}
                                        >
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                                                <path d="M6 18L18 6M6 6l12 12" />
                                            </svg>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Add Account Form */}
                        {showGmailForm ? (
                            <div className="gmail-form">
                                <div className="form-group">
                                    <label>Gmail Address</label>
                                    <input
                                        type="email"
                                        placeholder="your.email@gmail.com"
                                        value={gmailEmail}
                                        onChange={(e) => setGmailEmail(e.target.value)}
                                        disabled={gmailConnecting}
                                    />
                                </div>
                                <div className="form-group">
                                    <label>App Password</label>
                                    <input
                                        type="password"
                                        placeholder="16-character app password"
                                        value={gmailAppPassword}
                                        onChange={(e) => setGmailAppPassword(e.target.value)}
                                        disabled={gmailConnecting}
                                    />
                                    <small>
                                        <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">
                                            Generate app password →
                                        </a>
                                    </small>
                                </div>
                                {gmailError && <p className="gmail-error">{gmailError}</p>}
                                <div className="gmail-form-actions">
                                    <button
                                        className="btn btn-secondary"
                                        onClick={() => setShowGmailForm(false)}
                                        disabled={gmailConnecting}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        className="btn btn-primary"
                                        onClick={handleGmailConnect}
                                        disabled={gmailConnecting}
                                    >
                                        {gmailConnecting ? 'Connecting...' : 'Connect'}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button
                                className="btn btn-outline gmail-connect-btn"
                                onClick={() => setShowGmailForm(true)}
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                                    <path d="M12 4v16m8-8H4" />
                                </svg>
                                {gmailAccounts.length > 0 ? 'Add Another Account' : 'Sync Gmail'}
                            </button>
                        )}
                    </div>
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={handleClose} disabled={uploading}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSubmit}
                        disabled={uploading || selectedFiles.length === 0}
                    >
                        {uploading ? 'Uploading...' : `Upload ${selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''}`}
                    </button>
                </div>
            </div>
        </div>
    );
}
