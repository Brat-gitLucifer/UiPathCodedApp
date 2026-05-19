import React, { useEffect, useMemo, useState } from 'react';

function decodeToBlob(base64) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new Blob([bytes]);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      const commaIndex = typeof result === 'string' ? result.indexOf(',') : -1;
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : '');
    };
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [config, setConfig] = useState({ folderId: 'N/A', baseUrl: 'N/A', folderScope: 'N/A' });
  const [buckets, setBuckets] = useState([]);
  const [selectedBucket, setSelectedBucket] = useState('');
  const [files, setFiles] = useState([]);
  const [status, setStatus] = useState('Loading configuration...');
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    initialize();
  }, []);

  useEffect(() => {
    if (selectedBucket) {
      loadFiles(selectedBucket);
    } else {
      setFiles([]);
    }
  }, [selectedBucket]);

  const selectedBucketLabel = useMemo(() => {
    if (!Array.isArray(buckets)) return 'None selected';
    return buckets.find((bucket) => bucket.key === selectedBucket)?.name || 'None selected';
  }, [buckets, selectedBucket]);

  async function initialize() {
    try {
      await loadConfig();
      await loadBuckets();
    } catch {
      // Status is set in downstream calls.
    }
  }

  async function loadConfig() {
    const response = await fetch('/api/config');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to load app configuration');
    setConfig({
      folderId: data.folderId || 'N/A',
      baseUrl: data.baseUrl || 'N/A',
      folderScope: data.folderScope || 'N/A'
    });
  }

  async function loadBuckets() {
    try {
      setStatus('Loading buckets...');
      const response = await fetch('/api/buckets');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load buckets');

      const safeItems = Array.isArray(data.items) ? data.items : [];
      setBuckets(safeItems);
      if (safeItems.length > 0) {
        setSelectedBucket(safeItems[0].key);
      }
      setStatus(
        safeItems.length > 0
          ? `Buckets loaded: ${safeItems.length}. Select one to manage files.`
          : `No buckets found in the configured ${config.folderScope} folder.`
      );
    } catch (error) {
      setBuckets([]);
      setStatus(`Error loading buckets: ${error.message}`);
    }
  }

  async function loadFiles(bucketKey) {
    try {
      setIsBusy(true);
      setStatus('Loading files...');
      const response = await fetch(`/api/files?bucketKey=${encodeURIComponent(bucketKey)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load files');

      const safeItems = Array.isArray(data.items) ? data.items : [];
      setFiles(safeItems);
      setStatus(`Showing ${safeItems.length} file(s) from selected bucket.`);
    } catch (error) {
      setFiles([]);
      setStatus(`Error loading files: ${error.message}`);
    } finally {
      setIsBusy(false);
    }
  }

  async function onUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedBucket) return;

    try {
      setIsBusy(true);
      setStatus(`Uploading ${file.name} to ${selectedBucketLabel}...`);
      const base64 = await fileToBase64(file);

      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bucketKey: selectedBucket,
          fileName: file.name,
          contentBase64: base64
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Upload failed');

      await loadFiles(selectedBucket);
      setStatus(`Uploaded ${file.name} to ${selectedBucketLabel}.`);
    } catch (error) {
      setStatus(`Error during upload: ${error.message}`);
    } finally {
      setIsBusy(false);
    }
  }

  async function onDownload(filePath) {
    if (!selectedBucket) return;

    try {
      setIsBusy(true);
      setStatus(`Downloading ${filePath} from ${selectedBucketLabel}...`);

      const response = await fetch('/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bucketKey: selectedBucket, fileName: filePath })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Download failed');

      const blob = decodeToBlob(data.contentBase64);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = data.fileName || filePath;
      link.click();
      URL.revokeObjectURL(url);

      setStatus(`Downloaded ${filePath} from ${selectedBucketLabel}.`);
    } catch (error) {
      setStatus(`Error during download: ${error.message}`);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <main className="page-shell">
      <section className="glass-card">
        <header className="hero">
          <p className="eyebrow">UiPath Shared Storage</p>
          <h1>Bucket File Console</h1>
          <p className="subhead">Interactive bucket browser with strict selected-bucket upload/download scope.</p>
        </header>

        <section className="config-panel" aria-label="Configuration">
          <div><strong>Cloud Base URL</strong><span>{config.baseUrl}</span></div>
          <div><strong>Folder Scope</strong><span>{config.folderScope}</span></div>
          <div><strong>Folder ID</strong><span>{config.folderId}</span></div>
        </section>

        <div className="controls">
          <label>
            Bucket
            <select
              value={selectedBucket}
              onChange={(e) => setSelectedBucket(e.target.value)}
              disabled={isBusy || buckets.length === 0}
            >
              {buckets.map((bucket) => (
                <option key={bucket.key} value={bucket.key}>{bucket.name}</option>
              ))}
            </select>
          </label>

          <label className="upload-cta">
            Upload File
            <input type="file" onChange={onUpload} disabled={!selectedBucket || isBusy} />
          </label>
        </div>

        <p className="status">{status}</p>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>File Name</th>
                <th>Download</th>
              </tr>
            </thead>
            <tbody>
              {files.length === 0 ? (
                <tr>
                  <td colSpan={2} className="empty">No files available for the selected bucket.</td>
                </tr>
              ) : (
                files.map((file, index) => (
                  <tr key={`${selectedBucket}-${file.fullPath}-${index}`}>
                    <td>{file.name}</td>
                    <td>
                      <button type="button" disabled={isBusy} onClick={() => onDownload(file.fullPath)}>
                        Download
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
