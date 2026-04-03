interface SummaryModalProps {
    isOpen: boolean;
    onClose: () => void;
    companyName: string;
    summary: string;
}

export default function SummaryModal({ isOpen, onClose, companyName, summary }: SummaryModalProps) {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{companyName}</h2>
                    <button className="modal-close" onClick={onClose}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                    <div className="summary-content">
                        {summary.split('\n').map((line, i) => {
                            // Headers
                            if (line.startsWith('## ')) {
                                return <h3 key={i} style={{ marginTop: '24px', marginBottom: '12px', color: 'var(--color-text-primary)' }}>{line.replace('## ', '')}</h3>;
                            }
                            if (line.startsWith('### ')) {
                                return <h4 key={i} style={{ marginTop: '16px', marginBottom: '8px', color: 'var(--color-text-primary)' }}>{line.replace('### ', '')}</h4>;
                            }
                            // Bold text
                            if (line.includes('**')) {
                                const parts = line.split('**');
                                return (
                                    <p key={i} style={{ marginBottom: '12px', lineHeight: '1.6' }}>
                                        {parts.map((part, index) =>
                                            index % 2 === 1 ? <strong key={index}>{part}</strong> : part
                                        )}
                                    </p>
                                );
                            }
                            // List items
                            if (line.trim().startsWith('- ') || line.trim().startsWith('• ')) {
                                return (
                                    <div key={i} style={{ display: 'flex', marginBottom: '8px', paddingLeft: '8px' }}>
                                        <span style={{ marginRight: '8px', color: 'var(--color-primary)' }}>•</span>
                                        <span>{line.replace(/^[-•]\s+/, '')}</span>
                                    </div>
                                );
                            }
                            // Numbered lists
                            if (/^\d+\.\s/.test(line.trim())) {
                                return (
                                    <div key={i} style={{ display: 'flex', marginBottom: '8px', paddingLeft: '8px' }}>
                                        <span style={{ marginRight: '8px', fontWeight: 500 }}>{line.match(/^\d+\./)?.[0]}</span>
                                        <span>{line.replace(/^\d+\.\s/, '')}</span>
                                    </div>
                                );
                            }
                            // Empty lines
                            if (!line.trim()) {
                                return <div key={i} style={{ height: '8px' }} />;
                            }
                            // Regular paragraphs
                            return <p key={i} style={{ marginBottom: '12px', lineHeight: '1.6' }}>{line}</p>;
                        })}
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>Close</button>
                </div>
            </div>
        </div>
    );
}
