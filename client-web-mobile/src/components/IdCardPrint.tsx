import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface IdCardPerson {
  id: string;
  code: string;
  name: string;
  cardTitle: string;
  backTitle: string;
  field3Label: string;
  field3Value: string;
  academicYear: string;
  expiryDate: string;
  address: string;
  bloodGroup: string;
  phone: string;
  photoUrl?: string;
}

const QrCodeImage: React.FC<{ payload: string }> = ({ payload }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: 150,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [payload]);

  if (!dataUrl) return <div style={{ width: 68, height: 68, background: '#f1f5f9' }} />;
  return <img src={dataUrl} alt="ID QR Code" style={{ width: 68, height: 68, display: 'block', margin: '0 auto' }} />;
};

export const IdCardPrint: React.FC<{
  people: IdCardPerson[];
  designBg?: string;
}> = ({ people, designBg }) => {
  return (
    <div id="print-idcards-area" className="ah-id-grid">
      {people.map((p) => {
        const qrPayload = JSON.stringify({
          type: 'AH_ID',
          id: p.id,
          code: p.code,
          name: p.name,
          role: p.cardTitle,
          detail: p.field3Value,
          blood: p.bloodGroup || 'N/A',
          phone: p.phone || '',
          campus: 'Kacha Khuh',
        });

        return (
          <div key={p.id} className="ah-id-pair">
            {/* FRONT SIDE */}
            <div
              className="ah-id-card"
              style={
                designBg
                  ? { backgroundImage: `url(${designBg})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              <div className="ah-id-header">
                <div className="ah-id-logo-wrap">
                  <img src="./logo.jpg" alt="AH Schools" className="ah-id-logo" />
                </div>
                <div className="ah-id-campus-bar">AH SCHOOLS (KACHA KHUH CAMPUS)</div>
                <div className="ah-id-ribbon">{p.cardTitle}</div>
              </div>

              <div className="ah-id-photo-wrap">
                {p.photoUrl ? (
                  <img src={p.photoUrl} alt={p.name} className="ah-id-photo" />
                ) : (
                  <div className="ah-id-photo-placeholder">NO PHOTO</div>
                )}
              </div>

              <div className="ah-id-details">
                <div className="ah-id-row">
                  <span className="ah-id-lbl">• NAME:</span>
                  <span className="ah-id-val">{p.name}</span>
                </div>
                <div className="ah-id-row">
                  <span className="ah-id-lbl">• {p.cardTitle.startsWith('STUDENT') ? 'STUDENT ID' : 'STAFF ID'}:</span>
                  <span className="ah-id-val">{p.code}</span>
                </div>
                <div className="ah-id-row">
                  <span className="ah-id-lbl">• {p.field3Label}:</span>
                  <span className="ah-id-val">{p.field3Value}</span>
                </div>
                <div className="ah-id-row">
                  <span className="ah-id-lbl">• ACADEMIC YEAR:</span>
                  <span className="ah-id-val">{p.academicYear}</span>
                </div>
                <div className="ah-id-row">
                  <span className="ah-id-lbl">• EXPIRY DATE:</span>
                  <span className="ah-id-val">{p.expiryDate}</span>
                </div>
              </div>

              <div className="ah-id-footer">
                <div>
                  <span style={{ color: '#e5c158', fontWeight: 700 }}>Address:</span> {p.address || '19/9 R Gharbi, Kacha Khuh, Khanewal'}
                </div>
                <div className="ah-id-sign">
                  <div className="ah-id-sign-line" />
                  <div>AUTHORIZED SIGNATURE</div>
                  <div style={{ fontSize: '0.5rem', opacity: 0.9 }}>PRINCIPAL</div>
                </div>
              </div>
            </div>

            {/* BACK SIDE WITH REAL QR CODE */}
            <div
              className="ah-id-card"
              style={
                designBg
                  ? { backgroundImage: `url(${designBg})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              <div className="ah-id-header">
                <div className="ah-id-logo-wrap">
                  <img src="./logo.jpg" alt="AH Schools" className="ah-id-logo" />
                </div>
                <div className="ah-id-campus-bar">KACHA KHUH CAMPUS</div>
                <div className="ah-id-ribbon">{p.backTitle}</div>
              </div>

              <div className="ah-id-back-body">
                <div className="ah-id-back-box">
                  <div><span className="ah-id-back-lbl">• ADDRESS:</span> {p.address || '19/9 R Gharbi, Kacha Khuh'}</div>
                  <div><span className="ah-id-back-lbl">• BLOOD GROUP:</span> {p.bloodGroup || 'N/A'} • <span className="ah-id-back-lbl">PHONE:</span> {p.phone || '+92 300 1234567'}</div>
                </div>

                <div className="ah-id-barcode-box" style={{ textAlign: 'center' }}>
                  <QrCodeImage payload={qrPayload} />
                  <div style={{ fontSize: '0.58rem', fontWeight: 700, color: '#111827', marginTop: 2 }}>
                    SCAN QR FOR ATTENDANCE • {p.code}
                  </div>
                </div>

                <div className="ah-id-loss-box">
                  <div style={{ fontWeight: 800, color: '#4a0e17' }}>IN CASE OF LOSS / FIND</div>
                  <div>Return to School Admin Office, 19/9 R Gharbi, Kacha Khuh.</div>
                </div>

                <div className="ah-id-rules">
                  <div style={{ fontWeight: 800, color: '#4a0e17' }}>GENERAL RULES</div>
                  <div>• Property of AH Schools &amp; non-transferable. Carry on campus.</div>
                </div>
              </div>

              <div className="ah-id-footer">
                <div style={{ fontSize: '0.52rem', lineHeight: 1.25 }}>
                  <div><span style={{ color: '#e5c158', fontWeight: 700 }}>Phone:</span> +92 300 1234567</div>
                  <div>AH Schools - Kacha Khuh Campus</div>
                </div>
                <div className="ah-id-sign">
                  <div className="ah-id-sign-line" />
                  <div>PRINCIPAL / ISSUING</div>
                  <div style={{ fontSize: '0.5rem', opacity: 0.9 }}>AUTHORITY</div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
