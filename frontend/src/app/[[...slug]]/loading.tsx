import { EqmsMark } from '@/components/EqmsMark';

export default function Loading() {
    return (
        <main className="eqms-loading-screen" aria-busy="true">
            <div className="eqms-loading-content" aria-hidden="true">
                <div className="eqms-loading-mark-stage" aria-hidden="true">
                    <span className="eqms-loading-orbit" />
                    <span className="eqms-loading-orbit eqms-loading-orbit-inner" />
                    <span className="eqms-loading-mark-flip">
                        <EqmsMark idPrefix="next-loading" className="eqms-loading-mark" />
                    </span>
                </div>
                <div className="eqms-loading-wordmark" aria-hidden="true">
                    <span>E</span>
                    <span>Q</span>
                    <span>M</span>
                    <span>S</span>
                </div>
                <div className="eqms-loading-progress" aria-hidden="true">
                    <span />
                </div>
            </div>
            <div className="eqms-loading-compact" aria-hidden="true">
                <span />
            </div>
            <span className="sr-only" role="status" aria-live="polite">Loading EQMS</span>
        </main>
    );
}
