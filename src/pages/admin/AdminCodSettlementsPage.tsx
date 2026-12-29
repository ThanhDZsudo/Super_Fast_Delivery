import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  Landmark,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { formatVnd, maskBankAccount } from '../../utils/format';
import { ToneBadge } from '../../components/ui/StatusBadge';

export function AdminCodSettlementsPage() {
  const { state, confirmCodSettlement } = useOmniLogiXStore();

  const pendingGroups = useMemo(() => {
    const eligible = state.orders.filter(
      (o) =>
        o.status === 'DELIVERED' &&
        o.codAmount > 0 &&
        o.codSettlementId === null,
    );
    const byCustomer = new Map<
      string,
      {
        customerId: string;
        customerName: string;
        bankAccount: string;
        orders: typeof eligible;
        grossCod: number;
        feeDeducted: number;
        netPayout: number;
      }
    >();
    for (const o of eligible) {
      const cust = state.users.find((u) => u.id === o.customerId);
      const prof = state.customerProfiles.find((c) => c.userId === o.customerId);
      const cur = byCustomer.get(o.customerId) ?? {
        customerId: o.customerId,
        customerName: cust?.fullName ?? o.senderName,
        bankAccount: `${prof?.bankName ?? 'Vietcombank'} • ${maskBankAccount(prof?.bankAccountNumber ?? '0011004567890')}`,
        orders: [],
        grossCod: 0,
        feeDeducted: 0,
        netPayout: 0,
      };
      cur.orders.push(o);
      cur.grossCod += o.codAmount;
      cur.feeDeducted += o.totalShippingFee;
      cur.netPayout = cur.grossCod - cur.feeDeducted;
      byCustomer.set(o.customerId, cur);
    }
    return Array.from(byCustomer.values());
  }, [state.orders, state.users, state.customerProfiles]);

  const [selectedCustId, setSelectedCustId] = useState<string>(
    pendingGroups[0]?.customerId ?? '',
  );
  const [cutoffDate, setCutoffDate] = useState('21/12/2026');
  const [bankRef, setBankRef] = useState('FT26356001234');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const selectedGroup =
    pendingGroups.find((g) => g.customerId === selectedCustId) ??
    pendingGroups[0];

  const handleConfirmPayout = () => {
    if (!selectedGroup) return;
    setNotice(null);
    const res = confirmCodSettlement(
      selectedGroup.customerId,
      selectedGroup.orders.map((o) => o.id),
      bankRef,
      cutoffDate,
    );
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || 'Lỗi chốt phiên COD.' });
      return;
    }
    setNotice({
      ok: true,
      text: `Đã chốt phiên đối soát ${res.data!.settlementCode} • Mã NH ${res.data!.bankRef} • Thực nhận ${formatVnd(res.data!.netPayoutAmount)}.`,
    });
  };

  const handleExportExcel = () => {
    const rows = state.codSettlements.map((s) => ({
      MaPhien: s.settlementCode,
      KhachHang: s.customerName,
      NgayChot: s.cutoffDate,
      SoDon: s.orderIds.length,
      TongCOD_VND: s.grossCodAmount,
      KhauTruCuoc_VND: s.totalFeeDeducted,
      ThucNhan_VND: s.netPayoutAmount,
      MaGiaoDichNH: s.bankRef,
      TrangThai: s.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DoiSoatCOD');
    XLSX.writeFile(wb, 'SuperFast_DoiSoat_COD.xlsx');
  };

  return (
    <AdminLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-[#0F172A]">
                Đối soát Tiền Thu hộ (COD) &amp; Chi trả Shop / Doanh nghiệp B2B
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                <Lock className="h-3 w-3" />
                Khóa dòng FOR UPDATE chống chi đúp
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Chỉ đối soát các vận đơn DELIVERED có COD &gt; 0 và chưa thuộc phiên nào (Net Payout = Gross COD − Cước khấu trừ).
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#334155] hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#0F4C81]" />
            Xuất Bảng kê Excel (.xlsx)
          </button>
        </header>

        {notice && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
              notice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {notice.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 60%: Pending COD Ledger */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Khách hàng đang có COD chờ đối soát ({pendingGroups.length})
            </h2>
            {pendingGroups.length > 0 ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-2">Chủ Shop / Doanh nghiệp</th>
                      <th className="px-2 py-2">Số đơn DELIVERED</th>
                      <th className="px-2 py-2 text-right">Tổng COD</th>
                      <th className="px-2 py-2 text-right">Khấu trừ cước</th>
                      <th className="pl-2 py-2 text-right">Thực trả (Net)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {pendingGroups.map((g) => {
                      const active = selectedGroup?.customerId === g.customerId;
                      return (
                        <tr
                          key={g.customerId}
                          onClick={() => setSelectedCustId(g.customerId)}
                          className={`cursor-pointer ${
                            active ? 'bg-[#FFF7ED]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 pr-2">
                            <div className="font-bold text-[#0F172A]">
                              {g.customerName}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {g.bankAccount}
                            </div>
                          </td>
                          <td className="px-2 py-3 font-semibold">
                            {g.orders.length} đơn
                          </td>
                          <td className="px-2 py-3 text-right tabular-nums">
                            {formatVnd(g.grossCod)}
                          </td>
                          <td className="px-2 py-3 text-right text-red-600 tabular-nums">
                            -{formatVnd(g.feeDeducted)}
                          </td>
                          <td className="pl-2 py-3 text-right font-extrabold text-[#0F4C81] tabular-nums">
                            {formatVnd(g.netPayout)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 py-10 text-center text-xs font-semibold text-emerald-800">
                Tất cả đơn DELIVERED có COD đã được chốt đối soát sạch sẽ!
              </div>
            )}

            {/* Paid Settlements History */}
            <h3 className="mt-6 border-t border-[#E2E8F0] pt-4 text-xs font-bold tracking-wider text-[#64748B] uppercase">
              Lịch sử Phiên COD đã chuyển khoản ({state.codSettlements.length})
            </h3>
            <div className="mt-2 space-y-2">
              {state.codSettlements.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-[#0F4C81]">
                      {s.settlementCode}
                    </span>{' '}
                    • <strong>{s.customerName}</strong> ({s.orderIds.length} đơn)
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] text-[#475569]">
                      NH: {s.bankRef}
                    </span>
                    <span className="font-extrabold text-emerald-700 tabular-nums">
                      {formatVnd(s.netPayoutAmount)}
                    </span>
                    <ToneBadge tone="green">PAID</ToneBadge>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* RIGHT 40%: Bank Transfer Settlement Execution */}
          <aside className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-5">
            {selectedGroup ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  <Landmark className="h-5 w-5 text-[#F97316]" />
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0F172A]">
                      Lệnh Chốt kỳ &amp; Chuyển khoản COD
                    </h2>
                    <p className="text-[11px] text-[#64748B]">
                      {selectedGroup.customerName} • {selectedGroup.bankAccount}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl bg-[#F8FAFC] p-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#475569]">
                      Tổng tiền thu hộ ({selectedGroup.orders.length} đơn):
                    </span>
                    <strong className="tabular-nums">
                      {formatVnd(selectedGroup.grossCod)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#475569]">
                      Khấu trừ cước vận chuyển:
                    </span>
                    <strong className="text-red-600 tabular-nums">
                      -{formatVnd(selectedGroup.feeDeducted)}
                    </strong>
                  </div>
                  <div className="flex justify-between border-t border-[#E2E8F0] pt-2 text-sm font-extrabold text-[#0F4C81]">
                    <span>Thực trả (Net Payout):</span>
                    <span className="tabular-nums">
                      {formatVnd(selectedGroup.netPayout)}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cutoff-date"
                    className="mb-1 block text-xs font-semibold text-[#0F172A]"
                  >
                    Ngày chốt kỳ đối soát
                  </label>
                  <input
                    id="cutoff-date"
                    type="text"
                    value={cutoffDate}
                    onChange={(e) => setCutoffDate(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bank-ref"
                    className="mb-1 block text-xs font-semibold text-[#0F172A]"
                  >
                    Mã giao dịch ngân hàng (bank_ref)
                  </label>
                  <input
                    id="bank-ref"
                    type="text"
                    value={bankRef}
                    onChange={(e) => setBankRef(e.target.value)}
                    placeholder="VD: FT26356001234"
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono text-xs font-bold"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleConfirmPayout}
                  className="h-11 w-full rounded-xl bg-[#0F4C81] text-xs font-bold text-white shadow-xs hover:bg-[#0B3A63]"
                >
                  Xác nhận Đã Chuyển Khoản (Chốt kỳ COD)
                </button>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-[#64748B]">
                Không còn khách hàng nào có COD chưa đối soát.
              </div>
            )}
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
}
