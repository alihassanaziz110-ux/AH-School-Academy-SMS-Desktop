import React from 'react';

export interface FeeVoucher {
  id: string;
  voucher_number: string;
  student_id: string;
  student_name: string;
  father_name?: string;
  roll_number: string;
  session_year: string;
  track: string;
  class_name: string;
  section: string;
  billing_month: string;
  due_date: string;
  tuition_amount: number;
  other_charges: number;
  arrears_carried_forward: number;
  discount_amount: number;
  late_fee: number;
  total_payable: number;
  paid_amount: number;
  status: 'UNPAID' | 'PARTIAL' | 'PAID';
}

const COPIES = ['BANK COPY', 'SCHOOL COPY', 'STUDENT COPY'] as const;

export const FeeChallanPrint: React.FC<{ vouchers: FeeVoucher[]; areaId?: string }> = ({ vouchers, areaId = 'print-vouchers-area' }) => {
  return (
    <div id={areaId}>
      {vouchers.map((v) => (
        <div key={v.id} className="challan-sheet">
          {COPIES.map((copyLabel) => (
            <div key={copyLabel} className="challan-copy">
              <div className="challan-header">
                <span className="challan-copy-tag">{copyLabel}</span>
                <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>A.H. SCHOOL &amp; ACADEMY</div>
                <div style={{ fontSize: '0.7rem' }}>Kacha Khuh Campus • Dist. Khanewal</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span><strong>Voucher #:</strong> {v.voucher_number}</span>
                <span><strong>Month:</strong> {v.billing_month}</span>
              </div>
              <div style={{ marginBottom: 4 }}>
                <strong>Student:</strong> {v.student_name} ({v.roll_number})
              </div>
              <div style={{ marginBottom: 4 }}>
                <strong>Class:</strong> {v.class_name} - {v.section} ({v.track === 'REGULAR_SCHOOL' ? 'Regular' : 'Academy'})
              </div>
              <div style={{ marginBottom: 6 }}>
                <strong>Due Date:</strong> {v.due_date}
              </div>
              <table style={{ fontSize: '0.72rem', marginBottom: 6 }}>
                <tbody>
                  <tr><td>Tuition Fee</td><td style={{ textAlign: 'right' }}>Rs. {v.tuition_amount}</td></tr>
                  <tr><td>Other Charges</td><td style={{ textAlign: 'right' }}>Rs. {v.other_charges}</td></tr>
                  <tr><td>Arrears</td><td style={{ textAlign: 'right' }}>Rs. {v.arrears_carried_forward}</td></tr>
                  <tr><td>Discount</td><td style={{ textAlign: 'right' }}>- Rs. {v.discount_amount}</td></tr>
                  <tr style={{ fontWeight: 700, borderTop: '1px solid #334155' }}>
                    <td>Total Payable</td>
                    <td style={{ textAlign: 'right' }}>Rs. {v.total_payable}</td>
                  </tr>
                  <tr><td>Paid</td><td style={{ textAlign: 'right' }}>Rs. {v.paid_amount}</td></tr>
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, fontSize: '0.68rem' }}>
                <span>Cashier Sign: ________</span>
                <span>Status: <strong>{v.status}</strong></span>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
