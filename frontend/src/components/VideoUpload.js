import React, { useState, useCallback, useRef, useEffect } from 'react';
import { FiUploadCloud, FiCheckCircle, FiAlertCircle, FiFilm } from 'react-icons/fi';
import { uploadVideo, checkJobStatus, getHistory } from '../services/api';
import './VideoUpload.css';

function VideoUpload({ onAnalysisComplete, onHistoryRefresh }) {
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [status, setStatus] = useState('idle'); // idle, uploading, processing, done, error
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef(null);
  const cancelledRef = useRef(false);
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => { cancelledRef.current = true; }, []);

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const validateFile = (f) => {
    const ext = f.name.split('.').pop().toLowerCase();
    if (!['mp4', 'avi'].includes(ext)) {
      setErrorMsg('Invalid file type. Only MP4 and AVI are supported.');
      return false;
    }
    if (f.size > 500 * 1024 * 1024) { // 500MB limit
      setErrorMsg('File too large. Maximum size is 500MB.');
      return false;
    }
    setErrorMsg('');
    return true;
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setErrorMsg('');

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const f = e.dataTransfer.files[0];
      if (validateFile(f)) {
        setFile(f);
      } else {
        setFile(null);
      }
    }
  }, []);

  const handleFileChange = (e) => {
    setErrorMsg('');
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      if (validateFile(f)) {
        setFile(f);
      } else {
        setFile(null);
        e.target.value = '';
      }
    }
  };

  const pollJobStatus = async (jobId) => {
    const maxAttempts = 300;
    let attempts = 0;
    let networkErrors = 0;

    while (attempts < maxAttempts) {
      await new Promise((r) => setTimeout(r, 2000)); // Poll every 2s
      if (cancelledRef.current) return;
      try {
        const data = await checkJobStatus(jobId);
        networkErrors = 0;
        setProcessingProgress(data.progress || 0);

        if (data.status === 'completed') {
          setStatus('done');
          onAnalysisComplete(data.results);
          try {
            onHistoryRefresh?.(await getHistory());
          } catch {
            // The completed job response still contains the analysis if history refresh fails.
          }
          return;
        } else if (data.status === 'error') {
          setStatus('error');
          setErrorMsg(data.error || 'Processing failed.');
          return;
        }
      } catch (error) {
        networkErrors += 1;
        if (networkErrors >= 5) {
          setStatus('error');
          setErrorMsg('Lost connection to the backend while processing. Check that Flask is still running.');
          return;
        }
      }
      attempts++;
    }

    if (cancelledRef.current) return;
    setStatus('error');
    setErrorMsg('Processing timed out.');
  };

  const handleUpload = async () => {
    if (!file) return;

    setStatus('uploading');
    cancelledRef.current = false;
    setErrorMsg('');
    setUploadProgress(0);
    setProcessingProgress(0);

    try {
      const data = await uploadVideo(file, setUploadProgress);
      setStatus('processing');
      await pollJobStatus(data.job_id);
    } catch (err) {
      setStatus('error');
      setErrorMsg(
        err.response?.data?.error || err.message || 'Upload failed. Is the backend running?'
      );
    }
  };

  const resetUpload = () => {
    setFile(null);
    setStatus('idle');
    setUploadProgress(0);
    setProcessingProgress(0);
    setErrorMsg('');
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="upload-page">
      <div className="upload-header">
        <h1 className="upload-title">Upload & Analyze</h1>
        <p className="upload-subtitle">
          Upload a traffic video to detect and classify vehicles using YOLOv8
        </p>
      </div>

      <div className="upload-card">
        {status === 'idle' && (
          <>
            <div
              className={`drop-zone ${dragActive ? 'active' : ''} ${file ? 'has-file' : ''}`}
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".mp4,.avi"
                onChange={handleFileChange}
                className="file-input"
              />

              {file ? (
                <div className="file-selected">
                  <FiFilm className="file-icon" />
                  <p className="file-name">{file.name}</p>
                  <p className="file-size">
                    {(file.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                  {previewUrl && <video className="upload-preview" src={previewUrl} controls muted onClick={(event) => event.stopPropagation()} />}
                </div>
              ) : (
                <div className="drop-content">
                  <FiUploadCloud className="upload-icon" />
                  <p className="drop-text">Drag & drop your video here</p>
                  <p className="drop-hint">or select a file from your device</p>
                  <button type="button" className="browse-button" onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>Browse videos</button>
                  <p className="drop-formats">Supported formats: MP4, AVI</p>
                </div>
              )}
            </div>

            {file && (
              <div className="upload-actions">
                <button className="btn btn-primary" onClick={handleUpload}>
                  <FiUploadCloud /> Start Analysis
                </button>
                <button className="btn btn-secondary" onClick={resetUpload}>
                  Cancel
                </button>
              </div>
            )}
          </>
        )}

        {status === 'uploading' && (
          <div className="progress-section">
            <FiUploadCloud className="progress-icon uploading" />
            <h3>Uploading Video...</h3>
            <div className="progress-bar-wrap">
              <div
                className="progress-bar-fill"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="progress-text">{uploadProgress}%</p>
          </div>
        )}

        {status === 'processing' && (
          <div className="progress-section">
            <div className="spinner" />
            <h3>Processing video</h3>
            <div className="progress-bar-wrap"><div className="progress-bar-fill" style={{ width: `${processingProgress}%` }} /></div>
            <p className="progress-text">{processingProgress}%</p>
            <p className="processing-hint">
              YOLOv8 is analyzing sampled frames and writing the annotated video.
            </p>
          </div>
        )}

        {status === 'done' && (
          <div className="progress-section done">
            <FiCheckCircle className="done-icon" />
            <h3>Analysis Complete!</h3>
            <p>Results are now available on the Dashboard.</p>
            <button className="btn btn-primary" onClick={resetUpload}>
              Upload Another Video
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="progress-section error">
            <FiAlertCircle className="error-icon" />
            <h3>Error</h3>
            <p className="error-msg">{errorMsg}</p>
            <button className="btn btn-primary" onClick={resetUpload}>
              Try Again
            </button>
          </div>
        )}
      </div>

      {errorMsg && status === 'idle' && (
        <div className="upload-error">
          <FiAlertCircle /> {errorMsg}
        </div>
      )}
    </div>
  );
}

export default VideoUpload;
