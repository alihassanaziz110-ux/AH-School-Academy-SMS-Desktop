import React, { useEffect, useRef, useState } from 'react';
import { QrCode, Camera, CameraOff, CheckCircle } from 'lucide-react';

interface QrAttendanceScannerProps {
  students: any[];
  onMarkPresent: (studentId: string) => void;
}

export const QrAttendanceScanner: React.FC<QrAttendanceScannerProps> = ({ students, onMarkPresent }) => {
  const [scanInput, setScanInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [lastScanned, setLastScanned] = useState<{ name: string; code: string; classLabel: string; time: string; photoUrl?: string } | null>(null);
  const [scanError, setScanError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const processQrText = (raw: string) => {
    setScanError('');
    const trimmed = raw.trim();
    if (!trimmed) return;

    let targetId = '';
    let targetCode = '';

    try {
      const parsed = JSON.parse(trimmed);
      targetId = String(parsed.id || '');
      targetCode = String(parsed.code || '');
    } catch {
      targetCode = trimmed;
    }

    const found = students.find(
      (s) =>
        (targetId && s.id === targetId) ||
        (targetCode &&
          (String(s.login_id || '').toLowerCase() === targetCode.toLowerCase() ||
            String(s.roll_number || '').toLowerCase() === targetCode.toLowerCase()))
    );

    if (!found) {
      setScanError(`No student found for QR: ${targetCode || trimmed}`);
      return;
    }

    onMarkPresent(found.id);
    setLastScanned({
      name: found.full_name,
      code: found.login_id || found.roll_number,
      classLabel: `${found.class_name}-${found.section}`,
      time: new Date().toLocaleTimeString(),
      photoUrl: found.photo_url,
    });
    setScanInput('');
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setScanError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setScanError('Camera permission denied or no camera found. You can still use a USB QR scanner or paste QR data.');
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
    if (!BarcodeDetectorCtor) return;

    const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
    let lastValue = '';
    let lastAt = 0;

    const interval = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length > 0) {
          const val = codes[0].rawValue;
          const now = Date.now();
          if (val && (val !== lastValue || now - lastAt > 3000)) {
            lastValue = val;
            lastAt = now;
            processQrText(val);
          }
        }
      } catch {
        // Ignore frame read errors
      }
    }, 500);

    return () => clearInterval(interval);
  }, [cameraActive, students]);

  useEffect(() => () => stopCamera(), []);

  return (
    <div className="card" style={{ borderLeft: '4px solid var(--accent)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
        <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <QrCode size={18} /> Scan Student ID QR Code (Auto-Mark Present)
        </h3>
        {!cameraActive ? (
          <button type="button" className="btn btn-primary" onClick={() => void startCamera()}>
            <Camera size={15} /> Open Camera Scanner
          </button>
        ) : (
          <button type="button" className="btn btn-danger" onClick={stopCamera}>
            <CameraOff size={15} /> Stop Camera
          </button>
        )}
      </div>

      {cameraActive && (
        <div style={{ marginBottom: 12, textAlign: 'center' }}>
          <video ref={videoRef} playsInline muted style={{ width: '100%', maxWidth: 340, borderRadius: 10, border: '2px solid var(--accent)' }} />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          processQrText(scanInput);
        }}
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
      >
        <input
          placeholder="Scan with USB/Mobile QR Scanner or enter Student ID (e.g. STU-2026-001)"
          value={scanInput}
          onChange={(e) => setScanInput(e.target.value)}
          style={{ flex: 1, minWidth: 220 }}
        />
        <button type="submit" className="btn btn-success">
          <CheckCircle size={15} /> Mark Present
        </button>
      </form>

      {scanError && <div style={{ color: 'var(--danger)', fontSize: '0.84rem', marginTop: 8 }}>{scanError}</div>}

      {lastScanned && (
        <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: '#dcfce7', color: '#166534', display: 'flex', alignItems: 'center', gap: 12 }}>
          {lastScanned.photoUrl && (
            <img src={lastScanned.photoUrl} alt={lastScanned.name} style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover' }} />
          )}
          <div>
            <strong>Marked PRESENT:</strong> {lastScanned.name} ({lastScanned.code}) • Class {lastScanned.classLabel} at {lastScanned.time}
          </div>
        </div>
      )}
    </div>
  );
};
