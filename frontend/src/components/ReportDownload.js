import React from 'react';
import { FiDownload, FiFileText } from 'react-icons/fi';
import { getReportUrl } from '../services/api';
import './ReportDownload.css';

function ReportDownload({ results, processedVideo, history = [], onSelectAnalysis }) {
  if (!results) {
    return (
      <div className="report-page">
        <div className="report-header">
          <h1 className="report-title">Reports</h1>
          <p className="report-subtitle">Generate printable PDF or CSV reports from completed analyses.</p>
        </div>
        <div className="report-empty">
          <FiFileText /><p>No analysis data available. Upload and process a video first.</p>
        </div>
        {history.length > 0 && <ReportHistory history={history} onSelectAnalysis={onSelectAnalysis} />}
      </div>
    );
  }

  const { vehicle_counts, total_vehicles, density, congestion_level, congestion_status, fps, total_frames, resolution } = results;

  return (
    <div className="report-page">
      <div className="report-header">
          <p className="eyebrow">EXPORTS</p>
          <h1 className="report-title">Analysis reports</h1>
          <p className="report-subtitle">Download a report for the selected video or any saved analysis.</p>
      </div>

      {/* Summary table */}
      <div className="report-card">
        <h3 className="report-section-title">Video Information</h3>
        <table className="report-table">
          <tbody>
            <tr><td>Resolution</td><td>{resolution}</td></tr>
            <tr><td>FPS</td><td>{fps}</td></tr>
            <tr><td>Total Frames</td><td>{total_frames}</td></tr>
          </tbody>
        </table>
      </div>

      <div className="report-card">
        <h3 className="report-section-title">Vehicle Classification</h3>
        <table className="report-table">
          <thead>
            <tr>
              <th>Vehicle Type</th>
              <th>Count</th>
              <th>Percentage</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(vehicle_counts).map(([type, count]) => (
              <tr key={type}>
                <td>{type}</td>
                <td>{count}</td>
                <td>{total_vehicles > 0 ? ((count / total_vehicles) * 100).toFixed(1) : 0}%</td>
              </tr>
            ))}
            <tr className="total-row">
              <td><strong>Total</strong></td>
              <td><strong>{total_vehicles}</strong></td>
              <td><strong>100%</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="report-card">
        <h3 className="report-section-title">Traffic Analysis</h3>
        <table className="report-table">
          <tbody>
            <tr><td>Traffic Density</td><td>{density}</td></tr>
            <tr><td>Congestion Level</td><td>{Math.round(congestion_level * 100)}%</td></tr>
            <tr><td>Congestion Status</td><td>{congestion_status || 'N/A'}</td></tr>
          </tbody>
        </table>
      </div>

      {processedVideo && (
        <div className="report-download-section">
          <a className="btn btn-download" href={getReportUrl(processedVideo, 'pdf')}><FiDownload /> Download PDF</a>
          <a className="btn btn-download secondary-download" href={getReportUrl(processedVideo, 'csv')}><FiDownload /> Download CSV</a>
        </div>
      )}
      {history.length > 0 && <ReportHistory history={history} onSelectAnalysis={onSelectAnalysis} />}
    </div>
  );
}

function ReportHistory({ history, onSelectAnalysis }) {
  return (
    <section className="report-history">
      <h2 className="report-section-title">Previous reports</h2>
      <div className="history-table-wrap"><table className="history-table"><thead><tr><th>Source video</th><th>Vehicles</th><th>Density</th><th>Downloads</th></tr></thead><tbody>
        {history.map((item) => <tr key={item.processed_video}>
          <td><button className="report-history-name" onClick={() => onSelectAnalysis(item)}>{item.original_filename || item.processed_video}</button></td>
          <td>{item.total_vehicles ?? 0}</td>
          <td>{item.density || '—'}</td>
          <td><div className="report-history-actions"><a href={getReportUrl(item.processed_video, 'pdf')}>PDF</a><a href={getReportUrl(item.processed_video, 'csv')}>CSV</a></div></td>
        </tr>)}
      </tbody></table></div>
    </section>
  );
}

export default ReportDownload;
